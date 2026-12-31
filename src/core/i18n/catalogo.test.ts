import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "@jest/globals";

import es from "./es.json";

const RAIZ = join(__dirname, "../../..");
const CATALOGO: Record<string, string> = es;

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) return nombre === "i18n" && dir.endsWith("core") ? [] : archivos(ruta);
    return /\.tsx?$/.test(nombre) && !/\.(test|d)\.tsx?$/.test(nombre) ? [ruta] : [];
  });
}

/** Llaves de `t()` y `tr()` importadas de `@/core/i18n` (con su alias, si lo tienen). */
function llaves(): Map<string, string> {
  const usadas = new Map<string, string>();
  for (const ruta of [join(RAIZ, "App.tsx"), ...archivos(join(RAIZ, "src"))]) {
    const texto = readFileSync(ruta, "utf8");
    if (!texto.includes('"@/core/i18n"')) continue;
    const sf = ts.createSourceFile(ruta, texto, ts.ScriptTarget.Latest, true, ruta.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const nombres = new Set<string>();
    for (const s of sf.statements) {
      if (!ts.isImportDeclaration(s) || (s.moduleSpecifier as ts.StringLiteral).text !== "@/core/i18n") continue;
      const enlaces = s.importClause?.namedBindings;
      if (enlaces && ts.isNamedImports(enlaces)) {
        for (const e of enlaces.elements) if (/^tr?$/.test((e.propertyName ?? e.name).text)) nombres.add(e.name.text);
      }
    }
    const visitar = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && nombres.has(n.expression.text)) {
        const [llave] = n.arguments;
        if (llave && ts.isStringLiteralLike(llave)) usadas.set(llave.text, ruta);
      }
      ts.forEachChild(n, visitar);
    };
    visitar(sf);
  }
  return usadas;
}

const marcas = (s: string) => [...new Set(s.match(/\{\w+\}|<\/?\d+>/g) ?? [])].sort().join(" ");

describe("catálogo en español", () => {
  const usadas = llaves();

  it("tiene cada texto que usa la interfaz", () => {
    const faltan = [...usadas].filter(([llave]) => !(llave in CATALOGO)).map(([llave, ruta]) => `${ruta.slice(RAIZ.length + 1)}: ${llave}`);
    expect(faltan).toEqual([]);
  });

  it("no guarda textos que ya nadie usa", () => {
    expect(Object.keys(CATALOGO).filter((llave) => !usadas.has(llave))).toEqual([]);
  });

  it("conserva los datos y las marcas de cada texto", () => {
    const distintas = Object.entries(CATALOGO).filter(([llave, texto]) => marcas(llave.split("||")[0]) !== marcas(texto));
    expect(distintas).toEqual([]);
  });
});

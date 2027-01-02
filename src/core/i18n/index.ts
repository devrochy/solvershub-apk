/**
 * Textos de la app en inglés y español (mismo contrato que `lib/i18n` del panel y de la landing).
 *
 * El inglés se escribe en el código y es la llave; el español vive en `es.json`. Una llave sin traducción se ve en
 * inglés. Va en el bundle, así que cambiar un texto llega por OTA.
 *
 *   t("Save changes")
 *   t("{count} products", { count })
 *   t("Active||agent")                                  // lo que sigue a `||` distingue dos textos con el mismo inglés
 *   tr("Schedule: <0>{name}</0>", { name }, [(c) => <Text style={s.fuerte}>{c}</Text>])
 *   const STATUS = localized(() => ({ open: t("Open") })) // constantes de módulo: se leen en el idioma de cada momento
 */
import { createElement, Fragment, useSyncExternalStore, type ReactNode } from "react";

import es from "./es.json";
import { idiomaDelLugar } from "./lugar";
import { guardarIdioma, leerIdioma } from "./preferencia";

export type Locale = "en" | "es";

/** El idioma cuando no se sabe dónde está el teléfono. */
export const DEFAULT_LOCALE: Locale = "en";

const CATALOGO: Record<string, string> = es;

/** Manda lo que eligió la persona (login o menú); si no eligió, el lugar donde está el teléfono. */
let actual: Locale = leerIdioma() ?? idiomaDelLugar();
const oyentes = new Set<() => void>();
const pruebas = globalThis as unknown as { __i18nImportando?: boolean };

export function locale(): Locale {
  return actual;
}

/** Cambia el idioma y lo recuerda. `App` vuelve a montar el árbol con `useLocale` como `key`. */
export function setLocale(idioma: Locale): void {
  // También si es el actual: pudo venir del lugar, y así deja de cambiar al viajar.
  guardarIdioma(idioma);
  if (idioma === actual) return;
  actual = idioma;
  oyentes.forEach((avisar) => avisar());
}

export function useLocale(): Locale {
  return useSyncExternalStore(
    (avisar) => {
      oyentes.add(avisar);
      return () => oyentes.delete(avisar);
    },
    locale,
    locale,
  );
}

/** Etiqueta para `Intl`: fechas, números y monedas. */
export function localeTag(): "en-US" | "es-CO" {
  return actual === "es" ? "es-CO" : "en-US";
}

function plantilla(llave: string): string {
  // Lo enciende `jest.setup.ts` mientras se importan los módulos: un texto resuelto ahí se quedaría en un solo idioma.
  if (pruebas.__i18nImportando) {
    throw new Error(`t(${JSON.stringify(llave)}) se resolvió al importar el módulo. Envuelve la constante en localized().`);
  }
  const traducida = actual === "es" ? CATALOGO[llave] : undefined;
  if (traducida !== undefined) return traducida;
  const corte = llave.indexOf("||");
  return corte === -1 ? llave : llave.slice(0, corte);
}

/** Como en JSX: `null`, `undefined` y los booleanos no pintan nada. */
export type Valor = string | number | bigint | boolean | null | undefined;
const aTexto = (v: Valor) => (v === null || v === undefined || typeof v === "boolean" ? "" : String(v));

export function t(llave: string, valores?: Record<string, Valor>): string {
  const texto = plantilla(llave);
  if (!valores) return texto;
  return texto.replace(/\{(\w+)\}/g, (todo, nombre: string) => (nombre in valores ? aTexto(valores[nombre]) : todo));
}

/** Texto con elementos dentro: `<0>…</0>` usa el primer envoltorio, y un valor puede ser un nodo de React. */
export function tr(
  llave: string,
  valores: Record<string, ReactNode> = {},
  envoltorios: readonly ((contenido: ReactNode) => ReactNode)[] = [],
): ReactNode {
  const partes = (texto: string): ReactNode[] => {
    const nodos: ReactNode[] = [];
    const patron = /<(\d+)>([\s\S]*?)<\/\1>|\{(\w+)\}/g;
    let desde = 0;
    for (const m of texto.matchAll(patron)) {
      if (m.index > desde) nodos.push(texto.slice(desde, m.index));
      if (m[1] !== undefined) {
        const dentro = unir(partes(m[2]));
        nodos.push(envoltorios[Number(m[1])]?.(dentro) ?? dentro);
      } else nodos.push(m[3] in valores ? valores[m[3]] : m[0]);
      desde = m.index + m[0].length;
    }
    if (desde < texto.length) nodos.push(texto.slice(desde));
    return nodos;
  };
  return unir(partes(plantilla(llave)));
}

/** Une los trozos de texto vecinos y pasa el resto como hijos fijos, que no necesitan `key`. */
function unir(nodos: ReactNode[]): ReactNode {
  const hijos: ReactNode[] = [];
  for (const n of nodos) {
    const ultimo = hijos.length - 1;
    const esTexto = typeof n === "string" || typeof n === "number";
    if (esTexto && typeof hijos[ultimo] === "string") hijos[ultimo] = `${hijos[ultimo]}${n}`;
    else hijos.push(typeof n === "number" ? String(n) : n);
  }
  return hijos.length === 1 ? hijos[0] : createElement(Fragment, null, ...hijos);
}

const esSimple = (o: object) => Array.isArray(o) || Object.getPrototypeOf(o) === Object.prototype;

function perezoso<T extends object>(crear: () => T, blanco: object): T {
  const copias: Partial<Record<Locale, T>> = {};
  const real = () => (copias[locale()] ??= crear());
  return new Proxy(blanco, {
    get(_, llave) {
      const objeto = real();
      const valor = Reflect.get(objeto, llave) as unknown;
      // `Intl.*`, `Map` y `Set` guardan su estado por dentro: sus métodos no funcionan llamados sobre el Proxy.
      return typeof valor === "function" && !esSimple(objeto) ? valor.bind(objeto) : valor;
    },
    has: (_, llave) => Reflect.has(real(), llave),
    ownKeys: () => Reflect.ownKeys(real()),
    getPrototypeOf: () => Reflect.getPrototypeOf(real()),
    getOwnPropertyDescriptor(_, llave) {
      const d = Reflect.getOwnPropertyDescriptor(real(), llave);
      return d && !(llave === "length" && Array.isArray(blanco)) ? { ...d, configurable: true } : d;
    },
    set: (_, llave, valor) => Reflect.set(real(), llave, valor),
  }) as T;
}

/** Constante de módulo con textos: se arma una vez por idioma y se lee en el de quien la usa. */
export const localized = <T extends object>(crear: () => T): T => perezoso(crear, {});

/** Lo mismo para listas (`Array.isArray` sigue siendo cierto). */
export const localizedList = <T extends readonly unknown[]>(crear: () => T): T => perezoso(crear, []);

/** «a, b y c» / “a, b, and c” en el idioma de la petición. */
export function joinList(partes: readonly string[]): string {
  if (partes.length <= 1) return partes.join("");
  const ultima = partes[partes.length - 1];
  if (locale() === "es") return `${partes.slice(0, -1).join(", ")} y ${ultima}`;
  return `${partes.slice(0, -1).join(", ")}${partes.length > 2 ? "," : ""} and ${ultima}`;
}

/** Un nombre entre comillas: «Ventas» / “Sales”. */
export const quoted = (texto: string): string => (locale() === "es" ? `«${texto}»` : `“${texto}”`);

/** Signo de porcentaje tras una cifra: «12 %» en español, “12%” en inglés. */
export const pct = (): string => (locale() === "es" ? " %" : "%");

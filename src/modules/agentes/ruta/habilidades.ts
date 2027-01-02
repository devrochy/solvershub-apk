import type { Superpoder, TipoDePago } from "../api";
import { t as i18nT } from "@/core/i18n";

/**
 * Estación 2 de la ruta, «Habilidades» (HU-APP-23, tableros `rb2`/`rn2`): qué superpoderes tiene encendidos el
 * agente y «Al cobrar». Lógica pura, con las reglas del panel (`lib/agentes-editor.ts`): los superpoderes se
 * guardan como `procedures` del borrador (`{id, version: "^M.0", overrides.examples}`), y cada uno necesita
 * `min_phrases` frases distintas de clientes (las de la habilidad ya cuentan). Lo recomendado es tenerlos todos.
 */
export type EstadoDeHabilidades = {
  /** Ids de los superpoderes encendidos. */
  activos: string[];
  /** Frases propias por superpoder (las de la habilidad no se repiten aquí). */
  frases: Record<string, string[]>;
};

type Ref = { id: string; version: string; overrides?: { examples?: string[]; description?: string | null } };

function objeto(valor: unknown): Record<string, unknown> {
  return valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
}

function textos(valor: unknown): string[] {
  return Array.isArray(valor) ? valor.filter((v): v is string => typeof v === "string") : [];
}

function refs(contenido: Record<string, unknown>): Ref[] {
  return (Array.isArray(contenido.procedures) ? contenido.procedures : []).filter(
    (r): r is Ref => typeof objeto(r).id === "string" && typeof objeto(r).version === "string",
  );
}

/** El estado de la estación desde el borrador (lo que `from-script` dejó o lo ya guardado). */
export function estadoDesdeBorrador(contenido: Record<string, unknown>): EstadoDeHabilidades {
  const declarados = refs(contenido);
  return {
    activos: declarados.map((r) => r.id),
    frases: Object.fromEntries(declarados.map((r) => [r.id, textos(objeto(r.overrides).examples)])),
  };
}

/** Lo recomendado por SolversHub: todos los superpoderes de su enfoque encendidos («Recomendado: las 5»). */
export function habilidadesRecomendadas(catalogo: readonly Superpoder[]): string[] {
  return catalogo.map((p) => p.id);
}

/** Rango compatible `^M.0` de una versión publicada (la regla del core). */
export function rangoCompatible(version: string): string {
  const mayor = version.split(".")[0] || "1";
  return `^${mayor}.0`;
}

/** Minúsculas, sin tildes ni signos, espacios simples (como `textos.normalizar` del core). */
export function normalizarFrase(texto: string): string {
  return texto
    .normalize("NFKD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

/** Frases distintas de un superpoder: las de la habilidad más las propias (una copia no suma). */
export function frasesDistintas(poder: Pick<Superpoder, "phrases">, propias: readonly string[]): number {
  return new Set([...poder.phrases, ...propias].map(normalizarFrase).filter(Boolean)).size;
}

/** Agrega una frase propia sin repetir (normalizada) ni vacías. */
export function conFrase(frases: readonly string[], nueva: string): string[] {
  const limpia = nueva.trim();
  if (!limpia || frases.some((f) => normalizarFrase(f) === normalizarFrase(limpia))) return [...frases];
  return [...frases, limpia];
}

/** El borrador con los superpoderes de la estación; el resto del contenido queda como estaba. */
export function contenidoConHabilidades(
  base: Record<string, unknown>,
  estado: EstadoDeHabilidades,
  catalogo: readonly Superpoder[],
): Record<string, unknown> {
  const anteriores = new Map(refs(base).map((r) => [r.id, r]));
  const orden = [...catalogo.map((p) => p.id), ...[...anteriores.keys()].filter((id) => !catalogo.some((p) => p.id === id))];
  const procedures: Ref[] = [];
  for (const id of orden) {
    if (!estado.activos.includes(id)) continue;
    const anterior = anteriores.get(id);
    const poder = catalogo.find((p) => p.id === id);
    const version = anterior?.version ?? (poder ? rangoCompatible(poder.version) : null);
    if (!version) continue;
    const frases = (estado.frases[id] ?? []).map((f) => f.trim()).filter(Boolean);
    const descripcion = anterior?.overrides?.description;
    const overrides = { ...(frases.length > 0 ? { examples: frases } : {}), ...(descripcion ? { description: descripcion } : {}) };
    procedures.push({ id, version, ...(Object.keys(overrides).length > 0 ? { overrides } : {}) });
  }
  return { ...base, procedures };
}

/** Lo que impide guardar la estación, o `null`. Mismas reglas que `problemas_de_superpoderes` del core. */
export function errorDeHabilidades(estado: EstadoDeHabilidades, catalogo: readonly Superpoder[], minFrases: number): string | null {
  const activos = catalogo.filter((p) => estado.activos.includes(p.id));
  if (activos.length === 0) return i18nT("Check at least one superpower for this agent.");
  for (const poder of activos) {
    const total = frasesDistintas(poder, estado.frases[poder.id] ?? []);
    if (total < minFrases) {
      return i18nT("“{title}” needs at least {minFrases} different customer phrases: add {minFrases2} more in Advanced options.", { title: poder.title, minFrases, minFrases2: minFrases - total });
    }
  }
  return null;
}

export type DominioDeSuperpoderes = { key: string; label: string; items: Superpoder[] };

/** Superpoderes agrupados por dominio («Al vender», «Al agendar»…); uno sin dominio va en «Otros», al final. */
export function agruparPorDominio(superpoderes: readonly Superpoder[]): DominioDeSuperpoderes[] {
  const grupos = new Map<string, DominioDeSuperpoderes>();
  for (const poder of superpoderes) {
    const key = poder.group || "otros";
    const label = key === "otros" ? i18nT("Others") : poder.group_label || i18nT("Others");
    if (!grupos.has(key)) grupos.set(key, { key, label, items: [] });
    grupos.get(key)!.items.push(poder);
  }
  const lista = [...grupos.values()];
  return [...lista.filter((g) => g.key !== "otros"), ...lista.filter((g) => g.key === "otros")];
}

/** «Recomendado: las 5» / «Recomendado: la única». */
export function textoDeRecomendadoDelGrupo(cuantas: number): string {
  return cuantas === 1 ? i18nT("Recommended: the only one") : i18nT("Recommended: all {cuantas}", { cuantas });
}

/** «4 de 5 encendidas», para «Revisar y publicar». */
export function resumenDeHabilidades(estado: EstadoDeHabilidades, catalogo: readonly Superpoder[]): string {
  const encendidas = catalogo.filter((p) => estado.activos.includes(p.id)).length;
  return catalogo.length === 1 ? i18nT("{encendidas} of {length} on", { encendidas, length: catalogo.length }) : i18nT("{encendidas} of {length} on||encendidas", { encendidas, length: catalogo.length });
}

// ------------------------------------------------------------------ «Al cobrar» (SPEC-48, solo Ventas)

/** La cuenta de transferencia que se edita en la ruta: entidad y número (lo demás, en el panel web). */
export type CuentaDeLaRuta = { entidad: string; numero: string };

export function cuentaDeLaRuta(tipos: TipoDePago[] | null): CuentaDeLaRuta {
  const primera = (tipos ?? []).find((t) => t.kind === "transferencia");
  const c = (primera?.config ?? {}) as Record<string, unknown>;
  return { entidad: typeof c.entity === "string" ? c.entity : "", numero: typeof c.accountNumber === "string" ? c.accountNumber : "" };
}

/** Qué impide guardar «Al cobrar», o `null`. Una cuenta a medias se marca; sin cuenta se guarda igual. */
export function errorDeLaCuenta(cuenta: CuentaDeLaRuta): string | null {
  const entidad = cuenta.entidad.trim();
  const numero = cuenta.numero.trim();
  if (Boolean(entidad) !== Boolean(numero)) return i18nT("The account needs the bank and the number.");
  return null;
}

/** Si la cuenta en pantalla es la misma que ya está guardada. */
export function mismaCuenta(tipos: TipoDePago[] | null, cuenta: CuentaDeLaRuta): boolean {
  const guardada = cuentaDeLaRuta(tipos);
  return guardada.entidad.trim() === cuenta.entidad.trim() && guardada.numero.trim() === cuenta.numero.trim();
}

/**
 * Lo que hay que escribir para que la cuenta de la ruta quede como tipo de pago de transferencia: editar el primero
 * (conserva titular, comprobante y OCR) o crear uno nuevo. Sin entidad no se hace nada: la ruta no borra tipos.
 */
export type CambioDeCuenta =
  | { accion: "crear"; cuerpo: { kind: "transferencia"; nombre: string; config: Record<string, unknown> } }
  | { accion: "editar"; id: string; config: Record<string, unknown> };

export function cambioDeCuenta(tipos: TipoDePago[] | null, cuenta: CuentaDeLaRuta): CambioDeCuenta | null {
  const entity = cuenta.entidad.trim();
  const accountNumber = cuenta.numero.trim();
  if (!entity || !accountNumber || mismaCuenta(tipos, cuenta)) return null;
  const primera = (tipos ?? []).find((t) => t.kind === "transferencia");
  if (primera) return { accion: "editar", id: primera.id, config: { ...primera.config, entity, accountNumber } };
  return {
    accion: "crear",
    cuerpo: { kind: "transferencia", nombre: entity, config: { entity, accountNumber, proof_required: true, ocr_enabled: true } },
  };
}

// ------------------------------------------------------------------ sugerencias de entidad y QR de la transferencia

/** Respaldo si el catálogo del servidor no carga: las entidades más usadas. El texto libre siempre vale. */
export const ENTIDADES_DE_RESPALDO: string[] = [
  "Bancolombia", "Nequi", "Daviplata", "Davivienda", "Banco de Bogotá", "BBVA", "Banco de Occidente", "Banco Popular", "AV Villas", "Scotiabank Colpatria", "Nu", "Lulo Bank",
];

/** Bancos y billeteras del catálogo (sin repetidos); sin catálogo, el respaldo. */
export function entidadesSugeridas(catalogo: { bancos?: string[]; billeteras?: string[] } | null): string[] {
  const lista = [...(catalogo?.billeteras ?? []), ...(catalogo?.bancos ?? [])];
  return lista.length > 0 ? [...new Set(lista)] : ENTIDADES_DE_RESPALDO;
}

const sinTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Las sugerencias que contienen lo escrito (sin tildes ni mayúsculas); vacío = las primeras. Una coincidencia exacta ya no sugiere. */
export function filtrarEntidades(opciones: string[], texto: string, max = 8): string[] {
  const t = sinTildes(texto.trim());
  if (!t) return opciones.slice(0, max);
  if (opciones.some((o) => sinTildes(o) === t)) return [];
  return opciones.filter((o) => sinTildes(o).includes(t)).slice(0, max);
}

export const QR_TIPOS_PERMITIDOS = ["image/png", "image/jpeg", "image/webp"];
export const QR_MAX_BYTES = 2 * 1024 * 1024;

/** Qué impide subir esta imagen como QR, o `null` (mismo criterio que el servidor: PNG/JPEG/WEBP de hasta 2 MB). */
export function errorDelArchivoQr(archivo: { type: string; bytes: number }): string | null {
  if (!QR_TIPOS_PERMITIDOS.includes(archivo.type.toLowerCase())) return i18nT("The QR code must be a PNG, JPG, or WEBP image.");
  if (archivo.bytes <= 0) return i18nT("The image is empty.");
  if (archivo.bytes > QR_MAX_BYTES) return i18nT("The QR code is over 2 MB. Choose a smaller image.");
  return null;
}

/** El mensaje del servidor al rechazar el QR (`code`: formato, muy_grande, vacio), en palabras de la app. */
export function mensajeDeErrorDeQr(code: string | undefined, porDefecto: string): string {
  if (code === "formato") return i18nT("The QR code must be a PNG, JPG, or WEBP image.");
  if (code === "muy_grande") return i18nT("The QR code is over 2 MB. Choose a smaller image.");
  if (code === "vacio") return i18nT("The image is empty.");
  return porDefecto;
}

/** Solo el dueño del negocio y master suben o quitan el QR. */
export function puedeGestionarQr(sesion: { role?: string | null; tenantRole?: string | null } | null | undefined): boolean {
  return sesion?.role === "master" || sesion?.tenantRole === "owner";
}

/** La primera transferencia del negocio (la que edita «Al cobrar»). */
export function transferenciaDeLaRuta(tipos: TipoDePago[] | null): TipoDePago | null {
  return (tipos ?? []).find((t) => t.kind === "transferencia") ?? null;
}

/** Los pagos en línea que el agente puede elegir: los encendidos del negocio. */
export function pagosEnLinea(tipos: TipoDePago[] | null): TipoDePago[] {
  return (tipos ?? []).filter((t) => t.kind === "pago_en_linea" && t.enabled);
}

/** La selección del agente con otro pago en línea: un agente cobra con una sola cuenta. */
export function seleccionConLinea(ids: string[], tipos: TipoDePago[], elegido: string): string[] {
  const sinLinea = ids.filter((id) => tipos.find((t) => t.id === id)?.kind !== "pago_en_linea");
  return [...sinLinea, elegido];
}

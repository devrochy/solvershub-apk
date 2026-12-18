import type { DestinoDePublicacion } from "./api";

/**
 * El asistente personal en el asistente de creación (HU-PERS-09, ADR-0227 §8 y ADR-0228 §9). Un personal tiene la
 * agenda y los pagos de una persona: nunca atiende a desconocidos, así que solo se publica en una conexión
 * restringida. El build lo rechaza (`personal_en_conexion_publica`); aquí se evita llegar a ese error. Las mismas
 * reglas que el panel, con el mismo tipo de agente.
 */

export const TIPO_PERSONAL = "personal";

export function esAsistentePersonal(key: string | null | undefined): boolean {
  return key === TIPO_PERSONAL;
}

export type DestinoDePersonal = Pick<
  DestinoDePublicacion,
  "connection_id" | "label" | "channel" | "installed" | "covers_skills" | "acceso"
>;

/** ¿Se puede publicar el agente en esta conexión? Un personal, solo en una restringida. */
export function destinoElegible(d: Pick<DestinoDePersonal, "covers_skills" | "acceso">, personal: boolean): boolean {
  return d.covers_skills && (!personal || d.acceso === "restringido");
}

const CANALES_SIN_RESTRINGIR = new Set(["webchat", "web"]);

/**
 * Por qué una conexión no sirve para un personal, o `null` si sirve, si el agente no es personal o si lo que le
 * falta son habilidades (eso ya lo dice la fila).
 */
export function motivoNoElegible(
  d: Pick<DestinoDePersonal, "covers_skills" | "acceso" | "channel">,
  personal: boolean,
): string | null {
  if (!personal || !d.covers_skills || d.acceso === "restringido") return null;
  if (CANALES_SIN_RESTRINGIR.has(d.channel)) {
    return "Es un chat web: le escribe cualquier visitante anónimo y no se puede restringir.";
  }
  return "Es una conexión pública: cualquiera podría escribirle a tu asistente personal. Restríngela en Configuración › Conexiones › Acceso.";
}

/**
 * Las conexiones marcadas al llegar a «Dónde atiende». Un agente de cliente: las que ya lo tienen instalado (o la
 * única) y, si nada viene marcado, la primera que sirve. Un personal nunca llega con una pública marcada.
 */
export function elegidasIniciales(destinos: readonly DestinoDePersonal[], personal: boolean): string[] {
  const sirven = destinos.filter((d) => destinoElegible(d, personal));
  const propias = sirven.filter((d) => d.installed || destinos.length === 1).map((d) => d.connection_id);
  if (propias.length > 0) return propias;
  return sirven[0] ? [sirven[0].connection_id] : [];
}

/** ¿Un personal sin dónde publicar? Debe elegir o crear una conexión restringida. */
export function sinConexionRestringida(
  destinos: readonly Pick<DestinoDePersonal, "covers_skills" | "acceso">[],
  personal: boolean,
): boolean {
  return personal && !destinos.some((d) => destinoElegible(d, true));
}

export const TEXTO_SIN_CONEXION_RESTRINGIDA =
  "Tu asistente personal solo atiende en una conexión restringida, para que nadie más pueda escribirle. " +
  "Restringe una de tus conexiones o conecta una nueva y restríngela.";

export const AVISO_SIN_CANAL =
  "Tu asistente personal aún no atiende por ningún canal. Puedes probarlo aquí; para que te conteste en tu WhatsApp o " +
  "Telegram, publícalo en una conexión restringida.";

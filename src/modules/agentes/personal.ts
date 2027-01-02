import type { DestinoDePublicacion } from "./api";
import { t } from "@/core/i18n";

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
    return t("It's a web chat: any anonymous visitor writes to it and it can't be restricted.");
  }
  return t("It's a public connection: anyone could message your personal assistant. Restrict it in Settings › Connections › Access.");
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
  () => t("Your personal assistant only serves on a restricted connection, so no one else can write to it. Restrict one of your connections, or connect a new one and restrict it.");

export const AVISO_SIN_CANAL =
  () => t("Your personal assistant isn't serving on any channel yet. You can test it here; for it to answer you on your WhatsApp or Telegram, publish it on a restricted connection.");

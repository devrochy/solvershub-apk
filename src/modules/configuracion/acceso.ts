import type { ClienteAdmin } from "@core/api/admin";
import type { components } from "@core/api/schema";
import { localized, t } from "@/core/i18n";

/**
 * Acceso restringido de una conexión (HU-PERS-04, ADR-0228): reglas puras y llamadas a la API, sin UI.
 *
 * Un remitente que no está en la lista no recibe respuesta, así que esta pantalla es la única pista del dueño:
 * modo, lista de contactos, código de vínculo y rechazos recientes.
 */

export type AccesoConexion = components["schemas"]["AccesoConexion"];
export type ContactoAutorizado = components["schemas"]["ContactoAutorizado"];
export type Rechazo = components["schemas"]["Rechazo"];
export type CodigoDeVinculo = components["schemas"]["CodigoDeVinculo"];
export type ModoDeAcceso = AccesoConexion["acceso"];

export type ModoDeAlta =
  /** WhatsApp oficial y Twilio: el dueño escribe el número; Meta o Twilio ya autentican al remitente. */
  | "numero"
  /** Telegram y QR: la persona envía un código (Telegram identifica por id y el QR a veces entrega un LID). */
  | "codigo"
  /** Chat web y demás: no se puede restringir. */
  | "ninguno";

export function modoDeAlta(typeId: string): ModoDeAlta {
  switch (typeId) {
    case "whatsapp_meta":
    case "whatsapp_twilio":
      return "numero";
    case "whatsapp_waweb":
    case "telegram":
      return "codigo";
    default:
      return "ninguno";
  }
}

/**
 * El tipo con el que se decide el acceso de una fila de conexiones. Las filas viejas sin `type_id` que salen por una
 * cuenta de Meta son el WhatsApp oficial (igual que en la ficha del panel).
 */
export function tipoDeAcceso(c: { type_id?: string | null; meta_connection_id?: string | null }): string {
  return c.type_id || (c.meta_connection_id ? "whatsapp_meta" : "");
}

/** ¿La fila lleva «Acceso»? Las que se pueden restringir y el chat web, para explicar por qué no. */
export function tieneAcceso(typeId: string): boolean {
  return modoDeAlta(typeId) !== "ninguno" || typeId === "webchat";
}

export function avisoSinRestringir(typeId: string): string {
  return typeId === "webchat"
    ? t("Web chat can't be restricted: whoever writes is an anonymous visitor and there's no way to verify who they are. To serve only known people, use WhatsApp or Telegram.")
    : t("This type of connection doesn't support restricted access.");
}

/** Cómo se explica el vínculo a la persona, según el canal (Telegram o QR). */
export function instruccionDeCodigo(typeId: string): string {
  return typeId === "telegram"
    ? t("Ask the person to open the bot in Telegram and send it this code (or tap it with /start code).")
    : t("Ask the person to send this code on WhatsApp to the connected number.");
}

/** «Vence en 10 minutos». */
export function vencimientoLegible(segundos: number): string {
  const minutos = Math.max(1, Math.round(segundos / 60));
  return minutos === 1 ? t("Expires in {minutos} minute", { minutos }) : t("Expires in {minutos} minutes", { minutos });
}

const CELULAR_COLOMBIA = /^\+57(\d{3})(\d{3})(\d{4})$/;

/**
 * El identificador que guarda la lista, en palabras del dueño: un teléfono como «+57 300 123 4567», un LID de
 * WhatsApp (sin número) o un id de usuario de Telegram.
 */
export function identificadorLegible(canal: string, externalId: string): string {
  if (canal === "telegram") return `Telegram · id ${externalId}`;
  const sinPrefijo = externalId.replace(/^whatsapp:/, "");
  if (sinPrefijo.endsWith("@lid")) return t("WhatsApp account without a visible number");
  const partes = CELULAR_COLOMBIA.exec(sinPrefijo);
  return partes ? `+57 ${partes[1]} ${partes[2]} ${partes[3]}` : sinPrefijo;
}

const ERRORES: Record<string, string> = localized(() => ({
  contacto_duplicado: t("That number is already authorized on this connection."),
  numero_invalido: t("Enter the full number with the country code, for example +57 300 123 4567."),
  usar_codigo: t("On this connection the person is linked with a code: generate it and send it to them."),
  usar_numero: t("On this connection you authorize by entering the number, not with a code."),
  no_restringida: t("Restrict the connection's access first to generate a code."),
  no_restringible: t("This type of connection doesn't support restricted access."),
  personal_en_conexion_publica:
    t("This connection has a personal assistant: remove it from the connection before making it public."),
}));

/** El mensaje de la API traducido a algo que el dueño pueda actuar; cae al texto de la API. */
export function mensajeErrorAcceso(code: string | undefined, fallback: string): string {
  return (code && ERRORES[code]) || fallback;
}

/** Una conexión restringida sin contactos no atiende a nadie (ADR-0228 §10): se dice en vez de dejarla muda. */
export function nadiePuedeEscribir(acceso: ModoDeAcceso, contactos: readonly ContactoAutorizado[]): boolean {
  return acceso === "restringido" && contactos.length === 0;
}

/**
 * Quién puede cambiar el acceso: el propietario del negocio y el master (la API responde 403 a los demás, ADR-0228 §7).
 * Los demás ven la pantalla sin acciones.
 */
export function puedeAdministrarAcceso(
  sesion: { role?: string | null; tenantRole?: string | null } | null | undefined,
): boolean {
  return sesion?.role === "master" || sesion?.tenantRole === "owner";
}

/** «hace 5 min», «hace 3 h», «ayer»… para la hora de un rechazo. */
export function haceCuanto(iso: string, ahora: Date = new Date()): string {
  const min = Math.floor((ahora.getTime() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return t("just now");
  if (min < 60) return t("{min} min ago", { min });
  const horas = Math.floor(min / 60);
  if (horas < 24) return t("{horas} h ago", { horas });
  const dias = Math.floor(horas / 24);
  if (dias === 1) return t("yesterday");
  return t("{dias} days ago", { dias });
}

// ---------------------------------------------------------------- API

const base = (id: string) => `/admin/connections/${id}/access`;

export function cargarAcceso(api: ClienteAdmin, id: string): Promise<AccesoConexion> {
  return api.get<AccesoConexion>(base(id));
}

/** Solo viaja `acceso`: la API es de cuerpo cerrado. */
export function cambiarAcceso(api: ClienteAdmin, id: string, acceso: ModoDeAcceso): Promise<AccesoConexion> {
  return api.put<AccesoConexion>(base(id), { acceso });
}

export function agregarContacto(api: ClienteAdmin, id: string, numero: string, etiqueta: string): Promise<ContactoAutorizado> {
  const nota = etiqueta.trim();
  return api.post<ContactoAutorizado>(`${base(id)}/contacts`, { numero, ...(nota ? { etiqueta: nota } : {}) });
}

/** Baja lógica: deja de poder escribir en su próximo mensaje. */
export async function quitarContacto(api: ClienteAdmin, id: string, contactId: string): Promise<void> {
  await api.del(`${base(id)}/contacts/${contactId}`);
}

export function generarCodigo(api: ClienteAdmin, id: string): Promise<CodigoDeVinculo> {
  return api.post<CodigoDeVinculo>(`${base(id)}/link-code`);
}

/** Los rechazos son una pista: si no cargan, la pantalla sigue sirviendo con la lista vacía. */
export async function cargarRechazos(api: ClienteAdmin, id: string, limite: number): Promise<Rechazo[]> {
  try {
    const r = await api.get<components["schemas"]["RechazosRecientes"]>(`${base(id)}/rejections`, { limit: limite });
    return r.items;
  } catch {
    return [];
  }
}

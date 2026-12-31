import type { IconName, Tono } from "@shared/ui";
import { localeTag, localized, t } from "@/core/i18n";
import { deLaApi } from "@/core/i18n/de-la-api";

/** Etiquetas y tonos compartidos por la bandeja y el chat (mismos nombres que el panel). */

export interface EstadoVisual {
  label: string;
  tone: Tono;
  icon: IconName;
}

export const CONVERSACION_ESTADO: Record<string, EstadoVisual> = localized(() => ({
  open: { label: t("Open"), tone: "info", icon: "forum" },
  escalated: { label: t("Escalated"), tone: "warning", icon: "priority-high" },
  closed: { label: t("Closed||cerrada"), tone: "neutral", icon: "check-circle-outline" },
}));

export function estadoDeConversacion(status: string | null | undefined): EstadoVisual {
  return (
    (status ? CONVERSACION_ESTADO[status] : undefined) ?? {
      label: status || t("No status"),
      tone: "neutral",
      icon: "label",
    }
  );
}

export const ESTADO_AGENTE: Record<"activo" | "pausado", EstadoVisual> = localized(() => ({
  activo: { label: t("Agent active"), tone: "success", icon: "smart-toy" },
  pausado: { label: t("Agent paused"), tone: "warning", icon: "pause-circle-outline" },
}));

export const ESCALACION_ESTADO: Record<string, EstadoVisual> = localized(() => ({
  pendiente: { label: t("Pending"), tone: "warning", icon: "schedule" },
  asignada: { label: t("Assigned"), tone: "info", icon: "person" },
  resuelta: { label: t("Resolved"), tone: "success", icon: "check-circle-outline" },
}));

export function estadoDeEscalacion(status: string | null | undefined): EstadoVisual {
  return (
    (status ? ESCALACION_ESTADO[status] : undefined) ?? {
      label: status || t("No status"),
      tone: "neutral",
      icon: "label",
    }
  );
}

export const MOTIVO: Record<string, string> = localized(() => ({
  solicitud_cliente: t("Customer request"),
  queja: t("Complaint"),
  fuera_de_alcance: t("Out of scope"),
  intentos_fallidos: t("Failed attempts"),
  monto_alto: t("High amount"),
  palabra_clave: t("Asked to talk to a person"),
  accion_habilidad: t("A skill's action"),
  regla_negocio: t("Business rule"),
  verificacion: t("Unverified reply"),
  frase_prohibida: t("Phrase banned by the personality"),
  falla_ia: t("AI assistant failure"),
  rechazo_ia: t("The assistant couldn't reply"),
  envio_fallido: t("Couldn't send the message"),
  sin_resolver: t("Several unresolved turns"),
  limite_iteraciones: t("The assistant didn't reach an answer"),
  creditos_agotados: t("Plan credit ran out"),
  otro: t("Other"),
}));

// `creditos_agotados` pide una decisión del dueño (revisar el plan), no es una falla técnica.
const MOTIVO_DE_RIESGO = new Set(["queja", "monto_alto", "creditos_agotados"]);
const MOTIVO_TECNICO = new Set([
  "falla_ia",
  "rechazo_ia",
  "envio_fallido",
  "limite_iteraciones",
]);
const MOTIVO_INFORMATIVO = new Set(["solicitud_cliente", "palabra_clave"]);

/** Tono del motivo: riesgo en advertencia, fallas técnicas en peligro, resto neutral/acento. */
export function tonoDelMotivo(codigo: string): Tono {
  if (MOTIVO_DE_RIESGO.has(codigo)) return "warning";
  if (MOTIVO_TECNICO.has(codigo)) return "danger";
  if (MOTIVO_INFORMATIVO.has(codigo)) return "info";
  if (codigo === "accion_habilidad") return "accent";
  return "neutral";
}

export function etiquetaDelMotivo(
  esc: { reason_code?: string | null; reason_label?: string | null; reason?: string | null },
): string {
  return (esc.reason_label && deLaApi(esc.reason_label)) || (esc.reason_code ? MOTIVO[esc.reason_code] : undefined) || esc.reason || t("Other");
}

export const CANAL: Record<string, string> = localized(() => ({
  whatsapp: "WhatsApp",
  whatsapp_cloud: "WhatsApp Cloud",
  whatsapp_waweb: "WhatsApp Web (QR)",
  instagram: "Instagram",
  messenger: "Messenger",
  facebook: "Facebook",
  email: t("Email"),
  sms: "SMS",
  webchat: t("Web chat"),
  web: "Web",
}));

export function canalLabel(id: string | null | undefined): string {
  return (id && CANAL[id]) || id || t("Channel");
}

type ChatConConexion = {
  channel: string;
  connection_type?: string | null;
  connection_label?: string | null;
};

export function tipoDelChat(chat: ChatConConexion): string {
  return chat.connection_type && CANAL[chat.connection_type] ? chat.connection_type : chat.channel;
}

export function conexionDelChat(chat: ChatConConexion): string {
  const canal = canalLabel(tipoDelChat(chat));
  return chat.connection_label ? `${canal} · ${chat.connection_label}` : canal;
}

export function nombreDelChat(chat: { customer_name: string | null; external_id: string | null }): string {
  return chat.customer_name || chat.external_id || t("Customer");
}

export const PREFIJO_REMITENTE: Record<string, string> = localized(() => ({
  agent: `${t("Agent:")} `,
  human: `${t("Team:")} `,
}));

export function actividadDe(chat: { last_message_at?: string | null; started_at: string }): string {
  return chat.last_message_at ?? chat.started_at;
}

/** Orden de la bandeja como en las apps de chat: lo último que llegó, primero. */
export function ordenarPorLlegada<T extends { id: string; last_message_at?: string | null; started_at: string }>(
  chats: T[],
): T[] {
  const momento = (chat: T) => {
    const ms = Date.parse(actividadDe(chat));
    return Number.isFinite(ms) ? ms : 0;
  };
  return [...chats].sort((a, b) => momento(b) - momento(a) || b.id.localeCompare(a.id));
}

/** Número de la píldora de pendientes: tope `99+` como en las apps de chat. */
export function contadorPendientes(n: number): string {
  return n > 99 ? "99+" : String(Math.max(0, n));
}

/** Texto accesible de los mensajes que esperan respuesta. */
export function textoPendientes(n: number): string {
  if (n > 99) return t("More than 99 unanswered messages");
  if (n === 1) return t("1 unanswered message");
  return t("{n} unanswered messages", { n });
}

const NUMERO = localized(() => new Intl.NumberFormat(localeTag()));
const USD = localized(() => new Intl.NumberFormat(localeTag(), {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 4,
}));
const HORA = localized(() => new Intl.DateTimeFormat(localeTag(), { hour: "2-digit", minute: "2-digit" }));
const FECHA = localized(() => new Intl.DateTimeFormat(localeTag(), { day: "2-digit", month: "2-digit", year: "2-digit" }));
const FECHA_HORA = localized(() => new Intl.DateTimeFormat(localeTag(), {
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
}));
const DIA_LARGO = localized(() => new Intl.DateTimeFormat(localeTag(), {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
}));

function fechaValida(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const fecha = value instanceof Date ? value : new Date(value);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

export function formatearHoraChat(
  value: string | Date | null | undefined,
  ahora: Date = new Date(),
): string {
  const fecha = fechaValida(value);
  if (!fecha) return "";
  const deHoy = fecha.toDateString() === ahora.toDateString();
  return deHoy ? HORA.format(fecha) : FECHA.format(fecha);
}

export function formatearFechaHora(value: string | Date | null | undefined): string {
  const fecha = fechaValida(value);
  return fecha ? FECHA_HORA.format(fecha) : "—";
}

export function formatearDia(value: string | Date | null | undefined, ahora: Date = new Date()): string {
  const fecha = fechaValida(value);
  if (!fecha) return "";
  if (fecha.toDateString() === ahora.toDateString()) return t("Today");
  const ayer = new Date(ahora);
  ayer.setDate(ayer.getDate() - 1);
  if (fecha.toDateString() === ayer.toDateString()) return t("Yesterday");
  return DIA_LARGO.format(fecha);
}

export function formatearNumero(value: number): string {
  return NUMERO.format(value);
}

export function formatearUsd(value: number): string {
  return USD.format(value);
}

export function formatearCostoYTokens(costUsd: number, tokens: number): string {
  return `${formatearUsd(costUsd)} · ${formatearNumero(tokens)} tokens`;
}

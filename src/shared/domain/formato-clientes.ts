/**
 * Textos de cliente compartidos por Clientes (CRM) y Cobranza: montos, fechas,
 * teléfono, ubicación y etiquetas. Los valores crudos del backend se muestran
 * con la misma semántica que el panel.
 */

import { apiRoot } from "@core/config";
import { localeTag, localized, t } from "@/core/i18n";

const NUMERO = localized(() => new Intl.NumberFormat(localeTag(), { maximumFractionDigits: 0 }));

/** Monto en pesos sin decimales: `$ 1.234`. */
export function formatearCop(valor: number | string | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  const numero = Number(valor);
  return Number.isFinite(numero) ? `$ ${NUMERO.format(numero)}` : "—";
}

export function formatearNumero(valor: number | string | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  const numero = Number(valor);
  return Number.isFinite(numero) ? NUMERO.format(numero) : "—";
}

export function formatearFecha(valor: string | Date | null | undefined): string {
  if (!valor) return "—";
  const fecha = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "—";
  return new Intl.DateTimeFormat(localeTag(), { dateStyle: "short" }).format(fecha);
}

export function formatearFechaHora(valor: string | Date | null | undefined): string {
  if (!valor) return "—";
  const fecha = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "—";
  return new Intl.DateTimeFormat(localeTag(), { dateStyle: "short", timeStyle: "short" }).format(fecha);
}

/** URL usable en <Image>: respeta http(s) o completa el host del backend. */
export function urlAvatarCliente(valor: string | null | undefined): string | null {
  if (!valor) return null;
  if (/^https?:\/\//i.test(valor)) return valor;
  return `${apiRoot()}${valor.startsWith("/") ? valor : `/${valor}`}`;
}

type Telefono = {
  phone?: string | null;
  phone_e164?: string | null;
  phone_indicativo?: string | null;
  phone_local?: string | null;
};

export function telefonoVisible(perfil: Telefono | null | undefined): string {
  if (!perfil) return "—";
  if (perfil.phone_indicativo && perfil.phone_local) {
    return `${perfil.phone_indicativo} ${perfil.phone_local}`;
  }
  return perfil.phone_e164 || perfil.phone || "—";
}

type Ubicacion = {
  address?: string | null;
  municipio?: string | null;
  departamento?: string | null;
  pais?: string | null;
};

export function ubicacionVisible(perfil: Ubicacion | null | undefined): string {
  if (!perfil) return "—";
  const municipio = [perfil.municipio, perfil.departamento].filter(Boolean).join(", ");
  return municipio || perfil.address || perfil.pais || "—";
}

export const CANAL_LABEL: Record<string, string> = localized(() => ({
  whatsapp: "WhatsApp",
  whatsapp_cloud: "WhatsApp Cloud",
  whatsapp_waweb: "WhatsApp Web (QR)",
  instagram: "Instagram",
  messenger: "Messenger",
  facebook: "Facebook",
  telegram: "Telegram",
  email: t("Email"),
  sms: "SMS",
  webchat: t("Web chat"),
  web: "Web",
}));

export function etiquetaCanal(canal: string | null | undefined): string {
  return (canal && CANAL_LABEL[canal]) || canal || t("Channel");
}

export const CLASIFICACION_LABEL: Record<string, string> = localized(() => ({
  nuevo: t("New"),
  prospecto: t("Prospect"),
  cliente: t("Customer"),
  vip: "VIP",
  inactivo: t("Inactive||inactivo"),
  bloqueado: t("Blocked"),
}));

export function etiquetaClasificacion(
  valor: string | null | undefined,
  label?: string | null,
): string {
  return label || (valor ? CLASIFICACION_LABEL[valor] ?? valor : t("Unclassified"));
}

export const RIESGO_LABEL: Record<string, string> = localized(() => ({
  blanco: t("No risk"),
  azul: t("Following up"),
  rojo: t("High risk"),
}));

export function etiquetaRiesgo(valor: string | null | undefined): string {
  return (valor && RIESGO_LABEL[valor]) || valor || t("No risk");
}

export function tonoDeRiesgo(valor: string | null | undefined): "neutral" | "info" | "danger" {
  if (valor === "rojo") return "danger";
  if (valor === "azul") return "info";
  return "neutral";
}

export const ESTADO_CUOTA: Record<string, string> = localized(() => ({
  pendiente: t("Pending"),
  pagada: t("Paid"),
  atrasada: t("Late"),
  parcial: t("Partial"),
}));

export function etiquetaEstadoCuota(valor: string | null | undefined): string {
  return (valor && ESTADO_CUOTA[valor]) || valor || "—";
}

export const TIPO_DOCUMENTO_LABEL: Record<string, string> = localized(() => ({
  cc: t("Citizenship ID"),
  ce: t("Foreigner ID"),
  nit: "NIT",
  pasaporte: t("Passport"),
  otro: t("Other"),
  ci: t("ID card"),
}));

export function etiquetaTipoDocumento(valor: string | null | undefined): string {
  return (valor && TIPO_DOCUMENTO_LABEL[valor.trim().toLowerCase()]) || valor || "—";
}

/** Enlace de WhatsApp con un saludo por defecto; null si el teléfono no tiene dígitos suficientes. */
export function enlaceWhatsApp(
  telefono: string | null | undefined,
  nombre?: string | null,
): string | null {
  const digitos = String(telefono ?? "").replace(/\D+/g, "");
  if (digitos.length < 7) return null;
  const saludo = nombre?.trim() ? t("Hi {nombre}", { nombre: nombre.trim() }) : t("Hi");
  return `https://wa.me/${digitos}?text=${encodeURIComponent(saludo)}`;
}

/** Enlace `tel:` para llamar; null si no hay un número usable. */
export function enlaceTelefono(telefono: string | null | undefined): string | null {
  const limpio = String(telefono ?? "").replace(/[^\d+]/g, "");
  return limpio.replace(/\D/g, "").length >= 7 ? `tel:${limpio}` : null;
}

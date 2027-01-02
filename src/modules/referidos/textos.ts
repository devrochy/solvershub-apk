import type { IconName, TonoEstado } from "@shared/ui";
import { formatearFecha, formatearNumero } from "@shared/domain/formato-clientes";
import type { EstadoReferido, ReferidosReferido } from "./api";
import { localized, t } from "@/core/i18n";

export const ESTADOS: Record<EstadoReferido, { etiqueta: string; tono: TonoEstado; icono: IconName }> = localized(() => ({
  atribuido: { etiqueta: t("Signed up"), tono: "info", icono: "inbox" },
  en_espera: { etiqueta: t("On hold"), tono: "warning", icono: "hourglass-empty" },
  otorgado: { etiqueta: t("Granted"), tono: "success", icono: "check-circle" },
  anulado: { etiqueta: t("Voided"), tono: "danger", icono: "cancel" },
  rechazado: { etiqueta: t("Not applicable"), tono: "danger", icono: "cancel" },
}));

/** Un estado que el backend agregue después no rompe la lista: se muestra neutro. */
export function infoDeEstado(estado: string): { etiqueta: string; tono: TonoEstado; icono: IconName } {
  return (ESTADOS as Record<string, (typeof ESTADOS)[EstadoReferido]>)[estado] ?? { etiqueta: t("In progress"), tono: "info", icono: "info-outline" };
}

export function creditos(valor: number): string {
  return valor === 1 ? t("{formatearNumero} credit", { formatearNumero: formatearNumero(valor) }) : t("{formatearNumero} credits", { formatearNumero: formatearNumero(valor) });
}

/** Mensaje del menú de compartir: el enlace va dentro del texto para que WhatsApp lo muestre como vínculo. */
export function mensajeParaCompartir(enlace: string): string {
  return t("I recommend SolversHub, the WhatsApp AI assistant for your business. If you sign up with my link, your business gets gift credits: {enlace}", { enlace });
}

/** Lo que dice la fila de un referido bajo su nombre; nunca revela más que el backend entrega. */
export function detalleDeReferido(r: ReferidosReferido): string {
  const plan = r.plan_nombre ? t("{plan_nombre} plan", { plan_nombre: r.plan_nombre }) : t("Hasn't paid for a plan yet");
  switch (r.estado) {
    case "en_espera":
      return t("{plan} · released around {formatearFecha}", { plan, formatearFecha: formatearFecha(r.libera_en) });
    case "otorgado":
      return t("{plan} · granted {formatearFecha}", { plan, formatearFecha: formatearFecha(r.otorgado_en) });
    default:
      return `${plan} · ${formatearFecha(r.created_at)}`;
  }
}

/** Recompensa de la fila: solo existe desde que el referido califica. */
export function recompensaEnPalabras(r: ReferidosReferido): string | null {
  if (r.recompensa == null || r.recompensa <= 0) return null;
  if (r.estado === "anulado" || r.estado === "rechazado") return null;
  return r.estado === "otorgado" ? t("You earned {creditos} as a gift", { creditos: creditos(r.recompensa) }) : t("{creditos} in gifts on the way", { creditos: creditos(r.recompensa) });
}

export function mensajeDeError(codigo: number | null): string {
  if (codigo === 403) return t("Only the business owner can see referrals.");
  return t("We couldn't load your referrals. Check your connection.");
}

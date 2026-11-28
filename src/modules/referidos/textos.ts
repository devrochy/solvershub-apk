import type { IconName, TonoEstado } from "@shared/ui";
import { formatearFecha, formatearNumero } from "@shared/domain/formato-clientes";
import type { EstadoReferido, ReferidosReferido } from "./api";

export const ESTADOS: Record<EstadoReferido, { etiqueta: string; tono: TonoEstado; icono: IconName }> = {
  atribuido: { etiqueta: "Registrado", tono: "info", icono: "inbox" },
  en_espera: { etiqueta: "En espera", tono: "warning", icono: "hourglass-empty" },
  otorgado: { etiqueta: "Otorgado", tono: "success", icono: "check-circle" },
  anulado: { etiqueta: "Anulado", tono: "danger", icono: "cancel" },
  rechazado: { etiqueta: "No aplica", tono: "danger", icono: "cancel" },
};

/** Un estado que el backend agregue después no rompe la lista: se muestra neutro. */
export function infoDeEstado(estado: string): { etiqueta: string; tono: TonoEstado; icono: IconName } {
  return (ESTADOS as Record<string, (typeof ESTADOS)[EstadoReferido]>)[estado] ?? { etiqueta: "En proceso", tono: "info", icono: "info-outline" };
}

export function creditos(valor: number): string {
  return `${formatearNumero(valor)} ${valor === 1 ? "crédito" : "créditos"}`;
}

/** Mensaje del menú de compartir: el enlace va dentro del texto para que WhatsApp lo muestre como vínculo. */
export function mensajeParaCompartir(enlace: string): string {
  return `Te recomiendo SolversHub, el asistente de IA por WhatsApp para tu negocio. Si te registras con mi enlace, tu negocio recibe créditos de regalo: ${enlace}`;
}

/** Lo que dice la fila de un referido bajo su nombre; nunca revela más que el backend entrega. */
export function detalleDeReferido(r: ReferidosReferido): string {
  const plan = r.plan_nombre ? `Plan ${r.plan_nombre}` : "Aún no paga un plan";
  switch (r.estado) {
    case "en_espera":
      return `${plan} · se libera hacia el ${formatearFecha(r.libera_en)}`;
    case "otorgado":
      return `${plan} · otorgado el ${formatearFecha(r.otorgado_en)}`;
    default:
      return `${plan} · ${formatearFecha(r.created_at)}`;
  }
}

/** Recompensa de la fila: solo existe desde que el referido califica. */
export function recompensaEnPalabras(r: ReferidosReferido): string | null {
  if (r.recompensa == null || r.recompensa <= 0) return null;
  if (r.estado === "anulado" || r.estado === "rechazado") return null;
  return r.estado === "otorgado" ? `Ganaste ${creditos(r.recompensa)} de regalo` : `${creditos(r.recompensa)} de regalo en camino`;
}

export function mensajeDeError(codigo: number | null): string {
  if (codigo === 403) return "Solo el propietario del negocio puede ver los referidos.";
  return "No pudimos cargar tus referidos. Revisa tu conexión.";
}

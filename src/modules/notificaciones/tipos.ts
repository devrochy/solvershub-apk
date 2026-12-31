import type { IconName, TonoEstado } from "@shared/ui";
import type { components } from "@core/api/schema";
import { localeTag, localized, localizedList, t } from "@/core/i18n";

export type NotificacionItem = components["schemas"]["NotificationItem"];
export type NotificacionPagina = components["schemas"]["NotificationPage"];
export type NotificacionDestino = components["schemas"]["NotificationTarget"];
export type NotificacionPreferencias = components["schemas"]["NotificationPreferences"];

/**
 * Clasificación visual (ADR-0167): el icono es de la CATEGORÍA y el color de la SEVERIDAD
 * (tonos del kit con AA por tema); lo urgente lleva además etiqueta de texto.
 */
export const CATEGORIAS = ["conversaciones", "ventas", "cobros", "agenda", "sistema"] as const;
export type Categoria = (typeof CATEGORIAS)[number];
export const SEVERIDADES = ["info", "success", "warning", "critical"] as const;
export type Severidad = (typeof SEVERIDADES)[number];

export const CATEGORIA: Record<Categoria, { label: string; icon: IconName }> = localized(() => ({
  conversaciones: { label: t("Conversations"), icon: "chat-bubble-outline" },
  ventas: { label: t("Sales"), icon: "shopping-bag" },
  cobros: { label: t("Collections||cobros"), icon: "payments" },
  agenda: { label: t("Scheduling"), icon: "event" },
  sistema: { label: t("System"), icon: "dns" },
}));

export const SEVERIDAD: Record<Severidad, { label: string; icon: IconName; tono: TonoEstado }> = localized(() => ({
  info: { label: t("Information"), icon: "info-outline", tono: "info" },
  success: { label: t("Success"), icon: "check-circle-outline", tono: "success" },
  warning: { label: t("Attention"), icon: "warning-amber", tono: "warning" },
  critical: { label: t("Urgent"), icon: "error-outline", tono: "danger" },
}));

export function categoriaDe(valor: string): Categoria {
  return (CATEGORIAS as readonly string[]).includes(valor) ? (valor as Categoria) : "sistema";
}

/** La clave de la plantilla del agente apunta al pack que cubre su módulo (ADR-0139). */
const PACK_DEL_AGENTE: Readonly<Record<string, string>> = {
  ventas: "pack_commerce",
  agenda: "pack_calendar",
  cobranza: "pack_cobranza",
  suscripciones: "pack_subscriptions",
};

/** Packs que cubren cada categoría. Sin packs = la categoría no depende de un módulo. */
const PACKS_DE_CATEGORIA: Record<Categoria, readonly string[]> = {
  conversaciones: [],
  ventas: ["pack_commerce"],
  cobros: ["pack_cobranza", "pack_subscriptions"],
  agenda: ["pack_calendar"],
  sistema: [],
};

type AgenteDeModulo = { key: string; kind: string; published: boolean; virtual: boolean };

/**
 * Categorías que el negocio puede producir: las de módulo solo con un especialista publicado
 * (mismo criterio que el panel). Si no hay datos de agentes (sin permiso o fallo) se muestran
 * todas; si hay datos, Conversaciones y Sistema van siempre. Los pagos en línea también cuentan
 * como Cobros: son una habilidad instalada en un agente.
 */
export function categoriasDisponibles(
  agentes: { items: AgenteDeModulo[] } | null,
  packs: Record<string, boolean> | null = null,
): readonly Categoria[] {
  if (agentes === null) return CATEGORIAS;
  const conAgente = new Set<string>();
  for (const agente of agentes.items) {
    if (agente.kind === "core" || !agente.published || agente.virtual || agente.key === "general") continue;
    const pack = PACK_DEL_AGENTE[agente.key];
    if (pack && (packs === null || packs[pack] !== false)) conAgente.add(pack);
  }
  return CATEGORIAS.filter((categoria) => {
    const requeridos = PACKS_DE_CATEGORIA[categoria];
    if (requeridos.length === 0) return true;
    if (requeridos.some((pack) => conAgente.has(pack))) return true;
    return categoria === "cobros" && packs?.pack_payments === true;
  });
}

export function severidadDe(valor: string): Severidad {
  return (SEVERIDADES as readonly string[]).includes(valor) ? (valor as Severidad) : "info";
}

/** «hace 5 min», «hace 3 h», «ayer»… */
export function tiempoRelativo(iso: string, ahora: Date = new Date()): string {
  const min = Math.floor((ahora.getTime() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return t("just now");
  if (min < 60) return t("{min} min ago", { min });
  const horas = Math.floor(min / 60);
  if (horas < 24) return t("{horas} h ago", { horas });
  const dias = Math.floor(horas / 24);
  if (dias === 1) return t("yesterday");
  if (dias < 7) return t("{dias} days ago", { dias });
  return new Date(iso).toLocaleDateString(localeTag(), { day: "numeric", month: "short" });
}

function inicioDelDia(f: Date): number {
  return new Date(f.getFullYear(), f.getMonth(), f.getDate()).getTime();
}

export function etiquetaDeDia(iso: string, ahora: Date = new Date()): string {
  const dias = Math.round((inicioDelDia(ahora) - inicioDelDia(new Date(iso))) / 86_400_000);
  if (dias <= 0) return t("Today");
  if (dias === 1) return t("Yesterday");
  return new Date(iso).toLocaleDateString(localeTag(), { day: "numeric", month: "long" });
}

export interface GrupoDeDia {
  dia: string;
  items: NotificacionItem[];
}

export function agruparPorDia(items: NotificacionItem[], ahora: Date = new Date()): GrupoDeDia[] {
  const grupos: GrupoDeDia[] = [];
  for (const item of items) {
    const dia = etiquetaDeDia(item.created_at, ahora);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.dia === dia) ultimo.items.push(item);
    else grupos.push({ dia, items: [item] });
  }
  return grupos;
}

/** Opciones de silencio del push. `"manana"` = hasta las 8:00 del día siguiente. */
export const OPCIONES_SILENCIO: { label: string; minutos: number | "manana" }[] = localizedList(() => [
  { label: t("1 hour"), minutos: 60 },
  { label: t("8 hours"), minutos: 480 },
  { label: t("Until tomorrow"), minutos: "manana" },
]);

export function minutosHastaManana(ahora: Date = new Date()): number {
  const manana = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1, 8, 0, 0);
  return Math.max(1, Math.round((manana.getTime() - ahora.getTime()) / 60_000));
}

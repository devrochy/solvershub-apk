import { t, pct as signoPct } from "@/core/i18n";
import type { DashboardResponse, KpiResumen, ResumenPorAgente } from "./api";
import type { DefWidget } from "./widgets";

/** La cifra de un widget KPI dentro de `/admin/dashboard/agents`; `undefined` si no vino (sin permiso o sin pack). */
export function kpiDeWidget(def: DefWidget, datos: ResumenPorAgente | null): KpiResumen | undefined {
  if (!def.kpi || !datos) return undefined;
  const { modulo, id } = def.kpi;
  if (!modulo) return datos.general.kpis.find((k) => k.id === id);
  for (const agente of datos.agentes) {
    const encontrado = agente.modulos.find((m) => m.id === modulo)?.kpis.find((k) => k.id === id);
    if (encontrado) return encontrado;
  }
  return undefined;
}

/** Respaldo cuando el Resumen por agente no llega: las cifras de siempre de `/admin/dashboard`. */
export function kpiDeRespaldo(def: DefWidget, d: DashboardResponse | null): KpiResumen | undefined {
  if (!d) return undefined;
  const base = { previo: null, delta_pct: null, unidad: "count", valor: 0 } as const;
  if (def.clave === "kpi.conversaciones") {
    return {
      ...base,
      id: "conversaciones",
      label: t("Conversations"),
      valor: d.kpi.conversations_7d,
      polaridad: "up-good",
      hint: t("Last 7 days"),
      destino: { ruta: "conversaciones", params: {} },
    };
  }
  if (def.clave === "kpi.por_atender") {
    return {
      ...base,
      id: "escalaciones_pendientes",
      label: t("Pending escalations"),
      valor: d.kpi.pending_escalations,
      polaridad: "up-bad",
      destino: { ruta: "escalaciones", params: {} },
    };
  }
  return undefined;
}

export interface AlertaResumen {
  id: string;
  texto: string;
  /** Pantalla a la que lleva, si existe en la app. */
  destino?: { tab: string; pestana?: string };
}

/** Alertas que salen de `/admin/dashboard`: el asistente pausado y el consumo del plan. */
export function alertasDe(d: DashboardResponse | null): AlertaResumen[] {
  if (!d) return [];
  const alertas: AlertaResumen[] = [];
  if (d.bot_paused) {
    alertas.push({ id: "asistente-pausado", texto: t("Your assistant is paused") });
  }
  const metrica = d.billing?.alert_metric ?? d.billing?.warning_metric ?? null;
  if (metrica) {
    const pct = metrica.percent !== null && metrica.percent !== undefined ? `${Math.round(metrica.percent)}${signoPct()}` : null;
    alertas.push({
      id: "consumo",
      texto: pct ? t("Usage at {pct}: {label}", { pct, label: metrica.label }) : t("Plan usage: {label}", { label: metrica.label }),
      destino: { tab: "negocio", pestana: "consumo" },
    });
  }
  if (d.billing && d.billing.has_plan && !d.billing.operational) {
    alertas.push({ id: "plan-inactivo", texto: t("The {plan_name} plan isn't operational", { plan_name: d.billing.plan_name }) });
  }
  return alertas;
}

export interface ConsumoResumen {
  label: string;
  value: string;
  hint?: string;
}

/** Tarjeta del plan: el consumo en alerta si lo hay; si no, el plan y los días que le quedan. */
export function consumoDe(d: DashboardResponse | null): ConsumoResumen | null {
  const b = d?.billing;
  if (!b || !b.has_plan) return null;
  const dias = b.days_left !== null && b.days_left !== undefined ? t("{days_left} days left", { days_left: b.days_left }) : undefined;
  const m = b.alert_metric ?? b.warning_metric ?? null;
  if (m && m.percent !== null && m.percent !== undefined) {
    return { label: t("Plan usage"), value: `${Math.round(m.percent)}${signoPct()}`, hint: [m.label, dias].filter(Boolean).join(" · ") };
  }
  return { label: "Plan", value: b.plan_name, hint: dias };
}

/** «hace 5 min», «hace 3 h», «hace 2 d» para la antigüedad de una escalación. */
export function antiguedad(iso: string, ahora: Date = new Date()): string {
  const minutos = Math.max(0, Math.floor((ahora.getTime() - new Date(iso).getTime()) / 60000));
  if (Number.isNaN(minutos)) return "";
  if (minutos < 1) return t("just now");
  if (minutos < 60) return t("{minutos} min ago", { minutos });
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return t("{horas} h ago", { horas });
  return t("{floor}d ago", { floor: Math.floor(horas / 24) });
}

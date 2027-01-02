import type { PlanAdmin } from "@core/session/types";
import { t } from "@/core/i18n";

/**
 * Recordatorio de plan Free en la app (HU-BILL-15). Lógica pura: el banner del header y la
 * tarjeta del centro de notificaciones comparten el mismo texto, y solo lo ve quien puede
 * contratar el plan (owner/master o colaborador con escritura en `plan`).
 */

export type AvisoDePlan = {
  tono: "warning" | "danger";
  titulo: string;
  texto: string;
  cta: string;
};

export const TEXTO_MEJORAR_PLAN = () => t("Upgrade my plan");

/** ¿El negocio está en Free (o sin suscripción)? */
export function esPlanFree(plan?: PlanAdmin | null): boolean {
  return !!plan && (!plan.has_plan || plan.plan_id === "free");
}

/** Solo quien puede pagar el plan: owner/master o colaborador con escritura en `plan`. */
export function puedeMejorarPlan(
  permisos: Record<string, string | null> | null | undefined,
  esMaster: boolean,
): boolean {
  return !esMaster && permisos?.plan === "write";
}

/** Texto del recordatorio; cambia a peligro cuando la prueba ya venció. */
export function avisoDePlanFree(plan?: PlanAdmin | null): AvisoDePlan | null {
  if (!esPlanFree(plan)) return null;
  const vencido =
    !plan?.has_plan ||
    plan?.status === "expired" ||
    plan?.status === "canceled" ||
    plan?.status === "past_due";
  if (vencido) {
    return {
      tono: "danger",
      titulo: t("Your Free plan ended"),
      texto: t("Your assistant stopped serving new customers. Resume it with a paid plan to keep operating."),
      cta: TEXTO_MEJORAR_PLAN(),
    };
  }
  const dias = plan?.days_left;
  const restante =
    dias === 1
      ? t("You have 1 trial day left.")
      : dias != null && dias > 0
        ? t("You have {dias} trial days left.", { dias })
        : t("Your trial is about to end.");
  return {
    tono: "warning",
    titulo: t("You're on the Free plan"),
    texto: t("{restante} With a paid plan you get more agents, channels and monthly credit.", { restante }),
    cta: TEXTO_MEJORAR_PLAN(),
  };
}

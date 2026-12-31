import { t } from "@/core/i18n";

/**
 * Historial por plan (HU-BILL-25; app en HU-BILL-27): una conversación más vieja que el historial del plan
 * responde 409 `plan_feature_not_included` con `details = {feature: "historial", plan, historial_dias}`.
 * Nada se borró: al mejorar el plan se ve de nuevo. Lógica pura, igual que el aviso del panel.
 */

export type AvisoDeHistorial = { titulo: string; descripcion: string };

/** El aviso en palabras si el error es el 409 de historial; `null` si es otro error. */
export function avisoDeHistorial(
  error: { code?: string | null; details?: Record<string, unknown> | null } | null | undefined,
): AvisoDeHistorial | null {
  if (!error || error.code !== "plan_feature_not_included" || error.details?.feature !== "historial") return null;
  const dias = error.details?.historial_dias;
  if (typeof dias === "number" && dias > 0) {
    const n = dias === 1 ? t("1 day") : t("{dias} days", { dias });
    return {
      titulo: t("This conversation is more than {n} old", { n }),
      descripcion: t("Your plan shows {n} of history. Nothing was deleted: upgrade your plan to see it again.", { n }),
    };
  }
  return {
    titulo: t("This conversation is older than your plan's history"),
    descripcion: t("Nothing was deleted: upgrade your plan to see it again."),
  };
}

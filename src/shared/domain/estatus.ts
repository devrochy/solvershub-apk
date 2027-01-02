import { localized, t } from "@/core/i18n";

const ETIQUETAS: Record<string, string> = localized(() => ({
  activo: t("Active||activo"),
  bloqueado: t("Blocked"),
  vigente: t("Current"),
  liquidado: t("Settled"),
  pagada: t("Paid"),
  pendiente: t("Pending"),
  atrasada: t("Late"),
  pendiente_revalidacion: t("Pending revalidation"),
  revocado: t("Revoked"),
}));

/**
 * Etiqueta legible para un estatus crudo del backend (p. ej. `vigente` →
 * "Vigente"). Si es desconocido, capitaliza y reemplaza `_` por espacios.
 */
export function etiquetaEstatus(estatus: string): string {
  const valor = estatus.trim();
  if (!valor) {
    return "";
  }
  if (ETIQUETAS[valor]) {
    return ETIQUETAS[valor];
  }
  const legible = valor.replace(/_/g, " ");
  return legible.charAt(0).toUpperCase() + legible.slice(1);
}

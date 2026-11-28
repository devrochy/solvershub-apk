import type { AdminSesion } from "@core/session/types";

/**
 * ¿Ve la entrada «Referidos»? La sección RBAC `referidos` es solo del owner (ADR-0214): el backend la
 * entrega únicamente a él. El master no tiene negocio propio que referir, así que tampoco la ve.
 */
export function puedeVerReferidos(sesion: Pick<AdminSesion, "role" | "permissions" | "tenantId"> | null): boolean {
  if (!sesion?.tenantId || sesion.role === "master") return false;
  return sesion.permissions?.referidos != null;
}

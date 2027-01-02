import type { components } from "@core/api/schema";
import type { AdminSesion } from "@core/session/types";
import { localized, t } from "@/core/i18n";

/**
 * Reglas de la sección Seguridad de la app (HU-ACC-05, ADR-0174). Espejo de las del panel:
 * solo se ofrece lo que la API acepta ("nunca un 403 por diseño").
 */
export type DispositivoAcceso = components["schemas"]["AccessDeviceOut"];
export type EventoAcceso = components["schemas"]["AccessEventOut"];
export type PoliticaAcceso = components["schemas"]["AccessPolicyOut"];
export type EstadoDispositivo = DispositivoAcceso["estado"];

export const ESTADOS: EstadoDispositivo[] = ["pendiente", "activo", "bloqueado"];

export const ETIQUETA_ESTADO: Record<EstadoDispositivo, string> = localized(() => ({
  pendiente: t("Pending"),
  activo: t("Active||activo"),
  bloqueado: t("Blocked"),
}));

export const TIPO_EVENTO: Record<EventoAcceso["tipo"], string> = localized(() => ({
  login_fallido: t("Failed sign-in attempt"),
  login_bloqueado: t("Access blocked after attempts"),
  dispositivo_nuevo: t("New device"),
  dispositivo_pendiente: t("Device pending approval"),
  dispositivo_aprobado: t("Device approved"),
  dispositivo_bloqueado_usado: t("Blocked device tried to get in"),
  acceso_denegado_politica: t("Access denied by policy"),
  dispositivo_sin_id: t("Device without identifier"),
  dispositivo_compartido: t("Device used by several accounts"),
  politica_cambiada: t("Policy changed"),
  acceso_master: t("Platform admin access"),
  legado_pack: t("Attempt from the previous sign-in method"),
}));

export const ETIQUETA_SEVERIDAD: Record<EventoAcceso["severidad"], string> = localized(() => ({
  info: t("Informational"),
  aviso: t("Warning"),
  critico: t("Critical"),
}));

export const ETIQUETA_POLITICA: Record<PoliticaAcceso["owner"], string> = localized(() => ({
  abierto: t("Open||abierto"),
  restringido: t("Restricted"),
}));

const ROL: Record<string, string> = localized(() => ({
  owner: t("Owner||dueno"),
  colaborador: t("Collaborator"),
  gestor: t("Collector"),
  master: t("Platform admin"),
}));

export function rolDelDispositivo(d: Pick<DispositivoAcceso, "rol_al_registrar" | "cuenta">): string {
  return ROL[d.rol_al_registrar ?? d.cuenta?.rol ?? ""] ?? "—";
}

export function nombreDelEquipo(d: Pick<DispositivoAcceso, "device_label" | "plataforma" | "legacy">): string {
  if (d.device_label?.trim()) return d.device_label.trim();
  if (d.legacy) return t("Device from the previous sign-in method");
  return d.plataforma === "ios" ? "iPhone" : "Android";
}

export type AccionDispositivo = "aprobar" | "reactivar" | "bloquear" | "dar-de-baja";

export interface ContextoDeAcciones {
  puedeEscribir: boolean;
  esDuenoOMaster: boolean;
  miAdminId: string | null;
}

export function contextoDeAcciones(sesion: AdminSesion | null): ContextoDeAcciones {
  if (!sesion) return { puedeEscribir: false, esDuenoOMaster: false, miAdminId: null };
  const esDuenoOMaster =
    sesion.role === "master" || sesion.role === "tester" || sesion.tenantRole === "owner";
  return {
    puedeEscribir: esDuenoOMaster || sesion.permissions?.devices === "write",
    esDuenoOMaster,
    miAdminId: sesion.adminId,
  };
}

/**
 * Pendiente: aprobar y dar de baja. Activo: bloquear y dar de baja. Bloqueado: solo reactivar
 * (darlo de baja haría desaparecer el bloqueo con la política abierta). Nadie aprueba ni reactiva
 * su propio equipo, y los equipos de un dueño solo los gestiona un dueño.
 */
export function accionesDeDispositivo(d: DispositivoAcceso, ctx: ContextoDeAcciones): AccionDispositivo[] {
  if (!ctx.puedeEscribir) return [];
  if (d.cuenta?.rol === "owner" && !ctx.esDuenoOMaster) return [];
  const propio = ctx.miAdminId !== null && d.cuenta?.id === ctx.miAdminId;
  switch (d.estado) {
    case "pendiente":
      return propio ? ["dar-de-baja"] : ["aprobar", "dar-de-baja"];
    case "activo":
      return ["bloquear", "dar-de-baja"];
    case "bloqueado":
      return propio ? [] : ["reactivar"];
  }
}

export const ETIQUETA_ACCION: Record<AccionDispositivo, string> = localized(() => ({
  aprobar: t("Approve"),
  reactivar: t("Resume"),
  bloquear: t("Block||bloquear"),
  "dar-de-baja": t("Deactivate"),
}));

export const TEXTO_DE_CONFIRMACION: Record<AccionDispositivo, string> = localized(() => ({
  aprobar: t("The device will be able to use the app right away."),
  reactivar: t("The device can use the app again."),
  bloquear: t("The account won't be able to sign in from this device until you reactivate it."),
  "dar-de-baja":
    t("The device is removed from the list. If the role's policy is “Restricted”, it will have to register again and stay pending."),
}));

/** Una acción rechazada, con una frase que dice cómo seguir. */
export function mensajeDeAccionRechazada(status: number, code: string): string {
  if (status === 409 && code === "estado_desactualizado") {
    return t("This device changed while you were looking at it. The list was refreshed; check its status and try again.");
  }
  return t("Couldn't complete the action. Try again.");
}

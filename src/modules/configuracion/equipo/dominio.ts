import type {
  CollaboratorItem,
  OutgoingItem,
} from "../api";
import { localized, localizedList, t } from "@/core/i18n";

/** Acceso de una sección en la grilla (mismos valores que la API). */
export type Acceso = "none" | "read" | "write";

export const ACCESOS: { valor: Acceso; label: string }[] = localizedList(() => [
  { valor: "none", label: t("No access") },
  { valor: "read", label: t("View") },
  { valor: "write", label: t("Edit") },
]);

const ROL: Record<string, string> = localized(() => ({
  master: "Master",
  owner: t("Owner||dueno"),
  propietario: t("Owner"),
  gestor: t("Collector"),
  colaborador: t("Collaborator"),
  tester: "Tester",
}));

const SECCION: Record<string, string> = localized(() => ({
  dashboard: t("Overview"),
  leads: t("Customers"),
  conversations: t("Conversations"),
  escalations: t("Escalations"),
  agents: t("Agents"),
  connections: t("Connections"),
  plugins: t("Skills"),
  costs: t("LLM Costs"),
  plan: t("Usage & plan||plan-y-consumo"),
  settings: t("Settings"),
  tenants: t("Businesses"),
  collaborators: t("Team"),
  qa: t("Tests"),
  pack_commerce: t("Commerce"),
  "pack_subscriptions:suscripciones": t("Subscriptions"),
}));

const PACK: Record<string, string> = localized(() => ({
  pack_calendar: t("Calendar"),
  pack_cobranza: t("Collections"),
  pack_commerce: t("Commerce"),
  pack_subscriptions: t("Subscriptions"),
}));

const SUBSECCION: Record<string, string> = localized(() => ({
  auditoria: t("Audit log"),
  conexion: t("Connection"),
  configuracion: t("Settings"),
  tipos: t("Appointment types"),
}));

/** Secciones que un dueño no puede otorgar: plataforma y gestión de cuentas. */
const NO_OTORGABLES_POR_EL_DUENO = new Set(["tenants", "qa", "collaborators", "referidos"]);

/** Roles de plataforma: solo el master actúa sobre esas cuentas. */
const ROLES_DE_PLATAFORMA = new Set(["master", "tester"]);

function capitalizar(texto: string): string {
  const limpio = texto.replace(/[_-]+/g, " ").trim();
  if (!limpio) return texto;
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

export function rolLabel(rol: string | null | undefined): string {
  return (rol && ROL[rol]) || capitalizar(rol ?? "");
}

export function seccionLabel(clave: string | null | undefined): string {
  if (!clave) return t("No section");
  if (SECCION[clave]) return SECCION[clave];
  const match = /^(pack_[a-z]+):(.+)$/.exec(clave);
  if (!match) return capitalizar(clave);
  const [, pack, seccion] = match;
  const nombre = SUBSECCION[seccion] ?? capitalizar(seccion);
  return PACK[pack] ? `${PACK[pack]} · ${nombre}` : nombre;
}

export function accesoLabel(access: string): string {
  if (access === "write") return t("write");
  if (access === "none") return t("no access");
  return t("read");
}

export function vinculoLegible(link: { name: string; role: string }): string {
  return `${link.name} · ${rolLabel(link.role)}`;
}

export function esMasterDePlataforma(sesion: { role: string } | null | undefined): boolean {
  return sesion?.role === "master";
}

/**
 * ¿La sesión puede actuar sobre esta cuenta? El master, sobre todas. Un dueño no
 * toca cuentas de plataforma ni a otros dueños: la API lo rechazaría.
 */
export function puedeActuarSobre(fila: CollaboratorItem, esMaster: boolean): boolean {
  if (esMaster) return true;
  if (fila.is_platform_master || ROLES_DE_PLATAFORMA.has(fila.role)) return false;
  if (fila.is_self) return true;
  const esDueno = fila.role === "owner" || fila.links.some((link) => link.role === "owner");
  return !esDueno;
}

/**
 * Cambia el acceso de una sección. Una de pack arrastra sus subsecciones, igual que en el panel:
 * «Sin acceso» las cierra todas; «Ver» y «Editar» mueven las que tenían el mismo nivel que el pack y
 * respetan las que se habían dejado distintas.
 */
export function fijarAcceso<T extends { access: Acceso; heredado: boolean }>(
  permisos: Record<string, T>,
  seccion: string,
  access: Acceso,
): Record<string, T> {
  const antes = permisos[seccion]?.access;
  const cambia = (clave: string) =>
    clave === seccion ||
    (clave.startsWith(`${seccion}:`) && (access === "none" || permisos[clave].access === antes));
  const claves = new Set([...Object.keys(permisos), seccion]);
  return Object.fromEntries(
    [...claves].map((clave) => [
      clave,
      cambia(clave) ? ({ ...permisos[clave], access, heredado: false } as T) : permisos[clave],
    ]),
  );
}

/** Secciones que se pueden otorgar o revocar desde esta sesión, ordenadas. */
export function seccionesOtorgables(
  permisos: Record<string, string | null> | null | undefined,
  esMaster: boolean,
): string[] {
  return Object.keys(permisos ?? {})
    .filter((seccion) => permisos?.[seccion] && (esMaster || !NO_OTORGABLES_POR_EL_DUENO.has(seccion)))
    .sort();
}

/** Aviso tras el alta según lo que hizo la API (`resultado` de `POST /admin/collaborators`). */
export function mensajeDeAlta(resultado: string | undefined): string {
  if (resultado === "invitado") {
    return t("That email already has an account: an invitation to the business was sent to it.");
  }
  return t("Account created. They can now sign in with the password you set.");
}

export interface ResumenEquipo {
  total: number;
  activas: number;
  pendientes: number;
}

export function resumenEquipo(
  filas: CollaboratorItem[],
  invitaciones: OutgoingItem[],
): ResumenEquipo {
  return {
    total: filas.length,
    activas: filas.filter((fila) => fila.active).length,
    pendientes: invitaciones.length,
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Error en español para el correo, o `null` si es válido. */
export function validarEmail(email: string): string | null {
  if (!email.trim()) return t("Enter the collaborator's email.");
  if (!EMAIL_RE.test(email.trim())) {
    return t("Enter a valid email, for example ana@correo.com.");
  }
  return null;
}

/** Error en español para el usuario, o `null` si es válido. */
export function validarUsername(username: string): string | null {
  const limpio = username.trim();
  if (!limpio) return t("Enter a username.");
  if (limpio.length < 3) return t("At least 3 characters: letters, numbers, periods, hyphens.");
  if (!/^[a-z0-9._-]+$/i.test(limpio)) {
    return t("Only letters, numbers, periods, hyphens, and underscores.");
  }
  return null;
}

/** Error en español para la contraseña, o `null` si es válida. */
export function validarPassword(password: string): string | null {
  if (password.length < 8) return t("At least 8 characters.");
  return null;
}

/** Error de la API que representa el tope de colaboradores del plan. */
export function esLimiteDePlan(code: string | undefined): boolean {
  return code === "plan_limit_colaboradores";
}

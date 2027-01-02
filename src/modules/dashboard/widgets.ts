import type { PermisosSeccion } from "@core/permisos";
import { puedeVerSeccion } from "@core/permisos";
import type { PackResumen, PerfilResumen } from "./perfil";
import { localizedList, t } from "@/core/i18n";

/**
 * Catálogo de widgets del Resumen (SPEC-29 design.md §4). Las claves, permisos y endpoints son el
 * contrato que comparten el panel (HU-DS-07) y la app: `widgets.test.ts` los compara con la tabla
 * de la spec. Un widget sin dato en el backend está `pendiente` y no se dibuja (no se inventan
 * métricas): el motivo y la HU que lo destraba quedan aquí.
 */

export type FuenteResumen = "agentes" | "dashboard" | "escalaciones" | "ninguna";
export type FormaWidget = "kpi" | "grafico" | "lista" | "acciones" | "estado";

export interface DefWidget {
  clave: string;
  titulo: string;
  forma: FormaWidget;
  /** Sección RBAC que lo respalda; `null` si cada elemento filtra la suya. */
  permiso: string | null;
  /** Endpoint del que salen los datos, como lo nombra la spec. */
  endpoint: string;
  fuente: FuenteResumen;
  /** Para los KPI: dónde está la cifra en `/admin/dashboard/agents`. */
  kpi?: { modulo?: PackResumen; id: string };
  perfiles: PerfilResumen[];
  /** Si falta el dato: por qué y qué HU lo destraba. */
  pendiente?: string;
  /** Aclaración cuando la cifra del backend no es exactamente la de la spec. */
  nota?: string;
}

const HU_UI_07 =
  () => t("HU-UI-07: the backend doesn't yet offer `GET /admin/dashboard?period=` with series or period comparison");

export const WIDGETS: DefWidget[] = localizedList(() => [
  {
    clave: "kpi.conversaciones",
    titulo: t("Conversations"),
    forma: "kpi",
    permiso: "conversations",
    endpoint: "GET /admin/dashboard?period=",
    fuente: "agentes",
    kpi: { id: "conversaciones" },
    perfiles: ["dueno"],
    nota: t("Today it comes from /admin/dashboard/agents (7 days vs. 7 days); no sparkline."),
  },
  {
    clave: "kpi.resueltas_sin_humano",
    titulo: t("Resolved without a human"),
    forma: "kpi",
    permiso: "conversations",
    endpoint: "GET /admin/dashboard?period=",
    fuente: "ninguna",
    perfiles: ["dueno", "operador"],
    pendiente: HU_UI_07(),
  },
  {
    clave: "kpi.por_atender",
    titulo: t("Pending escalations"),
    forma: "kpi",
    permiso: "escalations",
    endpoint: "GET /admin/dashboard?period=",
    fuente: "agentes",
    kpi: { id: "escalaciones_pendientes" },
    perfiles: ["dueno", "operador"],
  },
  {
    clave: "kpi.tasa_escalamiento",
    titulo: t("Escalation rate"),
    forma: "kpi",
    permiso: "agents",
    endpoint: "GET /admin/dashboard/agents",
    fuente: "agentes",
    kpi: { id: "tasa_escalamiento" },
    perfiles: ["dueno"],
    nota: t("Conversations handed off to a person out of those handled; up = bad."),
  },
  {
    clave: "kpi.consistencia",
    titulo: t("Consistency"),
    forma: "kpi",
    permiso: "agents",
    endpoint: "GET /admin/dashboard/agents",
    fuente: "agentes",
    kpi: { id: "consistencia" },
    perfiles: ["dueno"],
    nota: t("Procedures within the pass^k threshold out of those measured (HU-AOS-21); with no measurements it shows “—”."),
  },
  {
    clave: "kpi.costo_ia",
    titulo: t("AI cost"),
    forma: "kpi",
    permiso: "costs",
    endpoint: "GET /admin/dashboard/agents",
    fuente: "agentes",
    kpi: { id: "costo_llm" },
    perfiles: ["dueno"],
    nota: t("Model cost in the chosen window; up = bad."),
  },
  {
    clave: "kpi.consumo",
    titulo: t("Plan usage"),
    forma: "kpi",
    permiso: "plan",
    endpoint: "GET /admin/dashboard?period=",
    fuente: "dashboard",
    perfiles: ["dueno"],
  },
  {
    clave: "kpi.recaudo_hoy",
    titulo: t("Amount collected"),
    forma: "kpi",
    permiso: "pack_cobranza:resumen",
    endpoint: "GET /admin/dashboard/agents (pack_cobranza)",
    fuente: "agentes",
    kpi: { modulo: "pack_cobranza", id: "recaudo" },
    perfiles: ["dueno", "supervisor"],
    nota: t("The backend returns the last 7 days, not “today”."),
  },
  {
    clave: "kpi.mora",
    titulo: t("Past-due portfolio"),
    forma: "kpi",
    permiso: "pack_cobranza:resumen",
    endpoint: "GET /admin/dashboard/agents (pack_cobranza)",
    fuente: "agentes",
    kpi: { modulo: "pack_cobranza", id: "cartera_en_mora" },
    perfiles: ["supervisor"],
  },
  {
    clave: "kpi.promesas_hoy",
    titulo: t("Pending promises"),
    forma: "kpi",
    permiso: "pack_cobranza:resumen",
    endpoint: "GET /admin/dashboard/agents (pack_cobranza)",
    fuente: "agentes",
    kpi: { modulo: "pack_cobranza", id: "promesas_pendientes" },
    perfiles: ["supervisor"],
    nota: t("The backend counts pending ones, not those due today."),
  },
  {
    clave: "kpi.pedidos",
    titulo: t("Orders"),
    forma: "kpi",
    permiso: "pack_commerce",
    endpoint: "GET /admin/dashboard/agents (pack_commerce)",
    fuente: "agentes",
    kpi: { modulo: "pack_commerce", id: "pedidos" },
    perfiles: ["dueno", "supervisor"],
  },
  {
    clave: "kpi.citas_hoy",
    titulo: t("Today's appointments"),
    forma: "kpi",
    permiso: "pack_calendar:citas",
    endpoint: "GET /admin/dashboard/agents (pack_calendar)",
    fuente: "agentes",
    kpi: { modulo: "pack_calendar", id: "citas_hoy" },
    perfiles: ["dueno", "supervisor"],
  },
  {
    clave: "chart.tendencia_atencion",
    titulo: t("Service trend"),
    forma: "grafico",
    permiso: "conversations",
    endpoint: "GET /admin/dashboard/agents?dias=",
    fuente: "agentes",
    perfiles: ["dueno"],
    nota: t("Turns, conversations, or cost by agent and day; 7/15/30 window."),
  },
  {
    clave: "chart.recaudo_vs_meta",
    titulo: t("Collected vs. target"),
    forma: "grafico",
    permiso: "pack_cobranza:reportes",
    endpoint: "GET /pack/cobranza/summary",
    fuente: "ninguna",
    perfiles: ["supervisor"],
    pendiente: t("The collections summary has no target or daily series for the amount collected"),
  },
  {
    clave: "lista.actividad",
    titulo: t("Recent activity"),
    forma: "lista",
    permiso: "conversations",
    endpoint: "GET /admin/dashboard",
    fuente: "dashboard",
    perfiles: ["dueno", "supervisor"],
    nota: t("Recent conversations only; the collections audit log isn't merged in yet."),
  },
  {
    clave: "lista.alertas",
    titulo: t("Alerts"),
    forma: "lista",
    permiso: null,
    endpoint: "GET /admin/dashboard",
    fuente: "dashboard",
    perfiles: ["dueno", "supervisor", "operador"],
    nota: t("Paused assistant and plan usage; templates and access alerts are missing."),
  },
  {
    clave: "lista.escalaciones",
    titulo: t("Escalation queue"),
    forma: "lista",
    permiso: "escalations",
    endpoint: "GET /admin/escalations",
    fuente: "escalaciones",
    perfiles: ["operador"],
  },
  {
    clave: "acciones.rapidas",
    titulo: t("Quick actions"),
    forma: "acciones",
    permiso: null,
    endpoint: "PUT /admin/settings/bot-paused",
    fuente: "dashboard",
    perfiles: ["dueno", "operador"],
    nota: t("Each action checks its write permission."),
  },
  {
    clave: "estado.sistema",
    titulo: t("System status"),
    forma: "estado",
    permiso: "dashboard",
    endpoint: "GET /admin/dashboard",
    fuente: "dashboard",
    perfiles: ["dueno"],
  },
]);

/** Orden de lectura de cada perfil (una columna en el celular; los KPI van de dos en dos). */
export const ORDEN_POR_PERFIL: Record<PerfilResumen, string[]> = {
  dueno: [
    "lista.alertas",
    "kpi.conversaciones",
    "kpi.resueltas_sin_humano",
    "kpi.por_atender",
    "kpi.tasa_escalamiento",
    "kpi.consistencia",
    "kpi.costo_ia",
    "kpi.consumo",
    "kpi.recaudo_hoy",
    "kpi.pedidos",
    "kpi.citas_hoy",
    "chart.tendencia_atencion",
    "acciones.rapidas",
    "lista.actividad",
    "estado.sistema",
  ],
  supervisor: [
    "lista.alertas",
    "kpi.recaudo_hoy",
    "kpi.mora",
    "kpi.promesas_hoy",
    "kpi.pedidos",
    "kpi.citas_hoy",
    "chart.recaudo_vs_meta",
    "lista.actividad",
  ],
  operador: [
    "lista.alertas",
    "kpi.por_atender",
    "kpi.resueltas_sin_humano",
    "lista.escalaciones",
    "acciones.rapidas",
  ],
};

export function widgetPorClave(clave: string): DefWidget | undefined {
  return WIDGETS.find((w) => w.clave === clave);
}

export interface AccesoResumen {
  permissions: PermisosSeccion;
  esMaster: boolean;
}

/**
 * Widgets que se dibujan para un perfil: los de su orden, con permiso y con dato en el backend.
 * Nunca devuelve un widget que el usuario no puede ver.
 */
export function widgetsDelPerfil(perfil: PerfilResumen, acceso: AccesoResumen): DefWidget[] {
  return ORDEN_POR_PERFIL[perfil]
    .map(widgetPorClave)
    .filter((w): w is DefWidget => w !== undefined)
    .filter((w) => w.perfiles.includes(perfil) && !w.pendiente)
    .filter((w) => w.permiso === null || puedeVerSeccion(acceso.permissions, w.permiso, acceso.esMaster));
}

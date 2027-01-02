import type { DestinoNavegacion } from "@shared/navegacion-evento";
import type { PushDatos } from "./provider";
import type { NotificacionDestino } from "./tipos";

/**
 * Pestaña del panel a la que lleva un push legado (`data.type`) tocado por un dueño.
 * `null` = no navega. Los push del centro de notificaciones traen además `data.target`
 * (`destinoDeNotificacion`), que manda sobre este.
 */
export function tabDelPanelParaPush(datos: PushDatos | undefined): string | null {
  switch (datos?.type) {
    case "core.escalation":
      return "conversaciones";
    case "cobranza.sync":
      return "cobranza";
    // Avisos de consumo del crédito (80 %, 100 % y reserva, HU-BILL-20): sin `target`, van a Plan y consumo.
    case "core.credit_threshold":
      return "negocio";
    default:
      return null;
  }
}

/** Destino de los reportes de clientes: no es un módulo del cajón, el shell lo abre sobre el panel. */
export const TAB_FEEDBACK = "feedback";

/** Destino de los avisos del programa de referidos (SPEC-55): pantalla sobre el panel, no un módulo del cajón. */
export const TAB_REFERIDOS = "referidos";

/** Solo `clave:valor` simple: el filtro llega en un aviso y se manda tal cual a la lista. */
const FILTRO_DE_DESTINO = /^[a-z_]+:[a-z0-9_]+$/;

/**
 * Módulo y pestaña del panel de la app para el destino neutro `{entity, id, section}` del
 * backend (ADR-0167). `null` = la app no tiene pantalla para esa entidad (solo se marca leída).
 * El shell ignora los módulos que el usuario no ve.
 */
export function destinoDeNotificacion(destino: NotificacionDestino | null | undefined): DestinoNavegacion | null {
  if (!destino) return null;
  switch (destino.entity) {
    case "conversacion":
      return { tab: "conversaciones", pestana: destino.section === "escalations" ? "escalaciones" : "conversaciones" };
    case "escalacion":
      return { tab: "conversaciones", pestana: "escalaciones" };
    case "cliente":
      // HU-CRM-20: la ficha se abre por id de cliente. Sin id, la lista de Clientes.
      return destino.id
        ? { tab: "conversaciones", pestana: "leads", cliente: destino.id }
        : listaDeClientes(destino.filtro);
    case "lead":
      // El `id` de un aviso `lead` es el del lead, no el del cliente: no abre ninguna ficha.
      // El resumen diario de Ventas (HU-CRM-22) trae `filtro` y abre la lista ya filtrada.
      return listaDeClientes(destino.filtro);
    case "pedido":
      return { tab: "comercio", pestana: "pedidos", ...(destino.id ? { pedido: destino.id } : {}) };
    case "pago":
      // El `id` es el de la transacción, no el del pedido.
      return { tab: "comercio", pestana: "pedidos" };
    case "cita":
      return { tab: "calendario", pestana: "semana" };
    case "conexion":
      return { tab: "configuracion", pestana: "conexiones" };
    case "mensaje_fallido":
      return { tab: "herramientas", pestana: "fallos" };
    case "cobranza":
      return { tab: "cobranza", pestana: "resumen" };
    case "feedback_reporte":
      // Aprobado o rechazado (SPEC-54): el detalle del reporte; sin id, «Mis reportes».
      return { tab: TAB_FEEDBACK, ...(destino.id ? { reporte: destino.id } : {}) };
    case "referido":
      // referido_calificado y referido_otorgado (SPEC-55): la pantalla de Referidos.
      return { tab: TAB_REFERIDOS };
    default:
      return null;
  }
}

function listaDeClientes(filtro: string | null | undefined): DestinoNavegacion {
  return filtro && FILTRO_DE_DESTINO.test(filtro)
    ? { tab: "conversaciones", pestana: "leads", filtro }
    : { tab: "conversaciones", pestana: "leads" };
}

function esDestino(valor: unknown): valor is NotificacionDestino {
  return !!valor && typeof valor === "object" && typeof (valor as { entity?: unknown }).entity === "string";
}

/** Destino de un push tocado: el `target` neutro si viene; si no, el `type` legado. */
export function destinoDePush(datos: PushDatos | undefined): DestinoNavegacion | null {
  const neutro = destinoDeNotificacion(esDestino(datos?.target) ? datos?.target : null);
  if (neutro) return neutro;
  const tab = tabDelPanelParaPush(datos);
  return tab ? { tab } : null;
}

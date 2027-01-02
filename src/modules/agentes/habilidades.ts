import type { AccionDeAgente, HabilidadDeAgente } from "./api";
import { localized, localizedList, t } from "@/core/i18n";

/**
 * Textos de la ficha del agente (ADR-0190, HU-AOS-66): sus habilidades y sus acciones agrupadas por lo que
 * hacen. El backend manda solo claves (`pack_knowledge`, grupo `citas`…); los nombres los pone la app, con los
 * mismos textos que el panel. De cara al dueño se dice «habilidad» y «acción», nunca pack, plugin ni tool.
 */

export const CONOCIMIENTO = "pack_knowledge";

const HABILIDADES: Record<string, { nombre: string; descripcion: string }> = localized(() => ({
  [CONOCIMIENTO]: {
    nombre: t("Knowledge"),
    descripcion: t("The agent replies using the documents you upload."),
  },
}));

export function textoDeHabilidad(packId: string): {
  nombre: string;
  descripcion: string;
} {
  return HABILIDADES[packId] ?? { nombre: t("Skill"), descripcion: "" };
}

export type EstadoDeHabilidad = "sin_agregar" | "lista" | "falta_configurar";

export function estadoDeHabilidad(h: HabilidadDeAgente): EstadoDeHabilidad {
  if (!h.installed) return "sin_agregar";
  return h.status === "active" ? "lista" : "falta_configurar";
}

/** Los grupos de acciones que cobran: ahí tiene sentido mostrar con qué formas de pago cobra el agente. */
const GRUPOS_DE_COBRO = ["pedidos", "pagos", "cartera", "suscripciones"];

export function cobra(acciones: AccionDeAgente[]): boolean {
  return acciones.some((a) => GRUPOS_DE_COBRO.includes(a.group));
}

/** Grupos en el orden en que se muestran; «Otras acciones» siempre al final. */
const GRUPOS: { id: string; titulo: string }[] = localizedList(() => [
  { id: "pedidos", titulo: t("Orders") },
  { id: "cotizaciones", titulo: t("Quotes") },
  { id: "catalogo", titulo: t("Catalog") },
  { id: "citas", titulo: t("Appointments") },
  { id: "disponibilidad", titulo: t("Availability") },
  { id: "cartera", titulo: t("Portfolio") },
  { id: "promesas", titulo: t("Promises to pay") },
  { id: "suscripciones", titulo: t("Subscriptions") },
  { id: "pagos", titulo: t("Payments") },
  { id: "leads", titulo: "Leads" },
  { id: "clientes", titulo: t("Customers") },
  { id: "conversacion", titulo: t("Conversation") },
  { id: "conocimiento", titulo: t("Knowledge") },
]);
const OTRAS = localized(() => ({ id: "otras", titulo: t("Other actions") }));

/** Nombre de la acción para el dueño (los del panel); si no está, su nombre técnico en palabras. */
const NOMBRES: Record<string, string> = localized(() => ({
  generar_cotizacion: t("Prepare a quote"),
  aplicar_promocion: t("Apply a promotion"),
  confirmar_cotizacion: t("Confirm the quote"),
  crear_pedido: t("Create the order"),
  agregar_item_pedido: t("Add products to the order"),
  consultar_estado_pedido: t("Check an order's status"),
  consultar_inventario: t("Check inventory"),
  recomendar_producto: t("Recommend products"),
  crear_lead: t("Record a lead"),
  calificar_lead: t("Qualify a lead"),
  actualizar_lead: t("Update a lead's details"),
  confirmar_pago_pedido: t("Confirm an order's payment"),
  verificar_pago_pedido: t("Verify an order's payment"),
  sub_link_pago: t("Send a subscription's payment link"),
  cob_link_suscripcion: t("Send the payment link for a subscription being collected"),
  create_calendar_event: t("Book an appointment"),
  update_calendar_event: t("Move an appointment"),
  cancel_calendar_event: t("Cancel an appointment"),
  check_availability: t("Check availability"),
  find_next_available: t("Find the next open slot"),
  list_client_appointments: t("View the customer's appointments"),
  list_calendars: t("View calendars"),
  list_appointment_types: t("View appointment types"),
  cob_consultar_saldo: t("Check the balance"),
  cob_estado_cuenta: t("Send the account statement"),
  cob_evaluar_negociacion: t("Evaluate a negotiation"),
  cob_opciones_promesa: t("Offer promise-to-pay options"),
  cob_registrar_promesa_pago: t("Record a promise to pay"),
  cob_registrar_promesa_saldo: t("Record a promise on the balance"),
  cob_registrar_abono: t("Record a payment"),
  cob_consultar_suscripcion: t("Look up a subscription being collected"),
  cob_crear_suscripcion: t("Create a subscription to collect"),
  cob_pausar_suscripcion: t("Pause a subscription being collected"),
  cob_cancelar_suscripcion: t("Cancel a subscription being collected"),
  cob_renovar_suscripcion: t("Renew a subscription being collected"),
  sub_listar_planes: t("Show the plans"),
  sub_cotizar_inscripcion: t("Quote a plan enrollment"),
  sub_inscribir: t("Enroll in a plan"),
  sub_confirmar_inscripcion: t("Confirm the enrollment"),
  sub_consultar: t("Look up the subscription"),
  sub_cotizar_cambio_plan: t("Quote a plan change"),
  sub_cambiar_plan: t("Change plans"),
  sub_aplicar_cambio_plan: t("Apply the plan change"),
  sub_pausar: t("Pause the subscription"),
  sub_cancelar: t("Cancel the subscription"),
  get_customer_profile: t("View the customer's profile"),
  update_customer_profile: t("Update the customer's profile"),
  consultar_datos_cliente: t("Look up the customer's details"),
  consultar_historial_cliente: t("Look up the customer's history"),
  remember_fact: t("Remember a detail about the customer"),
  search_memories: t("Search what it remembers"),
  escalate_to_human: t("Hand off the conversation to a person"),
  set_conversation_note: t("Leave a note on the conversation"),
  send_email: t("Send an email"),
  enviar_plantilla_opciones: t("Send options with buttons"),
  buscar_conocimiento: t("Search your documents"),
}));

export function nombreDeAccion(tool: string): string {
  const conocido = NOMBRES[tool];
  if (conocido) return conocido;
  const texto = tool.replace(/[_-]+/g, " ").trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Título de un grupo; un grupo que la app aún no conoce se muestra con su clave en palabras, no se pierde. */
export function tituloDeGrupo(id: string): string {
  return GRUPOS.find((g) => g.id === id)?.titulo ?? (id === OTRAS.id ? OTRAS.titulo : nombreDeAccion(id));
}

/** Acciones agrupadas: primero los grupos conocidos en su orden, luego los desconocidos y al final «Otras». */
export function agruparAcciones(
  acciones: AccionDeAgente[],
): { id: string; titulo: string; acciones: AccionDeAgente[] }[] {
  const ids = [...new Set(acciones.map((a) => a.group || OTRAS.id))];
  const conocidos = GRUPOS.map((g) => g.id);
  const orden = (id: string) =>
    id === OTRAS.id ? Number.MAX_SAFE_INTEGER : conocidos.indexOf(id) >= 0 ? conocidos.indexOf(id) : conocidos.length;
  return ids
    .sort((a, b) => orden(a) - orden(b))
    .map((id) => ({
      id,
      titulo: tituloDeGrupo(id),
      acciones: acciones.filter((a) => (a.group || OTRAS.id) === id),
    }));
}

/** Una acción corre si está en el agente y encendida. */
export function accionEncendida(a: AccionDeAgente): boolean {
  return a.in_agent && a.enabled;
}

export type EstadoDeAccion = "encendida" | "por_superpoder" | "apagada";

/**
 * Cómo está la acción en el agente. Sin binding, la acción igual corre si la concede un superpoder que el agente declara
 * (D-67); un binding apagado la niega aunque la conceda un superpoder.
 */
export function estadoDeAccion(a: AccionDeAgente): EstadoDeAccion {
  if (a.in_agent) return a.enabled ? "encendida" : "apagada";
  return a.by_superpower ? "por_superpoder" : "apagada";
}

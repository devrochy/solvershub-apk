import type { IconName } from "@shared/ui";
import type { components } from "@core/api/schema";
import type { ComprobanteOut, EstadoPedido, OrderOut } from "./api";
import { esperaConfirmacion, type PedidoPorConfirmar } from "./confirmar-pedido";
import { localized, t } from "@/core/i18n";

/** El pedido en palabras y lo que se puede hacer con él. Mismos textos y reglas que el panel (`lib/ventas.ts`). */

export type Etiqueta =
  | { label: string; tone: "neutral" }
  | { label: string; tone: "info" | "success" | "warning" | "danger"; icon: IconName };

const ESTADO: Record<string, Etiqueta> = localized(() => ({
  abierto: { label: t("To ship"), tone: "info", icon: "inventory" },
  despachado: { label: t("On the way"), tone: "neutral" },
  entregado: { label: t("Delivered"), tone: "success", icon: "check-circle" },
  cancelado: { label: t("Canceled"), tone: "neutral" },
  expirado: { label: t("Expired||vencio"), tone: "neutral" },
}));

/** «Por confirmar» antes que «Por despachar»: todavía no se puede enviar. */
export function etiquetaDelPedido(p: Pick<OrderOut, "status" | "awaiting_confirmation">): Etiqueta {
  if (p.awaiting_confirmation) return { label: t("To confirm"), tone: "warning", icon: "schedule" };
  return ESTADO[p.status] ?? { label: t("No status"), tone: "neutral" };
}

const PAGO: Record<string, Etiqueta> = localized(() => ({
  pagado: { label: t("Paid||pagado"), tone: "success", icon: "check-circle" },
  pendiente: { label: t("Payment pending"), tone: "warning", icon: "schedule" },
  en_revision: { label: t("Payment under review"), tone: "info", icon: "search" },
  rechazado: { label: t("Payment rejected"), tone: "danger", icon: "error" },
  devuelto: { label: t("Payment refunded"), tone: "neutral" },
}));

export const etiquetaDelPago = (estado: string): Etiqueta => PAGO[estado] ?? { label: t("No payment info"), tone: "neutral" };

const METODO: Record<string, string> = localized(() => ({
  efectivo_contraentrega: t("Cash on delivery"),
  transferencia: t("Bank transfer"),
  pago_en_linea: t("Online payment"),
  efectivo: t("Cash"),
  datafono: t("Card terminal"),
}));
const ENTREGA: Record<string, string> = localized(() => ({ domicilio: t("Home delivery"), recoger_en_tienda: t("Store pickup") }));
const ORIGEN: Record<string, string> = localized(() => ({ tienda: t("Store"), agente: t("Assistant"), mostrador: t("Counter") }));

export const metodoDePago = (metodo: string): string => METODO[metodo] ?? t("Other payment method");
export const formaDeEntrega = (metodo: string): string => ENTREGA[metodo] ?? t("Delivery to be arranged");
export const origenDelPedido = (origen: string): string | null => ORIGEN[origen] ?? null;

export const nombreDelCliente = (p: Pick<OrderOut, "customer_name" | "delivery_full_name">): string =>
  p.customer_name || p.delivery_full_name || t("Unnamed customer");

export const pedidoCerrado = (estado: string): boolean => estado === "cancelado" || estado === "expirado";

// ---------------------------------------------------------------- cambios de estado

export type CambioDeEstado = { estado: EstadoPedido; label: string };

const PASAR_A: Record<EstadoPedido, CambioDeEstado> = localized(() => ({
  abierto: { estado: "abierto", label: t("Move back to To ship") },
  despachado: { estado: "despachado", label: t("Mark as shipped") },
  entregado: { estado: "entregado", label: t("Mark as delivered") },
  cancelado: { estado: "cancelado", label: t("Cancel the order") },
  expirado: { estado: "expirado", label: t("Mark as expired") },
}));
const SIGUIENTE: Record<string, EstadoPedido> = { abierto: "despachado", despachado: "entregado" };

/** Un pedido de la tienda sale cuando está pagado o confirmado; los demás, cuando el negocio quiera. */
const sePuedeDespachar = (p: PedidoPorConfirmar) => p.origin !== "tienda" || p.payment_status === "pagado" || Boolean(p.confirmed_at);

/** El botón principal; `null` si está cerrado, si espera confirmación o si todavía no puede salir. */
export function siguientePaso(p: PedidoPorConfirmar): CambioDeEstado | null {
  const siguiente = SIGUIENTE[p.status];
  return siguiente && !esperaConfirmacion(p) && sePuedeDespachar(p) ? PASAR_A[siguiente] : null;
}

/** Los demás cambios. La tienda tiene una tabla cerrada: lo que el servidor rechazaría no se ofrece. */
export function otrosCambios(p: PedidoPorConfirmar): CambioDeEstado[] {
  const todos = Object.values(PASAR_A).filter((c) => c.estado !== p.status && c.estado !== SIGUIENTE[p.status]);
  if (p.origin !== "tienda") {
    return todos.filter((c) => {
      // Solo se cierra uno sin entregar: lo entregado se devuelve (HU-MOS-03).
      if (pedidoCerrado(c.estado)) return p.status === "abierto" || p.status === "despachado";
      // Con el pago devuelto no se reabre: el servidor pide un pedido nuevo.
      return !pedidoCerrado(p.status) || p.payment_status !== "devuelto";
    });
  }
  const permitidos: Record<string, EstadoPedido[]> = {
    // Sin confirmar no se cancela desde aquí: se rechaza con su motivo.
    abierto: p.awaiting_confirmation ? [] : sePuedeDespachar(p) ? ["entregado", "cancelado"] : ["cancelado"],
    despachado: ["cancelado"],
    cancelado: p.payment_status === "devuelto" ? [] : ["abierto"],
    expirado: p.payment_status === "devuelto" || p.can_reopen_and_confirm ? [] : ["abierto"],
  };
  return todos.filter((c) => permitidos[p.status]?.includes(c.estado));
}

// ---------------------------------------------------------------- pagos por resolver (HU-TDA-06)

export type AccionDePago = components["schemas"]["EstadoDePagoIn"]["accion"];
export type DecisionDePago = Extract<AccionDePago, "aceptar_pago" | "registrar_devolucion" | "no_llego">;
type PagoPorResolver = Pick<OrderOut, "status" | "payment_status" | "payment_method">;

export const DECISIONES_DE_PAGO: Record<DecisionDePago, { label: string; efecto: string; ejemplo: string }> = localized(() => ({
  aceptar_pago: {
    label: t("Accept the payment"),
    efecto: t("The order is marked paid. If it was canceled or expired, it reopens so you can ship it."),
    ejemplo: t("For example: we do have the product and we'll deliver it."),
  },
  registrar_devolucion: {
    label: t("Record the refund"),
    efecto: t("First return the money through your payment gateway or bank. It's recorded here and can't be undone."),
    ejemplo: t("For example: refunded by the gateway, no units were left."),
  },
  no_llego: {
    label: t("The payment didn't arrive"),
    efecto: t("The payment is rejected."),
    ejemplo: t("For example: it doesn't show in the account."),
  },
}));

/** Una transferencia en revisión de un pedido abierto no entra: se resuelve en su comprobante. */
export function decisionesDePago(p: PagoPorResolver): DecisionDePago[] {
  const cerrado = pedidoCerrado(p.status);
  if (p.payment_status === "pagado" && cerrado) return ["registrar_devolucion"];
  if (p.payment_status !== "en_revision") return [];
  if (p.payment_method === "transferencia" && !cerrado) return [];
  return ["aceptar_pago", "registrar_devolucion", "no_llego"];
}

export function efectoDeLaDecision(d: DecisionDePago, p: PagoPorResolver): string {
  const cancela = d === "registrar_devolucion" && !pedidoCerrado(p.status) && p.status !== "entregado";
  return cancela ? t("{efecto} The order is canceled.", { efecto: DECISIONES_DE_PAGO[d].efecto }) : DECISIONES_DE_PAGO[d].efecto;
}

export function explicacionDelPago(p: PagoPorResolver): string {
  const cierre = p.status === "expirado" ? t("expired") : t("canceled");
  if (p.payment_status === "pagado") return t("The customer paid and the order is {cierre}. If you refunded the money, record it here.", { cierre });
  if (pedidoCerrado(p.status)) return t("There's a payment to review and the order is {cierre}. Decide what to do with that money.", { cierre });
  return t("The payment needs your review. Compare it with the order total before accepting it.");
}

// ---------------------------------------------------------------- comprobantes (HU-COM-22)

export const RESULTADO: Record<ComprobanteOut["status"], Etiqueta> = localized(() => ({
  pagado: { label: t("Matches: payment confirmed"), tone: "success", icon: "check-circle" },
  en_revision: { label: t("In review"), tone: "info", icon: "search" },
  rechazado: { label: t("Doesn't match"), tone: "danger", icon: "error" },
}));

const MOTIVOS: Record<string, string> = localized(() => ({
  monto_ilegible: t("The amount can't be read"),
  monto_menor: t("The amount is lower than the total"),
  monto_mayor: t("The amount is higher than the total"),
  transferencia_fallida: t("The receipt says the transfer failed"),
  estado_no_exitoso: t("It doesn't say the transfer went through"),
  cuenta_no_coincide: t("The account isn't one of yours"),
  sin_cuenta: t("The receiving account isn't visible"),
  fecha_anterior: t("The date is earlier than the order"),
  sin_fecha: t("The date isn't visible"),
  duplicado: t("This receipt was already used on another order"),
  lectura_dudosa: t("The photo is hard to read"),
  ilegible: t("Couldn't read the photo"),
  lectura_apagada: t("Automatic reading is off"),
  pedido_no_abierto: t("The order was already canceled or expired"),
  sin_cuota: t("There were no credits left to read the photo"),
  vision_no_disponible: t("Automatic reading isn't available"),
  vision_no_respondio: t("Automatic reading didn't respond"),
  muchas_fotos: t("Many photos arrived for this order: this one wasn't read"),
  pago_en_partes: t("It may be a payment in parts: check the other receipts"),
  otro_comprobante_en_duda: t("Another receipt for this order is in doubt and may be the same transfer"),
}));

export function motivosEnPalabras(match: Record<string, unknown>): string[] {
  const motivos = Array.isArray(match.motivos) ? match.motivos : [];
  const textos = motivos.filter((m): m is string => typeof m === "string").map((m) => MOTIVOS[m] ?? t("Other reason"));
  return [...new Set(textos)];
}

/** Lo que leyó la visión; la cuenta, solo en sus últimos 4 dígitos. */
export function datosLeidos(leido: Record<string, unknown>, monto: (n: number) => string): { label: string; valor: string }[] {
  const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const estado = texto(leido.estado);
  const cuenta = texto(leido.cuenta_destino);
  const datos: [string, string | null][] = [
    [t("Amount"), typeof leido.monto === "number" ? monto(leido.monto) : null],
    [t("Date"), texto(leido.fecha)?.replace("T", " ") ?? null],
    [t("Status"), estado && ({ exitoso: t("Successful"), pendiente: t("In progress"), rechazado: t("Failed") }[estado] ?? t("No data"))],
    [t("Bank"), texto(leido.banco)],
    [t("Account"), cuenta && t("ending in {cuenta}", { cuenta: cuenta.slice(-4) })],
    [t("Reference"), texto(leido.referencia)],
  ];
  return datos.flatMap(([label, valor]) => (valor ? [{ label, valor }] : []));
}

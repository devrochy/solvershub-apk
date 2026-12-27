import type { EstadoPedido, OrderOut } from "./api";

/** Pedidos contra entrega de la tienda que esperan al negocio (HU-TDA-13). El servidor decide cuáles son. */
export type PedidoPorConfirmar = Pick<
  OrderOut,
  "status" | "origin" | "payment_status" | "awaiting_confirmation" | "can_reopen_and_confirm" | "expires_at" | "confirmed_at"
>;

export function esperaConfirmacion(p: PedidoPorConfirmar): boolean {
  return Boolean(p.awaiting_confirmation || p.can_reopen_and_confirm);
}

const dos = (n: number) => String(n).padStart(2, "0");

export function explicacionDeConfirmar(p: PedidoPorConfirmar, ahora: Date = new Date()): string {
  if (p.can_reopen_and_confirm) {
    return "Este pedido venció antes de que lo confirmaras y sus productos volvieron al inventario. Si todavía hay unidades, puedes recuperarlo.";
  }
  const vence = p.expires_at ? new Date(p.expires_at) : null;
  if (vence && vence <= ahora) return "El plazo para confirmarlo ya pasó y está por vencer. Si lo vas a atender, confírmalo ahora.";
  const base = "Llegó de tu tienda y se paga al entregar. Confírmalo si lo vas a despachar.";
  if (!vence) return base;
  const dia = vence.toDateString() === ahora.toDateString() ? "hoy" : `el ${dos(vence.getDate())}/${dos(vence.getMonth() + 1)}`;
  return `${base} Tienes hasta ${dia} a las ${dos(vence.getHours())}:${dos(vence.getMinutes())}.`;
}

/** A qué estados se puede pasar. En la tienda no se ofrece lo que el servidor rechazaría. */
export function estadosPosibles(p: PedidoPorConfirmar, todos: readonly EstadoPedido[]): EstadoPedido[] {
  if (p.origin !== "tienda") return todos.filter((e) => e !== p.status).slice(0, 3);
  const listo = p.payment_status === "pagado" || Boolean(p.confirmed_at);
  if (p.status === "abierto") return listo ? ["despachado", "cancelado"] : ["cancelado"];
  if (p.status === "despachado") return ["entregado", "cancelado"];
  if (p.status === "cancelado" || p.status === "expirado") return p.payment_status === "devuelto" ? [] : ["abierto"];
  return [];
}

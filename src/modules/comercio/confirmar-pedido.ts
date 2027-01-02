import type { OrderOut } from "./api";
import { t } from "@/core/i18n";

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
    return t("This order expired before you confirmed it and its products went back to stock. If there are still units, you can recover it.");
  }
  const vence = p.expires_at ? new Date(p.expires_at) : null;
  if (vence && vence <= ahora) return t("The time to confirm it has passed and it's about to expire. If you're going to fulfill it, confirm it now.");
  const base = t("It came from your store and is paid on delivery. Confirm it if you're going to ship it.");
  if (!vence) return base;
  const dia = vence.toDateString() === ahora.toDateString() ? "hoy" : t("{dos2}/{dos}", { dos: dos(vence.getDate()), dos2: dos(vence.getMonth() + 1) });
  return t("{base} You have until {dia} at {dos}:{dos2}.", { base, dia, dos: dos(vence.getHours()), dos2: dos(vence.getMinutes()) });
}

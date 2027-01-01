import type { components } from "@core/api/schema";
import type { OrderDetailOut, OrderOut } from "./api";
import { esperaConfirmacion } from "./confirmar-pedido";
import { pedidoCerrado } from "./pedido";
import { leerPrecio } from "./precio";
import { localized, t } from "@/core/i18n";

/**
 * Cobrar un pedido a mano, cancelarlo y devolver productos (HU-MOS-02 y HU-MOS-03). Mismas reglas y textos que el panel
 * (`lib/cobro-y-devolucion.ts`): el servidor calcula el cambio, el valor devuelto y el inventario.
 */

type Esquemas = components["schemas"];
export type CuerpoDelCobro = Esquemas["EstadoDePagoIn"];
export type CuerpoDeCancelacion = Esquemas["CancelarPedidoIn"];
export type CuerpoDeDevolucion = Esquemas["DevolucionIn"];
export type MotivoDeCancelacion = NonNullable<CuerpoDeCancelacion["motivo"]>;
export type MotivoDeDevolucion = NonNullable<CuerpoDeDevolucion["motivo"]>;
export type MetodoDeCobro = NonNullable<CuerpoDelCobro["metodo"]>;
export type Devolucion = Esquemas["OrderReturnOut"];

export const MOTIVOS_DE_CANCELACION: Record<MotivoDeCancelacion, string> = localized(() => ({
  cliente_desistio: t("The customer changed their mind"),
  sin_stock: t("Out of stock||motivo-de-cancelacion"),
  error_captura: t("Entered by mistake"),
  otro: t("Another reason"),
}));

export const MOTIVOS_DE_DEVOLUCION: Record<MotivoDeDevolucion, string> = localized(() => ({
  producto_danado: t("Damaged product"),
  producto_equivocado: t("Wrong product"),
  cliente_desistio: t("The customer changed their mind"),
  otro: t("Another reason"),
}));

/** Un pago en revisión se resuelve aparte, y uno de la tienda sin confirmar todavía no se cobra. */
export function sePuedeCobrar(p: OrderOut): boolean {
  return !pedidoCerrado(p.status) && (p.payment_status === "pendiente" || p.payment_status === "rechazado") && !esperaConfirmacion(p);
}

/** Se devuelve lo ya cobrado; la contraentrega se cobra al entregarla. */
export function sePuedeDevolver(p: OrderDetailOut): boolean {
  if (pedidoCerrado(p.status)) return false;
  const cobrado = p.payment_method === "efectivo_contraentrega" ? p.status === "entregado" : ["pagado", "devuelto"].includes(p.payment_status);
  return cobrado && p.line_items.some((l) => porDevolver(l) > 0);
}

export function porDevolver(l: OrderOut["line_items"][number]): number {
  return l.id ? Math.max(0, l.quantity - (l.returned_quantity ?? 0)) : 0;
}

export type Cobro = { metodo: MetodoDeCobro; referencia: string; recibido: string };

/** Lo que falta para registrar el pago; `null` si está listo. */
export function faltaParaCobrar(c: Cobro, total: number): string | null {
  if (c.metodo !== "efectivo") return c.referencia.trim() ? null : t("Enter the payment reference.");
  const recibido = leerPrecio(c.recibido);
  if (recibido === undefined || recibido === null) return t("Enter the amount received.");
  return recibido < total ? t("The amount received is less than the order total.") : null;
}

/** El servidor rechaza un valor recibido en los métodos que no son efectivo. */
export function cuerpoDelCobro(c: Cobro): CuerpoDelCobro {
  return c.metodo === "efectivo"
    ? { accion: "marcar_pagado", nota: "", referencia: "", metodo: c.metodo, recibido: String(leerPrecio(c.recibido) ?? 0) }
    : { accion: "marcar_pagado", nota: "", metodo: c.metodo, referencia: c.referencia.trim() };
}

export type Motivo<M extends string> = { motivo: M | null; nota: string };

export function faltaElMotivo(m: Motivo<string>): string | null {
  if (!m.motivo) return t("Choose the reason.");
  return m.motivo === "otro" && !m.nota.trim() ? t("Enter the reason.") : null;
}

export const cuerpoDelMotivo = <M extends string>(m: Motivo<M>) => ({ motivo: m.motivo, ...(m.nota.trim() ? { nota: m.nota.trim() } : {}) });

/** Lo que se va a devolver, sin pasar de lo que queda: otra persona pudo devolver lo mismo con el formulario abierto. */
export function renglonesPorDevolver(p: OrderDetailOut, cantidades: Record<string, number>): CuerpoDeDevolucion["items"] {
  return p.line_items.flatMap((l) => {
    const quantity = Math.min((l.id && cantidades[l.id]) || 0, porDevolver(l));
    return l.id && quantity > 0 ? [{ order_item_id: l.id, quantity }] : [];
  });
}

/** Por qué se cerró. El servidor lo guarda en español: con un motivo del catálogo se arma en el idioma de la persona. */
export function motivoDelCierre(p: Pick<OrderOut, "cancel_reason" | "status_reason">): string | null {
  const motivo = p.cancel_reason && p.cancel_reason !== "otro" ? MOTIVOS_DE_CANCELACION[p.cancel_reason as MotivoDeCancelacion] : undefined;
  if (!motivo) return p.status_reason ?? null;
  const corte = p.status_reason?.indexOf(": ") ?? -1;
  return corte < 0 ? motivo : `${motivo}: ${p.status_reason?.slice(corte + 2)}`;
}

/** Cómo quedó el inventario con una devolución; `null` si volvió todo. */
export function avisoDeInventario(d: Devolucion): string | null {
  if (d.items.some((i) => i.restocked === null)) {
    return t("We don't know how many of these units had left your stock. Adjust it by hand.");
  }
  const [devueltas, repuestas] = [d.items.reduce((s, i) => s + i.quantity, 0), d.items.reduce((s, i) => s + (i.restocked ?? 0), 0)];
  return repuestas < devueltas
    ? t("{repuestas} of {devueltas} units went back to stock: the rest had been sold without stock.", { repuestas, devueltas })
    : null;
}

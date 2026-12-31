import type { ClienteAdmin } from "@core/api/admin";
import type { components } from "@core/api/schema";

export type OrderOut = components["schemas"]["OrderOut"];
/** Un pedido con el contacto del comprador de la tienda, que la lista no lleva (HU-TDA-07). */
export type OrderDetailOut = components["schemas"]["OrderDetailOut"];
/** Los comprobantes de transferencia de un pedido y lo que se leyó de cada uno (HU-COM-22). */
export type ComprobantesOut = components["schemas"]["ComprobantesOut"];
export type ComprobanteOut = components["schemas"]["ComprobanteOut"];
export type ProductOut = components["schemas"]["ProductOut"];
export type PromotionOut = components["schemas"]["PromotionOut"];
export type CategoryOut = components["schemas"]["CategoryOut"];

export const ESTADOS_PEDIDO = ["abierto", "despachado", "entregado", "cancelado", "expirado"] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];

export async function cargarPedidos(api: ClienteAdmin): Promise<OrderOut[]> {
  return api.get<OrderOut[]>("/pack/commerce/orders");
}

export async function cargarPedido(api: ClienteAdmin, id: string): Promise<OrderDetailOut> {
  return api.get<OrderDetailOut>(`/pack/commerce/orders/${id}`);
}

export async function cambiarEstadoPedido(
  api: ClienteAdmin,
  id: string,
  status: EstadoPedido,
): Promise<void> {
  await api.post(`/pack/commerce/orders/${id}/status`, { status });
}

/** HU-TDA-13: aceptar un pedido contra entrega de la tienda. `reabrir` recupera uno vencido si hay stock. */
export async function confirmarPedido(api: ClienteAdmin, id: string, reabrir: boolean): Promise<void> {
  await api.post(`/pack/commerce/orders/${id}/confirm`, { reabrir });
}

export async function rechazarPedido(api: ClienteAdmin, id: string, motivo: string): Promise<void> {
  await api.post(`/pack/commerce/orders/${id}/status`, { status: "cancelado", motivo });
}

export async function cargarComprobantes(api: ClienteAdmin, id: string): Promise<ComprobantesOut> {
  return api.get<ComprobantesOut>(`/pack/commerce/orders/${id}/payment-proofs`);
}

const conClave = (clave: string) => ({ "Idempotency-Key": clave });

/** HU-MOS-02: cómo pagó el cliente. La misma clave no cobra dos veces. */
export async function registrarCobro(api: ClienteAdmin, id: string, cuerpo: components["schemas"]["EstadoDePagoIn"], clave: string): Promise<void> {
  await api.post(`/pack/commerce/orders/${id}/payment-status`, cuerpo, conClave(clave));
}

/** HU-MOS-03: cancelar con motivo un pedido sin entregar; sus productos vuelven al inventario. */
export async function cancelarPedido(api: ClienteAdmin, id: string, cuerpo: components["schemas"]["CancelarPedidoIn"], clave: string): Promise<void> {
  await api.post(`/pack/commerce/orders/${id}/cancel`, cuerpo, conClave(clave));
}

/** HU-MOS-03: devolver parte de un pedido ya cobrado. */
export async function devolverProductos(api: ClienteAdmin, id: string, cuerpo: components["schemas"]["DevolucionIn"], clave: string): Promise<void> {
  await api.post(`/pack/commerce/orders/${id}/returns`, cuerpo, conClave(clave));
}

/** Decisión de una persona sobre el pago (HU-COM-22, HU-TDA-06): el servidor guarda quién, cuándo y la nota. */
export async function resolverPago(
  api: ClienteAdmin,
  id: string,
  cuerpo: Pick<components["schemas"]["EstadoDePagoIn"], "accion" | "nota" | "proof_id">,
): Promise<void> {
  await api.post(`/pack/commerce/orders/${id}/payment-status`, cuerpo);
}

export async function cargarProductos(api: ClienteAdmin): Promise<ProductOut[]> {
  return api.get<ProductOut[]>("/pack/commerce/products");
}

export async function cargarPromociones(api: ClienteAdmin): Promise<PromotionOut[]> {
  return api.get<PromotionOut[]>("/pack/commerce/promotions");
}

export async function cargarCategorias(api: ClienteAdmin): Promise<CategoryOut[]> {
  return api.get<CategoryOut[]>("/pack/commerce/categories");
}

export async function alternarPromocion(api: ClienteAdmin, id: string): Promise<void> {
  await api.post(`/pack/commerce/promotions/${id}/toggle`);
}

// ---------------- HU-APP-20 · escrituras móviles ----------------

export async function crearProducto(
  api: ClienteAdmin,
  datos: { name: string; price?: number; image_url?: string },
): Promise<void> {
  await api.post("/pack/commerce/products", {
    name: datos.name,
    price: datos.price,
    ...(datos.image_url ? { image_url: datos.image_url } : {}),
  });
}

/**
 * Edición desde la app (HU-CRM-01): nombre, precio y foto. La API reemplaza descripción,
 * categoría y stock con lo que reciba, así que se reenvían los del producto tal cual.
 * `image_url: ""` quita la foto; sin `image_url` la foto queda como está (HU-CRM-30).
 */
export async function editarProducto(
  api: ClienteAdmin,
  producto: ProductOut,
  cambios: { name: string; price?: number; image_url?: string },
): Promise<void> {
  const variante = producto.variants[0];
  await api.post("/pack/commerce/products", {
    product_id: producto.id,
    name: cambios.name,
    description: producto.description,
    category_id: producto.category_id,
    sku: variante?.sku ?? "",
    price: cambios.price ?? producto.price,
    stock: variante?.stock ?? 0,
    // Igual a `stock`: el servidor no toca el inventario, aunque se haya vendido mientras se editaba (ADR-0235).
    stock_visto: variante?.stock ?? 0,
    ...(cambios.image_url === undefined ? {} : { image_url: cambios.image_url }),
  });
}

/**
 * HU-MOS-01: venta de mostrador. El servidor calcula precios y totales; la `Idempotency-Key` hace que un
 * reintento por red devuelva el pedido ya creado en lugar de duplicar la venta y el descuento de stock.
 */
export interface CuerpoDeVenta {
  items: { variant_id: string; quantity: number }[];
  payment_method: string;
  discount: string;
  customer?: { name: string; phone?: string; email?: string };
  sell_without_stock?: boolean;
}

export async function crearPedidoDeMostrador(
  api: ClienteAdmin,
  cuerpo: CuerpoDeVenta,
  claveDeIdempotencia: string,
): Promise<OrderOut> {
  return api.post<OrderOut>("/pack/commerce/orders", cuerpo, { "Idempotency-Key": claveDeIdempotencia });
}

export async function crearCategoria(
  api: ClienteAdmin,
  datos: { name: string },
): Promise<void> {
  await api.post("/pack/commerce/categories", { name: datos.name });
}

export async function crearPromocion(
  api: ClienteAdmin,
  datos: { type: string },
): Promise<void> {
  await api.post("/pack/commerce/promotions", { type: datos.type, active: true });
}

// ---------------- Cierre de réplica: resumen del comercio ----------------

export interface KpiComercio {
  leads: number;
  products: number;
  promotions: number;
  orders: number;
}

export async function cargarResumenComercio(api: ClienteAdmin): Promise<KpiComercio> {
  const res = await api.get<{ kpi: KpiComercio }>("/pack/commerce/dashboard");
  return res.kpi;
}

// ---------------------------------------------------------------- avisos de seguimiento (HU-CRM-22)
/** Ajustes del pack de Ventas que gobiernan los recordatorios de seguimiento y el resumen diario. */
export interface AvisosDeSeguimiento {
  seguimiento_recordatorios: boolean;
  seguimiento_resumen_diario: boolean;
  /** Hora del negocio (0-19) desde la que sale el resumen. */
  seguimiento_resumen_hora: number;
}

export const HORA_DEL_RESUMEN_MAX = 19;

/**
 * Los avisos de seguimiento son de Captar leads, del core desde ADR-0193 (HU-AOS-70): su config ya no está en la de
 * comercio. El servidor no devuelve los secretos del intake y los conserva si no llegan.
 */
export const CONFIG_DE_CAPTAR_LEADS = "/admin/captar-leads/config";

interface ConfigCaptarLeads {
  values: Record<string, unknown>;
}

/** Lee los valores completos de la configuración: el guardado necesita todos para no reponer defaults. */
export async function cargarConfigDeCaptarLeads(api: ClienteAdmin): Promise<Record<string, unknown>> {
  const config = await api.get<ConfigCaptarLeads>(CONFIG_DE_CAPTAR_LEADS);
  return config.values ?? {};
}

export function avisosDeConfig(values: Record<string, unknown>): AvisosDeSeguimiento {
  const hora = Number(values.seguimiento_resumen_hora);
  return {
    seguimiento_recordatorios: values.seguimiento_recordatorios !== false,
    seguimiento_resumen_diario: values.seguimiento_resumen_diario !== false,
    seguimiento_resumen_hora: Number.isInteger(hora) && hora >= 0 && hora <= HORA_DEL_RESUMEN_MAX ? hora : 8,
  };
}

/** Guarda un ajuste sobre la configuración completa leída (los secretos los conserva el servidor). */
export async function guardarAvisosDeSeguimiento(
  api: ClienteAdmin,
  actual: Record<string, unknown>,
  cambio: Partial<AvisosDeSeguimiento>,
): Promise<Record<string, unknown>> {
  const config = await api.put<ConfigCaptarLeads>(CONFIG_DE_CAPTAR_LEADS, { values: { ...actual, ...cambio } });
  return config.values ?? { ...actual, ...cambio };
}

/** «8:00 a. m.», «12:00 p. m.» (0 = 12:00 a. m.). */
export function textoDeHora(hora: number): string {
  const h12 = hora % 12 === 0 ? 12 : hora % 12;
  return `${h12}:00 ${hora < 12 ? "a. m." : "p. m."}`;
}

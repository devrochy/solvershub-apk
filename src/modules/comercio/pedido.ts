import type { IconName } from "@shared/ui";
import type { components } from "@core/api/schema";
import type { ComprobanteOut, EstadoPedido, OrderOut } from "./api";
import { esperaConfirmacion, type PedidoPorConfirmar } from "./confirmar-pedido";

/** El pedido en palabras y lo que se puede hacer con él. Mismos textos y reglas que el panel (`lib/ventas.ts`). */

export type Etiqueta =
  | { label: string; tone: "neutral" }
  | { label: string; tone: "info" | "success" | "warning" | "danger"; icon: IconName };

const ESTADO: Record<string, Etiqueta> = {
  abierto: { label: "Por despachar", tone: "info", icon: "inventory" },
  despachado: { label: "En camino", tone: "neutral" },
  entregado: { label: "Entregado", tone: "success", icon: "check-circle" },
  cancelado: { label: "Cancelado", tone: "neutral" },
  expirado: { label: "Venció", tone: "neutral" },
};

/** «Por confirmar» antes que «Por despachar»: todavía no se puede enviar. */
export function etiquetaDelPedido(p: Pick<OrderOut, "status" | "awaiting_confirmation">): Etiqueta {
  if (p.awaiting_confirmation) return { label: "Por confirmar", tone: "warning", icon: "schedule" };
  return ESTADO[p.status] ?? { label: "Sin estado", tone: "neutral" };
}

const PAGO: Record<string, Etiqueta> = {
  pagado: { label: "Pagado", tone: "success", icon: "check-circle" },
  pendiente: { label: "Pago pendiente", tone: "warning", icon: "schedule" },
  en_revision: { label: "Pago en revisión", tone: "info", icon: "search" },
  rechazado: { label: "Pago rechazado", tone: "danger", icon: "error" },
  devuelto: { label: "Pago devuelto", tone: "neutral" },
};

export const etiquetaDelPago = (estado: string): Etiqueta => PAGO[estado] ?? { label: "Sin dato de pago", tone: "neutral" };

const METODO: Record<string, string> = {
  efectivo_contraentrega: "Efectivo al entregar",
  transferencia: "Transferencia",
  pago_en_linea: "Pago en línea",
  efectivo: "Efectivo",
  datafono: "Datáfono",
};
const ENTREGA: Record<string, string> = { domicilio: "A domicilio", recoger_en_tienda: "Recoge en la tienda" };
const ORIGEN: Record<string, string> = { tienda: "Tienda", agente: "Asistente", mostrador: "Mostrador" };

export const metodoDePago = (metodo: string): string => METODO[metodo] ?? "Otro medio de pago";
export const formaDeEntrega = (metodo: string): string => ENTREGA[metodo] ?? "Entrega por acordar";
export const origenDelPedido = (origen: string): string | null => ORIGEN[origen] ?? null;

export const nombreDelCliente = (p: Pick<OrderOut, "customer_name" | "delivery_full_name">): string =>
  p.customer_name || p.delivery_full_name || "Cliente sin nombre";

export const pedidoCerrado = (estado: string): boolean => estado === "cancelado" || estado === "expirado";

// ---------------------------------------------------------------- cambios de estado

export type CambioDeEstado = { estado: EstadoPedido; label: string };

const PASAR_A: Record<EstadoPedido, CambioDeEstado> = {
  abierto: { estado: "abierto", label: "Volver a por despachar" },
  despachado: { estado: "despachado", label: "Marcar como despachado" },
  entregado: { estado: "entregado", label: "Marcar como entregado" },
  cancelado: { estado: "cancelado", label: "Cancelar el pedido" },
  expirado: { estado: "expirado", label: "Marcar como vencido" },
};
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
    // Con el pago devuelto no se reabre: el servidor pide un pedido nuevo.
    return pedidoCerrado(p.status) && p.payment_status === "devuelto" ? todos.filter((c) => pedidoCerrado(c.estado)) : todos;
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

export const DECISIONES_DE_PAGO: Record<DecisionDePago, { label: string; efecto: string; ejemplo: string }> = {
  aceptar_pago: {
    label: "Aceptar el pago",
    efecto: "El pedido queda pagado. Si estaba cancelado o vencido, vuelve a quedar abierto para despacharlo.",
    ejemplo: "Por ejemplo: sí tenemos el producto y lo vamos a entregar.",
  },
  registrar_devolucion: {
    label: "Registrar la devolución",
    efecto: "Devuelve primero el dinero en tu pasarela o tu banco. Aquí queda registrado y no se puede deshacer.",
    ejemplo: "Por ejemplo: devuelto por la pasarela, no había unidades.",
  },
  no_llego: {
    label: "El pago no llegó",
    efecto: "El pago queda rechazado.",
    ejemplo: "Por ejemplo: no aparece en la cuenta.",
  },
};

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
  return cancela ? `${DECISIONES_DE_PAGO[d].efecto} El pedido queda cancelado.` : DECISIONES_DE_PAGO[d].efecto;
}

export function explicacionDelPago(p: PagoPorResolver): string {
  const cierre = p.status === "expirado" ? "vencido" : "cancelado";
  if (p.payment_status === "pagado") return `El cliente pagó y el pedido está ${cierre}. Si le devolviste el dinero, regístralo aquí.`;
  if (pedidoCerrado(p.status)) return `Hay un pago por revisar y el pedido está ${cierre}. Decide qué hacer con ese dinero.`;
  return "El pago necesita que lo revises. Compáralo con el total del pedido antes de aceptarlo.";
}

// ---------------------------------------------------------------- comprobantes (HU-COM-22)

export const RESULTADO: Record<ComprobanteOut["status"], Etiqueta> = {
  pagado: { label: "Coincide: pago confirmado", tone: "success", icon: "check-circle" },
  en_revision: { label: "En revisión", tone: "info", icon: "search" },
  rechazado: { label: "No coincide", tone: "danger", icon: "error" },
};

const MOTIVOS: Record<string, string> = {
  monto_ilegible: "No se lee el monto",
  monto_menor: "El monto es menor que el total",
  monto_mayor: "El monto es mayor que el total",
  transferencia_fallida: "El comprobante dice que la transferencia falló",
  estado_no_exitoso: "No dice que la transferencia se hizo",
  cuenta_no_coincide: "La cuenta no es una de las tuyas",
  sin_cuenta: "No se ve la cuenta que recibe",
  fecha_anterior: "La fecha es anterior al pedido",
  sin_fecha: "No se ve la fecha",
  duplicado: "Este comprobante ya se usó en otro pedido",
  lectura_dudosa: "La foto no se lee bien",
  ilegible: "No se pudo leer la foto",
  lectura_apagada: "La lectura automática está apagada",
  pedido_no_abierto: "El pedido ya estaba cancelado o vencido",
  sin_cuota: "No quedaban créditos para leer la foto",
  vision_no_disponible: "La lectura automática no está disponible",
  vision_no_respondio: "La lectura automática no respondió",
  muchas_fotos: "Llegaron muchas fotos de este pedido: esta no se leyó",
  pago_en_partes: "Puede ser un pago en partes: mira los demás comprobantes",
  otro_comprobante_en_duda: "Otro comprobante de este pedido está en duda y puede ser la misma transferencia",
};

export function motivosEnPalabras(match: Record<string, unknown>): string[] {
  const motivos = Array.isArray(match.motivos) ? match.motivos : [];
  const textos = motivos.filter((m): m is string => typeof m === "string").map((m) => MOTIVOS[m] ?? "Otro motivo");
  return [...new Set(textos)];
}

/** Lo que leyó la visión; la cuenta, solo en sus últimos 4 dígitos. */
export function datosLeidos(leido: Record<string, unknown>, monto: (n: number) => string): { label: string; valor: string }[] {
  const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const estado = texto(leido.estado);
  const cuenta = texto(leido.cuenta_destino);
  const datos: [string, string | null][] = [
    ["Monto", typeof leido.monto === "number" ? monto(leido.monto) : null],
    ["Fecha", texto(leido.fecha)?.replace("T", " ") ?? null],
    ["Estado", estado && ({ exitoso: "Exitosa", pendiente: "En proceso", rechazado: "Fallida" }[estado] ?? "Sin dato")],
    ["Entidad", texto(leido.banco)],
    ["Cuenta", cuenta && `terminada en ${cuenta.slice(-4)}`],
    ["Referencia", texto(leido.referencia)],
  ];
  return datos.flatMap(([label, valor]) => (valor ? [{ label, valor }] : []));
}

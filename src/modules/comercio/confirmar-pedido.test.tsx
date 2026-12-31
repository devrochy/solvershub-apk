jest.mock("expo-secure-store");
jest.mock("expo-crypto", () => ({ randomUUID: () => "clave-test" }));
jest.mock("@shared/navegacion-evento", () => ({ emitirNavegacion: jest.fn() }));

import { Alert, Linking } from "react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { AdminApiError } from "@core/api/admin";
import { emitirNavegacion } from "@shared/navegacion-evento";
import type { OrderOut } from "./api";
import { PedidoDetalleSheet } from "./components/PedidoDetalleSheet";
import { explicacionDeConfirmar } from "./confirmar-pedido";
import { decisionesDePago, motivosEnPalabras, otrosCambios, siguientePaso } from "./pedido";

const pedido = (campos: Partial<OrderOut> = {}): OrderOut => ({
  id: "o-1",
  public_order_number: "T-7",
  customer_id: "c-1",
  customer_name: "Ana",
  total: 50_000,
  status: "abierto",
  payment_status: "pendiente",
  payment_method: "efectivo_contraentrega",
  delivery_method: "domicilio",
  delivery_full_name: "Ana",
  delivery_address: "Calle 1",
  created_at: "2026-12-27T15:00:00Z",
  line_items: [{ name: "Café", quantity: 2, unit_price: 25_000 }],
  origin: "tienda",
  awaiting_confirmation: true,
  can_reopen_and_confirm: false,
  ...campos,
});
const post = jest.fn();
const get = jest.fn();
const api = { get, post, put: jest.fn(), patch: jest.fn(), del: jest.fn() };
const alCerrar = jest.fn();
const alCambiar = jest.fn();
const CONTACTO = { buyer_phone: "+573000000000", buyer_email: "ana@example.com", delivery_city: "Manizales", customer_visible: false };
const RUTA = "/pack/commerce/orders/o-1";
const CLAVE = { "Idempotency-Key": "clave-test" };

/** Lo que responde el servidor: el pedido y, si es por transferencia, sus comprobantes. */
let servidor: OrderOut;
let comprobantes: Record<string, unknown>[] = [];
const montar = async (p: OrderOut, props: Partial<Parameters<typeof PedidoDetalleSheet>[0]> = {}) => {
  servidor = p;
  const v = await render(
    <PedidoDetalleSheet
      pedidoId="o-1"
      inicial={p}
      api={api}
      puedeEscribir
      puedeVerClientes
      alCerrar={alCerrar}
      alCambiar={alCambiar}
      {...props}
    />,
  );
  await waitFor(() => expect(get).toHaveBeenCalledWith(RUTA));
  await waitFor(() => expect(v.queryByLabelText("Cargando el contacto")).toBeNull());
  return v;
};

beforeEach(() => {
  jest.clearAllMocks();
  comprobantes = [];
  post.mockReset().mockResolvedValue(undefined);
  get.mockReset().mockImplementation((ruta: string) =>
    ruta.endsWith("/payment-proofs")
      ? Promise.resolve({ order_id: "o-1", payment_status: servidor.payment_status, payment_method: servidor.payment_method, payment_status_changed_at: null, payment_status_reason: null, items: comprobantes })
      : Promise.resolve({ ...servidor, ...CONTACTO }),
  );
});

describe("confirmar un pedido de la tienda (HU-TDA-13)", () => {
  it("muestra el contacto del comprador para comprobarlo antes de confirmar (HU-TDA-07)", async () => {
    const abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const p = await montar(pedido());
    await waitFor(() => expect(p.getByText("+573000000000")).toBeTruthy());
    expect(p.getByText("ana@example.com")).toBeTruthy();
    expect(p.getByText("A domicilio: Calle 1, Manizales")).toBeTruthy();
    // Un comprador sin compra confirmada todavía no tiene ficha.
    expect(p.queryByTestId("pedido-ver-cliente")).toBeNull();
    await fireEvent.press(p.getByText("Llamar"));
    expect(abrir).toHaveBeenCalledWith("tel:+573000000000");
    await fireEvent.press(p.getByText("WhatsApp"));
    expect(abrir).toHaveBeenLastCalledWith("https://wa.me/573000000000?text=Hola%20Ana");
  });

  it("si el detalle no carga, se ve el de la lista y se puede confirmar igual", async () => {
    get.mockRejectedValue(new TypeError("Network request failed"));
    const p = await montar(pedido());
    await waitFor(() => expect(p.getByText(/No pudimos cargar el contacto/)).toBeTruthy());
    await fireEvent.press(p.getByTestId("pedido-enviar"));
    // No se pudo releer: se cierra en lugar de ofrecer otra vez lo que ya se hizo.
    await waitFor(() => expect(alCerrar).toHaveBeenCalled());
    expect(alCambiar).toHaveBeenCalled();
  });

  it("confirma y ofrece el paso siguiente", async () => {
    const p = await montar(pedido());
    post.mockImplementation(() => {
      servidor = pedido({ awaiting_confirmation: false, confirmed_at: "2026-12-27T16:00:00Z" });
      return Promise.resolve();
    });
    await fireEvent.press(p.getByTestId("pedido-enviar"));
    await waitFor(() => expect(p.getByTestId("pedido-siguiente")).toBeTruthy());
    expect(post).toHaveBeenCalledWith(`${RUTA}/confirm`, { reabrir: false });
    expect(p.getByText("Marcar como despachado")).toBeTruthy();
    expect(p.getByText(/^Confirmado:/)).toBeTruthy();
    expect(alCambiar).toHaveBeenCalled();
    expect(alCerrar).not.toHaveBeenCalled();
  });

  it("rechazar exige el motivo", async () => {
    const p = await montar(pedido());
    await fireEvent.press(p.getByTestId("pedido-rechazar"));
    await fireEvent.press(p.getByTestId("pedido-rechazo-enviar"));
    expect(post).not.toHaveBeenCalled();
    await fireEvent.changeText(p.getByTestId("pedido-rechazo-motivo"), " No llegamos allá ");
    await fireEvent.press(p.getByTestId("pedido-rechazo-enviar"));
    await waitFor(() => expect(post).toHaveBeenCalledWith(`${RUTA}/status`, { status: "cancelado", motivo: "No llegamos allá" }));
  });

  it("uno vencido se reabre; si no hay unidades, lo dice y recarga sin cerrar", async () => {
    post.mockRejectedValue(new AdminApiError(409, "out_of_stock", "Ya no hay unidades suficientes."));
    const p = await montar(pedido({ status: "expirado", awaiting_confirmation: false, can_reopen_and_confirm: true }));
    expect(p.queryByTestId("pedido-rechazar")).toBeNull();
    await fireEvent.press(p.getByTestId("pedido-enviar"));
    await waitFor(() => expect(p.getByText("Ya no hay unidades suficientes.")).toBeTruthy());
    expect(post).toHaveBeenCalledWith(`${RUTA}/confirm`, { reabrir: true });
    expect(alCambiar).toHaveBeenCalled();
    expect(alCerrar).not.toHaveBeenCalled();
  });

  it("sin conexión no deja nada en cola: pide reintentar", async () => {
    post.mockRejectedValue(new TypeError("Network request failed"));
    const p = await montar(pedido());
    await fireEvent.press(p.getByTestId("pedido-enviar"));
    await waitFor(() => expect(p.getByText(/Necesitas conexión/)).toBeTruthy());
    expect(alCambiar).not.toHaveBeenCalled();
  });

  it("dice hasta cuándo", () => {
    const vence = new Date(2026, 11, 28, 10, 5);
    expect(explicacionDeConfirmar(pedido({ expires_at: vence.toISOString() }), new Date(2026, 11, 27))).toContain("hasta el 28/12 a las 10:05");
    expect(explicacionDeConfirmar(pedido({ expires_at: vence.toISOString() }), new Date(2026, 11, 29))).toContain("ya pasó");
  });
});

describe("detalle de un pedido", () => {
  const delAgente = (c: Partial<OrderOut> = {}) => pedido({ origin: "agente", awaiting_confirmation: false, ...c });

  it("muestra productos, descuento, total, entrega y pago, y lleva a la ficha del cliente", async () => {
    const p = await montar(delAgente({ total: 45_000, delivery_full_name: "Luis" }));
    get.mockResolvedValue({ ...servidor, ...CONTACTO, customer_visible: true });
    expect(p.getByText("Asistente")).toBeTruthy();
    expect(p.getByText("2 × Café ($ 25.000 c/u)")).toBeTruthy();
    expect(p.getByText("Descuentos")).toBeTruthy();
    expect(p.getByTestId("pedido-total").props.children).toBe("$ 45.000");
    expect(p.getByText("Recibe Luis")).toBeTruthy();
    expect(p.getByText("Efectivo al entregar")).toBeTruthy();
    await fireEvent.press(p.getByTestId("pedido-siguiente"));
    await waitFor(() => expect(post).toHaveBeenCalledWith(`${RUTA}/status`, { status: "despachado" }));
    await fireEvent.press(await p.findByTestId("pedido-ver-cliente"));
    expect(emitirNavegacion).toHaveBeenCalledWith({ tab: "conversaciones", pestana: "leads", cliente: "c-1" });
    expect(alCerrar).toHaveBeenCalled();
  });

  it("abre uno que no está en la lista, y dice si ya no existe", async () => {
    const p = await montar(delAgente(), { inicial: undefined });
    await waitFor(() => expect(p.getByText("Pedido T-7")).toBeTruthy());
    get.mockRejectedValue(new AdminApiError(404, "not_found", "Pedido no encontrado."));
    const otro = await montar(delAgente(), { inicial: undefined });
    await waitFor(() => expect(otro.getByText("No encontramos este pedido.")).toBeTruthy());
  });

  it("cancelar pide el motivo y se puede dejar sin hacer (HU-MOS-03)", async () => {
    const p = await montar(delAgente());
    await fireEvent.press(await p.findByTestId("pedido-mas-acciones"));
    await fireEvent.press(p.getByTestId("pedido-a-cancelado"));
    await fireEvent.press(p.getByTestId("cancelacion-enviar"));
    expect(post).not.toHaveBeenCalled();
    await fireEvent.press(p.getByTestId("cancelacion-volver"));
    expect(p.getByTestId("pedido-siguiente")).toBeTruthy();
    await fireEvent.press(p.getByTestId("pedido-a-cancelado"));
    await fireEvent.press(p.getByTestId("cancelacion-motivo-otro"));
    // «Otro» sin decir cuál no basta.
    await fireEvent.press(p.getByTestId("cancelacion-enviar"));
    expect(post).not.toHaveBeenCalled();
    await fireEvent.changeText(p.getByTestId("cancelacion-nota"), " Cerramos ");
    await fireEvent.press(p.getByTestId("cancelacion-enviar"));
    await waitFor(() => expect(post).toHaveBeenCalledWith(`${RUTA}/cancel`, { motivo: "otro", nota: "Cerramos" }, CLAVE));
  });

  it("mientras carga no deja actuar sobre lo que decía la lista", async () => {
    let llegar: (p: unknown) => void = () => undefined;
    get.mockReturnValue(new Promise((ok) => (llegar = ok)));
    const viejo = delAgente();
    const p = await montar(viejo);
    await fireEvent.press(p.getByTestId("pedido-siguiente"));
    expect(p.queryByTestId("pedido-mas-acciones")).toBeNull();
    expect(post).not.toHaveBeenCalled();
    llegar({ ...viejo, ...CONTACTO, status: "entregado" });
    await waitFor(() => expect(p.getByText("Entregado")).toBeTruthy());
    expect(p.queryByTestId("pedido-siguiente")).toBeNull();
  });

  it("si no se actualizó, avisa y deja reintentar; si ya no existe, no ofrece nada", async () => {
    get.mockRejectedValueOnce(new TypeError("Network request failed"));
    const p = await montar(delAgente());
    await fireEvent.press(await p.findByTestId("pedido-reintentar"));
    await waitFor(() => expect(p.queryByTestId("pedido-sin-cargar")).toBeNull());
    expect(get).toHaveBeenCalledTimes(2);
    get.mockRejectedValue(new AdminApiError(404, "not_found", "Pedido no encontrado."));
    const otro = await montar(delAgente());
    await waitFor(() => expect(otro.getByText("No encontramos este pedido.")).toBeTruthy());
    expect(otro.queryByTestId("pedido-siguiente")).toBeNull();
    expect(otro.queryByTestId("pedido-mas-acciones")).toBeNull();
  });

  it("si se cierra a mitad de un envío que falla, el error se avisa igual", async () => {
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const p = await montar(delAgente());
    let fallar: (e: Error) => void = () => undefined;
    post.mockReturnValue(new Promise((_, no) => (fallar = no)));
    await fireEvent.press(p.getByTestId("pedido-siguiente"));
    await waitFor(() => expect(post).toHaveBeenCalled());
    await fireEvent.press(p.getByTestId("pedido-detalle-cerrar"));
    expect(alCerrar).toHaveBeenCalled();
    await p.unmount();
    fallar(new AdminApiError(409, "not_confirmed", "Primero confirma el pedido."));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Pedido T-7", "Primero confirma el pedido."));
    alerta.mockRestore();
  });

  it("con solo lectura se ve todo y no se ofrece cambiar nada", async () => {
    comprobantes = [{ id: "cp-1", status: "en_revision", image_url: null, extracted: {}, match: {}, review_note: null, reviewed_at: null, created_at: "2026-12-27T15:00:00Z" }];
    const p = await montar(delAgente({ payment_method: "transferencia", payment_status: "en_revision" }), { puedeEscribir: false });
    await waitFor(() => expect(p.getByTestId("comprobante")).toBeTruthy());
    for (const id of ["pedido-siguiente", "pedido-mas-acciones", "comprobante-confirmar", "comprobante-rechazar"]) {
      expect(p.queryByTestId(id)).toBeNull();
    }
    const deTienda = await montar(pedido(), { puedeEscribir: false });
    expect(deTienda.queryByTestId("pedido-enviar")).toBeNull();
  });

  it("solo se ofrece lo que el servidor acepta", () => {
    const cambios = (c: Partial<OrderOut>) => {
      const p = pedido({ awaiting_confirmation: false, ...c });
      return [siguientePaso(p)?.estado ?? null, otrosCambios(p).map((x) => x.estado)];
    };
    expect(cambios({})).toEqual([null, ["cancelado"]]);
    expect(cambios({ awaiting_confirmation: true })).toEqual([null, []]);
    expect(cambios({ confirmed_at: "2026-12-27T16:00:00Z" })).toEqual(["despachado", ["entregado", "cancelado"]]);
    expect(cambios({ status: "despachado" })[1]).toEqual(["cancelado"]);
    expect(cambios({ status: "entregado" })).toEqual([null, []]);
    expect(cambios({ status: "cancelado", payment_status: "devuelto" })).toEqual([null, []]);
    expect(cambios({ origin: "agente" })).toEqual(["despachado", ["entregado", "cancelado", "expirado"]]);
    expect(cambios({ origin: "agente", status: "cancelado", payment_status: "devuelto" })).toEqual([null, []]);
    // Lo entregado no se cancela ni se vence: se devuelve (HU-MOS-03).
    expect(cambios({ origin: "agente", status: "entregado" })).toEqual([null, ["abierto", "despachado"]]);
  });
});

describe("pagos del pedido", () => {
  const transferencia = (c: Partial<OrderOut> = {}) =>
    pedido({ origin: "agente", awaiting_confirmation: false, payment_method: "transferencia", ...c });
  const enRevision = {
    id: "cp-1",
    status: "en_revision",
    image_url: "https://api.test/cp.jpg",
    extracted: { monto: 40_000, cuenta_destino: "123456789" },
    match: { motivos: ["monto_menor"] },
    review_note: null,
    reviewed_at: null,
    created_at: "2026-12-27T15:00:00Z",
  };

  it("muestra lo que se leyó del comprobante y lo confirma (HU-COM-22)", async () => {
    comprobantes = [enRevision];
    const p = await montar(transferencia({ payment_status: "en_revision" }));
    await waitFor(() => expect(p.getByText("Monto: $ 40.000")).toBeTruthy());
    expect(p.getByText("Cuenta: terminada en 6789")).toBeTruthy();
    expect(p.getByText("• El monto es menor que el total")).toBeTruthy();
    await fireEvent.press(p.getByTestId("comprobante-confirmar"));
    await waitFor(() => expect(post).toHaveBeenCalledWith(`${RUTA}/payment-status`, { accion: "confirmar", nota: "", proof_id: "cp-1" }));
  });

  it("rechazarlo exige el motivo", async () => {
    comprobantes = [enRevision];
    const p = await montar(transferencia({ payment_status: "en_revision" }));
    await fireEvent.press(await p.findByTestId("comprobante-rechazar"));
    await fireEvent.press(p.getByTestId("comprobante-enviar"));
    expect(post).not.toHaveBeenCalled();
    await fireEvent.changeText(p.getByTestId("comprobante-motivo"), "No coincide");
    await fireEvent.press(p.getByTestId("comprobante-enviar"));
    await waitFor(() => expect(post).toHaveBeenCalledWith(`${RUTA}/payment-status`, { accion: "rechazar", nota: "No coincide", proof_id: "cp-1" }));
  });

  it("decide sobre el que está en revisión aunque después llegara otro que no sirvió", async () => {
    comprobantes = [{ ...enRevision, id: "cp-2", status: "rechazado" }, enRevision];
    const p = await montar(transferencia({ payment_status: "en_revision" }));
    await fireEvent.press(await p.findByTestId("comprobante-confirmar"));
    await waitFor(() => expect(post).toHaveBeenCalledWith(`${RUTA}/payment-status`, { accion: "confirmar", nota: "", proof_id: "cp-1" }));
  });

  it("ya pagado, muestra el más reciente y no «En revisión» por otro que quedó pendiente", async () => {
    comprobantes = [{ ...enRevision, id: "cp-2", status: "pagado" }, enRevision];
    const p = await montar(transferencia({ payment_status: "pagado" }));
    await waitFor(() => expect(p.getByText("Coincide: pago confirmado")).toBeTruthy());
    expect(p.queryByText("En revisión")).toBeNull();
    expect(p.queryByTestId("comprobante-confirmar")).toBeNull();
  });

  it("marcar pagado uno en revisión sin comprobante pide el motivo que exige el servidor", async () => {
    const p = await montar(transferencia({ payment_status: "en_revision" }));
    await fireEvent.press(await p.findByTestId("comprobante-marcar-pagado"));
    await fireEvent.changeText(p.getByTestId("marcar-pagado-motivo"), "Está en el banco");
    await fireEvent.press(p.getByTestId("marcar-pagado-enviar"));
    await waitFor(() => expect(post).toHaveBeenCalledWith(`${RUTA}/payment-status`, { accion: "marcar_pagado", nota: "Está en el banco", proof_id: null }));
  });

  it("sin comprobante y pendiente, se cobra solo con «Registrar pago»", async () => {
    const p = await montar(transferencia());
    await waitFor(() => expect(p.getByText(/Todavía no hay comprobante|Aún no/)).toBeTruthy());
    expect(p.queryByTestId("comprobante-marcar-pagado")).toBeNull();
    expect(p.getByTestId("pedido-cobrar")).toBeTruthy();
  });

  it("un pago en revisión se resuelve con su motivo (HU-TDA-06)", async () => {
    const p = await montar(pedido({ awaiting_confirmation: false, payment_method: "pago_en_linea", payment_status: "en_revision", status: "expirado" }));
    await fireEvent.press(p.getByTestId("pago-aceptar_pago"));
    await fireEvent.changeText(p.getByTestId("pago-motivo"), "Hay unidades");
    await fireEvent.press(p.getByTestId("pago-enviar"));
    await waitFor(() => expect(post).toHaveBeenCalledWith(`${RUTA}/payment-status`, { accion: "aceptar_pago", nota: "Hay unidades", proof_id: null }));
  });

  it("una transferencia en revisión se decide en su comprobante, salvo que el pedido esté cerrado", () => {
    expect(decisionesDePago(transferencia({ payment_status: "en_revision" }))).toEqual([]);
    expect(decisionesDePago(transferencia({ payment_status: "en_revision", status: "cancelado" }))).toHaveLength(3);
    expect(decisionesDePago(transferencia({ payment_status: "pagado", status: "cancelado" }))).toEqual(["registrar_devolucion"]);
    expect(decisionesDePago(transferencia({ payment_status: "pagado" }))).toEqual([]);
  });
});

it("cada motivo de un comprobante en revisión tiene su texto", () => {
  const motivos = ["sin_cuota", "vision_no_disponible", "vision_no_respondio", "muchas_fotos", "pago_en_partes", "otro_comprobante_en_duda"];
  expect(motivosEnPalabras({ motivos })).toHaveLength(6);
  expect(motivosEnPalabras({ motivos })).not.toContain("Otro motivo");
  expect(motivosEnPalabras({ motivos: ["x", "y"] })).toEqual(["Otro motivo"]);
});

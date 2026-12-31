jest.mock("expo-secure-store");
let mockN = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => `clave-${++mockN}` }));

import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { AdminApiError } from "@core/api/admin";
import type { OrderDetailOut } from "./api";
import { cuerpoDelCobro, faltaParaCobrar, motivoDelCierre, sePuedeCobrar, sePuedeDevolver } from "./cobro-y-devolucion";
import { PedidoDetalleSheet } from "./components/PedidoDetalleSheet";

const linea = (id: string, name: string, quantity: number, returned_quantity = 0) =>
  ({ id, name, quantity, unit_price: 15_000, returned_quantity }) as OrderDetailOut["line_items"][number];
const pedido = (campos: Partial<OrderDetailOut> = {}): OrderDetailOut =>
  ({
    id: "o-1",
    public_order_number: "T-7",
    customer_id: "c-1",
    customer_name: "Ana",
    total: 45_000,
    status: "abierto",
    payment_status: "pendiente",
    payment_method: "efectivo",
    delivery_method: "recoger_en_tienda",
    delivery_full_name: null,
    delivery_address: null,
    created_at: "2026-12-27T15:00:00Z",
    line_items: [linea("r-1", "Café", 3), linea("r-2", "Té", 1)],
    origin: "mostrador",
    awaiting_confirmation: false,
    can_reopen_and_confirm: false,
    returns: [],
    has_invoice: false,
    customer_visible: false,
    ...campos,
  }) as OrderDetailOut;
const pagado = { status: "entregado", payment_status: "pagado" };

const RUTA = "/pack/commerce/orders/o-1";
const post = jest.fn();
let servidor: OrderDetailOut;
const get = jest.fn(async () => servidor);
const api = { get: get as never, post, put: jest.fn(), patch: jest.fn(), del: jest.fn() };
const montar = async (p: OrderDetailOut, puedeEscribir = true) => {
  servidor = p;
  const v = await render(
    <PedidoDetalleSheet pedidoId="o-1" inicial={p} api={api} puedeEscribir={puedeEscribir} puedeVerClientes alCerrar={jest.fn()} alCambiar={jest.fn()} />,
  );
  await waitFor(() => expect(get).toHaveBeenCalled());
  return v;
};
const clave = (n: number) => post.mock.calls[n][2]["Idempotency-Key"];

beforeEach(() => {
  get.mockClear();
  post.mockReset().mockResolvedValue(undefined);
});

describe("registrar el pago (HU-MOS-02)", () => {
  it("en efectivo muestra el cambio y no deja cobrar menos del total", async () => {
    const p = await montar(pedido());
    await fireEvent.press(await p.findByTestId("pedido-cobrar"));
    await fireEvent.changeText(p.getByTestId("cobro-recibido"), "40.000");
    expect(p.getByText("El valor recibido es menor que el total del pedido.")).toBeTruthy();
    await fireEvent.press(p.getByTestId("cobro-enviar"));
    expect(post).not.toHaveBeenCalled();
    await fireEvent.changeText(p.getByTestId("cobro-recibido"), "50.000");
    expect(p.getByTestId("cobro-cambio").props.children).toBe("$ 5.000");
    post.mockImplementation(async () => {
      servidor = pedido({ payment_status: "pagado", paid_method: "efectivo", cash_received: 50_000, cash_change: 5_000 });
    });
    await fireEvent.press(p.getByTestId("cobro-enviar"));
    await waitFor(() => expect(p.getByText("Recibido $ 50.000 · Cambio $ 5.000")).toBeTruthy());
    expect(post).toHaveBeenCalledWith(`${RUTA}/payment-status`, expect.objectContaining({ accion: "marcar_pagado", metodo: "efectivo", recibido: "50000" }), expect.anything());
    expect(p.queryByTestId("pedido-cobrar")).toBeNull();
  });

  it("por datáfono pide la referencia y no manda valor recibido", async () => {
    const p = await montar(pedido());
    await fireEvent.press(await p.findByTestId("pedido-cobrar"));
    await fireEvent.press(p.getByTestId("cobro-metodo-datafono"));
    await fireEvent.press(p.getByTestId("cobro-enviar"));
    expect(post).not.toHaveBeenCalled();
    await fireEvent.changeText(p.getByTestId("cobro-referencia"), " 778 ");
    await fireEvent.press(p.getByTestId("cobro-enviar"));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1]).toEqual({ accion: "marcar_pagado", nota: "", metodo: "datafono", referencia: "778" });
  });

  it("si otra persona ya cobró, cierra el formulario y muestra cómo quedó", async () => {
    const p = await montar(pedido());
    await fireEvent.press(await p.findByTestId("pedido-cobrar"));
    post.mockImplementation(async () => {
      servidor = pedido({ payment_status: "pagado" });
      throw new AdminApiError(409, "ya_pagado", "El pedido ya está pagado.");
    });
    await fireEvent.press(p.getByTestId("cobro-enviar"));
    await waitFor(() => expect(p.getByText("El pedido ya está pagado.")).toBeTruthy());
    await waitFor(() => expect(p.getByText("Pagado")).toBeTruthy());
    expect(p.queryByTestId("cobro")).toBeNull();
    expect(p.queryByTestId("pedido-cobrar")).toBeNull();
  });

  it("solo se ofrece cuando el servidor lo acepta", () => {
    expect(sePuedeCobrar(pedido())).toBe(true);
    expect(sePuedeCobrar(pedido({ payment_status: "rechazado" }))).toBe(true);
    expect(sePuedeCobrar(pedido({ payment_status: "en_revision" }))).toBe(false);
    expect(sePuedeCobrar(pedido({ status: "cancelado" }))).toBe(false);
    expect(sePuedeCobrar(pedido({ origin: "tienda", awaiting_confirmation: true }))).toBe(false);
    expect(faltaParaCobrar({ metodo: "efectivo", referencia: "", recibido: "" }, 1)).toBe("Escribe el valor recibido.");
    expect(cuerpoDelCobro({ metodo: "efectivo", referencia: "x", recibido: "1.000,50" })).toMatchObject({ recibido: "1000.5", referencia: "" });
  });
});

describe("devolver productos (HU-MOS-03)", () => {
  const abrir = async (p: Awaited<ReturnType<typeof montar>>) => {
    await fireEvent.press(await p.findByTestId("pedido-devolver"));
    await fireEvent.press(p.getByTestId("devolucion-motivo-producto_danado"));
  };

  it("no pasa de lo que queda y muestra la historia", async () => {
    const p = await montar(pedido({ ...pagado, line_items: [linea("r-1", "Café", 3, 1), linea("r-2", "Té", 1, 1)] }));
    await abrir(p);
    expect(p.queryByTestId("devolver-r-2")).toBeNull();
    await fireEvent.changeText(p.getByTestId("devolver-r-1"), "9");
    expect(p.getByTestId("devolver-r-1").props.value).toBe("2");
    post.mockImplementation(async () => {
      servidor = pedido({
        ...pagado,
        line_items: [linea("r-1", "Café", 3, 3), linea("r-2", "Té", 1, 1)],
        returns: [{ id: "d-1", reason: "producto_danado", note: null, amount: 30_000, created_by: null, created_at: "2026-12-28T15:00:00Z", items: [{ order_item_id: "r-1", quantity: 2, restocked: 1 }] }],
      });
    });
    await fireEvent.press(p.getByTestId("devolucion-enviar"));
    await waitFor(() => expect(p.getByText("2 × Café")).toBeTruthy());
    expect(post).toHaveBeenCalledWith(`${RUTA}/returns`, { motivo: "producto_danado", items: [{ order_item_id: "r-1", quantity: 2 }] }, expect.anything());
    expect(p.getByText(/Volvieron al inventario 1 de 2 unidades/)).toBeTruthy();
    expect(p.getByText("Devueltas: 3")).toBeTruthy();
    expect(p.queryByTestId("pedido-devolver")).toBeNull();
  });

  it("cerrar y reabrir tras un corte repite la clave; después de guardar, la misma devolución es otra", async () => {
    const p = await montar(pedido(pagado));
    const devolver = async (n: number) => {
      await abrir(p);
      await fireEvent.changeText(p.getByTestId("devolver-r-1"), "1");
      await fireEvent.press(p.getByTestId("devolucion-enviar"));
      await waitFor(() => expect(post).toHaveBeenCalledTimes(n));
    };
    post.mockRejectedValueOnce(new TypeError("Network request failed"));
    await devolver(1);
    await waitFor(() => expect(p.getByText(/No hay conexión con el servidor/)).toBeTruthy());
    await fireEvent.press(p.getByTestId("devolucion-volver"));
    await devolver(2);
    await waitFor(() => expect(p.queryByTestId("devolucion")).toBeNull());
    await devolver(3);
    expect(clave(1)).toBe(clave(0));
    expect(clave(2)).not.toBe(clave(1));
  });

  it("no manda un producto que otra persona terminó de devolver", async () => {
    const p = await montar(pedido(pagado));
    await abrir(p);
    await fireEvent.changeText(p.getByTestId("devolver-r-1"), "2");
    await fireEvent.changeText(p.getByTestId("devolver-r-2"), "1");
    post.mockImplementationOnce(async () => {
      servidor = pedido({ ...pagado, line_items: [linea("r-1", "Café", 3, 3), linea("r-2", "Té", 1)] });
      throw new AdminApiError(400, "400", "No se puede devolver más de lo que se vendió.");
    });
    await fireEvent.press(p.getByTestId("devolucion-enviar"));
    await waitFor(() => expect(p.queryByTestId("devolver-r-1")).toBeNull());
    expect(p.getByText("No se puede devolver más de lo que se vendió.")).toBeTruthy();
    await fireEvent.press(p.getByTestId("devolucion-enviar"));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(post.mock.calls[1][1].items).toEqual([{ order_item_id: "r-2", quantity: 1 }]);
  });

  it("solo lo cobrado se devuelve; la contraentrega, al entregarla", () => {
    expect(sePuedeDevolver(pedido())).toBe(false);
    expect(sePuedeDevolver(pedido(pagado))).toBe(true);
    expect(sePuedeDevolver(pedido({ ...pagado, status: "cancelado" }))).toBe(false);
    const contraentrega = { payment_method: "efectivo_contraentrega" };
    expect(sePuedeDevolver(pedido({ ...contraentrega, status: "entregado" }))).toBe(true);
    expect(sePuedeDevolver(pedido({ ...contraentrega, status: "despachado", payment_status: "pagado" }))).toBe(false);
  });
});

it("cancelar uno pagado y con factura avisa antes, y el motivo queda a la vista", async () => {
  const p = await montar(pedido({ payment_status: "pagado", has_invoice: true }));
  await waitFor(() => expect(p.getByTestId("pedido-devolver")).toBeTruthy());
  await fireEvent.press(p.getByTestId("pedido-mas-acciones"));
  await fireEvent.press(p.getByTestId("pedido-a-cancelado"));
  expect(p.getByText(/El cliente ya pagó/)).toBeTruthy();
  expect(p.getByText(/ya tiene factura/)).toBeTruthy();
  expect(motivoDelCierre({ cancel_reason: "sin_stock", status_reason: "Sin stock: llegan el lunes" })).toBe("Sin stock: llegan el lunes");
  expect(motivoDelCierre({ cancel_reason: null, status_reason: "Vencido" })).toBe("Vencido");
});

it("si el detalle no cargó no deja cobrar, cancelar ni devolver: podría faltar el aviso de la factura", async () => {
  get.mockRejectedValueOnce(new TypeError("Network request failed"));
  const p = await montar(pedido());
  await fireEvent.press(await p.findByTestId("pedido-mas-acciones"));
  expect(p.getByTestId("pedido-a-expirado")).toBeTruthy();
  for (const id of ["pedido-a-cancelado", "pedido-cobrar", "pedido-devolver"]) expect(p.queryByTestId(id)).toBeNull();
  await fireEvent.press(p.getByTestId("pedido-reintentar"));
  await waitFor(() => expect(p.getByTestId("pedido-a-cancelado")).toBeTruthy());
});

it("con solo lectura no se cobra ni se devuelve", async () => {
  const p = await montar(pedido(pagado), false);
  expect(p.queryByTestId("pedido-devolver")).toBeNull();
  const q = await montar(pedido(), false);
  expect(q.queryByTestId("pedido-cobrar")).toBeNull();
});

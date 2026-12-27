jest.mock("expo-secure-store");

import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { AdminApiError } from "@core/api/admin";
import { ESTADOS_PEDIDO, type OrderOut } from "./api";
import { PedidoPorConfirmarModal } from "./components/PedidoPorConfirmarModal";
import { estadosPosibles, explicacionDeConfirmar } from "./confirmar-pedido";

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
const api = { get: jest.fn(), post, put: jest.fn(), patch: jest.fn(), del: jest.fn() };
const alCerrar = jest.fn();
const alResolver = jest.fn();
const montar = (p: OrderOut) => render(<PedidoPorConfirmarModal pedido={p} api={api} alCerrar={alCerrar} alResolver={alResolver} />);

describe("confirmar un pedido de la tienda (HU-TDA-13)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    post.mockResolvedValue(undefined);
  });

  it("confirma", async () => {
    const p = await montar(pedido());
    await fireEvent.press(p.getByTestId("pedido-enviar"));
    await waitFor(() => expect(alResolver).toHaveBeenCalledWith(true));
    expect(post).toHaveBeenCalledWith("/pack/commerce/orders/o-1/confirm", { reabrir: false });
  });

  it("rechazar exige el motivo", async () => {
    const p = await montar(pedido());
    await fireEvent.press(p.getByTestId("pedido-rechazar"));
    await fireEvent.press(p.getByTestId("pedido-enviar"));
    expect(post).not.toHaveBeenCalled();
    await fireEvent.changeText(p.getByTestId("pedido-motivo"), " No llegamos allá ");
    await fireEvent.press(p.getByTestId("pedido-enviar"));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith("/pack/commerce/orders/o-1/status", { status: "cancelado", motivo: "No llegamos allá" }),
    );
  });

  it("uno vencido se reabre; si no hay unidades, lo dice y recarga sin cerrar", async () => {
    post.mockRejectedValue(new AdminApiError(409, "out_of_stock", "Ya no hay unidades suficientes."));
    const p = await montar(pedido({ status: "expirado", awaiting_confirmation: false, can_reopen_and_confirm: true }));
    expect(p.queryByTestId("pedido-rechazar")).toBeNull();
    await fireEvent.press(p.getByTestId("pedido-enviar"));
    await waitFor(() => expect(p.getByText("Ya no hay unidades suficientes.")).toBeTruthy());
    expect(post).toHaveBeenCalledWith("/pack/commerce/orders/o-1/confirm", { reabrir: true });
    expect(alResolver).toHaveBeenCalledWith(false);
  });

  it("sin conexión no deja nada en cola: pide reintentar", async () => {
    post.mockRejectedValue(new TypeError("Network request failed"));
    const p = await montar(pedido());
    await fireEvent.press(p.getByTestId("pedido-enviar"));
    await waitFor(() => expect(p.getByText(/Necesitas conexión/)).toBeTruthy());
    expect(alResolver).not.toHaveBeenCalled();
  });

  it("en la tienda solo se ofrece lo que el servidor acepta", () => {
    const estados = (c: Partial<OrderOut>) => estadosPosibles(pedido({ awaiting_confirmation: false, ...c }), ESTADOS_PEDIDO);
    expect(estados({})).toEqual(["cancelado"]);
    expect(estados({ confirmed_at: "2026-12-27T16:00:00Z" })).toEqual(["despachado", "cancelado"]);
    expect(estados({ status: "entregado" })).toEqual([]);
    expect(estados({ status: "cancelado", payment_status: "devuelto" })).toEqual([]);
    expect(estados({ origin: "agente" })).toEqual(["despachado", "entregado", "cancelado"]);
  });

  it("dice hasta cuándo", () => {
    const vence = new Date(2026, 11, 28, 10, 5);
    expect(explicacionDeConfirmar(pedido({ expires_at: vence.toISOString() }), new Date(2026, 11, 27))).toContain("hasta el 28/12 a las 10:05");
    expect(explicacionDeConfirmar(pedido({ expires_at: vence.toISOString() }), new Date(2026, 11, 29))).toContain("ya pasó");
  });
});

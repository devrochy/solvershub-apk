jest.mock("@core/session/use-admin-api", () => ({ useAdminApi: jest.fn() }));

import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { useAdminApi } from "@core/session/use-admin-api";
import type { GuardarEstacion } from "@shared/ruta/estacion-del-agente";
import { EstacionHabilidades } from "./EstacionHabilidades";

const mockGet = jest.fn();
const mockPut = jest.fn();
const cliente = { get: mockGet, post: jest.fn(), put: mockPut, patch: jest.fn(), del: jest.fn() };

const poder = (id: string, title: string) => ({
  id,
  title,
  description: "",
  group: "ventas",
  group_label: "Al vender",
  phrases: ["uno", "dos", "tres"],
  skill: "pack_commerce",
  version: "1.4.0",
});
const TIPOS = {
  items: [
    { id: "ce", kind: "contra_entrega", nombre: "Contra entrega", enabled: true, is_default: false, position: 0, instructions: "", config: {} },
    { id: "l1", kind: "pago_en_linea", nombre: "Wompi A", enabled: true, is_default: true, position: 1, instructions: "", config: { cuenta_id: "c1" } },
    { id: "l2", kind: "pago_en_linea", nombre: "Wompi B", enabled: true, is_default: false, position: 2, instructions: "", config: { cuenta_id: "c2" } },
  ],
  kinds: [],
  uso: { usados: 2, limite: 4 },
};
const SELECCION = { personalizada: false, items: [TIPOS.items[0], TIPOS.items[1]] };

function preparar() {
  mockGet.mockImplementation((path: string) => {
    if (path === "/admin/agent-superpowers")
      return Promise.resolve({ items: [poder("pc.pedido", "Tomar pedido"), poder("pc.cotizar", "Cotizar")], has_more: false });
    if (path === "/admin/agents/a-1/draft")
      return Promise.resolve({ content: { procedures: [{ id: "pc.pedido", version: "^1.0" }] }, lock_version: 7 });
    if (path === "/admin/agent-models") return Promise.resolve({ min_phrases: 3 });
    if (path === "/pack/payments/types") return Promise.resolve(TIPOS);
    if (path === "/pack/commerce/agents/a-1/payment-types") return Promise.resolve(SELECCION);
    return Promise.reject(new Error(path));
  });
  mockPut.mockImplementation((path: string, body: { content?: unknown }) =>
    Promise.resolve(path.endsWith("/draft") ? { content: body.content, lock_version: 8 } : SELECCION),
  );
  cliente.post.mockImplementation((_path: string, body: { nombre: string; kind: string; config: unknown }) =>
    Promise.resolve({ id: "nuevo", enabled: true, is_default: false, position: 9, instructions: "", ...body }),
  );
}

async function montar() {
  let guardar: GuardarEstacion | null = null;
  const onResumen = jest.fn();
  const mostrarAviso = jest.fn();
  const api = await render(
    <EstacionHabilidades
      estacion="habilidades"
      agenteId="a-1"
      tipo="ventas"
      nombre="Laura"
      negocio="La Espiga"
      registrarGuardar={(g) => {
        guardar = g;
      }}
      onResumen={onResumen}
      onCargados={jest.fn()}
      onSeguir={jest.fn()}
      mostrarAviso={mostrarAviso}
    />,
  );
  await waitFor(() => api.getByTestId("habilidad-pc.pedido"));
  return { api, onResumen, mostrarAviso, guardar: () => (guardar as unknown as GuardarEstacion)() };
}

describe("EstacionHabilidades (HU-APP-23)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAdminApi as jest.Mock).mockReturnValue(cliente);
    preparar();
  });

  it("muestra los superpoderes del enfoque agrupados, con lo recomendado y sus cambios", async () => {
    const { api, onResumen } = await montar();
    expect(mockGet).toHaveBeenCalledWith("/admin/agent-superpowers", { agent_id: "a-1", page: 1, page_size: 100 });
    expect(api.getByText("Al vender")).toBeTruthy();
    expect(api.getByText("Recomendado: las 2")).toBeTruthy();
    // El borrador trae uno de los dos: un cambio frente a lo recomendado.
    expect(api.getByText(/1 cambio/)).toBeTruthy();
    expect(onResumen).toHaveBeenLastCalledWith("habilidades", "1 de 2 encendidas");
    await fireEvent.press(api.getByTestId("habilidades-recomendado-usar"));
    expect(api.getByTestId("habilidad-pc.cotizar").props.accessibilityState.checked).toBe(true);
    expect(api.queryByText("Usar lo recomendado")).toBeNull();
  });

  it("guarda el borrador, crea la transferencia como tipo de pago y cambia el pago en línea del agente", async () => {
    const { api, guardar } = await montar();
    await fireEvent.press(api.getByTestId("habilidad-pc.cotizar"));
    await fireEvent.changeText(api.getByTestId("habilidades-entidad"), "Nequi");
    await fireEvent.changeText(api.getByTestId("habilidades-numero"), "3001234567");
    await fireEvent.press(api.getByText("Wompi B"));
    await act(async () => {
      await expect(guardar()).resolves.toBe(true);
    });
    expect(mockPut).toHaveBeenCalledWith("/admin/agents/a-1/draft", {
      content: { procedures: [{ id: "pc.pedido", version: "^1.0" }, { id: "pc.cotizar", version: "^1.0" }] },
      lock_version: 7,
    });
    expect(cliente.post).toHaveBeenCalledWith("/pack/payments/types", {
      kind: "transferencia",
      nombre: "Nequi",
      config: { entity: "Nequi", accountNumber: "3001234567", proof_required: true, ocr_enabled: true },
    });
    expect(mockPut).toHaveBeenCalledWith("/pack/commerce/agents/a-1/payment-types", { type_ids: ["ce", "l2"] });
  });

  it("sin superpoderes encendidos no deja seguir ni escribe", async () => {
    const { api, guardar } = await montar();
    await fireEvent.press(api.getByTestId("habilidad-pc.pedido"));
    await act(async () => {
      await expect(guardar()).resolves.toBe(false);
    });
    expect(api.getByText("Marca al menos un superpoder para este agente.")).toBeTruthy();
    expect(mockPut).not.toHaveBeenCalled();
  });

  it("sin conexión, el error se trae a la vista y se anuncia", async () => {
    const { api, guardar, mostrarAviso } = await montar();
    mockPut.mockRejectedValueOnce(new TypeError("Network request failed"));
    await fireEvent.press(api.getByTestId("habilidad-pc.cotizar"));
    await act(async () => {
      await expect(guardar()).resolves.toBe(false);
    });
    const aviso = api.getByTestId("habilidades-error");
    expect(aviso).toHaveTextContent(/Se cortó la conexión/);
    expect(aviso.props.accessibilityLiveRegion).toBe("assertive");
    await fireEvent(aviso, "layout", { nativeEvent: { layout: { x: 0, y: 480, width: 360, height: 40 } } });
    expect(mostrarAviso).toHaveBeenCalledWith(480);
  });
});

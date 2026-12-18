jest.mock("@core/session/use-admin-api", () => ({ useAdminApi: jest.fn() }));
jest.mock("@core/session/admin-session-context", () => ({ useAdminSessionOpcional: jest.fn() }));
jest.mock("./elegir-qr", () => ({ elegirQr: jest.fn() }));
jest.mock("../api", () => ({ ...jest.requireActual("../api"), subirQr: jest.fn() }));

import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { useAdminApi } from "@core/session/use-admin-api";
import type { GuardarEstacion } from "@shared/ruta/estacion-del-agente";
import { useAdminSessionOpcional } from "@core/session/admin-session-context";
import { AdminApiError } from "@core/api/admin";
import { subirQr } from "../api";
import { elegirQr } from "./elegir-qr";
import { EstacionHabilidades } from "./EstacionHabilidades";

const mockSubirQr = subirQr as jest.Mock;
const mockElegirQr = elegirQr as jest.Mock;
const SESION_DUENO = { sesion: { token: "t", tenantId: "n1", role: "admin", tenantRole: "owner" } };
const ARCHIVO = { uri: "file:///qr.png", name: "qr.png", type: "image/png" };
const TRANSFERENCIA = { id: "tr", kind: "transferencia", nombre: "Nequi", enabled: true, is_default: false, position: 3, instructions: "", config: { entity: "Nequi", accountNumber: "300" }, tiene_qr: false };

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

function preparar(extra: Record<string, unknown> = {}) {
  mockGet.mockImplementation((path: string) => {
    if (path in extra) return typeof extra[path] === "function" ? (extra[path] as () => unknown)() : Promise.resolve(extra[path]);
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
    (useAdminSessionOpcional as jest.Mock).mockReturnValue(SESION_DUENO);
    mockSubirQr.mockImplementation((_s: unknown, id: string) => Promise.resolve({ ...TRANSFERENCIA, id, tiene_qr: true }));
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

describe("«Al cobrar»: sugerencias y QR", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAdminApi as jest.Mock).mockReturnValue(cliente);
    (useAdminSessionOpcional as jest.Mock).mockReturnValue(SESION_DUENO);
    mockSubirQr.mockImplementation((_s: unknown, id: string) => Promise.resolve({ ...TRANSFERENCIA, id, tiene_qr: true }));
    cliente.del.mockResolvedValue(undefined);
    preparar();
  });
  const CON_TRANSFERENCIA = { ...TIPOS, items: [...TIPOS.items, TRANSFERENCIA] };

  it("sugiere entidades del catálogo, filtra al escribir y permite texto libre", async () => {
    preparar({ "/pack/payments/types/catalogo": { bancos: ["Bancolombia"], billeteras: ["Nequi", "Daviplata"], tipos_de_cuenta: [], tipos_de_documento: [] } });
    const { api } = await montar();
    await waitFor(() => api.getByTestId("habilidades-entidad-Daviplata"));
    await fireEvent.changeText(api.getByTestId("habilidades-entidad"), "banc");
    expect(api.queryByTestId("habilidades-entidad-Nequi")).toBeNull();
    await fireEvent.press(api.getByTestId("habilidades-entidad-Bancolombia"));
    expect(api.getByTestId("habilidades-entidad").props.value).toBe("Bancolombia");
    await fireEvent.changeText(api.getByTestId("habilidades-entidad"), "Cooperativa del barrio");
    expect(api.getByTestId("habilidades-entidad").props.value).toBe("Cooperativa del barrio");
  });

  it("si el catálogo falla, ofrece el respaldo", async () => {
    preparar({ "/pack/payments/types/catalogo": () => Promise.reject(new Error("500")) });
    const { api } = await montar();
    expect(api.getByTestId("habilidades-entidad-Bancolombia")).toBeTruthy();
  });

  it("con la transferencia ya creada, el QR elegido se sube al instante y queda a la vista", async () => {
    preparar({ "/pack/payments/types": CON_TRANSFERENCIA });
    mockElegirQr.mockResolvedValue({ archivo: ARCHIVO });
    const { api } = await montar();
    await fireEvent.press(api.getByTestId("habilidades-qr-elegir"));
    await waitFor(() => api.getByTestId("habilidades-qr-vista"));
    expect(mockSubirQr).toHaveBeenCalledWith(SESION_DUENO.sesion, "tr", ARCHIVO);
    expect(api.getByText("Reemplazar QR")).toBeTruthy();
  });

  it("muestra el QR guardado con su URL firmada y permite quitarlo", async () => {
    preparar({
      "/pack/payments/types": { ...TIPOS, items: [...TIPOS.items, { ...TRANSFERENCIA, tiene_qr: true }] },
      "/pack/payments/types/tr/qr": { url: "https://x/qr.png?sig=1", expires_in: 300 },
    });
    const { api } = await montar();
    await waitFor(() => expect(api.getByTestId("habilidades-qr-vista").props.source).toEqual({ uri: "https://x/qr.png?sig=1" }));
    await fireEvent.press(api.getByTestId("habilidades-qr-quitar"));
    await waitFor(() => expect(api.queryByTestId("habilidades-qr-vista")).toBeNull());
    expect(cliente.del).toHaveBeenCalledWith("/pack/payments/types/tr/qr");
  });

  it("un archivo rechazado por el servidor muestra el mensaje y no deja estados rotos", async () => {
    preparar({ "/pack/payments/types": CON_TRANSFERENCIA });
    mockElegirQr.mockResolvedValue({ archivo: ARCHIVO });
    mockSubirQr.mockRejectedValue(new AdminApiError(400, "muy_grande", "grande"));
    const { api } = await montar();
    await fireEvent.press(api.getByTestId("habilidades-qr-elegir"));
    await waitFor(() => api.getByTestId("habilidades-qr-error"));
    expect(api.getByTestId("habilidades-qr-error")).toHaveTextContent(/2 MB/);
    expect(api.queryByTestId("habilidades-qr-vista")).toBeNull();
  });

  it("una imagen no válida (la valida el selector) se avisa sin subir nada", async () => {
    mockElegirQr.mockResolvedValue({ error: "El QR pesa más de 2 MB. Elige una imagen más liviana." });
    const { api } = await montar();
    await fireEvent.press(api.getByTestId("habilidades-qr-elegir"));
    await waitFor(() => api.getByTestId("habilidades-qr-error"));
    expect(mockSubirQr).not.toHaveBeenCalled();
  });

  it("tipo nuevo: el QR queda pendiente y se sube tras crear la transferencia", async () => {
    mockElegirQr.mockResolvedValue({ archivo: ARCHIVO });
    const { api, guardar } = await montar();
    await fireEvent.press(api.getByTestId("habilidades-qr-elegir"));
    expect(mockSubirQr).not.toHaveBeenCalled();
    expect(api.getByText(/Se sube al guardar/)).toBeTruthy();
    await fireEvent.changeText(api.getByTestId("habilidades-entidad"), "Nequi");
    await fireEvent.changeText(api.getByTestId("habilidades-numero"), "3001234567");
    await act(async () => {
      await expect(guardar()).resolves.toBe(true);
    });
    expect(mockSubirQr).toHaveBeenCalledWith(SESION_DUENO.sesion, "nuevo", ARCHIVO);
  });

  it("si el QR falla tras crear, no duplica el tipo al reintentar", async () => {
    mockElegirQr.mockResolvedValue({ archivo: ARCHIVO });
    mockSubirQr.mockRejectedValueOnce(new TypeError("Network request failed"));
    const { api, guardar } = await montar();
    await fireEvent.press(api.getByTestId("habilidades-qr-elegir"));
    await fireEvent.changeText(api.getByTestId("habilidades-entidad"), "Nequi");
    await fireEvent.changeText(api.getByTestId("habilidades-numero"), "3001234567");
    await act(async () => {
      await expect(guardar()).resolves.toBe(false);
    });
    expect(api.getByTestId("habilidades-error")).toHaveTextContent(/la cuenta quedó guardada/i);
    await act(async () => {
      await expect(guardar()).resolves.toBe(true);
    });
    expect(cliente.post).toHaveBeenCalledTimes(1);
    expect(mockSubirQr).toHaveBeenCalledTimes(2);
  });

  it("quien no es dueño ni master no ve los botones del QR", async () => {
    (useAdminSessionOpcional as jest.Mock).mockReturnValue({ sesion: { token: "t", tenantId: "n1", role: "admin", tenantRole: "colaborador" } });
    const { api } = await montar();
    expect(api.queryByTestId("habilidades-qr-elegir")).toBeNull();
  });
});

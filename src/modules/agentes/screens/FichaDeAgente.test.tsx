jest.mock("expo-secure-store");
jest.mock("@core/session/use-admin-api", () => ({ useAdminApi: jest.fn() }));

import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { useAdminApi } from "@core/session/use-admin-api";
import { FichaDeAgente } from "./FichaDeAgente";

const mockGet = jest.fn();
const cliente = {
  get: mockGet,
  post: jest.fn(),
  put: jest.fn(),
  patch: jest.fn(),
  del: jest.fn(),
};

const pagina = (items: unknown[]) => ({
  items,
  has_more: false,
  page: 1,
  page_size: 100,
  total: items.length,
});
const habilidades = [
  { pack_id: "pack_knowledge", installed: false, status: null, config: {} },
];
const acciones = [
  {
    tool: "crear_pedido",
    group: "pedidos",
    pack_id: "pack_commerce",
    enabled: true,
    in_agent: true,
    by_superpower: false,
    max_calls_per_conversation: null,
    requires_confirmation: true,
  },
  {
    tool: "confirmar_pago_pedido",
    group: "pagos",
    pack_id: "pack_payments",
    enabled: false,
    in_agent: true,
    by_superpower: false,
    max_calls_per_conversation: null,
    requires_confirmation: false,
  },
];
const pagos = {
  personalizada: false,
  items: [
    { id: "ce", kind: "contra_entrega", nombre: "Contra entrega", enabled: true, is_default: false, position: 0, instructions: "", config: {} },
    { id: "l1", kind: "pago_en_linea", nombre: "Tienda principal", enabled: true, is_default: true, position: 1, instructions: "", config: {} },
  ],
};

function responder(opciones: { pagos?: unknown; fallaHabilidades?: boolean } = {}) {
  mockGet.mockImplementation((ruta: string) => {
    if (ruta.endsWith("/skills")) {
      return opciones.fallaHabilidades ? Promise.reject(new Error("sin red")) : Promise.resolve(pagina(habilidades));
    }
    if (ruta.endsWith("/actions")) return Promise.resolve(pagina(acciones));
    if (ruta === "/pack/commerce/agents/ag-1/payment-types") {
      return opciones.pagos instanceof Error ? Promise.reject(opciones.pagos) : Promise.resolve(opciones.pagos ?? pagos);
    }
    return Promise.reject(new Error(`ruta inesperada ${ruta}`));
  });
}

describe("FichaDeAgente (HU-AOS-66)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAdminApi as jest.Mock).mockReturnValue(cliente);
  });

  it("muestra las habilidades, las formas de pago y las acciones agrupadas, sin controles de edición", async () => {
    responder();
    const { getByText, getAllByText, getByTestId, queryByRole } = await render(
      <FichaDeAgente agentId="ag-1" nombre="Ventas" onVolver={jest.fn()} />,
    );
    await waitFor(() => getByText("Conocimiento"));
    expect(mockGet).toHaveBeenCalledWith("/admin/agents/ag-1/skills", {
      page: 1,
      page_size: 100,
    });
    expect(mockGet).toHaveBeenCalledWith("/admin/agents/ag-1/actions", {
      page: 1,
      page_size: 100,
    });
    expect(getByTestId("formas-de-pago")).toBeTruthy();
    expect(getByText("Tienda principal")).toBeTruthy();
    expect(getByText("Conocimiento")).toBeTruthy();
    expect(getByText("Sin agregar")).toBeTruthy();
    expect(getByTestId("grupo-pedidos")).toBeTruthy();
    expect(getByText("Crear el pedido")).toBeTruthy();
    expect(getByText("Pide confirmación antes de hacerlo")).toBeTruthy();
    expect(getAllByText("Pagos").length).toBeGreaterThan(0);
    expect(getByText("Apagada")).toBeTruthy();
    expect(queryByRole("switch")).toBeNull();
    expect(getByText(/entra al panel web/)).toBeTruthy();
  });

  it("sin permiso para ver las formas de pago, la ficha se muestra igual sin esa sección", async () => {
    responder({ pagos: new Error("403") });
    const { getByText, queryByTestId } = await render(<FichaDeAgente agentId="ag-1" nombre="Ventas" onVolver={jest.fn()} />);
    await waitFor(() => getByText("Conocimiento"));
    expect(queryByTestId("formas-de-pago")).toBeNull();
  });

  it("los textos no hablan de pack, plugin ni tool", async () => {
    responder();
    const { getByText, toJSON } = await render(<FichaDeAgente agentId="ag-1" nombre="Ventas" onVolver={jest.fn()} />);
    await waitFor(() => getByText("Conocimiento"));
    const textos: string[] = [];
    const recorrer = (n: unknown): void => {
      if (typeof n === "string") textos.push(n);
      else if (Array.isArray(n)) n.forEach(recorrer);
      else if (n && typeof n === "object") recorrer((n as { children?: unknown }).children);
    };
    recorrer(toJSON());
    const visibles = textos.join(" ");
    expect(visibles).toContain("Crear el pedido");
    expect(visibles).not.toMatch(/\b(pack|plugin|tool)s?\b/i);
  });

  it("si falla la carga avisa, deja reintentar y volver", async () => {
    const onVolver = jest.fn();
    responder({ fallaHabilidades: true });
    const { getByText, getByLabelText } = await render(
      <FichaDeAgente agentId="ag-1" nombre="Ventas" onVolver={onVolver} />,
    );
    await waitFor(() => getByText(/No pudimos cargar este agente/));
    responder();
    await fireEvent.press(getByText("Reintentar"));
    await waitFor(() => getByText("Conocimiento"));
    await fireEvent.press(getByLabelText("Volver a agentes"));
    expect(onVolver).toHaveBeenCalled();
  });
});

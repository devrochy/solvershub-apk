jest.mock("expo-secure-store");
jest.mock("@core/session/use-admin-api", () => ({ useAdminApi: jest.fn() }));
jest.mock("@core/session/admin-session-context", () => ({
  useAdminSession: () => ({ sesion: { token: "t", role: "master", tenantRole: "owner", permissions: {} }, loading: false }),
}));

import { Alert } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { emitirNavegacion } from "@shared/navegacion-evento";
import { useAdminApi } from "@core/session/use-admin-api";
import { ComercioScreen } from "./ComercioScreen";

const mockUseAdminApi = useAdminApi as jest.Mock;
const mockGet = jest.fn();
const mockPost = jest.fn();
const cliente = { get: mockGet, post: mockPost, put: jest.fn(), patch: jest.fn(), del: jest.fn() };

describe("ComercioScreen (HU-APP-10)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAdminApi.mockReturnValue(cliente);
    mockPost.mockResolvedValue(undefined);
    mockGet.mockImplementation((path: string) => {
      if (path === "/pack/commerce/dashboard") {
        return Promise.resolve({ kpi: { leads: 5, products: 12, promotions: 2, orders: 8 }, recent_orders: [] });
      }
      if (path === "/pack/commerce/orders") {
        return Promise.resolve([
          {
            id: "o-1",
            public_order_number: "OC-0001",
            total: 150,
            status: "abierto",
            payment_status: "pendiente",
            payment_method: "efectivo_contraentrega",
            delivery_method: "domicilio",
            delivery_full_name: "Juanita",
            delivery_address: null,
            created_at: "2026-10-06T00:00:00Z",
            line_items: [],
          },
        ]);
      }
      if (path === "/pack/commerce/products") {
        return Promise.resolve([
          { id: "p-1", name: "Chaqueta", description: "", category_id: null, category: null, price: 120, variants: [] },
          {
            id: "p-2",
            name: "Casco",
            description: "Casco integral",
            category_id: "c-1",
            category: "Ropa",
            price: 300,
            image_url: "https://cdn.tienda.com/casco.jpg",
            image_url_mini: "https://cdn.tienda.com/casco.jpg",
            image_url_grande: "https://cdn.tienda.com/casco.jpg",
            image_url_externa: "https://cdn.tienda.com/casco.jpg",
            image_key: null,
            variants: [{ id: "v-2", sku: "CA-01", attributes: {}, price: 300, stock: 7, active: true }],
          },
        ]);
      }
      if (path === "/pack/commerce/promotions") {
        return Promise.resolve([
          { id: "pm-1", type: "temporada", rules: {}, active: true, valid_from: null, valid_to: null, category_id: null, product_id: null, variant_id: null, include_child_categories: true, eligible_segments: null, created_at: "2026-10-01T00:00:00Z" },
        ]);
      }
      if (path === "/pack/commerce/categories") {
        return Promise.resolve([{ id: "c-1", name: "Ropa", parent_id: null, sort_order: 0, active: true }]);
      }
      return Promise.reject(new Error("no mockeado"));
    });
  });

  it("la lista dice cómo va cada pedido y al tocar uno abre su detalle, no el menú de estados", async () => {
    const base = mockGet.getMockImplementation()!;
    const [delAsistente] = await base("/pack/commerce/orders");
    const deLaTienda = { ...delAsistente, id: "o-2", public_order_number: "OC-0002", origin: "tienda", awaiting_confirmation: true, delivery_full_name: "Luis" };
    mockGet.mockImplementation((path: string) => {
      if (path === "/pack/commerce/orders") return Promise.resolve([delAsistente, deLaTienda]);
      if (path === "/pack/commerce/orders/o-1") return Promise.resolve(delAsistente);
      return base(path);
    });
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const { getByTestId, getByText, findByTestId } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-resumen")).toBeTruthy());
    await fireEvent.press(getByTestId("comercio-pedidos"));
    await waitFor(() => expect(getByText("OC-0001 · $ 150")).toBeTruthy());
    expect(getByText("Juanita · Pago pendiente")).toBeTruthy();
    expect(getByText("OC-0002 · Tienda · $ 150")).toBeTruthy();
    expect(getByText("Por confirmar ›")).toBeTruthy();

    await fireEvent.press(getByTestId("pedido-OC-0001"));
    await fireEvent.press(await findByTestId("pedido-siguiente"));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith("/pack/commerce/orders/o-1/status", { status: "despachado" }));
    expect(alerta).not.toHaveBeenCalled();
    alerta.mockRestore();
  });

  it("un aviso abre su pedido aunque no esté en la lista, y otro aviso cambia de pedido", async () => {
    const base = mockGet.getMockImplementation()!;
    const [uno] = await base("/pack/commerce/orders");
    mockGet.mockImplementation((path: string) => {
      const id = /orders\/(o-\d+)$/.exec(path)?.[1];
      return id ? Promise.resolve({ ...uno, id, public_order_number: `OC-${id}` }) : base(path);
    });
    const pestana = (n: number) => ({ pestana: "pedidos", n });
    const p = await render(<ComercioScreen pestanaInicial={pestana(1)} pedidoInicial={{ id: "o-80", n: 1 }} />);
    expect(await p.findByText("Pedido OC-o-80")).toBeTruthy();
    await p.rerender(<ComercioScreen pestanaInicial={pestana(2)} pedidoInicial={{ id: "o-81", n: 2 }} />);
    expect(await p.findByText("Pedido OC-o-81")).toBeTruthy();
    // La lista también se recarga con el segundo aviso.
    await waitFor(() => expect(mockGet.mock.calls.filter(([r]) => r === "/pack/commerce/orders")).toHaveLength(2));
    // Un aviso que lleva a otro módulo cierra la hoja.
    await act(async () => emitirNavegacion({ tab: "calendario" }));
    await waitFor(() => expect(p.queryByTestId("pedido-detalle")).toBeNull());
  });

  it("muestra productos y promociones en sus pestañas", async () => {
    const { getByTestId, getByText } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-resumen")).toBeTruthy());

    await fireEvent.press(getByTestId("comercio-productos"));
    expect(getByText("Chaqueta")).toBeTruthy();

    await fireEvent.press(getByTestId("comercio-promociones"));
    expect(getByText("temporada")).toBeTruthy();
    expect(getByText("activa")).toBeTruthy();
  });

  it("alternar promoción llama al toggle", async () => {
    const { getByTestId, getByText } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-resumen")).toBeTruthy());

    await fireEvent.press(getByTestId("comercio-promociones"));
    await fireEvent.press(getByText("temporada"));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/pack/commerce/promotions/pm-1/toggle"),
    );
  });
  it("crea un producto desde el modal (HU-APP-20)", async () => {
    mockPost.mockResolvedValue(undefined);
    const { getByTestId } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-productos")).toBeTruthy());

    await fireEvent.press(getByTestId("comercio-productos"));
    await fireEvent.press(getByTestId("comercio-nuevo"));
    await fireEvent.changeText(getByTestId("modal-nombre"), "Termo promo");
    await fireEvent.changeText(getByTestId("modal-precio"), "45000");
    await fireEvent.press(getByTestId("modal-crear"));

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/pack/commerce/products", { name: "Termo promo", price: 45000 }),
    );
  });

  it("guarda el precio escrito con puntos de miles", async () => {
    const { getByTestId } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-productos")).toBeTruthy());
    await fireEvent.press(getByTestId("comercio-productos"));
    await fireEvent.press(getByTestId("comercio-nuevo"));
    await fireEvent.changeText(getByTestId("modal-nombre"), "Termo");
    await fireEvent.changeText(getByTestId("modal-precio"), "25.000");
    await fireEvent.press(getByTestId("modal-crear"));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith("/pack/commerce/products", { name: "Termo", price: 25000 }));
  });

  it("con un precio que no se entiende lo dice y no guarda", async () => {
    const { getByTestId } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-productos")).toBeTruthy());
    await fireEvent.press(getByTestId("comercio-productos"));
    await fireEvent.press(getByTestId("comercio-nuevo"));
    await fireEvent.changeText(getByTestId("modal-nombre"), "Termo");
    await fireEvent.changeText(getByTestId("modal-precio"), "25 mil");
    expect(getByTestId("modal-precio-error")).toBeTruthy();
    await fireEvent.press(getByTestId("modal-crear"));
    expect(mockPost).not.toHaveBeenCalled();
  });

  it("muestra la miniatura del producto con foto y la inicial sin foto (HU-CRM-01)", async () => {
    const { getByTestId, getAllByTestId } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-productos")).toBeTruthy());
    await fireEvent.press(getByTestId("comercio-productos"));

    expect(getByTestId("foto-producto").props.source).toEqual({ uri: "https://cdn.tienda.com/casco.jpg" });
    expect(getAllByTestId("foto-producto-vacia")).toHaveLength(1);
  });

  it("edita la foto de un producto sin pisar stock, categoría ni descripción (HU-CRM-01)", async () => {
    const { getByTestId } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-productos")).toBeTruthy());
    await fireEvent.press(getByTestId("comercio-productos"));

    await fireEvent.press(getByTestId("producto-p-2"));
    expect(getByTestId("modal-foto").props.value).toBe("https://cdn.tienda.com/casco.jpg");
    await fireEvent.changeText(getByTestId("modal-foto"), " https://cdn.tienda.com/casco-2.jpg ");
    await fireEvent.press(getByTestId("modal-crear"));

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/pack/commerce/products", {
        product_id: "p-2",
        name: "Casco",
        description: "Casco integral",
        category_id: "c-1",
        sku: "CA-01",
        price: 300,
        stock: 7,
        stock_visto: 7,
        image_url: "https://cdn.tienda.com/casco-2.jpg",
      }),
    );
  });

  it("no deja guardar una foto que no sea https (HU-CRM-01)", async () => {
    const { getByTestId } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-productos")).toBeTruthy());
    await fireEvent.press(getByTestId("comercio-productos"));
    await fireEvent.press(getByTestId("comercio-nuevo"));
    await fireEvent.changeText(getByTestId("modal-nombre"), "Termo");
    await fireEvent.changeText(getByTestId("modal-foto"), "http://cdn.tienda.com/termo.jpg");

    expect(getByTestId("modal-foto-error")).toBeTruthy();
    await fireEvent.press(getByTestId("modal-crear"));
    expect(mockPost).not.toHaveBeenCalled();
  });

  it("crea un producto con foto (HU-CRM-01)", async () => {
    const { getByTestId } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-productos")).toBeTruthy());
    await fireEvent.press(getByTestId("comercio-productos"));
    await fireEvent.press(getByTestId("comercio-nuevo"));
    await fireEvent.changeText(getByTestId("modal-nombre"), "Termo");
    await fireEvent.changeText(getByTestId("modal-foto"), "https://cdn.tienda.com/termo.jpg");
    await fireEvent.press(getByTestId("modal-crear"));

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/pack/commerce/products", {
        name: "Termo",
        price: undefined,
        image_url: "https://cdn.tienda.com/termo.jpg",
      }),
    );
  });

  describe("foto subida desde el panel (HU-CRM-30)", () => {
    const FIRMADA = "https://api.test/api/v1/files/t/productos/abc.jpg";
    const conFotoSubida = (extra: Record<string, unknown> = {}) => {
      const base = mockGet.getMockImplementation();
      mockGet.mockImplementation((path: string) =>
        path === "/pack/commerce/products"
          ? Promise.resolve([
              {
                id: "p-3",
                name: "Guantes",
                description: "De cuero",
                category_id: "c-1",
                category: "Ropa",
                price: 80,
                image_url: `${FIRMADA}?exp=1&sig=a`,
                image_url_mini: `${FIRMADA}.v320.webp?exp=2&sig=b`,
                image_url_grande: `${FIRMADA}.v1080.webp?exp=2&sig=c`,
                image_url_externa: "https://cdn.tienda.com/guantes.jpg",
                image_key: "t/productos/abc.jpg",
                variants: [{ id: "v-3", sku: "GU-01", attributes: {}, price: 80, stock: 4, active: true }],
                ...extra,
              },
            ])
          : base?.(path),
      );
    };
    const abrirProductos = async () => {
      const pantalla = await render(<ComercioScreen />);
      await waitFor(() => expect(pantalla.getByTestId("comercio-resumen")).toBeTruthy());
      await fireEvent.press(pantalla.getByTestId("comercio-productos"));
      return pantalla;
    };

    it("la lista usa la versión mini", async () => {
      conFotoSubida();
      const { getByTestId } = await abrirProductos();
      expect(getByTestId("foto-producto").props.source).toEqual({ uri: `${FIRMADA}.v320.webp?exp=2&sig=b` });
    });

    it("con un servidor sin versiones livianas la lista usa la original", async () => {
      conFotoSubida({ image_url_mini: undefined, image_url_grande: undefined });
      const { getByTestId } = await abrirProductos();
      expect(getByTestId("foto-producto").props.source).toEqual({ uri: `${FIRMADA}?exp=1&sig=a` });
    });

    it("al guardar no toca la foto: ni manda la URL firmada ni borra el link", async () => {
      conFotoSubida();
      const { getByTestId, queryByTestId } = await abrirProductos();
      await fireEvent.press(getByTestId("producto-p-3"));
      expect(queryByTestId("modal-foto")).toBeNull();
      expect(getByTestId("modal-foto-subida")).toBeTruthy();
      await fireEvent.changeText(getByTestId("modal-precio"), "90");
      await fireEvent.press(getByTestId("modal-crear"));

      await waitFor(() => expect(mockPost).toHaveBeenCalled());
      expect(mockPost.mock.calls[0]).toStrictEqual([
        "/pack/commerce/products",
        {
          product_id: "p-3",
          name: "Guantes",
          description: "De cuero",
          category_id: "c-1",
          sku: "GU-01",
          price: 90,
          stock: 4,
          stock_visto: 4,
        },
      ]);
    });
  });

  it("vaciar el link quita la foto de un producto sin foto subida (HU-CRM-01)", async () => {
    const { getByTestId } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-productos")).toBeTruthy());
    await fireEvent.press(getByTestId("comercio-productos"));
    await fireEvent.press(getByTestId("producto-p-2"));
    await fireEvent.changeText(getByTestId("modal-foto"), "");
    await fireEvent.press(getByTestId("modal-crear"));
    await waitFor(() => expect(mockPost.mock.calls[0]?.[1]).toMatchObject({ product_id: "p-2", image_url: "" }));
  });

  it("muestra el resumen con los KPIs del comercio (cierre de réplica)", async () => {
    const { getByTestId } = await render(<ComercioScreen />);
    await waitFor(() => expect(getByTestId("comercio-kpi-leads")).toBeTruthy());
    expect(getByTestId("comercio-kpi-productos").props.children).toBe(12);
    expect(getByTestId("comercio-kpi-pedidos").props.children).toBe(8);
  });

  it("abre en la pestaña pedida por el cajón del panel (HU-DS-11)", async () => {
    const { getByTestId } = await render(<ComercioScreen pestanaInicial={{ pestana: "pedidos", n: 1 }} />);
    await waitFor(() => expect(getByTestId("comercio-pedidos")).toHaveStyle({ borderBottomWidth: 2 }));
  });

  it("crea un pedido de mostrador con clave de idempotencia y sin precios (HU-MOS-01)", async () => {
    mockPost.mockResolvedValue({ id: "o-9", public_order_number: "OC-0009" });
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const pantalla = await render(<ComercioScreen pestanaInicial={{ pestana: "pedidos", n: 1 }} />);
    await fireEvent.press(await pantalla.findByTestId("comercio-nuevo-pedido"));
    await fireEvent.press(await pantalla.findByTestId("agregar-v-2"));
    await fireEvent.press(pantalla.getByTestId("nuevo-pedido-crear"));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith(
      "/pack/commerce/orders",
      { items: [{ variant_id: "v-2", quantity: 1 }], payment_method: "efectivo", discount: "0" },
      { "Idempotency-Key": expect.stringMatching(/^[0-9a-f-]{36}$/) },
    ));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Pedido OC-0009 creado", "Falta registrar el pago."));
  });

  it("tras un sin_stock ofrece «Vender igual» con una clave nueva (HU-MOS-01)", async () => {
    const { AdminApiError } = jest.requireActual("@core/api/admin");
    mockPost
      .mockRejectedValueOnce(new AdminApiError(409, "sin_stock", "No hay stock suficiente."))
      .mockResolvedValueOnce({ id: "o-10", public_order_number: "OC-0010" });
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const pantalla = await render(<ComercioScreen pestanaInicial={{ pestana: "pedidos", n: 1 }} />);
    await fireEvent.press(await pantalla.findByTestId("comercio-nuevo-pedido"));
    await fireEvent.press(await pantalla.findByTestId("agregar-v-2"));
    await fireEvent.press(pantalla.getByTestId("nuevo-pedido-crear"));
    await fireEvent.press(await pantalla.findByTestId("nuevo-pedido-vender-igual"));
    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(2));
    const [a, b] = mockPost.mock.calls;
    expect(a[2]["Idempotency-Key"]).not.toBe(b[2]["Idempotency-Key"]);
    expect(b[1].sell_without_stock).toBe(true);
  });
});

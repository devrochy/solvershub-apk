jest.mock("expo-secure-store");
const mockSeleccionar = jest.fn();
const mockLogout = jest.fn();
const mockTenants = jest.fn();
const mockExchange = jest.fn();

const SESION_FIJA = { token: "t-opaco", adminId: "a-1", role: "owner" };
jest.mock("@core/session/admin-session-context", () => ({
  useAdminSession: () => ({
    sesion: SESION_FIJA,
    loading: false,
    seleccionarNegocio: mockSeleccionar,
    logout: mockLogout,
  }),
}));
jest.mock("@core/api/auth-admin", () => ({
  apiTenantsAdmin: (...args: unknown[]) => mockTenants(...args),
  apiGestorToken: (...args: unknown[]) => mockExchange(...args),
  ApiAuthError: class extends Error {
    status: number;
    code: string;
    constructor(status: number, code: string, message: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
}));

import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { ApiAuthError } from "@core/api/auth-admin";
import { SeleccionNegocioAdminScreen } from "./SeleccionNegocioAdminScreen";

// Como responde `/admin/tenants`: `active` solo es true en el negocio seleccionado ahora.
const TENANTS = [
  { id: "t-1", name: "Negocio Uno", role: "owner", active: true },
  { id: "t-2", name: "Negocio Dos", role: "colaborador", active: false },
  { id: "t-3", name: "Negocio Tres", role: "owner", active: false },
];

describe("SeleccionNegocioAdminScreen (HU-APP-03)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSeleccionar.mockResolvedValue(undefined);
    mockLogout.mockResolvedValue(undefined);
    mockTenants.mockResolvedValue(TENANTS);
  });

  it("lista todos los negocios de la cuenta, no solo el seleccionado", async () => {
    const { getByTestId } = await render(
      <SeleccionNegocioAdminScreen
        onAutenticado={jest.fn()}
        onEntrarPanel={jest.fn()}
        onCancelar={jest.fn()}
      />,
    );
    await waitFor(() => expect(getByTestId("negocio-t-1")).toBeTruthy());
    expect(getByTestId("negocio-t-2")).toBeTruthy();
    expect(getByTestId("negocio-t-3")).toBeTruthy();
  });

  it("respeta el área segura (barra de estado y navegación del sistema)", async () => {
    const { getByTestId } = await render(
      <SeleccionNegocioAdminScreen
        onAutenticado={jest.fn()}
        onEntrarPanel={jest.fn()}
        onCancelar={jest.fn()}
      />,
    );
    await waitFor(() => expect(getByTestId("negocio-t-1")).toBeTruthy());
    expect(getByTestId("selector-negocio-admin").props.edges).toEqual([
      "top",
      "left",
      "right",
      "bottom",
    ]);
  });

  it("al elegir un negocio intercambia tokens y aplica la sesión", async () => {
    const CAMPO = { accessToken: "a", refreshToken: "r", rol: "propietario" };
    mockExchange.mockResolvedValue(CAMPO);
    const onAutenticado = jest.fn().mockResolvedValue(undefined);
    const onEntrarPanel = jest.fn();

    const { getByTestId } = await render(
      <SeleccionNegocioAdminScreen
        onAutenticado={onAutenticado}
        onEntrarPanel={onEntrarPanel}
        onCancelar={jest.fn()}
      />,
    );
    await waitFor(() => expect(getByTestId("negocio-t-1")).toBeTruthy());
    await fireEvent.press(getByTestId("negocio-t-1"));

    await waitFor(() => expect(onAutenticado).toHaveBeenCalledWith(CAMPO));
    expect(mockSeleccionar).toHaveBeenCalledWith("t-1");
    expect(mockExchange).toHaveBeenCalledWith("t-opaco", "t-1");
    expect(onEntrarPanel).not.toHaveBeenCalled();
  });

  it("si el negocio no tiene acceso de campo entra al panel", async () => {
    mockExchange.mockRejectedValue(new ApiAuthError(403, "sin_acceso_campo", "Sin acceso de campo en este negocio."));
    const onEntrarPanel = jest.fn();
    const onAutenticado = jest.fn();

    const { getByTestId } = await render(
      <SeleccionNegocioAdminScreen
        onAutenticado={onAutenticado}
        onEntrarPanel={onEntrarPanel}
        onCancelar={jest.fn()}
      />,
    );
    await waitFor(() => expect(getByTestId("negocio-t-2")).toBeTruthy());
    await fireEvent.press(getByTestId("negocio-t-2"));

    await waitFor(() => expect(onEntrarPanel).toHaveBeenCalled());
    expect(onAutenticado).not.toHaveBeenCalled();
  });

  it.each(["dispositivo_pendiente", "dispositivo_bloqueado", "dispositivo_no_autorizado", "dispositivo_requerido"])(
    "un 403 %s no lleva al panel ni muestra error: la raíz de la app muestra la espera del equipo",
    async (code) => {
      mockExchange.mockRejectedValue(new ApiAuthError(403, code, "Equipo no autorizado."));
      const onEntrarPanel = jest.fn();
      const { getByTestId, queryByText } = await render(
        <SeleccionNegocioAdminScreen onAutenticado={jest.fn()} onEntrarPanel={onEntrarPanel} onCancelar={jest.fn()} />,
      );
      await waitFor(() => expect(getByTestId("negocio-t-2")).toBeTruthy());
      await fireEvent.press(getByTestId("negocio-t-2"));
      await waitFor(() => expect(mockExchange).toHaveBeenCalled());
      expect(onEntrarPanel).not.toHaveBeenCalled();
      expect(queryByText(/No pudimos entrar/)).toBeNull();
    },
  );

  it("cualquier otro fallo del exchange muestra un error y no entra al panel", async () => {
    mockExchange.mockRejectedValue(new ApiAuthError(500, "boom", "Falla."));
    const onEntrarPanel = jest.fn();
    const { getByTestId, findByText } = await render(
      <SeleccionNegocioAdminScreen onAutenticado={jest.fn()} onEntrarPanel={onEntrarPanel} onCancelar={jest.fn()} />,
    );
    await waitFor(() => expect(getByTestId("negocio-t-2")).toBeTruthy());
    await fireEvent.press(getByTestId("negocio-t-2"));
    expect(await findByText("No pudimos entrar a ese negocio. Intenta de nuevo.")).toBeTruthy();
    expect(onEntrarPanel).not.toHaveBeenCalled();
  });

  it("al cancelar cierra la sesión admin", async () => {
    const onCancelar = jest.fn();
    const { getByTestId } = await render(
      <SeleccionNegocioAdminScreen
        onAutenticado={jest.fn()}
        onEntrarPanel={jest.fn()}
        onCancelar={onCancelar}
      />,
    );
    await fireEvent.press(getByTestId("selector-cancelar"));
    await waitFor(() => expect(mockLogout).toHaveBeenCalled());
    expect(onCancelar).toHaveBeenCalled();
  });
});

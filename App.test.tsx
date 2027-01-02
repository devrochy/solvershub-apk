/**
 * Recorrido de la raíz de la app al iniciar sesión: se monta `App` completa y solo se simulan la red
 * y las pantallas de destino. Cubre lo que las pruebas de cada pantalla no ven: que el árbol no se
 * vuelva a montar entre el login y el selector de negocio.
 */
const mockGuardado = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (k: string) => mockGuardado.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockGuardado.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockGuardado.delete(k)),
}));
jest.mock("expo-font", () => ({ ...jest.requireActual("expo-font"), useFonts: () => [true, null] }));
jest.mock("expo-splash-screen", () => ({ hideAsync: jest.fn(async () => undefined), preventAutoHideAsync: jest.fn() }));
jest.mock("./src/modules/presentacion", () => ({
  usePresentacion: () => ({ listo: true, vista: true, reduceMotion: true, marcarVista: jest.fn() }),
  debeMostrarPresentacion: () => false,
  PresentacionScreen: () => null,
}));
jest.mock("./src/data/bootstrap", () => ({ inicializarBase: jest.fn(async () => null) }));
const mockBiometria = { habilitada: false };
jest.mock("./src/modules/auth/biometria", () => ({
  biometriaDisponible: jest.fn(async () => false),
  biometriaHabilitada: jest.fn(async () => mockBiometria.habilitada),
  habilitarBiometria: jest.fn(),
  deshabilitarBiometria: jest.fn(),
  autenticarBiometria: jest.fn(async () => true),
}));
jest.mock("./src/navigation/PanelShell", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  const { useAdminSession } = jest.requireActual("@core/session/admin-session-context");
  const { useSession } = jest.requireActual("./src/modules/cobranza/session/session-context");
  return {
    PanelShell: () => {
      const { sesion, logout } = useAdminSession();
      const campo = useSession();
      return (
        <>
          <Text testID="panel">{sesion?.tenantName}</Text>
          <Pressable testID="salir" onPress={() => void campo.logout().then(logout)} />
        </>
      );
    },
  };
});

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import App from "./App";

const NEGOCIOS = [
  { id: "t-1", name: "Primero", role: "global" },
  { id: "t-2", name: "QA sin agentes", role: "global" },
];
let cuenta = NEGOCIOS;
let conCampo = true;
const pedidos: string[] = [];

function responder(url: string, init?: RequestInit) {
  const ruta = new URL(url).pathname.replace(/^.*\/api\/v1/, "");
  const negocio = (init?.headers as Record<string, string> | undefined)?.["X-Tenant-Id"] ?? cuenta[0].id;
  pedidos.push(`${ruta} ${negocio}`);
  const conActivo = cuenta.map((n) => ({ ...n, active: n.id === negocio }));
  if (ruta === "/auth/login") return [200, { token: `tok-${pedidos.length}`, admin_id: "a-1", expires_in: 3600 }];
  if (ruta === "/admin/me") {
    return [200, {
      email: "m@x.test", username: "m", nombre: "M", telefono: null, avatar_url: null, role: "master",
      tenant: conActivo.find((n) => n.active), tenant_count: cuenta.length, permissions: {}, plan: null,
    }];
  }
  if (ruta === "/admin/tenants") return [200, { items: conActivo, total: cuenta.length }];
  if (ruta === "/access/device-session") {
    return [200, { estado: "activo", permitido: true, politica: "abierto", requiereVinculacion: false }];
  }
  if (ruta === "/pack/cobranza/gestor-token") {
    return conCampo
      ? [200, { accessToken: "a", refreshToken: "r", rol: "master", perfil: { id: "a-1", usuario: "m", nombre: "M", apellido: "" } }]
      : [403, { error: { code: "sin_acceso_campo", message: "Sin acceso de campo." } }];
  }
  return [404, { error: { code: "no", message: "no" } }];
}

async function entrar() {
  await waitFor(() => expect(screen.getByTestId("login-usuario")).toBeTruthy());
  await fireEvent.changeText(screen.getByTestId("login-usuario"), "m");
  await fireEvent.changeText(screen.getByTestId("login-password"), "clave");
  await fireEvent.press(screen.getByTestId("login-entrar"));
}

describe("App: del inicio de sesión al negocio", () => {
  beforeEach(() => {
    mockGuardado.clear();
    mockBiometria.habilitada = false;
    cuenta = NEGOCIOS;
    conCampo = true;
    pedidos.length = 0;
    global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
      const [status, cuerpo] = responder(String(url), init) as [number, unknown];
      const res = {
        ok: status < 400, status, headers: new Headers(), json: async () => cuerpo,
        text: async () => JSON.stringify(cuerpo), clone: () => res,
      };
      return res;
    }) as never;
  });
  afterEach(async () => {
    await act(async () => screen.unmount());
  });

  it.each([true, false])("con varios negocios muestra el selector y entra al elegido (campo: %s)", async (campo) => {
    conCampo = campo;
    await render(<App />);
    await entrar();
    await waitFor(() => expect(screen.getByTestId("negocio-t-2")).toBeTruthy());
    expect(screen.getByTestId("negocio-t-1")).toBeTruthy();
    expect(screen.queryByTestId("panel")).toBeNull();
    await fireEvent.press(screen.getByTestId("negocio-t-2"));
    await waitFor(() => expect(screen.getByTestId("panel")).toHaveTextContent("QA sin agentes"));
    expect(pedidos).toContain("/pack/cobranza/gestor-token t-2");
    expect(pedidos).not.toContain("/pack/cobranza/gestor-token t-1");
  });

  it("al cerrar sesión y volver a entrar sale otra vez el selector", async () => {
    await render(<App />);
    await entrar();
    await waitFor(() => expect(screen.getByTestId("negocio-t-1")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("negocio-t-1"));
    await waitFor(() => expect(screen.getByTestId("panel")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("salir"));
    await entrar();
    await waitFor(() => expect(screen.getByTestId("negocio-t-2")).toBeTruthy());
    expect(screen.queryByTestId("panel")).toBeNull();
  });

  it("con desbloqueo biométrico, el selector sigue tras desbloquear", async () => {
    mockBiometria.habilitada = true;
    await render(<App />);
    await entrar();
    await waitFor(() => expect(screen.getByTestId("bloqueo-desbloquear")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("bloqueo-desbloquear"));
    await waitFor(() => expect(screen.getByTestId("negocio-t-2")).toBeTruthy());
  });

  it("con un solo negocio entra directo", async () => {
    cuenta = [NEGOCIOS[1]];
    await render(<App />);
    await entrar();
    await waitFor(() => expect(screen.getByTestId("panel")).toHaveTextContent("QA sin agentes"));
    expect(pedidos.some((p) => p.startsWith("/admin/tenants"))).toBe(false);
  });
});

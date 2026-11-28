const mockSesion = { token: "t", adminId: "a-1", email: "a@x.test", role: "admin", tenantId: "t-1", tenantName: "N", tenantRole: "owner", permissions: { referidos: "write" } };
jest.mock("@core/session/admin-session-context", () => ({ useAdminSession: () => ({ sesion: mockSesion }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("../api", () => ({ ...jest.requireActual("../api"), leerMiCodigo: jest.fn(), listarReferidos: jest.fn() }));

import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Share } from "react-native";
import { AdminApiError } from "@core/api/admin";
import { leerMiCodigo, listarReferidos } from "../api";
import { MI_CODIGO, pagina, referido } from "../testing";
import { ReferidosScreen } from "./ReferidosScreen";

const leerMock = leerMiCodigo as jest.MockedFunction<typeof leerMiCodigo>;
const listarMock = listarReferidos as jest.MockedFunction<typeof listarReferidos>;
let compartirSpy: jest.SpyInstance;

beforeEach(() => {
  leerMock.mockReset().mockResolvedValue(MI_CODIGO);
  listarMock.mockReset();
  compartirSpy = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
});
afterEach(() => compartirSpy.mockRestore());

describe("ReferidosScreen (HU-REF-15)", () => {
  it("muestra código, enlace, resumen y la lista con estado, plan, recompensa y fecha", async () => {
    listarMock.mockResolvedValue(
      pagina([
        referido({ id: "r-1", estado: "en_espera" }),
        referido({ id: "r-2", nombre: "Taller Sol", estado: "otorgado", recompensa: 3000, libera_en: null, otorgado_en: "2026-11-30T12:00:00Z" }),
        referido({ id: "r-3", nombre: "Otro", estado: "rechazado", plan: null, plan_nombre: null, recompensa: null, libera_en: null, motivo_publico: "No cumple las condiciones del programa" }),
      ]),
    );
    await render(<ReferidosScreen onBack={jest.fn()} />);
    expect((await screen.findByTestId("referidos-codigo")).props.children).toBe("K7M3PQ2X");
    expect(screen.getByTestId("referidos-codigo").props.accessibilityLabel).toBe("Tu código de referido es K 7 M 3 P Q 2 X");
    expect(screen.getByText("https://solvershub.site/?ref=K7M3PQ2X")).toBeTruthy();
    expect(screen.getByText("3.000")).toBeTruthy();
    expect(screen.getByText("7.000")).toBeTruthy();
    expect(screen.getByText("Estudio Aurora")).toBeTruthy();
    expect(screen.getByTestId("referidos-kpi-espera")).toBeTruthy();
    expect(screen.getAllByText("En espera").length).toBeGreaterThan(1);
    expect(screen.getByTestId("referido-r-1-recompensa").props.children).toMatch(/7\.000 créditos de regalo en camino/);
    expect(screen.getByTestId("referido-r-2-recompensa").props.children).toMatch(/^Ganaste 3\.000/);
    expect(screen.getByTestId("referido-r-3-motivo").props.children).toBe("No cumple las condiciones del programa");
    expect(screen.queryByTestId("referido-r-3-recompensa")).toBeNull();
    expect(screen.getByText(/Plan Premium: tú recibes 7\.000 créditos y tu referido 3\.000 créditos/)).toBeTruthy();
  });

  it("compartir abre el menú del sistema con el mensaje y el enlace", async () => {
    listarMock.mockResolvedValue(pagina([]));
    await render(<ReferidosScreen onBack={jest.fn()} />);
    await fireEvent.press(await screen.findByTestId("referidos-compartir"));
    expect(compartirSpy).toHaveBeenCalledWith({ message: expect.stringContaining("https://solvershub.site/?ref=K7M3PQ2X") });
  });

  it("si el menú de compartir falla lo dice, sin romper", async () => {
    listarMock.mockResolvedValue(pagina([]));
    compartirSpy.mockRejectedValue(new Error("boom"));
    await render(<ReferidosScreen onBack={jest.fn()} />);
    await fireEvent.press(await screen.findByTestId("referidos-compartir"));
    expect(await screen.findByTestId("referidos-compartir-error")).toBeTruthy();
  });

  it("es de solo lectura: no hay regenerar ni anular", async () => {
    listarMock.mockResolvedValue(pagina([referido()]));
    await render(<ReferidosScreen onBack={jest.fn()} />);
    await screen.findByTestId("referidos-codigo");
    expect(screen.queryByText(/regenerar|anular|nuevo código/i)).toBeNull();
  });

  it("sin referidos: estado vacío, con el código a la vista para compartir", async () => {
    listarMock.mockResolvedValue(pagina([]));
    await render(<ReferidosScreen onBack={jest.fn()} />);
    expect(await screen.findByTestId("referidos-vacio")).toBeTruthy();
    expect(screen.getByTestId("referidos-compartir")).toBeTruthy();
  });

  it("avisa si el programa está apagado", async () => {
    leerMock.mockResolvedValue({ ...MI_CODIGO, programa: { ...MI_CODIGO.programa, activo: false } });
    listarMock.mockResolvedValue(pagina([]));
    await render(<ReferidosScreen onBack={jest.fn()} />);
    expect(await screen.findByTestId("referidos-programa-apagado")).toBeTruthy();
  });

  it("muestra la carga y después el error con «Reintentar»", async () => {
    leerMock.mockRejectedValueOnce(new AdminApiError(500, "x", "falló"));
    listarMock.mockResolvedValue(pagina([]));
    await render(<ReferidosScreen onBack={jest.fn()} />);
    expect(await screen.findByTestId("referidos-error")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reintentar"));
    expect(await screen.findByTestId("referidos-codigo")).toBeTruthy();
  });

  it("un 403 explica que es solo del propietario", async () => {
    leerMock.mockRejectedValue(new AdminApiError(403, "forbidden", "no"));
    listarMock.mockResolvedValue(pagina([]));
    await render(<ReferidosScreen onBack={jest.fn()} />);
    expect(await screen.findByText(/Solo el propietario/)).toBeTruthy();
  });

  it("pagina con el cursor al llegar al final", async () => {
    listarMock.mockResolvedValueOnce(pagina([referido({ id: "r-1" })], { next_cursor: "c-2" }));
    listarMock.mockResolvedValueOnce(pagina([referido({ id: "r-2", nombre: "Segundo" })]));
    await render(<ReferidosScreen onBack={jest.fn()} />);
    await screen.findByText("Estudio Aurora");
    await fireEvent(screen.getByTestId("referidos-lista"), "endReached");
    await waitFor(() => expect(screen.getByText("Segundo")).toBeTruthy());
    expect(listarMock).toHaveBeenLastCalledWith(expect.anything(), { cursor: "c-2" });
  });
});

jest.mock("expo-secure-store");
jest.mock("@core/session/use-admin-api", () => ({ useAdminApi: jest.fn() }));

import { Alert } from "react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { useAdminApi } from "@core/session/use-admin-api";
import { AdminApiError } from "@core/api/admin";
import { AccesoSheet } from "./AccesoSheet";

const CID = "6b3db189-5388-479c-9d32-7f4a30a273cf";
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPut = jest.fn();
const mockDel = jest.fn();
const cliente = { get: mockGet, post: mockPost, put: mockPut, patch: jest.fn(), del: mockDel };

const CONTACTO = { id: "k1", canal: "whatsapp", external_id: "whatsapp:+573001234567", etiqueta: "Yo" };
const RESTRINGIDA = { acceso: "restringido", contactos: [CONTACTO], restringible: true };
const PUBLICA = { acceso: "publico", contactos: [], restringible: true };

function conexion(type_id: string) {
  return { id: CID, label: "Mi conexión", type_id };
}

/** Responde a las rutas de acceso; `rechazos` para la lista de intentos. */
function api(acceso: unknown, rechazos: unknown[] = []) {
  mockGet.mockImplementation(async (ruta: string) =>
    ruta.endsWith("/rejections") ? { items: rechazos } : acceso,
  );
}

/** Confirma el diálogo de `Alert.alert` pulsando su último botón (el de la acción). */
function confirmarAlerta() {
  jest.spyOn(Alert, "alert").mockImplementation((_t, _m, botones) => {
    const accion = botones?.[botones.length - 1];
    accion?.onPress?.();
  });
}

async function abrir(typeId: string, opciones: { puede?: boolean } = {}) {
  const pantalla = await render(
    <AccesoSheet visible onClose={jest.fn()} conexion={conexion(typeId)} puedeAdministrar={opciones.puede ?? true} />,
  );
  return pantalla;
}

describe("AccesoSheet (HU-PERS-04 · Acceso de la conexión)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    (useAdminApi as jest.Mock).mockReturnValue(cliente);
  });

  it("restringida: muestra el modo y la lista con la etiqueta y el número legible", async () => {
    api(RESTRINGIDA);
    const { findByTestId, getByText } = await abrir("whatsapp_meta");
    expect((await findByTestId("acceso-modo")).props.children).toMatch(/Restringido/);
    expect(getByText("+57 300 123 4567")).toBeTruthy();
    expect(getByText("Yo")).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith(`/admin/connections/${CID}/access`);
  });

  it("pública: ofrece restringir y no muestra lista ni rechazos", async () => {
    api(PUBLICA);
    const { findByTestId, queryByTestId, queryByText } = await abrir("whatsapp_meta");
    expect(await findByTestId("acceso-cambiar")).toBeTruthy();
    expect(queryByTestId("acceso-lista")).toBeNull();
    expect(queryByText("Intentos rechazados recientes")).toBeNull();
  });

  it("restringir pide confirmación y manda solo el modo; recarga sin cerrar", async () => {
    api(PUBLICA);
    mockPut.mockResolvedValue({ ...PUBLICA, acceso: "restringido" });
    confirmarAlerta();
    const { findByTestId } = await abrir("whatsapp_meta");
    fireEvent.press(await findByTestId("acceso-cambiar"));
    await waitFor(() => expect(mockPut).toHaveBeenCalledWith(`/admin/connections/${CID}/access`, { acceso: "restringido" }));
    expect(Alert.alert).toHaveBeenCalled();
    await waitFor(() => expect(mockGet.mock.calls.filter((c) => c[0].endsWith("/access")).length).toBeGreaterThan(1));
  });

  it("si la persona cancela la confirmación no se llama a la API", async () => {
    api(PUBLICA);
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const { findByTestId } = await abrir("whatsapp_meta");
    fireEvent.press(await findByTestId("acceso-cambiar"));
    expect(Alert.alert).toHaveBeenCalled();
    expect(mockPut).not.toHaveBeenCalled();
  });

  it("restringida sin contactos: avisa que nadie puede escribirle y cómo agregar al primero", async () => {
    api({ acceso: "restringido", contactos: [], restringible: true });
    const { findByTestId } = await abrir("whatsapp_meta");
    const aviso = await findByTestId("acceso-sin-contactos");
    expect(String(aviso.props.children)).toMatch(/Nadie puede escribirle/);
    expect(String(aviso.props.children)).toMatch(/Agrega el primer número/);
  });

  it("agrega un número con su etiqueta y recarga la lista", async () => {
    api(RESTRINGIDA);
    mockPost.mockResolvedValue({ id: "k2" });
    const { findByTestId } = await abrir("whatsapp_meta");
    fireEvent.changeText(await findByTestId("acceso-numero"), "+57 300 999 0000");
    fireEvent.changeText(await findByTestId("acceso-etiqueta"), "Socio");
    fireEvent.press(await findByTestId("acceso-agregar"));
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith(`/admin/connections/${CID}/access/contacts`, {
        numero: "+57 300 999 0000",
        etiqueta: "Socio",
      }),
    );
  });

  it("un número duplicado se explica en palabras del dueño", async () => {
    api(RESTRINGIDA);
    mockPost.mockRejectedValue(new AdminApiError(409, "contacto_duplicado", "x"));
    const { findByTestId } = await abrir("whatsapp_meta");
    fireEvent.changeText(await findByTestId("acceso-numero"), "+573001234567");
    fireEvent.press(await findByTestId("acceso-agregar"));
    const error = await findByTestId("acceso-error");
    expect(String(error.props.children)).toMatch(/ya está autorizado/);
  });

  it("quitar un contacto pide confirmación y lo da de baja", async () => {
    api(RESTRINGIDA);
    mockDel.mockResolvedValue(undefined);
    confirmarAlerta();
    const { findByTestId } = await abrir("whatsapp_meta");
    fireEvent.press(await findByTestId("acceso-quitar-k1"));
    await waitFor(() => expect(mockDel).toHaveBeenCalledWith(`/admin/connections/${CID}/access/contacts/k1`));
    expect(Alert.alert).toHaveBeenCalled();
  });

  it("Telegram: no pide número; genera el código y lo muestra con su vencimiento y la instrucción", async () => {
    api({ acceso: "restringido", contactos: [], restringible: true });
    mockPost.mockResolvedValue({ codigo: "ABCD2345", expira_en_s: 600 });
    const { findByTestId, queryByTestId } = await abrir("telegram");
    expect(queryByTestId("acceso-numero")).toBeNull();
    fireEvent.press(await findByTestId("acceso-generar-codigo"));
    expect((await findByTestId("acceso-codigo")).props.children).toBe("ABCD2345");
    expect((await findByTestId("acceso-vence")).props.children).toBe("Vence en 10 minutos");
    expect(String((await findByTestId("acceso-instruccion")).props.children)).toMatch(/bot en Telegram/);
    expect(mockPost).toHaveBeenCalledWith(`/admin/connections/${CID}/access/link-code`);
  });

  it("QR: la instrucción del código habla del número conectado", async () => {
    api({ acceso: "restringido", contactos: [], restringible: true });
    mockPost.mockResolvedValue({ codigo: "ABCD2345", expira_en_s: 600 });
    const { findByTestId } = await abrir("whatsapp_waweb");
    fireEvent.press(await findByTestId("acceso-generar-codigo"));
    expect(String((await findByTestId("acceso-instruccion")).props.children)).toMatch(/número conectado/);
  });

  it("rechazos recientes: remitente legible y cuándo, sin contenido", async () => {
    api(RESTRINGIDA, [{ canal: "whatsapp", remitente: "whatsapp:+573009990000", at: new Date().toISOString() }]);
    const { findByText, getByText } = await abrir("whatsapp_meta");
    expect(await findByText("Intentos rechazados recientes")).toBeTruthy();
    expect(getByText("+57 300 999 0000")).toBeTruthy();
    expect(getByText(/No se guarda lo que escribió/)).toBeTruthy();
  });

  it("sin rechazos lo dice en vez de dejar la sección vacía", async () => {
    api(RESTRINGIDA, []);
    const { findByText } = await abrir("whatsapp_meta");
    expect(await findByText("Sin intentos en los últimos 30 días.")).toBeTruthy();
  });

  it("chat web: no ofrece restringir, explica por qué y ni siquiera pide el acceso", async () => {
    api(PUBLICA);
    const { findByTestId, queryByTestId } = await abrir("webchat");
    expect(String((await findByTestId("acceso-sin-restringir")).props.children)).toMatch(/visitante anónimo/);
    expect(queryByTestId("acceso-cambiar")).toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });

  it("quien no administra solo mira: ve la lista y no tiene acciones", async () => {
    api(RESTRINGIDA);
    const { findByText, queryByTestId } = await abrir("whatsapp_meta", { puede: false });
    expect(await findByText("+57 300 123 4567")).toBeTruthy();
    expect(queryByTestId("acceso-cambiar")).toBeNull();
    expect(queryByTestId("acceso-quitar-k1")).toBeNull();
    expect(queryByTestId("acceso-numero")).toBeNull();
  });

  it("si no carga el acceso lo dice, sin romper la pantalla", async () => {
    mockGet.mockRejectedValue(new Error("sin red"));
    const { findByTestId } = await abrir("whatsapp_meta");
    expect(String((await findByTestId("acceso-error")).props.children)).toMatch(/No se pudo cargar/);
  });
});

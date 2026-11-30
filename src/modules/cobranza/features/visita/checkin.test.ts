import * as Location from "expo-location";
import { avisoDeZona, capturarUbicacion } from "./checkin";

jest.mock("expo-location", () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));

const permiso = Location.requestForegroundPermissionsAsync as jest.Mock;
const posicion = Location.getCurrentPositionAsync as jest.Mock;

describe("capturarUbicacion", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  it("devuelve la posición con precisión y hora de captura", async () => {
    permiso.mockResolvedValue({ granted: true });
    posicion.mockResolvedValue({
      coords: { latitude: 4.711, longitude: -74.072, accuracy: 9 },
      timestamp: Date.UTC(2026, 10, 29, 15, 0, 0),
    });
    await expect(capturarUbicacion()).resolves.toEqual({
      lat: 4.711,
      lng: -74.072,
      precisionM: 9,
      capturadoEn: "2026-11-29T15:00:00.000Z",
    });
  });

  it("sin permiso devuelve undefined y no pide la posición", async () => {
    permiso.mockResolvedValue({ granted: false });
    await expect(capturarUbicacion()).resolves.toBeUndefined();
    expect(posicion).not.toHaveBeenCalled();
  });

  it("si el GPS falla no lanza: el cobro sigue", async () => {
    permiso.mockResolvedValue({ granted: true });
    posicion.mockRejectedValue(new Error("gps apagado"));
    await expect(capturarUbicacion()).resolves.toBeUndefined();
  });

  it("si el GPS no responde en 8 s se rinde", async () => {
    jest.useFakeTimers();
    permiso.mockResolvedValue({ granted: true });
    posicion.mockReturnValue(new Promise(() => undefined));
    const promesa = capturarUbicacion();
    await jest.advanceTimersByTimeAsync(8100);
    await expect(promesa).resolves.toBeUndefined();
  });
});

describe("avisoDeZona", () => {
  it("avisa solo cuando está fuera de zona", () => {
    expect(avisoDeZona({ zonaEstado: "en_zona", distanciaM: 10 })).toBeNull();
    expect(avisoDeZona({ zonaEstado: "sin_posicion", distanciaM: null })).toBeNull();
    expect(avisoDeZona(undefined)).toBeNull();
    expect(avisoDeZona({ zonaEstado: "fuera_de_zona", distanciaM: 1112.4 })).toContain("a 1112 m");
  });
});

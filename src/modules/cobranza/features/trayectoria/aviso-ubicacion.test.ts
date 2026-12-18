import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  AVISO_UBICACION,
  VERSION_AVISO_UBICACION,
  aceptarAvisoUbicacion,
  avisoUbicacionAceptado,
} from "./aviso-ubicacion";

describe("aviso de ubicación (HU-COB-11)", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("no está aceptado la primera vez", async () => {
    expect(await avisoUbicacionAceptado()).toBe(false);
  });

  it("queda aceptado en este teléfono", async () => {
    await aceptarAvisoUbicacion();
    expect(await avisoUbicacionAceptado()).toBe(true);
  });

  it("una versión anterior del aviso no cuenta: el gestor lo vuelve a ver", async () => {
    await AsyncStorage.setItem("cobranza.aviso_ubicacion.version", String(VERSION_AVISO_UBICACION - 1));
    expect(await avisoUbicacionAceptado()).toBe(false);
  });

  it("dice qué se comparte, cuándo no y la retención de 30 días", () => {
    const texto = AVISO_UBICACION.parrafos.join(" ");
    expect(texto).toContain("cada 30 segundos");
    expect(texto).toContain("cada visita y pago");
    expect(texto).toContain("no se envía tu ubicación");
    expect(texto).toContain("se borran a los 30 días");
  });
});

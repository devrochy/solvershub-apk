import { creditos, detalleDeReferido, infoDeEstado, mensajeDeError, mensajeParaCompartir, recompensaEnPalabras } from "./textos";
import { referido } from "./testing";

describe("textos de referidos (HU-REF-15)", () => {
  it("el mensaje de compartir lleva el enlace", () => {
    expect(mensajeParaCompartir("https://solvershub.site/?ref=ABC")).toContain("https://solvershub.site/?ref=ABC");
  });

  it("créditos en singular y plural", () => {
    expect(creditos(1)).toBe("1 crédito");
    expect(creditos(7000)).toMatch(/^7\.000 créditos$/);
  });

  it("un estado desconocido del backend no rompe", () => {
    expect(infoDeEstado("otorgado").etiqueta).toBe("Otorgado");
    expect(infoDeEstado("algo_nuevo").etiqueta).toBe("En proceso");
  });

  it("la recompensa solo existe mientras está viva o ya se otorgó", () => {
    expect(recompensaEnPalabras(referido({ estado: "en_espera" }))).toMatch(/en camino/);
    expect(recompensaEnPalabras(referido({ estado: "otorgado" }))).toMatch(/^Ganaste 7\.000 créditos/);
    expect(recompensaEnPalabras(referido({ estado: "anulado" }))).toBeNull();
    expect(recompensaEnPalabras(referido({ estado: "atribuido", recompensa: null }))).toBeNull();
  });

  it("el detalle usa la fecha estimada solo en espera", () => {
    expect(detalleDeReferido(referido({ estado: "en_espera" }))).toMatch(/Plan Premium · se libera hacia el /);
    expect(detalleDeReferido(referido({ estado: "atribuido", plan_nombre: null }))).toMatch(/^Aún no paga un plan/);
  });

  it("el 403 dice que es del propietario", () => {
    expect(mensajeDeError(403)).toMatch(/propietario/);
    expect(mensajeDeError(null)).toMatch(/conexión/);
  });
});

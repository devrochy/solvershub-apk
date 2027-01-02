import {
  esTipoDocumentoValido,
  normalizarNumeroDocumento,
  validarNumeroDocumento,
} from "./tipo-documento";

describe("tipo-documento (APK)", () => {
  it("valida el número según el tipo", () => {
    expect(validarNumeroDocumento("ci", "1234567")).toBe(true);
    expect(validarNumeroDocumento("ci", "1001234567")).toBe(true);
    expect(validarNumeroDocumento("ci", "ABC")).toBe(false);
    expect(validarNumeroDocumento("pasaporte", "AB123456")).toBe(true);
    expect(validarNumeroDocumento("nit", "1234567890")).toBe(true);
    expect(validarNumeroDocumento("otro", "doc-123")).toBe(true);
  });

  it("valida los tipos que guarda el panel, en minúscula o mayúscula", () => {
    expect(validarNumeroDocumento("cc", "1029384756")).toBe(true);
    expect(validarNumeroDocumento("CC", "1029384756")).toBe(true);
    expect(validarNumeroDocumento("ce", "E123456")).toBe(true);
    expect(validarNumeroDocumento("CC", "ABC")).toBe(false);
    expect(validarNumeroDocumento("desconocido", "1029384756")).toBe(false);
  });

  it("normaliza espacios y mayúsculas", () => {
    expect(normalizarNumeroDocumento("  ab12 ")).toBe("AB12");
  });

  it("reconoce tipos válidos", () => {
    expect(esTipoDocumentoValido("ci")).toBe(true);
    expect(esTipoDocumentoValido("dni")).toBe(false);
  });
});

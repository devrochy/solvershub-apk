import type { Superpoder, TipoDePago } from "../api";
import {
  agruparPorDominio,
  conFrase,
  contenidoConHabilidades,
  cambioDeCuenta,
  cuentaDeLaRuta,
  ENTIDADES_DE_RESPALDO,
  entidadesSugeridas,
  errorDelArchivoQr,
  filtrarEntidades,
  mensajeDeErrorDeQr,
  puedeGestionarQr,
  QR_MAX_BYTES,
  seleccionConLinea,
  errorDeHabilidades,
  errorDeLaCuenta,
  estadoDesdeBorrador,
  frasesDistintas,
  habilidadesRecomendadas,
  resumenDeHabilidades,
  textoDeRecomendadoDelGrupo,
} from "./habilidades";

const poder = (id: string, group = "citas", phrases = ["quiero una cita", "agendar", "reservar"]): Superpoder => ({
  id,
  title: id,
  description: "",
  group,
  group_label: group === "citas" ? "Al agendar" : "Al cobrar",
  phrases,
  skill: "pack_calendar",
  version: "2.3.1",
});

const CATALOGO = [poder("pack_calendar.agendar"), poder("pack_calendar.cancelar"), poder("pack_payments.link", "pagos")];

describe("estación 2, Habilidades (HU-APP-23)", () => {
  it("lee los superpoderes encendidos y sus frases del borrador", () => {
    const estado = estadoDesdeBorrador({
      procedures: [{ id: "pack_calendar.agendar", version: "^2.0", overrides: { examples: ["sacar turno"] } }, { id: 3 }],
    });
    expect(estado).toEqual({ activos: ["pack_calendar.agendar"], frases: { "pack_calendar.agendar": ["sacar turno"] } });
  });

  it("lo recomendado es tenerlos todos encendidos", () => {
    expect(habilidadesRecomendadas(CATALOGO)).toEqual(CATALOGO.map((p) => p.id));
    expect(textoDeRecomendadoDelGrupo(5)).toBe("Recomendado: las 5");
  });

  it("guarda solo `procedures`: conserva la versión y la descripción anteriores y el resto del borrador", () => {
    const base = {
      persona: { maxLength: 500 },
      procedures: [{ id: "pack_calendar.agendar", version: "^1.0", overrides: { description: "propia" } }],
    };
    const nuevo = contenidoConHabilidades(
      base,
      { activos: ["pack_calendar.agendar", "pack_payments.link"], frases: { "pack_payments.link": [" pagar ya "] } },
      CATALOGO,
    );
    expect(nuevo.persona).toEqual({ maxLength: 500 });
    expect(nuevo.procedures).toEqual([
      { id: "pack_calendar.agendar", version: "^1.0", overrides: { description: "propia" } },
      { id: "pack_payments.link", version: "^2.0", overrides: { examples: ["pagar ya"] } },
    ]);
  });

  it("exige al menos uno y el mínimo de frases distintas", () => {
    expect(errorDeHabilidades({ activos: [], frases: {} }, CATALOGO, 3)).toBe("Marca al menos un superpoder para este agente.");
    expect(errorDeHabilidades({ activos: ["pack_calendar.agendar"], frases: {} }, CATALOGO, 3)).toBeNull();
    expect(errorDeHabilidades({ activos: ["pack_calendar.agendar"], frases: {} }, CATALOGO, 4)).toMatch(/agrega 1 más/);
    expect(frasesDistintas(poder("x", "citas", ["Agendar", "agendar!"]), ["agéndar"])).toBe(1);
    expect(conFrase(["Agendar"], " agendar ")).toEqual(["Agendar"]);
    expect(conFrase(["Agendar"], "Otra")).toEqual(["Agendar", "Otra"]);
  });

  it("agrupa por dominio y resume lo encendido", () => {
    expect(agruparPorDominio(CATALOGO).map((g) => [g.label, g.items.length])).toEqual([
      ["Al agendar", 2],
      ["Al cobrar", 1],
    ]);
    expect(resumenDeHabilidades({ activos: ["pack_calendar.agendar"], frases: {} }, CATALOGO)).toBe("1 de 3 encendidas");
  });

  describe("«Al cobrar» con tipos de pago del negocio (ADR-0220)", () => {
    const tipo = (p: Partial<TipoDePago>): TipoDePago => ({
      id: "t", kind: "transferencia", nombre: "N", enabled: true, is_default: false, position: 0, instructions: "", config: {}, tiene_qr: false, ...p,
    });
    const nequi = tipo({ id: "tr", config: { entity: "Nequi", accountNumber: "1", holderName: "Ana", proof_required: false } });

    it("lee la cuenta del primer tipo de transferencia", () => {
      expect(cuentaDeLaRuta([tipo({ kind: "contra_entrega" }), nequi])).toEqual({ entidad: "Nequi", numero: "1" });
      expect(cuentaDeLaRuta(null)).toEqual({ entidad: "", numero: "" });
      expect(errorDeLaCuenta({ entidad: "Nequi", numero: "" })).toBe("La cuenta necesita la entidad y el número.");
      expect(errorDeLaCuenta({ entidad: "", numero: "" })).toBeNull();
    });

    it("edita el tipo existente conservando titular y comprobante; crea uno si no hay; no toca si no cambió", () => {
      expect(cambioDeCuenta([nequi], { entidad: "Nequi ", numero: "1" })).toBeNull();
      expect(cambioDeCuenta([nequi], { entidad: "Bancolombia", numero: "123" })).toEqual({
        accion: "editar",
        id: "tr",
        config: { entity: "Bancolombia", accountNumber: "123", holderName: "Ana", proof_required: false },
      });
      expect(cambioDeCuenta([], { entidad: "Bancolombia", numero: "123" })).toEqual({
        accion: "crear",
        cuerpo: { kind: "transferencia", nombre: "Bancolombia", config: { entity: "Bancolombia", accountNumber: "123", proof_required: true, ocr_enabled: true } },
      });
      expect(cambioDeCuenta([nequi], { entidad: "", numero: "" })).toBeNull(); // la ruta no borra tipos
    });

    it("elegir otro pago en línea reemplaza al anterior y conserva el resto", () => {
      const tipos = [tipo({ id: "ce", kind: "contra_entrega" }), nequi, tipo({ id: "l1", kind: "pago_en_linea" }), tipo({ id: "l2", kind: "pago_en_linea" })];
      expect(seleccionConLinea(["ce", "tr", "l1"], tipos, "l2")).toEqual(["ce", "tr", "l2"]);
    });
  });
});

describe("«Al cobrar»: sugerencias de entidad y QR", () => {
  it("usa el catálogo (billeteras y bancos, sin repetidos) o el respaldo si no hay", () => {
    expect(entidadesSugeridas({ bancos: ["Bancolombia", "Nequi"], billeteras: ["Nequi", "Daviplata"] })).toEqual(["Nequi", "Daviplata", "Bancolombia"]);
    expect(entidadesSugeridas(null)).toEqual(ENTIDADES_DE_RESPALDO);
    expect(entidadesSugeridas({ bancos: [], billeteras: [] })).toEqual(ENTIDADES_DE_RESPALDO);
  });

  it("filtra sin tildes ni mayúsculas, y una coincidencia exacta ya no sugiere", () => {
    const o = ["Banco de Bogotá", "Bancolombia", "Nequi"];
    expect(filtrarEntidades(o, "")).toEqual(o);
    expect(filtrarEntidades(o, "BOGOTA")).toEqual(["Banco de Bogotá"]);
    expect(filtrarEntidades(o, "banco")).toEqual(["Banco de Bogotá", "Bancolombia"]);
    expect(filtrarEntidades(o, "nequi")).toEqual([]);
    expect(filtrarEntidades(o, "otra cosa")).toEqual([]);
  });

  it("valida el QR: PNG/JPEG/WEBP, no vacío y hasta 2 MB", () => {
    expect(errorDelArchivoQr({ type: "image/png", bytes: 1000 })).toBeNull();
    expect(errorDelArchivoQr({ type: "image/webp", bytes: QR_MAX_BYTES })).toBeNull();
    expect(errorDelArchivoQr({ type: "image/gif", bytes: 1000 })).toMatch(/PNG, JPG o WEBP/);
    expect(errorDelArchivoQr({ type: "image/png", bytes: 0 })).toMatch(/vacía/);
    expect(errorDelArchivoQr({ type: "image/png", bytes: QR_MAX_BYTES + 1 })).toMatch(/2 MB/);
  });

  it("traduce los códigos del servidor y deja pasar el resto", () => {
    expect(mensajeDeErrorDeQr("formato", "x")).toMatch(/PNG/);
    expect(mensajeDeErrorDeQr("muy_grande", "x")).toMatch(/2 MB/);
    expect(mensajeDeErrorDeQr("vacio", "x")).toMatch(/vacía/);
    expect(mensajeDeErrorDeQr("otro", "tal cual")).toBe("tal cual");
  });

  it("solo master y dueño gestionan el QR", () => {
    expect(puedeGestionarQr({ role: "master" })).toBe(true);
    expect(puedeGestionarQr({ role: "admin", tenantRole: "owner" })).toBe(true);
    expect(puedeGestionarQr({ role: "admin", tenantRole: "colaborador" })).toBe(false);
    expect(puedeGestionarQr(null)).toBe(false);
  });
});

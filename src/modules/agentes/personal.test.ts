import {
  AVISO_SIN_CANAL,
  destinoElegible,
  elegidasIniciales,
  esAsistentePersonal,
  motivoNoElegible,
  sinConexionRestringida,
  type DestinoDePersonal,
} from "./personal";

function destino(parcial: Partial<DestinoDePersonal> = {}): DestinoDePersonal {
  return {
    connection_id: "c1",
    label: "Mi número",
    channel: "whatsapp",
    installed: false,
    covers_skills: true,
    acceso: "publico",
    ...parcial,
  };
}

const publico = destino({ connection_id: "p1" });
const restringido = destino({ connection_id: "r1", acceso: "restringido" });

describe("asistente personal en el asistente de creación (HU-PERS-09)", () => {
  it("solo el tipo `personal` es personal", () => {
    expect(esAsistentePersonal("personal")).toBe(true);
    expect(esAsistentePersonal("ventas")).toBe(false);
    expect(esAsistentePersonal(null)).toBe(false);
    expect(esAsistentePersonal(undefined)).toBe(false);
  });

  it("un agente de cliente va en cualquier conexión que cubra sus habilidades", () => {
    expect(destinoElegible(publico, false)).toBe(true);
    expect(destinoElegible(restringido, false)).toBe(true);
    expect(destinoElegible(destino({ covers_skills: false }), false)).toBe(false);
  });

  it("un personal solo va en una conexión restringida", () => {
    expect(destinoElegible(restringido, true)).toBe(true);
    expect(destinoElegible(publico, true)).toBe(false);
    expect(destinoElegible(destino({ acceso: "restringido", covers_skills: false }), true)).toBe(false);
  });

  it("explica por qué una pública no sirve y dónde restringirla", () => {
    expect(motivoNoElegible(publico, true)).toMatch(/pública.*cualquiera podría escribirle/);
    expect(motivoNoElegible(publico, true)).toMatch(/Configuración › Conexiones › Acceso/);
  });

  it("el chat web no se puede restringir y el motivo no manda a restringirlo", () => {
    const motivo = motivoNoElegible(destino({ channel: "webchat" }), true);
    expect(motivo).toMatch(/visitante anónimo/);
    expect(motivo).not.toMatch(/Acceso/);
  });

  it("sin motivo si sirve, si no es personal o si lo que falta son habilidades", () => {
    expect(motivoNoElegible(restringido, true)).toBeNull();
    expect(motivoNoElegible(publico, false)).toBeNull();
    expect(motivoNoElegible(destino({ acceso: "restringido", covers_skills: false }), true)).toBeNull();
  });

  describe("conexiones marcadas al llegar a «Dónde atiende»", () => {
    it("un personal nunca llega con una pública marcada, ni instalada ni única", () => {
      expect(elegidasIniciales([destino({ installed: true })], true)).toEqual([]);
      expect(elegidasIniciales([publico], true)).toEqual([]);
    });

    it("llega con la primera restringida que sirve", () => {
      expect(elegidasIniciales([publico, restringido], true)).toEqual(["r1"]);
    });

    it("un agente de cliente conserva lo de siempre: las instaladas, la única o la primera que sirve", () => {
      const instalada = destino({ connection_id: "i1", installed: true });
      expect(elegidasIniciales([publico, instalada], false)).toEqual(["i1"]);
      expect(elegidasIniciales([publico], false)).toEqual(["p1"]);
      expect(elegidasIniciales([publico, destino({ connection_id: "p2" })], false)).toEqual(["p1"]);
      expect(elegidasIniciales([], false)).toEqual([]);
    });
  });

  it("un personal sin restringida que sirva debe elegir o crear una; un agente de cliente nunca", () => {
    expect(sinConexionRestringida([], true)).toBe(true);
    expect(sinConexionRestringida([publico], true)).toBe(true);
    expect(sinConexionRestringida([publico, restringido], true)).toBe(false);
    expect(sinConexionRestringida([], false)).toBe(false);
  });

  it("el aviso dice que se puede probar y que aún no atiende por ningún canal", () => {
    expect(AVISO_SIN_CANAL()).toMatch(/aún no atiende por ningún canal/);
    expect(AVISO_SIN_CANAL()).toMatch(/puedes probarlo/i);
  });
});

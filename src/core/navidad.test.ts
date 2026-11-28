import { esNavidad } from "./navidad";

describe("esNavidad", () => {
  it("auto: del 1 de diciembre al 6 de enero (hora de Bogotá)", () => {
    expect(esNavidad(new Date("2026-11-30T12:00:00-05:00"), "auto")).toBe(false);
    expect(esNavidad(new Date("2026-12-01T00:00:00-05:00"), "auto")).toBe(true);
    expect(esNavidad(new Date("2027-01-06T23:59:00-05:00"), "auto")).toBe(true);
    expect(esNavidad(new Date("2027-01-07T00:00:00-05:00"), "auto")).toBe(false);
  });

  it("usa la hora de Bogotá aunque UTC ya sea otro día", () => {
    expect(esNavidad(new Date("2026-12-01T03:00:00Z"), "auto")).toBe(false);
    expect(esNavidad(new Date("2026-12-01T05:00:00Z"), "auto")).toBe(true);
  });

  it("on y off fuerzan el resultado", () => {
    expect(esNavidad(new Date("2026-07-01T12:00:00Z"), "on")).toBe(true);
    expect(esNavidad(new Date("2026-12-25T12:00:00Z"), "off")).toBe(false);
  });
});

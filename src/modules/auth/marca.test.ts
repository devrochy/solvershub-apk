import { fuenteLogo, LOGO_NAVIDAD_POR_TEMA, LOGO_POR_TEMA } from "./marca";

describe("fuenteLogo", () => {
  const previo = process.env.EXPO_PUBLIC_XMAS_DOODLE;
  afterEach(() => {
    process.env.EXPO_PUBLIC_XMAS_DOODLE = previo;
  });

  it("fuera de temporada usa el logo neutro", () => {
    process.env.EXPO_PUBLIC_XMAS_DOODLE = "off";
    expect(fuenteLogo("oscuro")).toBe(LOGO_POR_TEMA.oscuro);
  });

  it("en temporada usa el logo navideño de cada tema", () => {
    process.env.EXPO_PUBLIC_XMAS_DOODLE = "on";
    expect(fuenteLogo("claro")).toBe(LOGO_NAVIDAD_POR_TEMA.claro);
    expect(fuenteLogo("oscuro")).toBe(LOGO_NAVIDAD_POR_TEMA.oscuro);
  });
});

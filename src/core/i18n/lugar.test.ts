import { idiomaDe } from "./lugar";

describe("idioma según el lugar", () => {
  it("la zona horaria manda sobre el idioma del teléfono", () => {
    expect(idiomaDe("America/Bogota", "en-US")).toBe("es");
    expect(idiomaDe("America/Argentina/Buenos_Aires", "en-US")).toBe("es");
    expect(idiomaDe("Europe/Madrid", undefined)).toBe("es");
    expect(idiomaDe("America/New_York", "es-CO")).toBe("en");
    expect(idiomaDe("America/Sao_Paulo", "pt-BR")).toBe("en");
  });

  it("sin zona horaria útil usa el idioma del teléfono, y sin nada, inglés", () => {
    for (const zona of [undefined, "UTC", "Etc/GMT+5"]) {
      expect(idiomaDe(zona, "es-419")).toBe("es");
      expect(idiomaDe(zona, "en-US")).toBe("en");
      expect(idiomaDe(zona, undefined)).toBe("en");
    }
  });
});

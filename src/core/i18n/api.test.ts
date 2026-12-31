
import { respuestaDeLaApi, textoDeLaApi } from "@/core/i18n/api";

import { setLocale } from "@/core/i18n";
afterEach(() => setLocale("es"));

describe("textos de la API", () => {
  it("en español no cambia nada", () => {
    expect(textoDeLaApi("Cliente no encontrado.")).toBe("Cliente no encontrado.");
  });

  it("en inglés traduce los fijos y los que llevan datos; lo desconocido sale igual", () => {
    setLocale("en");
    expect(textoDeLaApi("Cliente no encontrado.")).toBe("Customer not found.");
    expect(textoDeLaApi("La conversación ya la atiende Ana.")).toBe("Ana is already handling the conversation.");
    expect(textoDeLaApi("Algo nuevo del backend.")).toBe("Algo nuevo del backend.");
  });

  it("en un catálogo traduce lo que se muestra y respeta claves, valores y frases", () => {
    setLocale("en");
    const tipo = { key: "ventas", name: "Ventas", valor: "Ventas", phrases: ["Ventas"] };
    expect(respuestaDeLaApi("/admin/agent-types", { types: [tipo] })).toEqual({ types: [{ ...tipo, name: "Sales" }] });
  });

  it("los datos del negocio no se traducen", () => {
    setLocale("en");
    const datos = { name: "Transferencia" };
    expect(respuestaDeLaApi("/pack/payments/types", datos)).toBe(datos);
    expect(respuestaDeLaApi("/admin/agents/1", datos)).toBe(datos);
  });
});

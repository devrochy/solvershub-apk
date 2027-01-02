import { leerPrecio } from "./precio";

describe("leerPrecio", () => {
  it.each([
    ["25000", 25000],
    ["25.000", 25000],
    ["25,000", 25000],
    ["$25000", 25000],
    ["$ 1.250.000", 1250000],
    ["1.250.000,50", 1250000.5],
    ["1,250,000.5", 1250000.5],
    ["120.5", 120.5],
    ["120,50", 120.5],
    ["0", 0],
  ])("%s es %d", (texto, valor) => {
    expect(leerPrecio(texto)).toBe(valor);
  });

  it.each(["", "   ", "$"])("«%s» es vacío: el precio es opcional", (texto) => {
    expect(leerPrecio(texto)).toBeUndefined();
  });

  it.each(["abc", "25 mil", "-25000", "25.00.000", "1.250,000", "25.0000", "12.50.5"])("«%s» no se entiende", (texto) => {
    expect(leerPrecio(texto)).toBeNull();
  });
});

import type { ProductOut } from "./api";
import { cuerpoDeVenta, falta, subtotalDe, variantesVendibles, type ClienteDeVenta } from "./pedido-de-mostrador";

const generico: ClienteDeVenta = { modo: "generico", nombre: "", telefono: "", correo: "" };
const catalogo = [
  { variantId: "a", nombre: "Camisa · M", precio: 10000, stock: 5 },
  { variantId: "b", nombre: "Gorra", precio: 4000, stock: 0 },
];

describe("pedido de mostrador (HU-MOS-01)", () => {
  it("ofrece una opción por variante activa y suma la talla solo si hay varias", () => {
    const productos = [
      {
        name: "Camisa",
        variants: [
          { id: "a", attributes: { talla: "M" }, price: 10, stock: 1, active: true },
          { id: "c", attributes: { talla: "L" }, price: 10, stock: 1, active: true },
        ],
      },
      {
        name: "Gorra",
        variants: [
          { id: "b", attributes: {}, price: 4, stock: 0, active: true },
          { id: "x", attributes: {}, price: 4, stock: 0, active: false },
        ],
      },
    ] as unknown as ProductOut[];
    expect(variantesVendibles(productos).map((v) => v.nombre)).toEqual(["Camisa · L", "Camisa · M", "Gorra"]);
  });

  it("estima el subtotal con los precios del catálogo", () => {
    expect(subtotalDe([{ variantId: "a", cantidad: 2 }, { variantId: "b", cantidad: 1 }], catalogo)).toBe(24000);
  });

  it("dice qué falta antes de vender", () => {
    expect(falta([], 0, 0, generico)).toMatch(/al menos un producto/);
    expect(falta([{ variantId: "a", cantidad: 0 }], 0, 0, generico)).toMatch(/cantidades/);
    expect(falta([{ variantId: "a", cantidad: 1 }], 20000, 10000, generico)).toMatch(/descuento/);
    expect(falta([{ variantId: "a", cantidad: 1 }], 0, 10000, { ...generico, modo: "nuevo" })).toMatch(/nombre/);
    expect(falta([{ variantId: "a", cantidad: 1 }], 0, 10000, { ...generico, modo: "nuevo", nombre: "Ana" })).toMatch(/teléfono o un correo/);
    expect(falta([{ variantId: "a", cantidad: 1 }], 0, 10000, generico)).toBeNull();
  });

  it("el cuerpo nunca lleva precios ni totales", () => {
    const c = cuerpoDeVenta({ lineas: [{ variantId: "a", cantidad: 2 }], descuento: 3000, metodo: "efectivo", cliente: generico, venderSinStock: false });
    expect(c).toEqual({ items: [{ variant_id: "a", quantity: 2 }], payment_method: "efectivo", discount: "3000" });
    const n = cuerpoDeVenta({
      lineas: [{ variantId: "a", cantidad: 1 }],
      descuento: 0,
      metodo: "datafono",
      cliente: { modo: "nuevo", nombre: " Ana ", telefono: "300", correo: "" },
      venderSinStock: true,
    });
    expect(n).toMatchObject({ customer: { name: "Ana", phone: "300" }, sell_without_stock: true });
    expect(JSON.stringify(n)).not.toMatch(/price|total/);
  });
});

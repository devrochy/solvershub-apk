/**
 * «Nuevo pedido» de mostrador (HU-MOS-01): lógica pura de la venta presencial. El servidor calcula
 * precios y totales desde el catálogo; aquí solo se arma el cuerpo y se estima el total a mostrar.
 */
import type { CuerpoDeVenta, ProductOut } from "./api";

export type VarianteVendible = { variantId: string; nombre: string; precio: number; stock: number };
export type LineaDeVenta = { variantId: string; cantidad: number };
export type ClienteDeVenta = { modo: "generico" | "nuevo"; nombre: string; telefono: string; correo: string };

export const METODOS_DE_MOSTRADOR = [
  { valor: "efectivo", etiqueta: "Efectivo" },
  { valor: "datafono", etiqueta: "Datáfono" },
  { valor: "transferencia", etiqueta: "Transferencia" },
] as const;

function nombreDeVariante(atributos: Record<string, unknown>): string {
  const valores = Object.values(atributos ?? {}).filter((v) => v !== null && v !== undefined && String(v).trim() !== "");
  return valores.length > 0 ? valores.map(String).join(" ") : "Única";
}

/** Una opción por variante activa: «Camisa · M»; sin sufijo si el producto tiene una sola. */
export function variantesVendibles(productos: ProductOut[]): VarianteVendible[] {
  const filas: VarianteVendible[] = [];
  for (const p of productos) {
    const activas = p.variants.filter((v) => v.active);
    for (const v of activas) {
      if (!v.id) continue;
      filas.push({
        variantId: v.id,
        nombre: activas.length === 1 ? p.name : `${p.name} · ${nombreDeVariante(v.attributes as Record<string, unknown>)}`,
        precio: v.price,
        stock: v.stock,
      });
    }
  }
  return filas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export function subtotalDe(lineas: LineaDeVenta[], catalogo: VarianteVendible[]): number {
  return lineas.reduce((suma, l) => suma + (catalogo.find((v) => v.variantId === l.variantId)?.precio ?? 0) * l.cantidad, 0);
}

/** Lo que falta para poder vender, en palabras; `null` si está lista. */
export function falta(lineas: LineaDeVenta[], descuento: number, subtotal: number, cliente: ClienteDeVenta): string | null {
  if (lineas.length === 0) return "Agrega al menos un producto.";
  if (lineas.some((l) => !Number.isInteger(l.cantidad) || l.cantidad < 1)) return "Las cantidades tienen que ser de 1 en adelante.";
  if (descuento < 0) return "El descuento no puede ser negativo.";
  if (descuento > subtotal) return "El descuento no puede superar el subtotal.";
  if (cliente.modo === "nuevo") {
    if (!cliente.nombre.trim()) return "Escribe el nombre del cliente.";
    if (!cliente.telefono.trim() && !cliente.correo.trim()) return "Escribe un teléfono o un correo del cliente.";
  }
  return null;
}

/** Cuerpo de `POST /pack/commerce/orders`; nunca lleva precios ni totales. */
export function cuerpoDeVenta(args: {
  lineas: LineaDeVenta[];
  descuento: number;
  metodo: string;
  cliente: ClienteDeVenta;
  venderSinStock: boolean;
}): CuerpoDeVenta {
  const { lineas, descuento, metodo, cliente, venderSinStock } = args;
  return {
    items: lineas.map((l) => ({ variant_id: l.variantId, quantity: l.cantidad })),
    payment_method: metodo,
    discount: String(Math.max(0, descuento)),
    ...(cliente.modo === "nuevo"
      ? {
          customer: {
            name: cliente.nombre.trim(),
            ...(cliente.telefono.trim() ? { phone: cliente.telefono.trim() } : {}),
            ...(cliente.correo.trim() ? { email: cliente.correo.trim() } : {}),
          },
        }
      : {}),
    ...(venderSinStock ? { sell_without_stock: true } : {}),
  };
}

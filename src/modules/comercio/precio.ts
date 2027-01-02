/**
 * Lee un precio como lo escribe la gente: «25000», «25.000», «$ 1.250.000», «25,000» o «1.250.000,50».
 * Un separador seguido de tres cifras es de miles; seguido de una o dos, de decimales.
 *
 * `undefined` = vacío (el precio es opcional); `null` = no se entiende, y no se debe guardar.
 */
export function leerPrecio(texto: string): number | null | undefined {
  const limpio = texto.replace(/[\s$]/g, "");
  if (!limpio) return undefined;
  if (/^\d+([.,]\d{1,2})?$/.test(limpio)) return Number(limpio.replace(",", "."));
  const miles = /^(\d{1,3}(?:([.,])\d{3})(?:\2\d{3})*)(?:(?!\2)[.,](\d{1,2}))?$/.exec(limpio);
  if (!miles) return null;
  return Number(`${miles[1]!.replace(/[.,]/g, "")}.${miles[3] ?? "0"}`);
}

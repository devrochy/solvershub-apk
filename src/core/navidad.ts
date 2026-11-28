/**
 * Temporada navideña de la marca: del 1 de diciembre al 6 de enero, hora de Bogotá.
 *
 * `EXPO_PUBLIC_XMAS_DOODLE=on|off` fuerza el resultado (se resuelve al empaquetar el bundle, por eso un OTA basta);
 * sin valor manda la fecha. Solo cambian el logo del login y el horizontal con ícono: el ícono nativo de la app y la
 * pantalla de arranque son del build y no cambian por OTA. Ver `docs/navidad-2026.md`.
 */
export type ModoNavidad = "on" | "off" | "auto";

export function modoNavidadDelEntorno(): ModoNavidad {
  const v = process.env.EXPO_PUBLIC_XMAS_DOODLE;
  return v === "on" || v === "off" ? v : "auto";
}

export function esNavidad(ahora: Date = new Date(), modo: ModoNavidad = modoNavidadDelEntorno()): boolean {
  if (modo === "on") return true;
  if (modo === "off") return false;
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: "America/Bogota", month: "numeric", day: "numeric" }).formatToParts(ahora);
  const mes = Number(partes.find((p) => p.type === "month")?.value);
  const dia = Number(partes.find((p) => p.type === "day")?.value);
  return mes === 12 || (mes === 1 && dia <= 6);
}

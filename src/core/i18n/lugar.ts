/**
 * Idioma según el lugar donde está el teléfono. Se saca de la zona horaria, que sigue a la ubicación aunque el teléfono
 * esté en otro idioma, y no pide permisos ni un módulo nativo nuevo (llega por OTA).
 */
const CIUDADES = new Set(
  (
    "Bogota Lima Guayaquil Galapagos Caracas La_Paz Asuncion Montevideo Santiago Punta_Arenas Coyhaique Easter " +
    "Buenos_Aires Cordoba Mendoza Jujuy Catamarca Rosario Salta Tucuman San_Juan San_Luis La_Rioja Rio_Gallegos Ushuaia " +
    "Mexico_City Cancun Merida Monterrey Matamoros Chihuahua Ciudad_Juarez Ojinaga Mazatlan Bahia_Banderas Hermosillo " +
    "Tijuana Ensenada Santa_Isabel " +
    "Guatemala El_Salvador Tegucigalpa Managua Costa_Rica Panama Havana Santo_Domingo Puerto_Rico " +
    "Madrid Ceuta Canary Malabo"
  ).split(" "),
);

/** Sin la zona horaria (o con una genérica como `UTC`) manda el idioma del teléfono. */
export function idiomaDe(zona: string | undefined, idiomaDelTelefono: string | undefined): "en" | "es" {
  const ciudad = zona?.includes("/") && !zona.startsWith("Etc/") ? zona.split("/").pop() : undefined;
  if (ciudad) return CIUDADES.has(ciudad) ? "es" : "en";
  return /^es\b/i.test(idiomaDelTelefono ?? "") ? "es" : "en";
}

export function idiomaDelLugar(): "en" | "es" {
  try {
    const { timeZone, locale } = Intl.DateTimeFormat().resolvedOptions();
    return idiomaDe(timeZone, locale);
  } catch {
    return "en";
  }
}

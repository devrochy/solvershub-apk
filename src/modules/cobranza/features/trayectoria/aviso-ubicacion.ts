import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Aviso de privacidad al iniciar la trayectoria (HU-COB-11, ADR-0232 de agent-core). El texto lo
 * aprobó el dueño el 2026-12-18. Si cambia, se sube `VERSION_AVISO_UBICACION` y el gestor lo vuelve
 * a ver una vez.
 */
export const VERSION_AVISO_UBICACION = 1;
const CLAVE = "cobranza.aviso_ubicacion.version";

export const AVISO_UBICACION = {
  titulo: "Compartir tu ubicación",
  parrafos: [
    "Mientras tengas la trayectoria activa y la app abierta, tu ubicación se comparte con el negocio cada 30 segundos, para que vean en el mapa cómo va la ruta del día. También se guarda la ubicación de cada visita y pago que registres.",
    "Con la app cerrada o la trayectoria detenida, no se envía tu ubicación. Las posiciones de la ruta se borran a los 30 días.",
  ],
  aceptar: "Entendido, iniciar",
  rechazar: "Ahora no",
} as const;

/** `true` si el gestor ya aceptó la versión vigente del aviso en este teléfono. */
export async function avisoUbicacionAceptado(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(CLAVE)) === String(VERSION_AVISO_UBICACION);
  } catch {
    return false; // sin almacenamiento, se vuelve a mostrar: mejor de más que de menos
  }
}

export async function aceptarAvisoUbicacion(): Promise<void> {
  try {
    await AsyncStorage.setItem(CLAVE, String(VERSION_AVISO_UBICACION));
  } catch {
    // Si no se pudo guardar, el aviso sale de nuevo la próxima vez; la trayectoria arranca igual.
  }
}

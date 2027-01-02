import AsyncStorage from "@react-native-async-storage/async-storage";
import { localized, t } from "@/core/i18n";

/**
 * Aviso de privacidad al iniciar la trayectoria (HU-COB-11, ADR-0232 de agent-core). El texto lo
 * aprobó el dueño el 2026-12-18. Si cambia, se sube `VERSION_AVISO_UBICACION` y el gestor lo vuelve
 * a ver una vez.
 */
export const VERSION_AVISO_UBICACION = 1;
const CLAVE = "cobranza.aviso_ubicacion.version";

export const AVISO_UBICACION = localized(() => ({
  titulo: t("Share your location"),
  parrafos: [
    t("While route tracking is on and the app is open, your location is shared with the business every 30 seconds, so they can see on the map how today's route is going. The location of each visit and payment you record is also saved."),
    t("With the app closed or tracking stopped, your location isn't sent. Route positions are deleted after 30 days."),
  ],
  aceptar: t("Got it, start"),
  rechazar: t("Not now"),
} as const));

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

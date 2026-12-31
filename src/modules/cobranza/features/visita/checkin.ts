import * as Location from "expo-location";
import type { UbicacionCheckin, VisitaPublic } from "../../../../shared/types/gestor";
import { t } from "@/core/i18n";

/** Tope de espera por el GPS: registrar el cobro nunca depende de él (HU-COB-03, D-84). */
const ESPERA_GPS_MS = 8000;

/**
 * Posición del gestor al registrar una visita o un pago. Nunca lanza ni bloquea el cobro:
 * sin permiso, sin señal o con el GPS apagado devuelve `undefined` y la visita se guarda como
 * «sin posición». El servidor calcula la distancia y la zona; la app solo manda dónde está.
 */
export async function capturarUbicacion(): Promise<UbicacionCheckin | undefined> {
  try {
    const permiso = await Location.requestForegroundPermissionsAsync();
    if (!permiso.granted) {
      return undefined;
    }
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), ESPERA_GPS_MS)),
    ]);
    if (!pos) {
      return undefined;
    }
    return {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      precisionM: pos.coords.accuracy ?? undefined,
      capturadoEn: new Date(pos.timestamp || Date.now()).toISOString(),
    };
  } catch {
    return undefined;
  }
}

/** Aviso para el gestor cuando el servidor marcó la visita fuera de zona; `null` si no hace falta. */
export function avisoDeZona(visita: Pick<VisitaPublic, "zonaEstado" | "distanciaM"> | undefined): string | null {
  if (visita?.zonaEstado !== "fuera_de_zona") {
    return null;
  }
  const metros = visita.distanciaM != null ? ` (${t("{round} m from the customer)", { round: Math.round(visita.distanciaM) })}` : "";
  return t("Recorded, but you're far from the customer{metros}. The owner will see the notice.", { metros });
}

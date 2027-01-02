import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import * as Location from "expo-location";
import {
  guardarTrayectoriaActiva,
  leerTrayectoriaActiva,
  limpiarTrayectoriaActiva,
} from "./trayectoria-storage";
import { t } from "@/core/i18n";

export interface PuntoGeo {
  latitud: number;
  longitud: number;
}

export interface UseTrayectoriaResult {
  activa: boolean;
  puntos: PuntoGeo[];
  error: string | null;
  iniciar(): Promise<void>;
  detener(): PuntoGeo[];
}

export function useTrayectoria(): UseTrayectoriaResult {
  const [activa, setActiva] = useState(false);
  const [puntos, setPuntos] = useState<PuntoGeo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const puntosRef = useRef<PuntoGeo[]>([]);
  const suscripcionRef = useRef<Location.LocationSubscription | null>(null);
  const montadoRef = useRef(true);
  const activaRef = useRef(false);
  // REQ-APK-013: el permiso se pide una sola vez por sesión.
  const permisoRef = useRef<boolean | null>(null);

  async function persistir(activaActual: boolean) {
    // Persiste la trayectoria para no perderla si la app se cierra a mitad de cartera.
    await guardarTrayectoriaActiva({ puntos: puntosRef.current, activa: activaActual });
  }

  async function suscribir() {
    if (suscripcionRef.current) {
      return;
    }
    if (permisoRef.current === null) {
      const permiso = await Location.requestForegroundPermissionsAsync();
      permisoRef.current = permiso.granted;
    }
    if (!permisoRef.current) {
      setError(t("Location permission is needed."));
      return;
    }
    setError(null);

    try {
      const suscripcion = await Location.watchPositionAsync(
        { distanceInterval: 20, timeInterval: 15000 },
        (ubicacion) => {
          const punto: PuntoGeo = {
            latitud: ubicacion.coords.latitude,
            longitud: ubicacion.coords.longitude,
          };
          puntosRef.current = [...puntosRef.current, punto];
          setPuntos(puntosRef.current);
          void persistir(true);
        },
      );
      suscripcionRef.current = suscripcion;
      activaRef.current = true;
      setActiva(true);
      await persistir(true);
    } catch {
      setError(t("Couldn't access your location."));
    }
  }

  function pausar() {
    suscripcionRef.current?.remove();
    suscripcionRef.current = null;
  }

  async function iniciar() {
    if (suscripcionRef.current) {
      return;
    }
    puntosRef.current = [];
    setPuntos([]);
    await suscribir();
  }

  function detener(): PuntoGeo[] {
    pausar();
    activaRef.current = false;
    setActiva(false);
    void limpiarTrayectoriaActiva();
    return puntosRef.current;
  }

  useEffect(() => {
    montadoRef.current = true;
    leerTrayectoriaActiva()
      .then((trayectoria) => {
        if (!montadoRef.current || !trayectoria) {
          return;
        }
        // Restaura los puntos de una cartera en curso y reanuda el GPS si seguía activo.
        puntosRef.current = trayectoria.puntos;
        setPuntos(trayectoria.puntos);
        if (trayectoria.activa) {
          void suscribir();
        }
      })
      .catch(() => undefined);
    return () => {
      montadoRef.current = false;
      suscripcionRef.current?.remove();
      suscripcionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al montar
  }, []);

  // REQ-APK-013: pausa la captura en background y la reanuda al volver.
  useEffect(() => {
    const suscripcion = AppState.addEventListener("change", (estado) => {
      if (estado === "active") {
        if (activaRef.current) {
          void suscribir();
        }
      } else {
        pausar();
      }
    });
    return () => suscripcion.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una sola vez
  }, []);

  return { activa, puntos, error, iniciar, detener };
}

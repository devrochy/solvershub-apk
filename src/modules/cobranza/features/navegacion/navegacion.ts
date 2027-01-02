import { Linking } from "react-native";
import type { TrayectoPublic } from "@shared/types/gestor";
import { t as texto } from "@/core/i18n";

export interface Coordenada {
  latitud: number;
  longitud: number;
}

/**
 * Busca la parada de un cliente en los trayectos planificados del día
 * (HU-37/59). El trayecto expone `ordenClientes` con latitud/longitud por
 * cliente; si el cliente no tiene coordenadas o no hay trayectos, devuelve null.
 */
export function coordenadaDeCliente(
  trayectos: TrayectoPublic | null,
  clienteId: string,
): Coordenada | null {
  if (!trayectos) {
    return null;
  }
  for (const trayecto of trayectos.ordenClientes) {
    for (const parada of trayecto) {
      if (
        parada.clienteId === clienteId &&
        typeof parada.latitud === "number" &&
        typeof parada.longitud === "number"
      ) {
        return { latitud: parada.latitud, longitud: parada.longitud };
      }
    }
  }
  return null;
}

export interface PosicionEnRuta {
  /** Número de parada en el recorrido completo (1, 2, 3…). */
  parada: number;
  /** Trayecto al que pertenece (1 = primero). */
  trayecto: number;
  totalTrayectos: number;
}

/** Dónde cae el cliente en la ruta del día (HU-COB-04); null si no está en el plan. */
export function posicionEnRuta(
  trayectos: TrayectoPublic | null,
  clienteId: string,
): PosicionEnRuta | null {
  if (!trayectos) {
    return null;
  }
  let parada = 0;
  for (let t = 0; t < trayectos.ordenClientes.length; t++) {
    for (const p of trayectos.ordenClientes[t] ?? []) {
      parada += 1;
      if (p.clienteId === clienteId) {
        return { parada, trayecto: t + 1, totalTrayectos: trayectos.ordenClientes.length };
      }
    }
  }
  return null;
}

/** Clientes en el orden del plan; los que no están en él quedan al final, en su orden original. */
export function ordenarPorRuta<T extends { clienteId: string }>(
  clientes: T[],
  trayectos: TrayectoPublic | null,
): T[] {
  const posicion = (c: T) => posicionEnRuta(trayectos, c.clienteId)?.parada ?? Number.POSITIVE_INFINITY;
  return [...clientes].sort((a, b) => posicion(a) - posicion(b));
}

/** «Parada 3 · Trayecto 1 de 2» (sin «de n» si hay un solo trayecto). */
export function etiquetaDePosicion(pos: PosicionEnRuta): string {
  return pos.totalTrayectos > 1
    ? texto("Stop {parada} · Leg {trayecto} of {totalTrayectos}", { parada: pos.parada, trayecto: pos.trayecto, totalTrayectos: pos.totalTrayectos })
    : texto("Stop {parada}", { parada: pos.parada });
}

/** Enlace universal de Google Maps a una dirección (sin origen: desde la ubicación actual). */
export function enlaceGoogleMaps(latitud: number, longitud: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitud},${longitud}`;
}

/**
 * Enlace de Google Maps con el orden estricto de un trayecto (HU-37): la
 * primera parada es el destino y el resto viaja como waypoints en orden.
 * Devuelve null si no hay al menos una parada con coordenadas.
 */
export function enlaceGoogleMapsCartera(
  paradas: { latitud?: number; longitud?: number }[],
): string | null {
  const conCoords = paradas.filter(
    (p) => typeof p.latitud === "number" && typeof p.longitud === "number",
  ) as { latitud: number; longitud: number }[];
  if (conCoords.length === 0) {
    return null;
  }
  const [destino, ...waypoints] = conCoords;
  const base = `https://www.google.com/maps/dir/?api=1&destination=${destino.latitud},${destino.longitud}`;
  if (waypoints.length === 0) {
    return base;
  }
  const params = waypoints
    .map((p) => `${p.latitud},${p.longitud}`)
    .join("|");
  return `${base}&waypoints=${params}`;
}

/** Enlace universal de Waze con navegación a una ubicación. */
export function enlaceWaze(latitud: number, longitud: number): string {
  return `https://waze.com/ul?ll=${latitud},${longitud}&navigate=yes`;
}

export type AppNavegacion = "maps" | "waze";

/**
 * Abre la navegación externa (Google Maps o Waze) hacia la ubicación del
 * cliente usando Linking. No requiere dependencias de mapa.
 */
export async function abrirNavegacion(
  latitud: number,
  longitud: number,
  app: AppNavegacion,
): Promise<void> {
  const url =
    app === "waze"
      ? enlaceWaze(latitud, longitud)
      : enlaceGoogleMaps(latitud, longitud);
  await Linking.openURL(url);
}
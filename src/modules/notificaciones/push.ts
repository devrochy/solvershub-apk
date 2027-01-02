import { Platform } from "react-native";
import { isRunningInExpoGo } from "expo";
import { localizedList, t } from "@/core/i18n";

/**
 * Capa nativa de notificaciones push (ADR-0095, HU-APP-05).
 * Todo el acceso a expo-notifications vive aquí para poder mockearlo en tests.
 *
 * IMPORTANTE — Expo Go: desde SDK 53 el push REMOTO no existe en Expo Go.
 * Además, **importar** el paquete evalúa su auto-registro
 * (`DevicePushTokenAutoRegistration.fx`), que llama a `warnOfExpoGoPushUsage()`
 * y LANZA en Android dentro de Expo Go durante la evaluación del bundle
 * (`[runtime not ready]`). Por eso el paquete se carga con require DIFERIDO y
 * nunca se evalúa en Expo Go; el push real corre en dev client, preview y
 * producción (builds propios con los módulos nativos).
 */

type ModuloNotificaciones = typeof import("expo-notifications");

export const CANAL_DEFAULT = "solvershub-general";

/**
 * Canales de Android por categoría del centro de notificaciones (ADR-0167). El backend envía
 * cada push con `channelId = solvershub-<categoría>`: si el canal no existe en el teléfono,
 * Android cae al canal de respaldo de FCM, sin la importancia ni el sonido de la app. Se crean
 * desde JS (sin build nativo). El usuario puede ajustar cada uno en los ajustes del sistema.
 */
export const CANALES_ANDROID: { id: string; nombre: string; importancia: "MAX" | "HIGH" | "DEFAULT" }[] = localizedList(() => [
  { id: CANAL_DEFAULT, nombre: "General", importancia: "MAX" },
  { id: "solvershub-conversaciones", nombre: t("Conversations"), importancia: "MAX" },
  { id: "solvershub-ventas", nombre: t("Sales"), importancia: "HIGH" },
  { id: "solvershub-cobros", nombre: t("Collections||cobros"), importancia: "HIGH" },
  { id: "solvershub-agenda", nombre: t("Scheduling"), importancia: "HIGH" },
  { id: "solvershub-sistema", nombre: t("System"), importancia: "HIGH" },
]);

/** True cuando la app corre dentro de Expo Go (sin builds propias). */
export function enExpoGo(): boolean {
  try {
    return isRunningInExpoGo();
  } catch {
    return false;
  }
}

/** Carga expo-notifications solo fuera de Expo Go (null allí). */
function notificaciones(): ModuloNotificaciones | null {
  if (enExpoGo()) {
    return null;
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("expo-notifications") as ModuloNotificaciones;
}

export async function configurarCanal(): Promise<void> {
  const Notifications = notificaciones();
  if (!Notifications || Platform.OS !== "android") {
    return;
  }
  for (const canal of CANALES_ANDROID) {
    await Notifications.setNotificationChannelAsync(canal.id, {
      name: canal.nombre,
      importance: Notifications.AndroidImportance[canal.importancia],
      sound: "default",
    });
  }
}

/** Lo que el push trae para pintarse: título y cuerpo del mensaje. */
export interface ContenidoPush {
  title?: string;
  body?: string;
}

/** Los push del centro de notificaciones (ADR-0167) traen `category`; el banner propio los pinta. */
export function esPushDelCentro(data: Record<string, unknown> | undefined): boolean {
  return typeof data?.category === "string";
}

/**
 * Con la app abierta el sistema no muestra el aviso por defecto: se pide que lo muestre y suene.
 * Los avisos del centro NO usan el banner del sistema ni la lista del sistema: con la app
 * abierta la app pinta el suyo, animado (`BannerNotificacion`), y el aviso ya está en el centro
 * (en Android, publicar en la lista lanzaría además el aviso flotante del sistema y se vería
 * doble). Los push legados (sin categoría) siguen con el banner del sistema.
 */
export function configurarPrimerPlano(): void {
  const Notifications = notificaciones();
  if (!Notifications) {
    return;
  }
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      const propio = esPushDelCentro(n.request.content.data as Record<string, unknown> | undefined);
      return {
        shouldShowBanner: !propio,
        shouldShowList: !propio,
        shouldPlaySound: true,
        shouldSetBadge: false,
      };
    },
  });
}

/** Llega una notificación con la app abierta (no confundir con tocarla). */
export function addRecibidaListener(
  handler: (data: Record<string, unknown> | undefined, contenido?: ContenidoPush) => void,
): { remove(): void } {
  const Notifications = notificaciones();
  if (!Notifications) {
    return { remove: () => undefined };
  }
  return Notifications.addNotificationReceivedListener((n) => {
    const { title, body, data } = n.request.content;
    handler(data as Record<string, unknown> | undefined, {
      title: title ?? undefined,
      body: body ?? undefined,
    });
  });
}

/**
 * Pide permiso si no está concedido y devuelve true si quedó concedido.
 *
 * Android 13+: el diálogo no aparece hasta que exista un canal, así que se crea
 * antes; y un permiso nunca pedido llega como `denied` (no hay "undetermined"),
 * por eso se pregunta mientras `canAskAgain` no sea false.
 */
export async function solicitarPermisos(): Promise<boolean> {
  const Notifications = notificaciones();
  if (!Notifications) {
    return false;
  }
  await configurarCanal();
  const actual = await Notifications.getPermissionsAsync();
  if (actual.status === "granted") {
    return true;
  }
  if (actual.canAskAgain === false) {
    return false;
  }
  const pedido = await Notifications.requestPermissionsAsync();
  return pedido.status === "granted";
}

export async function obtenerTokenExpo(projectId: string): Promise<string | null> {
  const Notifications = notificaciones();
  if (!Notifications) {
    return null;
  }
  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  return token.data ?? null;
}

export function addListener(
  handler: (data: Record<string, unknown> | undefined) => void,
): { remove(): void } {
  const Notifications = notificaciones();
  if (!Notifications) {
    return { remove: () => undefined };
  }
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    handler(response.notification.request.content.data as Record<string, unknown> | undefined);
  });
  return sub;
}

/**
 * Datos del push que abrió la app estando cerrada (arranque en frío): el listener
 * de respuestas no lo recibe porque se registra después. Se limpia al leerlo para
 * que un arranque normal posterior no vuelva a navegar.
 */
export function consumirRespuestaInicial(): Record<string, unknown> | undefined {
  const Notifications = notificaciones();
  if (!Notifications) {
    return undefined;
  }
  const respuesta = Notifications.getLastNotificationResponse();
  if (!respuesta) {
    return undefined;
  }
  Notifications.clearLastNotificationResponse();
  return respuesta.notification.request.content.data as Record<string, unknown> | undefined;
}

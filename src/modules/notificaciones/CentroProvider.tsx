import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  CentroNotificacionesContext,
  SIN_CENTRO,
  type CentroNotificaciones,
} from "@core/notificaciones/centro-context";
import { useAdminSession } from "@core/session/admin-session-context";
import { useAdminApi } from "@core/session/use-admin-api";
import { emitirNavegacion } from "@shared/navegacion-evento";
import { CentroSheet } from "./CentroSheet";
import { destinoDeNotificacion, destinoDePush } from "./deep-link";
import type { PushDatos } from "./provider";
import type { NotificacionItem } from "./tipos";
import { useCentro } from "./use-centro";

/**
 * Monta el centro de notificaciones (ADR-0167) para la sesión de panel: el contador de la
 * campana, la hoja animada y la navegación al tocar una notificación. Sin sesión de negocio
 * no hay centro y la campana no se dibuja. `refrescarRef` lo usa el push recibido en primer
 * plano para actualizar el contador al instante.
 *
 * `children` es la app entera: ocupa siempre la misma posición y el centro va a su lado, no
 * alrededor. Si lo envolviera, iniciar sesión o elegir negocio volvería a montar la app y se
 * perdería el paso al selector de negocio.
 */
export function CentroNotificacionesProvider({
  children,
  refrescarRef,
}: {
  children: ReactNode;
  refrescarRef?: { current: (() => void) | null };
}) {
  const { sesion } = useAdminSession();
  const [centro, setCentro] = useState<CentroNotificaciones>(SIN_CENTRO);
  // La clave es el negocio: al cambiarlo el estado arranca limpio.
  const clave = sesion?.token && sesion.tenantId ? `${sesion.adminId}:${sesion.tenantId}` : null;
  return (
    <CentroNotificacionesContext.Provider value={clave ? centro : SIN_CENTRO}>
      {children}
      {clave ? <CentroActivo key={clave} refrescarRef={refrescarRef} publicar={setCentro} /> : null}
    </CentroNotificacionesContext.Provider>
  );
}

function CentroActivo({
  refrescarRef,
  publicar,
}: {
  refrescarRef?: { current: (() => void) | null };
  /** Entrega el contador y la acción de abrir al contexto que lee la campana. */
  publicar(centro: CentroNotificaciones): void;
}) {
  const api = useAdminApi();
  const [abierto, setAbierto] = useState(false);
  const n = useCentro(api, abierto);
  const refrescar = n.refrescarContador;
  const recargar = n.recargar;

  // El push recibido en primer plano llama a esta función desde fuera del árbol.
  useEffect(() => {
    if (!refrescarRef) return;
    refrescarRef.current = () => {
      void refrescar();
      if (abierto) void recargar(true);
    };
    return () => {
      refrescarRef.current = null;
    };
  }, [refrescarRef, refrescar, recargar, abierto]);

  const abrir = useCallback(() => setAbierto(true), []);
  const alAbrirNotificacion = useCallback(
    (item: NotificacionItem) => {
      void n.marcarLeida(item.id);
      setAbierto(false);
      // Sin `target` (p. ej. los avisos de crédito), se navega por `data.type` como un push.
      const destino = destinoDeNotificacion(item.target) ?? destinoDePush(item.data as PushDatos);
      if (destino) emitirNavegacion(destino);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `marcarLeida` es estable por `api`
    [n.marcarLeida],
  );

  const noLeidas = n.noLeidas;
  useEffect(() => {
    publicar({ disponible: true, noLeidas, abrir });
  }, [publicar, noLeidas, abrir]);

  return (
    <CentroSheet visible={abierto} onClose={() => setAbierto(false)} n={n} onAbrirNotificacion={alAbrirNotificacion} />
  );
}

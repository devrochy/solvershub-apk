import type { ClienteAdmin } from "@core/api/admin";
import type { SqlExecutor } from "@data/db/executor";
import { encolarEscritura, registrarDespachador } from "@data/escrituras";
import { eliminarEvento, listarEventos } from "@data/repos/cola";
import { registrarAccionCritica } from "@data/auditoria-sync";
import { cambiarEstadoPedido, type EstadoPedido } from "./api";
import { t } from "@/core/i18n";

/**
 * Cambio de estado de pedido con soporte offline (ADR-0097, HU-APP-15):
 * online → directo a la API; sin red → se encola y se despacha al reconectar.
 */

const MODULO = "comercio";
export const TIPO_PEDIDO_ESTADO = "pedido_estado";

export async function cambiarEstadoPedidoConOffline(
  db: SqlExecutor | null,
  cliente: ClienteAdmin,
  pedidoId: string,
  status: EstadoPedido,
  enLinea: boolean,
  numero?: string,
): Promise<"ok" | "encolado"> {
  if (db) {
    await registrarAccionCritica(db, {
      accion: "cambiar_estado_pedido",
      entidad: "pedido",
      entidadId: pedidoId,
      payload: { status, encolado: !enLinea },
    }).catch(() => undefined);
  }
  if (enLinea) {
    await cambiarEstadoPedido(cliente, pedidoId, status);
    return "ok";
  }
  if (!db) {
    throw new Error("offline_sin_base");
  }
  await encolarEscritura(db, MODULO, TIPO_PEDIDO_ESTADO, { pedidoId, status, numero });
  return "encolado";
}

export interface CambioRechazado {
  id: string;
  texto: string;
}

/** Cambios hechos sin conexión que el servidor no aceptó: la persona creía que habían quedado (HU-TDA-13). */
export async function cambiosRechazados(db: SqlExecutor | null): Promise<CambioRechazado[]> {
  if (!db) return [];
  const eventos = (await listarEventos(db, MODULO)).filter((e) => e.estado === "error" && e.tipo === TIPO_PEDIDO_ESTADO);
  return eventos.map((e) => {
    const p = JSON.parse(e.payload) as { status: string; numero?: string; rechazo?: string };
    const pedido = p.numero ? t("Order {numero}", { numero: p.numero }) : t("An order");
    return { id: e.id, texto: t("{pedido} didn't move to “{status}”: {rechazo}", { pedido, status: p.status, rechazo: p.rechazo ?? t("the server didn't accept it.") }) };
  });
}

export async function descartarRechazado(db: SqlExecutor | null, id: string): Promise<void> {
  if (db) await eliminarEvento(db, id);
}

/** Registra el despachador de escrituras encoladas del módulo (idempotente). */
export function registrarDespachadorComercio(): void {
  registrarDespachador(MODULO, async (cliente, evento) => {
    const payload = JSON.parse(evento.payload) as { pedidoId: string; status: EstadoPedido };
    await cambiarEstadoPedido(cliente, payload.pedidoId, payload.status);
  });
}

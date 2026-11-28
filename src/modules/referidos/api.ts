import type { ClienteAdmin } from "@core/api/admin";
import type { components } from "@core/api/schema";

/**
 * Programa de referidos (SPEC-55, HU-REF-15): la misma API `/api/v1/referidos` que usa el panel,
 * solo las lecturas. Regenerar el código y la configuración del programa quedan en el panel.
 */
export type ReferidosMiCodigo = components["schemas"]["ReferidosMiCodigo"];
export type ReferidosPagina = components["schemas"]["ReferidosPagina"];
export type ReferidosResumen = components["schemas"]["ReferidosResumen"];
export type ReferidosReferido = components["schemas"]["ReferidosReferido"];
export type EstadoReferido = ReferidosReferido["estado"];

export function leerMiCodigo(api: ClienteAdmin): Promise<ReferidosMiCodigo> {
  return api.get<ReferidosMiCodigo>("/referidos/mi-codigo");
}

export function listarReferidos(api: ClienteAdmin, filtro: { cursor?: string | null } = {}): Promise<ReferidosPagina> {
  return api.get<ReferidosPagina>("/referidos/mis-referidos", { cursor: filtro.cursor ?? undefined });
}

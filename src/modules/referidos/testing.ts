import type { ReferidosMiCodigo, ReferidosPagina, ReferidosReferido } from "./api";

export const MI_CODIGO: ReferidosMiCodigo = {
  codigo: "K7M3PQ2X",
  enlace: "https://solvershub.site/?ref=K7M3PQ2X",
  programa: {
    activo: true,
    espera_dias: 15,
    recompensas: [
      { plan: "basic", plan_nombre: "Basic", referidor: 3000, referido: 1500 },
      { plan: "premium", plan_nombre: "Premium", referidor: 7000, referido: 3000 },
    ],
  },
};

export function referido(parcial: Partial<ReferidosReferido> = {}): ReferidosReferido {
  return {
    id: "ref-1",
    nombre: "Estudio Aurora",
    estado: "en_espera",
    plan: "premium",
    plan_nombre: "Premium",
    recompensa: 7000,
    libera_en: "2026-12-15T12:00:00Z",
    otorgado_en: null,
    motivo_publico: null,
    created_at: "2026-11-28T12:00:00Z",
    ...parcial,
  };
}

export function pagina(items: ReferidosReferido[], parcial: Partial<ReferidosPagina> = {}): ReferidosPagina {
  return {
    items,
    next_cursor: null,
    resumen: {
      creditos_ganados: 3000,
      creditos_en_espera: 7000,
      referidos_activos: 2,
      referidos_total: items.length,
      por_estado: { atribuido: 0, en_espera: 1, otorgado: 1, anulado: 0, rechazado: 0 },
    },
    ...parcial,
  };
}

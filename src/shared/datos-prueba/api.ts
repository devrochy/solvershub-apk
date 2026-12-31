import type { ClienteAdmin } from "@core/api/admin";
import { joinList, localized, localizedList, t } from "@/core/i18n";

export type ModuloDatosDePrueba = "ventas" | "agenda" | "cobranza" | "suscripciones";

export type LoteDePrueba = {
  lote_id: string;
  modo: string;
  origen: "llm" | "plantilla";
  creado_en: string;
  conteos: Record<string, number>;
};

export type EstadoDatosDePruebaModulo = {
  modulo: ModuloDatosDePrueba;
  titulo: string;
  disponible: boolean;
  motivo: string | null;
  falta_descripcion: boolean;
  lote: LoteDePrueba | null;
};

export type LoteGenerado = LoteDePrueba & {
  motivo_plantilla: "proveedor" | "formato" | null;
  retirados: number;
};

export function cargarDatosDePrueba(api: ClienteAdmin, modulo: ModuloDatosDePrueba) {
  return api.get<EstadoDatosDePruebaModulo>(`/admin/datos-de-prueba/${modulo}`);
}

export function generarDatosDePrueba(api: ClienteAdmin, modulo: ModuloDatosDePrueba) {
  return api.post<LoteGenerado>(`/admin/datos-de-prueba/${modulo}`);
}

export function borrarDatosDePrueba(api: ClienteAdmin, modulo: ModuloDatosDePrueba) {
  return api.del<{ retirados: number }>(`/admin/datos-de-prueba/${modulo}`);
}

export const MODULOS_DE_PRUEBA: Record<
  ModuloDatosDePrueba,
  { titulo: string; descripcion: string; aviso: string }
> = localized(() => ({
  ventas: {
    titulo: t("Sales"),
    descripcion: t("Products, prices and categories to test the catalog."),
    aviso: t("They're generated from your business description. What you created by hand doesn't change."),
  },
  agenda: {
    titulo: t("Scheduling"),
    descripcion: t("Appointment types and upcoming appointments to test the calendar."),
    aviso: t("They're generated from your business description. What you created by hand doesn't change."),
  },
  cobranza: {
    titulo: t("Collections"),
    descripcion: t("A portfolio with customers who are up to date, past due and without a loan."),
    aviso: t("They're generated from your business description. What you created by hand doesn't change."),
  },
  suscripciones: {
    titulo: t("Subscriptions"),
    descripcion: t("Sample plans, subscribed customers and charges."),
    aviso: t("They're generated from your business description. What you created by hand doesn't change."),
  },
}));

const TIPOS: [string, string, string][] = localizedList(() => [
  ["producto", "producto", "productos"],
  ["categoria", t("category"), t("categories")],
  ["tipo", t("appointment type"), t("appointment types")],
  ["cita", "cita", "citas"],
  ["cartera", "cartera", "carteras"],
  ["cliente", "cliente", "clientes"],
  ["prestamo", t("loan"), t("loans")],
  ["suscripcion", t("subscription"), t("subscriptions")],
  ["cargo", "cargo", "cargos"],
]);

export function conteoLegible(conteos: Record<string, number>): string {
  const partes = TIPOS.filter(([k]) => (conteos[k] ?? 0) > 0).map(([k, uno, varios]) => {
    const n = conteos[k] ?? 0;
    return `${n} ${n === 1 ? uno : varios}`;
  });
  if (partes.length === 0) return t("no new records");
  if (partes.length === 1) return partes[0]!;
  return joinList(partes);
}

export function resumenDelLote(lote: LoteGenerado): string {
  const que = conteoLegible(lote.conteos);
  if (lote.origen === "llm") return t("Done: {que}, generated with AI for your business.", { que });
  const porque =
    lote.motivo_plantilla === "formato"
      ? t("the AI didn't return valid data")
      : t("the AI didn't respond");
  return t("Done: {que}, using the sample template because {porque}.", { que, porque });
}

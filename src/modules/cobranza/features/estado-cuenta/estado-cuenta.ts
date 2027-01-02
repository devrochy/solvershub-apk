import type {
  ClienteTarjetaPublic,
  PrestamoPublic,
} from "@shared/types/gestor";
import { t } from "@/core/i18n";

/**
 * Texto legible del estado de cuenta de un préstamo (HU-54): por cada cuota
 * muestra número, valor y estatus; cierra con el saldo pendiente. Se envía por
 * WhatsApp con wa.me.
 */
export function textoReportePrestamo(
  prestamo: PrestamoPublic,
  tarjeta: ClienteTarjetaPublic,
): string {
  const lineas = [
    t("{nombre}'s account statement", { nombre: tarjeta.nombre }),
    t("Loan {id} — ${valor}, {numCuotas} installments", { id: prestamo.id, valor: prestamo.valor, numCuotas: prestamo.numCuotas }),
    ...prestamo.cuotas.map(
      (c) => t("Installment {numeroCuota}: {valorEsperado} ({estatus})", { numeroCuota: c.numeroCuota, valorEsperado: c.valorEsperado, estatus: c.estatus }),
    ),
    t("Outstanding balance: {saldoPendiente}", { saldoPendiente: tarjeta.saldoPendiente }),
    t("Past due: {diasMora} days", { diasMora: tarjeta.diasMora }),
  ];
  return lineas.join("\n");
}

/** Número para wa.me: sin "+", espacios ni caracteres no numéricos. */
export function numeroWhatsApp(telefono: string): string {
  return telefono.replace(/[^\d]/g, "");
}

/** Enlace wa.me con el texto codificado (reporte del préstamo). */
export function enlaceWhatsApp(telefono: string, texto: string): string {
  return `https://wa.me/${numeroWhatsApp(telefono)}?text=${encodeURIComponent(texto)}`;
}
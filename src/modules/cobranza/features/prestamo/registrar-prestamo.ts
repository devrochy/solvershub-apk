import { t } from "@/core/i18n";

export interface CamposPrestamo {
  valor: string;
  numCuotas: string;
  diasEntreCuotas: string;
  tipoInteres?: string;
}

/** Valida los campos del formulario de nuevo préstamo; devuelve el error o null. */
export function validarPrestamo(campos: CamposPrestamo): string | null {
  const valor = Number(campos.valor);
  if (!campos.valor.trim() || !Number.isFinite(valor) || valor <= 0) {
    return t("Enter a valid loan amount.");
  }
  const numCuotas = Number(campos.numCuotas);
  if (!Number.isInteger(numCuotas) || numCuotas < 1) {
    return t("The number of installments must be at least 1.");
  }
  const dias = Number(campos.diasEntreCuotas);
  if (!Number.isInteger(dias) || dias < 1) {
    return t("The days between installments must be at least 1.");
  }
  if (campos.tipoInteres?.trim()) {
    const interes = Number(campos.tipoInteres);
    if (!Number.isFinite(interes) || interes <= 0) {
      return t("The interest rate must be greater than 0.");
    }
  }
  return null;
}
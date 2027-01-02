import { localized, t } from "@/core/i18n";

/**
 * Tipos de documento de identidad del cliente. Espeja el backend
 * (`app-cobranza/src/domain/tipo-documento.ts`). El número se valida con un
 * patrón distinto por tipo.
 */
export const TIPOS_DOCUMENTO = ["ci", "pasaporte", "nit", "otro"] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

export const ETIQUETAS_TIPO_DOCUMENTO: Record<TipoDocumento, string> = localized(() => ({
  ci: t("Identity document"),
  pasaporte: t("Passport"),
  nit: "NIT",
  otro: t("Other"),
}));

/**
 * El servidor guarda el tipo como texto libre: el panel escribe `cc` o `ce` y los datos cargados,
 * `CC`. No se ofrecen al registrar desde el campo, pero hay que poder corregir su número.
 */
const PATRONES: Record<string, RegExp> = {
  cc: /^[0-9]{5,15}$/,
  ce: /^[A-Z0-9]{5,15}$/,
  // CI: solo números (5-15 dígitos).
  ci: /^[0-9]{5,15}$/,
  pasaporte: /^[A-Z0-9]{5,15}$/,
  nit: /^[0-9-]{5,20}$/,
  otro: /^[A-Za-z0-9-]{3,30}$/,
};

export function esTipoDocumentoValido(valor: string): valor is TipoDocumento {
  return (TIPOS_DOCUMENTO as readonly string[]).includes(valor);
}

export function normalizarNumeroDocumento(numero: string): string {
  return numero.trim().toUpperCase();
}

export function validarNumeroDocumento(
  tipo: string,
  numero: string,
): boolean {
  const patron = PATRONES[tipo.trim().toLowerCase()];
  if (!patron) {
    return false;
  }
  return patron.test(normalizarNumeroDocumento(numero));
}

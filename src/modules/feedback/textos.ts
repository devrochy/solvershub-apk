import { AdminApiError } from "@core/api/admin";
import type { IconName, TonoEstado } from "@shared/ui";
import { formatearNumero } from "@shared/domain/formato-clientes";
import { EnvioError, type EstadoReporte, type FeedbackResumen, type TipoReporte } from "./api";
import { localized, localizedList, t as texto } from "@/core/i18n";

export const TITULO_MIN = 3;
export const TITULO_MAX = 120;
export const DESCRIPCION_MIN = 10;
export const DESCRIPCION_MAX = 2000;

/** Respaldo si el catálogo no trae límites; el backend valida igual. */
export const MAX_IMAGENES = 5;
export const MAX_BYTES_IMAGEN = 8 * 1024 * 1024;

export const TIPOS: { clave: TipoReporte; etiqueta: string; icono: IconName }[] = localizedList(() => [
  { clave: "error", etiqueta: "Error", icono: "bug-report" },
  { clave: "mejora", etiqueta: texto("Improvement"), icono: "trending-up" },
  { clave: "idea", etiqueta: "Idea", icono: "lightbulb-outline" },
]);

export function etiquetaDeTipo(tipo: TipoReporte): string {
  return TIPOS.find((t) => t.clave === tipo)?.etiqueta ?? tipo;
}

export const ESTADOS: Record<EstadoReporte, { etiqueta: string; tono: TonoEstado; icono: IconName }> = localized(() => ({
  recibido: { etiqueta: texto("Received"), tono: "info", icono: "inbox" },
  en_revision: { etiqueta: texto("In review"), tono: "warning", icono: "hourglass-empty" },
  aprobado: { etiqueta: texto("Approved"), tono: "success", icono: "check-circle" },
  rechazado: { etiqueta: texto("Rejected"), tono: "danger", icono: "cancel" },
}));

/** «Aprobado · 3.000 créditos de regalo», como en el panel (HU-FB-05). */
export function estadoEnPalabras(reporte: Pick<FeedbackResumen, "estado" | "creditos_otorgados">): string {
  const base = ESTADOS[reporte.estado].etiqueta;
  const creditos = reporte.creditos_otorgados ?? 0;
  if (reporte.estado !== "aprobado" || creditos <= 0) return base;
  return creditos === 1 ? texto("{base} · {formatearNumero} gift credit", { base, formatearNumero: formatearNumero(creditos) }) : texto("{base} · {formatearNumero} gift credits", { base, formatearNumero: formatearNumero(creditos) });
}

export const MOTIVOS: Record<string, string> = localized(() => ({
  duplicado: texto("It had already been reported"),
  no_reproducible: texto("We couldn't reproduce it"),
  fuera_de_alcance: texto("Outside the product's scope"),
  informacion_insuficiente: texto("Not enough information to review it"),
  otro: texto("Other reason"),
}));

/** Errores de validación del título y la descripción, antes de enviar. */
export function validarTextos(titulo: string, descripcion: string): { titulo?: string; descripcion?: string } {
  const errores: { titulo?: string; descripcion?: string } = {};
  const t = titulo.trim().length;
  const d = descripcion.trim().length;
  if (t < TITULO_MIN || t > TITULO_MAX) {
    errores.titulo = texto("The title must be between {TITULO_MIN} and {TITULO_MAX} characters.", { TITULO_MIN, TITULO_MAX });
  }
  if (d < DESCRIPCION_MIN || d > DESCRIPCION_MAX) {
    errores.descripcion = texto("The description must be between {DESCRIPCION_MIN} and {formatearNumero} characters.", { DESCRIPCION_MIN, formatearNumero: formatearNumero(DESCRIPCION_MAX) });
  }
  return errores;
}

const MENSAJES: Record<string, string> = localized(() => ({
  adjunto_invalido: texto("One of the images couldn't be read. Remove it and choose it again."),
  demasiados_adjuntos: texto("You can attach up to {MAX_IMAGENES} images.", { MAX_IMAGENES }),
  adjunto_repetido: texto("You attached the same image twice. Remove the duplicate."),
  tipo_invalido: texto("Choose whether it's an error, an improvement or an idea."),
  area_invalida: texto("Choose the problem area."),
  titulo_invalido: texto("The title must be between {TITULO_MIN} and {TITULO_MAX} characters.", { TITULO_MIN, TITULO_MAX }),
  descripcion_invalida: texto("The description must be between {DESCRIPCION_MIN} and {formatearNumero} characters.", { DESCRIPCION_MIN, formatearNumero: formatearNumero(DESCRIPCION_MAX) }),
  adjunto_muy_grande: texto("An image is over 8 MB. Remove it or choose another."),
  adjuntos_muy_grandes: texto("Together the images are over 25 MB. Remove one."),
  demasiados_reportes: texto("You sent too many reports in a row."),
  demasiados_reportes_del_negocio: texto("Your business sent too many reports today."),
  almacenamiento_no_disponible: texto("We couldn't save the images right now."),
}));

function enMinutos(segundos: number): string {
  const minutos = Math.max(1, Math.ceil(segundos / 60));
  if (minutos < 60) return minutos === 1 ? texto("{minutos} minute", { minutos }) : texto("{minutos} minutes", { minutos });
  const horas = Math.ceil(minutos / 60);
  return horas === 1 ? texto("{horas} hour", { horas }) : texto("{horas} hours", { horas });
}

/**
 * Texto para el usuario de un envío fallido. `red` = no hubo respuesta: el borrador y la clave
 * quedan guardados y el reintento no duplica.
 */
export function mensajeDeEnvio(error: unknown): { texto: string; red: boolean } {
  if (!(error instanceof AdminApiError)) {
    return {
      texto: texto("No connection. Your report was saved: send it again when you have signal."),
      red: true,
    };
  }
  const base = MENSAJES[error.code] ?? error.message;
  if ((error.status === 429 || error.status === 503) && error instanceof EnvioError && error.reintentarEnSeg) {
    return { texto: texto("{base} Try again in {enMinutos}.", { base, enMinutos: enMinutos(error.reintentarEnSeg) }), red: false };
  }
  if (error.status === 429 || error.status === 503) {
    return { texto: texto("{base} Try again later.", { base }), red: false };
  }
  return { texto: base, red: false };
}

import { localized, t } from "@/core/i18n";

/** Texto para el negocio con lo que de verdad le llegó al cliente (HU-CAL-05). */
export type AvisoCliente = {
  email_sent: boolean;
  whatsapp_sent: boolean;
  email_reason: string;
} | null | undefined;

const MOTIVOS: Record<string, string> = localized(() => ({
  no_connection: t("there's no active email connection"),
  sin_destinatarios: t("the appointment has no customer email"),
  invalid_recipient: t("the customer's email isn't valid"),
  sin_configuracion: t("the Schedule skill isn't set up"),
}));

export function describirAviso(hecho: string, aviso: AvisoCliente): string {
  if (!aviso) return hecho;
  if (aviso.email_sent && aviso.whatsapp_sent) return t("{hecho} We notified the customer by email and WhatsApp.", { hecho });
  if (aviso.email_sent) {
    return t("{hecho} We notified the customer by email; the WhatsApp didn't go out (the chat is paused, closed, or doesn't exist).", { hecho });
  }
  if (aviso.whatsapp_sent) {
    return t("{hecho} We notified them by WhatsApp; the email didn't go out because {MOTIVOS}.", { hecho, MOTIVOS: MOTIVOS[aviso.email_reason] ?? t("sending failed") });
  }
  return t("{hecho} We couldn't notify the customer: {MOTIVOS} and the WhatsApp didn't go out either.", { hecho, MOTIVOS: MOTIVOS[aviso.email_reason] ?? t("sending failed") });
}

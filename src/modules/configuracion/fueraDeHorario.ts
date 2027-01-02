import { quoted, t } from "@/core/i18n";

/**
 * Ayuda del campo «Mensaje fuera de horario»: qué recibe el cliente si escribe fuera del
 * horario de atención (adenda 2026-10-18 de ADR-0051 en agent-core). Igual a la del panel.
 */
export function ayudaFueraDeHorario(mensaje: string, porDefecto: string, hayHorario: boolean): string {
  if (!hayHorario) {
    return t("Without business hours, the assistant always replies and this message isn't used.");
  }
  if (mensaje.trim()) {
    return t("Outside business hours, the customer gets this message every time they write, without going through the AI. {assistant_name} is replaced with the assistant's name.");
  }
  const aviso = porDefecto.trim() ? `: ${quoted(porDefecto.trim())}` : "";
  return t("Empty: outside business hours, the customer gets the default message once per conversation every 12 hours{aviso}", { aviso });
}

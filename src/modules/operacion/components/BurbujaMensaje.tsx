import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import { Icono, useKit } from "@shared/ui";
import type { MessageItem } from "../api";
import { formatearFechaHora } from "../presentacion";
import { localized, t } from "@/core/i18n";

const REMITENTE: Record<string, string> = localized(() => ({
  customer: t("Customer"),
  agent: t("Agent"),
  human: t("Team"),
}));

/** Una burbuja del hilo: entrante a la izquierda, saliente a la derecha. */
export function BurbujaMensaje({ mensaje }: { mensaje: MessageItem }) {
  const { c, relleno } = useKit();
  const [herramientasAbiertas, setHerramientasAbiertas] = useState(false);
  const entrante = mensaje.direction === "inbound" || mensaje.direction === "in";
  const herramientas = mensaje.tool_calls ?? [];
  const fallida = mensaje.status === "failed";
  const remitente = REMITENTE[mensaje.sender_type] ?? mensaje.sender_type;

  return (
    <View style={[styles.fila, entrante ? styles.izquierda : styles.derecha]}>
      <Text style={[shType.caption, { color: c.textSoft }]} maxFontSizeMultiplier={1.6}>
        {remitente} · {formatearFechaHora(mensaje.created_at)}
      </Text>

      <View
        style={[
          styles.burbuja,
          {
            backgroundColor: entrante ? c.surface2 : relleno.primario,
            borderColor: entrante ? c.borderSoft : relleno.primario,
            borderBottomLeftRadius: entrante ? shRadius.sm : shRadius.lg,
            borderBottomRightRadius: entrante ? shRadius.lg : shRadius.sm,
          },
        ]}
      >
        <Text style={[shType.body, { color: entrante ? c.text : relleno.sobrePrimario }]}>
          {mensaje.content || `(${t("no text)")}`}
        </Text>
      </View>

      {herramientas.length > 0 ? (
        <View style={styles.herramientas}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: herramientasAbiertas }}
            accessibilityLabel={
              herramientas.length === 1 ? t("Used 1 tool") : t("Used {length} tools", { length: herramientas.length })
            }
            onPress={() => setHerramientasAbiertas((abiertas) => !abiertas)}
            style={styles.botonHerramientas}
            testID={`herramientas-${mensaje.id}`}
          >
            <Icono name="build" size={13} color={c.textSoft} />
            <Text style={[shType.caption, { color: c.textSoft }]}>
              {herramientas.length === 1 ? t("Used 1 tool") : t("Used {length} tools", { length: herramientas.length })}
            </Text>
            <Icono
              name={herramientasAbiertas ? "expand-less" : "expand-more"}
              size={16}
              color={c.textSoft}
            />
          </Pressable>
          {herramientasAbiertas ? (
            <View style={[styles.listaHerramientas, { backgroundColor: c.surface2, borderColor: c.borderSoft }]}>
              {herramientas.map((nombre, i) => (
                <Text key={`${nombre}-${i}`} style={[shType.caption, styles.herramienta, { color: c.textMuted }]}>
                  {nombre}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {mensaje.template_name ? (
        <Text style={[shType.caption, { color: c.textSoft }]}>{t("Template: {template_name}", { template_name: mensaje.template_name })}</Text>
      ) : null}

      {fallida ? (
        <Text style={[shType.caption, { color: c.statusDangerFg }]}>
          {mensaje.error_reason === "sin_plantilla"
            ? t("Not sent: the customer hadn't written in over 24 h and the notice has no template.")
            : t("Not sent.")}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { maxWidth: "84%", gap: 2 },
  izquierda: { alignSelf: "flex-start", alignItems: "flex-start" },
  derecha: { alignSelf: "flex-end", alignItems: "flex-end" },
  burbuja: {
    borderWidth: 1,
    borderRadius: shRadius.lg,
    paddingHorizontal: shSpace[3],
    paddingVertical: shSpace[2],
  },
  herramientas: { gap: shSpace[1] },
  botonHerramientas: {
    flexDirection: "row",
    alignItems: "center",
    gap: shSpace[1],
    minHeight: 32,
    paddingHorizontal: shSpace[1],
  },
  listaHerramientas: {
    borderWidth: 1,
    borderRadius: shRadius.sm,
    paddingHorizontal: shSpace[3],
    paddingVertical: shSpace[2],
    gap: 2,
  },
  herramienta: { fontFamily: shType.mono.fontFamily },
});

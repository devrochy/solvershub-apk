import { useEffect, useRef, useState } from "react";
import { AppState, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@core/theme/theme-context";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import type { EstadoDelEquipo } from "@core/api/acceso";
import type { CodigoDeEquipo } from "@shared/acceso-evento";
import { Button, Icono, useKit } from "@shared/ui";
import { localized, t } from "@/core/i18n";

/** Cada cuánto se vuelve a preguntar si el dueño aprobó el equipo (solo en primer plano). */
export const INTERVALO_DE_SONDEO_MS = 10_000;

export type VistaDeEquipo = "pendiente" | "bloqueado" | "sin_id";

/** Qué explica la pantalla según el código que llegó del backend. */
export function vistaDeEquipo(codigo: CodigoDeEquipo): VistaDeEquipo {
  if (codigo === "dispositivo_bloqueado") return "bloqueado";
  if (codigo === "dispositivo_requerido") return "sin_id";
  return "pendiente";
}

const TEXTOS: Record<VistaDeEquipo, { titulo: string; cuerpo: string }> = localized(() => ({
  pendiente: {
    titulo: t("This device is awaiting approval"),
    cuerpo:
      t("The business owner must approve this phone before you can get in. Once they do, the app lets you in on its own; you don't need to enter your password again."),
  },
  bloqueado: {
    titulo: t("This device was blocked"),
    cuerpo:
      t("The business blocked this phone, so you can't get in from here. If you think it's a mistake, talk to the business owner. You can sign out and sign in with another account."),
  },
  sin_id: {
    titulo: t("We couldn't identify this device"),
    cuerpo:
      t("The business requires recognizing the phone, and this one doesn't provide its identifier. Ask the business owner how to continue."),
  },
}));

const NOTA_DE_REINICIO =
  () => t("If you reset the phone or reinstalled the app, the device shows up as new and needs to be approved again.");

export interface EquipoEnEsperaProps {
  codigo: CodigoDeEquipo;
  /** Consulta el estado del equipo en el negocio activo (`device-session`). */
  consultar(): Promise<EstadoDelEquipo>;
  /** El equipo ya está permitido: la app sigue sin pedir la clave. */
  alAprobado(): void;
  cerrarSesion(): void;
}

/**
 * Pantalla de equipo no autorizado (ADR-0174, HU-ACC-05). Pendiente: sondea cada 10 s en
 * primer plano y entra sola al aprobarse. Bloqueado o sin id: solo explica y deja cerrar sesión.
 */
export function EquipoEnEsperaScreen({ codigo, consultar, alAprobado, cerrarSesion }: EquipoEnEsperaProps) {
  const { colores } = useTheme();
  const { c } = useKit();
  // Mientras espera, el sondeo puede descubrir que lo bloquearon: eso manda sobre el código inicial.
  const [bloqueadoAlSondear, setBloqueadoAlSondear] = useState(false);
  const vista: VistaDeEquipo = bloqueadoAlSondear ? "bloqueado" : vistaDeEquipo(codigo);
  const [sinConexion, setSinConexion] = useState(false);
  const consultando = useRef(false);

  useEffect(() => {
    if (vista !== "pendiente") return;
    let activo = true;
    const sondear = async () => {
      // Solo en primer plano: en segundo plano el sistema pausaría el temporizador de todos modos.
      if (consultando.current || AppState.currentState === "background") return;
      consultando.current = true;
      try {
        const estado = await consultar();
        if (!activo) return;
        setSinConexion(false);
        if (estado.permitido) alAprobado();
        else if (estado.estado === "bloqueado") setBloqueadoAlSondear(true);
      } catch {
        if (activo) setSinConexion(true);
      } finally {
        consultando.current = false;
      }
    };
    const id = setInterval(() => void sondear(), INTERVALO_DE_SONDEO_MS);
    return () => {
      activo = false;
      clearInterval(id);
    };
  }, [vista, consultar, alAprobado]);

  const texto = TEXTOS[vista];
  return (
    <SafeAreaView
      testID="equipo-en-espera"
      edges={["top", "left", "right", "bottom"]}
      style={[styles.pantalla, { backgroundColor: colores.fondo }]}
    >
      <ScrollView contentContainerStyle={styles.contenido}>
        <View style={styles.columna}>
          <Icono
            name={vista === "pendiente" ? "hourglass-empty" : "block"}
            size={44}
            color={vista === "pendiente" ? c.statusWarningFg : c.statusDangerFg}
          />
          <Text testID="equipo-titulo" accessibilityRole="header" style={[shType.h1, { color: c.text }]}>
            {texto.titulo}
          </Text>
          <Text testID="equipo-cuerpo" style={[shType.body, { color: c.textSoft }]}>
            {texto.cuerpo}
          </Text>
          {vista === "pendiente" ? (
            <>
              <Text testID="equipo-sondeo" accessibilityLiveRegion="polite" style={[shType.caption, { color: c.textSoft }]}>
                {sinConexion
                  ? t("Can't reach the server; we're still trying.")
                  : t("We check every few seconds whether it's been approved.")}
              </Text>
              <Text style={[shType.caption, styles.nota, { color: c.textSoft, borderColor: c.border }]}>
                {NOTA_DE_REINICIO()}
              </Text>
            </>
          ) : null}
          <Button testID="equipo-salir" variant="secondary" fullWidth onPress={cerrarSesion}>
            {t("Sign out")}
          </Button>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { flexGrow: 1, justifyContent: "center", padding: shSpace[6] },
  columna: { width: "100%", maxWidth: 420, alignSelf: "center", gap: shSpace[4], alignItems: "stretch" },
  nota: { borderTopWidth: 1, paddingTop: shSpace[3], borderRadius: shRadius.sm },
});

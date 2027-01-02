import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "../session/session-context";
import { useTheme } from "@core/theme/theme-context";
import type { ColoresTema } from "@core/theme/theme";
import { localized, t } from "@/core/i18n";

const ROL_LABEL: Record<string, string> = localized(() => ({
  gestor: t("Collector"),
  propietario: t("Owner"),
  master: t("Administrator"),
}));

/** Selector de negocio (ADR-0081): aparece solo si el usuario pertenece a más de uno. */
export function SeleccionNegocioScreen() {
  const { negociosPendientes, seleccionarNegocio, logout } = useSession();
  const { colores } = useTheme();
  const styles = useMemo(() => crearEstilos(colores), [colores]);
  const [enviando, setEnviando] = useState<string | null>(null);

  async function elegir(slug: string) {
    setEnviando(slug);
    try {
      await seleccionarNegocio(slug);
    } finally {
      setEnviando(null);
    }
  }

  return (
    <SafeAreaView style={styles.contenedor} edges={["top", "left", "right", "bottom"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.titulo}>{t("Choose a business")}</Text>
        <Text style={styles.subtitulo}>
          {t("Your account has access to several businesses. Select the one you'll work with.")}
        </Text>

        <View style={styles.lista}>
          {negociosPendientes.map((n) => (
            <Pressable
              key={n.slug}
              testID={`negocio-${n.slug}`}
              style={styles.tarjeta}
              disabled={enviando !== null}
              onPress={() => elegir(n.slug)}
            >
              <View style={styles.tarjetaTexto}>
                <Text style={styles.negocioNombre}>{n.nombre}</Text>
                <Text style={styles.negocioRol}>{ROL_LABEL[n.rol] ?? n.rol}</Text>
              </View>
              {enviando === n.slug ? (
                <ActivityIndicator color={colores.acento} />
              ) : (
                <Text style={styles.flecha}>›</Text>
              )}
            </Pressable>
          ))}
        </View>

        <Pressable testID="salir" style={styles.salir} onPress={() => void logout()}>
          <Text style={styles.salirTexto}>{t("Sign out")}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function crearEstilos(c: ColoresTema) {
  return StyleSheet.create({
    contenedor: { flex: 1, backgroundColor: c.primario },
    scroll: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 12 },
    titulo: { color: c.sobrePrimario, fontSize: 24, fontWeight: "700", fontFamily: "Montserrat_700Bold" },
    subtitulo: { color: c.sobrePrimarioSuave, fontSize: 15, marginBottom: 12 },
    lista: { gap: 10 },
    tarjeta: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: c.tarjeta,
      borderRadius: 10,
      paddingVertical: 16,
      paddingHorizontal: 16,
    },
    tarjetaTexto: { gap: 2 },
    negocioNombre: { color: c.texto, fontSize: 16, fontWeight: "600" },
    negocioRol: { color: c.textoSuave, fontSize: 13 },
    flecha: { color: c.textoSuave, fontSize: 24, fontWeight: "700" },
    salir: { marginTop: 16, alignItems: "center", paddingVertical: 12 },
    salirTexto: { color: c.sobrePrimarioSuave, fontSize: 14, fontWeight: "600" },
  });
}

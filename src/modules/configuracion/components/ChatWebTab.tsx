import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useTheme } from "@core/theme/theme-context";
import { useAdminApi } from "@core/session/use-admin-api";
import { AdminApiError } from "@core/api/admin";
import { cargarChatWeb, guardarChatWeb, type WebChatSettings } from "../api";
import { PasswordField } from "@shared/ui";
import { t } from "@/core/i18n";

/** Dominios separados por línea o coma, sin vacíos (mismo criterio que el panel). */
function aOrigenes(texto: string): string[] {
  return texto
    .split(/[\n,]/)
    .map((o) => o.trim())
    .filter(Boolean);
}

/** Chat web embebible (panel: /configuracion?tab=chat-web): widget, dominios y Turnstile. */
export function ChatWebTab() {
  const { colores } = useTheme();
  const api = useAdminApi();
  const [actual, setActual] = useState<WebChatSettings | null>(null);
  const [cargando, setCargando] = useState(true);
  const [activo, setActivo] = useState(false);
  const [origenes, setOrigenes] = useState("");
  const [turnstile, setTurnstile] = useState("");
  const [rotar, setRotar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    cargarChatWeb(api)
      .then((wc) => {
        setActual(wc);
        setActivo(wc.enabled);
        setOrigenes(wc.allowed_origins.join("\n"));
      })
      .catch(() => setError(t("We couldn't load the web chat.")))
      .finally(() => setCargando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- carga inicial de la pestaña
  }, []);

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    setMensaje(null);
    try {
      const wc = await guardarChatWeb(api, {
        enabled: activo,
        allowed_origins: aOrigenes(origenes),
        // undefined = no tocar el secreto guardado.
        turnstile_secret: turnstile.trim() === "" ? undefined : turnstile.trim(),
        rotate_key: rotar,
      });
      setActual(wc);
      setOrigenes(wc.allowed_origins.join("\n"));
      setTurnstile("");
      setRotar(false);
      setMensaje(t("Web chat saved."));
    } catch (err) {
      // El 409 de plan (`plan_limit_conexiones`, `plan_channel_not_included`) trae el mensaje del tope.
      setError(err instanceof AdminApiError ? err.message : t("Couldn't save the web chat."));
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) {
    return <ActivityIndicator testID="chatweb-cargando" style={{ marginTop: 30 }} />;
  }
  if (!actual) {
    return (
      <Text testID="chatweb-error" style={{ color: colores.peligro, marginTop: 12 }}>
        {error ?? t("No web chat data.")}
      </Text>
    );
  }

  const estiloInput = [styles.input, { borderColor: colores.borde, color: colores.texto, backgroundColor: "transparent" }];

  return (
    <View testID="chatweb-tab">
      <View style={styles.fila}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.titulo, { color: colores.texto }]}>{t("Embeddable web chat")}</Text>
          <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
            {t("Paste a snippet on your site and your visitors talk to the same agent.")}
          </Text>
        </View>
        <Switch testID="chatweb-activo" value={activo} onValueChange={setActivo} />
      </View>

      <Text style={[styles.label, { color: colores.texto }]}>{t("Allowed domains")}</Text>
      <TextInput
        testID="chatweb-origenes"
        value={origenes}
        onChangeText={setOrigenes}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="https://tunegocio.com"
        placeholderTextColor={colores.textoSuave}
        style={[estiloInput, { minHeight: 80, textAlignVertical: "top" }]}
      />
      <Text style={[styles.ayuda, { color: colores.textoSuave }]}>
        {t("One per line, with scheme. Only these domains can embed the chat.")}
      </Text>

      <Text style={[styles.label, { color: colores.texto }]}>{t("Turnstile secret (optional)")}</Text>
      <PasswordField
        etiqueta={t("secret")}
        testID="chatweb-turnstile"
        value={turnstile}
        onChangeText={setTurnstile}
        autoCapitalize="none"
        autoCorrect={false}
        style={estiloInput}
      />
      <Text style={[styles.ayuda, { color: colores.textoSuave }]}>
        {actual.turnstile_configured ? t("Turnstile configured. Leave blank to keep it unchanged.") : t("Leave blank to keep it unchanged.")}
      </Text>

      <View style={styles.fila}>
        <Text style={{ flex: 1, color: colores.texto, fontSize: 13 }}>
          {t("Rotate the public key (the current snippet stops working)")}
        </Text>
        <Switch testID="chatweb-rotar" value={rotar} onValueChange={setRotar} />
      </View>

      {actual.snippet ? (
        <View style={{ marginTop: 8 }}>
          <Text style={[styles.label, { color: colores.texto }]}>{t("Snippet for your site")}</Text>
          <Text
            testID="chatweb-fragmento"
            selectable
            style={[styles.fragmento, { borderColor: colores.borde, color: colores.texto }]}
          >
            {actual.snippet}
          </Text>
          <Pressable
            testID="chatweb-compartir"
            onPress={() => void Share.share({ message: actual.snippet }).catch(() => undefined)}
            style={[styles.secundario, { borderColor: colores.borde }]}
          >
            <Text style={{ color: colores.texto, fontWeight: "600" }}>{t("Share snippet")}</Text>
          </Pressable>
        </View>
      ) : null}

      {error ? (
        <Text testID="chatweb-error" style={[styles.resultado, { color: colores.peligro }]}>
          {error}
        </Text>
      ) : null}
      {mensaje ? (
        <Text testID="chatweb-mensaje" style={[styles.resultado, { color: colores.acento }]}>
          {mensaje}
        </Text>
      ) : null}
      <Pressable
        testID="chatweb-guardar"
        disabled={guardando}
        onPress={() => void guardar()}
        style={[styles.guardar, { backgroundColor: colores.primario }]}
      >
        <Text style={{ color: "#ffffff", fontWeight: "700" }}>
          {guardando ? t("Saving…") : t("Save web chat")}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  titulo: { fontSize: 14, fontWeight: "700" },
  label: { fontSize: 13, fontWeight: "600", marginBottom: 4 },
  ayuda: { fontSize: 12, marginTop: 4, marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
  },
  fragmento: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 11,
    fontFamily: "monospace",
  },
  secundario: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 8,
  },
  resultado: { textAlign: "center", marginTop: 12 },
  guardar: {
    alignSelf: "center",
    paddingHorizontal: 28,
    paddingVertical: 11,
    borderRadius: 8,
    marginTop: 8,
  },
});

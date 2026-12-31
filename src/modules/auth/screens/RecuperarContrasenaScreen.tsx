import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useTheme } from "@core/theme/theme-context";
import { PasswordField, useKit } from "@shared/ui";
import { ApiAuthError, apiOlvidarContrasena, apiRestablecerContrasena } from "@core/api/auth-admin";
import { t as i18nT } from "@/core/i18n";

export interface RecuperarContrasenaProps {
  volverAlLogin(): void;
}

export function RecuperarContrasenaScreen({ volverAlLogin }: RecuperarContrasenaProps) {
  const { colores } = useTheme();
  const [paso, setPaso] = useState<"solicitar" | "aplicar" | "hecho">("solicitar");
  const [identifier, setIdentifier] = useState("");
  const [codigo, setCodigo] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const solicitar = async () => {
    if (!identifier.trim()) {
      setError(i18nT("Enter your email or username."));
      return;
    }
    setCargando(true);
    setError(null);
    try {
      await apiOlvidarContrasena(identifier.trim());
      setPaso("aplicar");
    } catch {
      setError(i18nT("Can't reach the server. Try again."));
    } finally {
      setCargando(false);
    }
  };

  const aplicar = async () => {
    if (!codigo.trim() || nueva.length < 8) {
      setError(i18nT("Enter the code and a password of at least 8 characters."));
      return;
    }
    if (nueva !== confirmacion) {
      setError(i18nT("The passwords don't match."));
      return;
    }
    setCargando(true);
    setError(null);
    try {
      await apiRestablecerContrasena(codigo.trim(), nueva);
      setPaso("hecho");
    } catch (err) {
      if (err instanceof ApiAuthError && err.status === 400) {
        setError(i18nT("Invalid or expired code."));
      } else {
        setError(i18nT("Can't reach the server. Try again."));
      }
    } finally {
      setCargando(false);
    }
  };

  return (
    <View style={[styles.contenedor, { backgroundColor: colores.fondo }]}>
      <Text style={[styles.titulo, { color: colores.texto }]}>{i18nT("Recover password")}</Text>

      {paso === "solicitar" ? (
        <>
          <Text style={[styles.explicacion, { color: colores.textoSuave }]}>
            {i18nT("We'll send a one-time code to your email.")}
          </Text>
          <TextInput
            testID="recuperar-identifier"
            value={identifier}
            onChangeText={setIdentifier}
            placeholder={i18nT("Email or username")}
            placeholderTextColor={colores.textoSuave}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.campo, { borderColor: colores.borde, color: colores.texto }]}
          />
          <BotonPrincipal cargando={cargando} testID="recuperar-solicitar" onPress={solicitar} texto={i18nT("Send code")} />
        </>
      ) : paso === "aplicar" ? (
        <>
          <Text style={[styles.explicacion, { color: colores.textoSuave }]}>
            {i18nT("Enter the code you received and your new password.")}
          </Text>
          <TextInput
            testID="recuperar-codigo"
            value={codigo}
            onChangeText={(t) => setCodigo(t.toUpperCase())}
            placeholder={i18nT("Code")}
            placeholderTextColor={colores.textoSuave}
            autoCapitalize="characters"
            autoCorrect={false}
            style={[styles.campo, { borderColor: colores.borde, color: colores.texto }]}
          />
          <PasswordField
            testID="recuperar-nueva"
            value={nueva}
            onChangeText={setNueva}
            placeholder={i18nT("New password")}
            style={[styles.campo, { borderColor: colores.borde, color: colores.texto, backgroundColor: "transparent" }]}
          />
          <PasswordField
            testID="recuperar-confirmacion"
            value={confirmacion}
            onChangeText={setConfirmacion}
            placeholder={i18nT("Repeat the password")}
            style={[styles.campo, { borderColor: colores.borde, color: colores.texto, backgroundColor: "transparent" }]}
          />
          <BotonPrincipal cargando={cargando} testID="recuperar-aplicar" onPress={aplicar} texto={i18nT("Reset")} />
        </>
      ) : (
        <>
          <Text style={[styles.exito, { color: colores.acento }]}>
            {i18nT("Password reset. You can now sign in.")}
          </Text>
          <BotonPrincipal cargando={false} testID="recuperar-volver" onPress={volverAlLogin} texto={i18nT("Go to sign in")} />
        </>
      )}

      {error ? (
        <Text testID="recuperar-error" style={[styles.error, { color: colores.peligro }]}>
          {error}
        </Text>
      ) : null}

      {paso !== "hecho" ? (
        <Pressable testID="recuperar-cancelar" onPress={volverAlLogin}>
          <Text style={[styles.volver, { color: colores.acento }]}>{i18nT("Back to sign in")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function BotonPrincipal({
  texto,
  onPress,
  cargando,
  testID,
}: {
  texto: string;
  onPress(): void;
  cargando: boolean;
  testID: string;
}) {
  const { relleno } = useKit();
  return (
    <Pressable
      testID={testID}
      disabled={cargando}
      onPress={onPress}
      style={({ pressed }) => [styles.boton, { backgroundColor: relleno.primario }, pressed && styles.presionado]}
    >
      {cargando ? <ActivityIndicator color={relleno.sobrePrimario} /> : <Text style={[styles.botonTexto, { color: relleno.sobrePrimario }]}>{texto}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, justifyContent: "center", padding: 28, gap: 14 },
  titulo: { fontSize: 24, fontWeight: "700", textAlign: "center" },
  explicacion: { fontSize: 14, textAlign: "center" },
  campo: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  error: { fontSize: 13 },
  exito: { fontSize: 15, textAlign: "center", fontWeight: "600" },
  boton: { borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  botonTexto: { fontWeight: "700", fontSize: 16 },
  presionado: { opacity: 0.85 },
  volver: { textAlign: "center", fontSize: 14 },
});

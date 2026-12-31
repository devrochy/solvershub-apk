import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "@core/theme/theme-context";
import { Button, Field, TextField } from "@shared/ui";
import { t } from "@/core/i18n";

/** Una decisión que exige decir por qué: el servidor la guarda con su motivo. */
export function ConMotivo({
  etiqueta,
  efecto,
  ejemplo,
  boton,
  enviando,
  destructivo = true,
  alEnviar,
  alVolver,
  testID,
}: {
  etiqueta: string;
  efecto?: string;
  ejemplo: string;
  boton: string;
  enviando: boolean;
  destructivo?: boolean;
  alEnviar: (motivo: string) => void;
  alVolver: () => void;
  testID: string;
}) {
  const { colores } = useTheme();
  const [motivo, setMotivo] = useState("");
  return (
    <View style={{ gap: 10 }}>
      {efecto ? <Text style={{ color: colores.texto }}>{efecto}</Text> : null}
      <Field label={etiqueta} hint={ejemplo} required>
        <TextField testID={`${testID}-motivo`} value={motivo} onChangeText={setMotivo} maxLength={300} multiline />
      </Field>
      <View style={styles.botones}>
        <Button testID={`${testID}-volver`} variant="ghost" disabled={enviando} onPress={alVolver}>
          {t("Back")}
        </Button>
        <Button testID={`${testID}-enviar`} variant={destructivo ? "danger" : "primary"} loading={enviando} disabled={!motivo.trim()} onPress={() => alEnviar(motivo.trim())}>
          {boton}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ botones: { flexDirection: "row", flexWrap: "wrap", gap: 8 } });

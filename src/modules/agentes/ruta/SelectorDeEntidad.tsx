import { StyleSheet, View } from "react-native";
import { shSpace } from "@core/theme/tokens";
import { Chip, Field, TextField } from "@shared/ui";
import { filtrarEntidades } from "./habilidades";
import { t } from "@/core/i18n";

export interface SelectorDeEntidadProps {
  value: string;
  onChange: (valor: string) => void;
  /** Sugerencias (catálogo o respaldo); el texto libre siempre vale. */
  opciones: string[];
  testID?: string;
}

/** Campo «Entidad» con chips de sugerencia que se filtran mientras se escribe; elegir uno rellena el campo. */
export function SelectorDeEntidad({ value, onChange, opciones, testID = "habilidades-entidad" }: SelectorDeEntidadProps) {
  const visibles = filtrarEntidades(opciones, value);
  return (
    <Field label={t("Bank")} hint={t("Choose a suggestion or write your own.")}>
      <TextField testID={testID} value={value} placeholder="Bancolombia, Nequi…" maxLength={80} onChangeText={onChange} />
      {visibles.length > 0 ? (
        <View style={styles.chips} testID={`${testID}-sugerencias`}>
          {visibles.map((o) => (
            <Chip key={o} testID={`${testID}-${o}`} titulo={o} elegido={false} rol="button" onPress={() => onChange(o)} />
          ))}
        </View>
      ) : null}
    </Field>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: shSpace[2], marginTop: shSpace[2] },
});

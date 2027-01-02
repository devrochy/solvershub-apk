import { Pressable, StyleSheet, Text, View } from "react-native";

import { setLocale, t, useLocale, type Locale } from "@/core/i18n";
import { shRadius, shSpace, shType } from "@core/theme/tokens";

import { useKit } from "./tema";

/** Cada idioma en su propio idioma: lo reconoce quien no entiende el que está viendo. */
const IDIOMAS: { id: Locale; nombre: string }[] = [
  { id: "en", nombre: "English" },
  { id: "es", nombre: "Español" },
];

/** Selector de idioma (menú y login). El cambio se guarda y la app se vuelve a pintar en ese idioma. */
export function LanguageSwitch() {
  const { c } = useKit();
  const actual = useLocale();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t("Language")} style={[styles.grupo, { borderColor: c.border }]}>
      {IDIOMAS.map(({ id, nombre }) => {
        const elegido = id === actual;
        return (
          <Pressable
            key={id}
            testID={`idioma-${id}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: elegido }}
            accessibilityLanguage={id}
            onPress={() => setLocale(id)}
            style={[styles.opcion, elegido && { backgroundColor: c.surfaceRaised }]}
          >
            <Text style={[shType.caption, { color: elegido ? c.text : c.textSoft }]}>{nombre}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grupo: { flexDirection: "row", borderWidth: 1, borderRadius: shRadius.md, padding: 2 },
  opcion: { minHeight: 44, justifyContent: "center", paddingHorizontal: shSpace[2], borderRadius: shRadius.sm },
});

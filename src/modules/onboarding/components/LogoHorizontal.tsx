import { Image, StyleSheet } from "react-native";
import { useTheme } from "@core/theme/theme-context";
import { esNavidad } from "@core/navidad";

const LOGOS = {
  claro: {
    completo: require("../../../../assets/marca/horizontal-tema-claro.png"),
    simple: require("../../../../assets/marca/horizontal-simple-tema-claro.png"),
  },
  oscuro: {
    completo: require("../../../../assets/marca/horizontal-tema-oscuro.png"),
    simple: require("../../../../assets/marca/horizontal-simple-tema-oscuro.png"),
  },
} as const;

/** Edición navideña (1 dic – 6 ene): suma el gorro y la guirnalda, por eso el PNG es más alto (640 × 255). */
const LOGOS_NAVIDAD = {
  claro: {
    completo: require("../../../../assets/marca/navidad/horizontal-tema-claro.png"),
    simple: require("../../../../assets/marca/navidad/horizontal-simple-tema-claro.png"),
  },
  oscuro: {
    completo: require("../../../../assets/marca/navidad/horizontal-tema-oscuro.png"),
    simple: require("../../../../assets/marca/navidad/horizontal-simple-tema-oscuro.png"),
  },
} as const;

/** Relación ancho/alto de los PNG: 640 × 163 el neutro, 640 × 255 el navideño. */
const PROPORCION = 640 / 163;
const PROPORCION_NAVIDAD = 640 / 255;

/**
 * Logo horizontal con ícono, en la variante del tema activo. Bajo 240 dp de ancho se usa la variante
 * simple (manual de marca §4); nunca se recolorea.
 */
export function LogoHorizontal({ ancho = 168, sobreOscuro = false }: { ancho?: number; sobreOscuro?: boolean }) {
  const { tema: activo } = useTheme();
  // En la franja del escenario (siempre oscura) va la variante oscura en los dos temas.
  const tema = sobreOscuro ? "oscuro" : activo;
  const variante = ancho < 240 ? "simple" : "completo";
  const navidad = esNavidad();
  const proporcion = navidad ? PROPORCION_NAVIDAD : PROPORCION;
  return (
    <Image
      testID="logo-horizontal"
      accessibilityRole="image"
      accessibilityLabel="SolversHub"
      source={(navidad ? LOGOS_NAVIDAD : LOGOS)[tema][variante]}
      style={[styles.logo, { width: ancho, height: ancho / proporcion }]}
      resizeMode="contain"
    />
  );
}

const styles = StyleSheet.create({ logo: { alignSelf: "flex-start" } });

import { Image, type ImageSourcePropType } from "react-native";
import type { Tema } from "@core/theme/theme";
import { esNavidad } from "@core/navidad";

/**
 * Logo vertical definitivo de SolversHub (isotipo + SOLVERS / — HUB —) para el
 * login, en la tinta que corresponde a cada tema (`brand/logo-definitivo`).
 * Los PNG se derivan del set de marca; no se editan a mano.
 */
export const LOGO_POR_TEMA: Record<Tema, ImageSourcePropType> = {
  claro: require("../../../assets/logo-login-claro.png"),
  oscuro: require("../../../assets/logo-login-oscuro.png"),
};

/** Edición navideña del logo vertical (1 dic – 6 ene; `@core/navidad`). */
export const LOGO_NAVIDAD_POR_TEMA: Record<Tema, ImageSourcePropType> = {
  claro: require("../../../assets/marca/navidad/login-claro.png"),
  oscuro: require("../../../assets/marca/navidad/login-oscuro.png"),
};

/** Relación alto/ancho del logo vertical de cada edición (el navideño suma el gorro arriba). */
export const PROPORCION_LOGO = { neutro: 610 / 760, navidad: 705 / 760 } as const;

/**
 * Fuente del logo lista para pintar. En Android el asset local (`require`)
 * impone su tamaño intrínseco sobre el estilo del `Image`; resolviéndolo a
 * `uri` manda el `width`/`height` del componente. Si no hay `uri` (tests),
 * devuelve el asset tal cual.
 */
export function fuenteLogo(tema: Tema): ImageSourcePropType {
  const asset = (esNavidad() ? LOGO_NAVIDAD_POR_TEMA : LOGO_POR_TEMA)[tema];
  const resuelto = Image.resolveAssetSource(asset);
  return resuelto?.uri ? { uri: resuelto.uri } : asset;
}

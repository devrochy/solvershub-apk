import { Platform } from "react-native";

import type { Locale } from ".";

const CLAVE = "sh_locale";

/**
 * El idioma se lee de forma síncrona antes de pintar la primera pantalla (AsyncStorage dejaría ver un instante la app
 * en inglés). `expo-sqlite` ya viene en el binario: no hace falta un build nuevo.
 */
type Almacen = { getItemSync(clave: string): string | null; setItemSync(clave: string, valor: string): void };

function almacen(): Almacen {
  if (Platform.OS === "web") {
    return {
      getItemSync: (clave) => globalThis.localStorage.getItem(clave),
      setItemSync: (clave, valor) => globalThis.localStorage.setItem(clave, valor),
    };
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- en web este módulo no abre de forma síncrona
  return (require("expo-sqlite/kv-store") as { default: Almacen }).default;
}

export function leerIdioma(): Locale | null {
  try {
    const valor = almacen().getItemSync(CLAVE);
    return valor === "es" || valor === "en" ? valor : null;
  } catch {
    return null;
  }
}

/** Si no se puede guardar, el cambio vale hasta cerrar la app. */
export function guardarIdioma(idioma: Locale): void {
  try {
    almacen().setItemSync(CLAVE, idioma);
  } catch {
    // Sin almacenamiento no hay nada más que hacer: la app sigue en el idioma elegido.
  }
}

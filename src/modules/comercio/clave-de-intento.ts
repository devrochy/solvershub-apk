import { useState } from "react";
import * as Crypto from "expo-crypto";

export type ClaveDeIntento = { para: (contenido: string) => string; soltar: () => void };

/**
 * La `Idempotency-Key` de un intento: la misma mientras no cambie lo que se envía, para que un doble toque o un reintento
 * tras un corte no cobre ni devuelva dos veces; una nueva si cambia, porque el servidor rechaza la anterior con otro
 * contenido. Va fuera del formulario, para que volver al pedido no la pierda, y se suelta cuando el servidor confirma:
 * repetir lo mismo después es otra operación. No sobrevive a cerrar la hoja, y no hace falta: al abrirla se relee el
 * pedido, y ahí ya se ve lo que quedó guardado.
 */
export function useClaveDeIntento(): ClaveDeIntento {
  const [clave] = useState<ClaveDeIntento>(() => {
    let ultima: { contenido: string; clave: string } | null = null;
    return {
      para: (contenido) => {
        if (ultima?.contenido !== contenido) ultima = { contenido, clave: Crypto.randomUUID() };
        return ultima.clave;
      },
      soltar: () => {
        ultima = null;
      },
    };
  });
  return clave;
}

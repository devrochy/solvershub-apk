import type { DestinoNavegacion } from "@shared/navegacion-evento";
import type { RequisitoDeAgente } from "./api";
import { t } from "@/core/i18n";

export interface CopiaDeRequisito {
  titulo: string;
  descripcion: string;
  /** Texto del atajo, o `null` si la app no tiene esa pantalla (se hace desde el panel web). */
  accion: string | null;
  destino: DestinoNavegacion | null;
}

/**
 * «Falta configurar» en lenguaje de negocio (como el panel web, HU-AOS-50). El atajo lleva a la
 * pantalla de la app que lo resuelve; si no la tiene, se avisa que se hace en el panel web y no se
 * duplica la pantalla (HU-AOS-56).
 */
export function copiaDelRequisito(r: RequisitoDeAgente): CopiaDeRequisito {
  if (r.kind === "sin_contenido" && r.content === "catalogo") {
    return {
      titulo: t("Upload your catalog"),
      descripcion: t("Add the products your assistant can offer and quote."),
      accion: t("Upload products"),
      destino: { tab: "comercio", pestana: "productos" },
    };
  }
  if (r.kind === "sin_contenido" && r.content === "servicios") {
    return {
      titulo: t("Define your appointment types"),
      descripcion: t("Create the services your assistant can book."),
      accion: t("Create appointment types"),
      destino: { tab: "calendario", pestana: "tipos" },
    };
  }
  if (r.kind === "sin_contenido" && r.content === "cartera") {
    return {
      titulo: t("Upload your portfolio"),
      descripcion: t("Add the customers and loans your assistant will handle."),
      accion: t("Open Collections"),
      destino: { tab: "cobranza" },
    };
  }
  return {
    titulo: t("Set up {title}", { title: r.title }),
    descripcion: r.explanation || t("Complete its details so your agent can use it. Done from the web panel."),
    accion: null,
    destino: null,
  };
}

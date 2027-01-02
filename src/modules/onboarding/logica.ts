/**
 * Bienvenida de primer uso en 5 estaciones (HU-APP-23, SPEC-49; mismo guion que `lib/onboarding.ts` del panel,
 * HU-UX-25). Lógica pura: estaciones, decisiones visuales y su traducción a lo que guarda la API. El estado del
 * recorrido y que esté «completo» los decide el servidor (`/admin/onboarding`, HU-AOS-84); aquí solo se arma lo
 * que el dueño elige con clics. Cómo habla y el horario quedan con lo sugerido y se ajustan en Personalizar.
 */
import type { components } from "@core/api/schema";
import {
  NOMBRE_AGENTE_MAX,
  NOMBRE_SUGERIDO_DE_LA_BIENVENIDA,
  ideasDeNombre,
  type TipoDeNegocio,
} from "@shared/ruta-de-lanzamiento";
import { localized, localizedList, t as texto } from "@/core/i18n";

export type Recorrido = components["schemas"]["RecorridoOut"];
export type IdentitySettings = components["schemas"]["IdentitySettings"];
export type { TipoDeNegocio };
export { NOMBRE_AGENTE_MAX, NOMBRE_SUGERIDO_DE_LA_BIENVENIDA };

/**
 * 1 Tu negocio (escribe en la identidad del negocio; al salir nace el agente), 2 Habilidades, 3 Datos del
 * cliente, 4 Datos para probar y 5 Revisar y publicar. Antes fueron 6 en la APK: el servidor traduce lo
 * guardado al leerlo y `avanzar` manda `pasos: 5` (HU-AOS-84).
 */
export const TOTAL_PASOS = 5;

export const PASOS = localizedList(() => [
  { id: "negocio", titulo: texto("Tell us about your business"), corto: texto("Your business") },
  { id: "habilidades", titulo: texto("What can {nombre} do?"), corto: texto("Skills") },
  { id: "datos-cliente", titulo: texto("What details does {nombre} ask for?"), corto: texto("Customer details") },
  { id: "datos-probar", titulo: texto("Test data"), corto: texto("Test data") },
  { id: "revisar", titulo: texto("One last pass before going live"), corto: texto("Review and publish") },
] as const);

export type IdDePaso = (typeof PASOS)[number]["id"];

/** El título de la estación con el nombre del agente; «Datos para probar» va por tipo (tableros `rb4`). */
export function tituloDelPaso(id: IdDePaso, nombre: string, tipo: TipoDeNegocio | null): string {
  const quien = nombre.trim() || texto("your agent");
  if (id === "datos-probar") {
    if (tipo === "ventas") return texto("Give {quien} something to sell", { quien });
    if (tipo === "agenda") return texto("Which appointments does {quien} book?", { quien });
    return texto("What data should we test {quien} with?", { quien });
  }
  return (PASOS.find((p) => p.id === id)?.titulo ?? "").replace("{nombre}", quien);
}

/** Bajada de cada estación, debajo de la pregunta. */
export const BAJADA_DEL_PASO: Record<IdDePaso, string> = localized(() => ({
  negocio: texto("With this, your agent knows who it is and how to introduce itself in its first conversation."),
  habilidades: texto("It comes with the recommendations for your type of business. Change anything you want."),
  "datos-cliente": texto("What it asks each customer in order to help them. It comes with just what's needed."),
  "datos-probar": texto("Sample data to test how it replies in the chat. You can continue without loading anything."),
  revisar: texto("Review what you set up and message it once as a customer."),
}));

/** Lo que pide el paso 1: los datos del negocio y la identidad del agente. */
export const PARTES_DEL_PASO_1 = ["negocio", "identidad"] as const;
type ParteDelPaso1 = (typeof PARTES_DEL_PASO_1)[number];

/** Cómo se traduce un paso guardado con 4 (HU-AOS-81) a la escala de 5: «Datos para probar» era el 3. */
const PASO_DE_4_A_5: Readonly<Record<number, number>> = { 1: 1, 2: 2, 3: 4, 4: 5 };
/** De 9 (HU-UX-23) a 4; de ahí, a 5. */
const PASO_DE_9_A_4: Readonly<Record<number, number>> = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 2, 6: 2, 7: 3, 8: 4, 9: 4 };

/**
 * El paso del recorrido en la escala de 5 (1 a 5). El servidor ya lo traduce (HU-AOS-84) y manda
 * `total_pasos: 5`; si llega uno guardado con 4 o con 9, se traduce igual que allá.
 */
export function pasoDeCinco(recorrido: Pick<Recorrido, "paso" | "total_pasos">): number {
  const paso = Math.max(Math.trunc(recorrido.paso) || 1, 1);
  if (recorrido.total_pasos === 4) return PASO_DE_4_A_5[Math.min(paso, 4)];
  if (recorrido.total_pasos === 9) return PASO_DE_4_A_5[PASO_DE_9_A_4[Math.min(paso, 9)]];
  return Math.min(paso, TOTAL_PASOS);
}

// --------------------------------------------------------------------------- tipo de negocio

/** El tipo que viene elegido en la bienvenida, con la etiqueta «Recomendado». */
export const TIPO_RECOMENDADO: TipoDeNegocio = "ventas";

export const TIPOS_DE_NEGOCIO: {
  id: TipoDeNegocio;
  titulo: string;
  /** Ayuda corta, de una línea, bajo el título de la tarjeta. */
  ayuda: string;
  /**
   * Frase sugerida para «Tu negocio en una frase». Es genérica: nunca un dato inventado del negocio (zona,
   * productos o precios). Se reemplaza al cambiar de tipo solo si el dueño no la editó.
   */
  frase: string;
  nombres: string[];
}[] = localizedList(() => [
  {
    id: "ventas",
    titulo: texto("I sell products"),
    ayuda: texto("Quotes and takes the order."),
    frase: texto("We sell our products on WhatsApp and take orders for pickup or delivery."),
    nombres: ["Sofía", "Vera", "Mateo"],
  },
  {
    id: "agenda",
    titulo: texto("I book appointments"),
    ayuda: texto("Offers times and books."),
    frase: texto("We work by appointment, and we book, change or cancel appointments on WhatsApp."),
    nombres: ["Tomás", "Luna", "Dani"],
  },
  {
    id: "cobranza",
    titulo: texto("I collect debts"),
    ayuda: texto("Reminds about payments and promises."),
    frase: texto("We lend to our customers and remind them of their payments on WhatsApp."),
    nombres: ["Clara", texto("Collections||cobros"), "Nico"],
  },
  {
    id: "suscripciones",
    titulo: texto("I sell and manage plans"),
    ayuda: texto("Signs up plans and provides support."),
    frase: texto("We offer plans with recurring payments and support our subscribers on WhatsApp."),
    nombres: ["Alma", texto("Plans"), "Leo"],
  },
]);

/** Ideas de nombre de la bienvenida: «Laura» primero y luego las del tipo, sin nombres de función. */
export function ideasDeLaBienvenida(tipo: TipoDeNegocio | null, cuantas = 3): string[] {
  const delTipo = TIPOS_DE_NEGOCIO.find((t) => t.id === tipo)?.nombres ?? [];
  return ideasDeNombre(NOMBRE_SUGERIDO_DE_LA_BIENVENIDA, null, cuantas, delTipo);
}

/** La frase sugerida del tipo (vacía si no hay tipo). */
export function fraseDelTipo(tipo: TipoDeNegocio | null): string {
  return TIPOS_DE_NEGOCIO.find((t) => t.id === tipo)?.frase ?? "";
}

// ------------------------------------------------------------------------------- el estado

export type Largo = "cortas" | "normal" | "detalladas";

export type EstadoDelAsistente = {
  tipo: TipoDeNegocio | null;
  negocio: string;
  descripcion: string;
  nombreDelAgente: string;
  /** Respuesta del guion de la plantilla (`largo_respuesta`); va con lo sugerido. */
  largo: Largo;
};

/** Llega con lo recomendado por SolversHub: «Vendo productos», «Laura» y la frase del tipo. */
export const ESTADO_INICIAL: EstadoDelAsistente = localized(() => ({
  tipo: TIPO_RECOMENDADO,
  negocio: "",
  descripcion: fraseDelTipo(TIPO_RECOMENDADO),
  nombreDelAgente: NOMBRE_SUGERIDO_DE_LA_BIENVENIDA,
  largo: "normal",
}));

/**
 * Elige un tipo de negocio. La frase sigue al tipo mientras el dueño no la haya editado (vacía o igual a la
 * sugerida del tipo anterior); lo escrito por él se respeta.
 */
export function conTipo(estado: EstadoDelAsistente, tipo: TipoDeNegocio): EstadoDelAsistente {
  const sinEditar = estado.descripcion.trim() === "" || estado.descripcion === fraseDelTipo(estado.tipo);
  return { ...estado, tipo, descripcion: sinEditar ? fraseDelTipo(tipo) : estado.descripcion };
}

/** El estado con lo recomendado por SolversHub en la estación 1 (tipo, nombre y frase), sin tocar el negocio. */
export function conLoRecomendado(estado: EstadoDelAsistente, tipo: TipoDeNegocio = TIPO_RECOMENDADO): EstadoDelAsistente {
  return { ...estado, tipo, nombreDelAgente: NOMBRE_SUGERIDO_DE_LA_BIENVENIDA, descripcion: fraseDelTipo(tipo) };
}

/**
 * Lo que se compara con lo recomendado en la estación 1 (tablero `rb1`): el tipo, el nombre y la frase. La frase
 * cuenta como recomendada mientras sea la sugerida de su tipo: cambiar el tipo es un cambio, no dos.
 */
export function valoresDelPaso1(estado: EstadoDelAsistente): Record<string, string | null> {
  const sugerida = estado.descripcion === fraseDelTipo(estado.tipo);
  return { tipo: estado.tipo, nombre: estado.nombreDelAgente.trim(), frase: sugerida ? texto("suggested") : estado.descripcion };
}

export const DESCRIPCION_MIN = 10;
export const DESCRIPCION_MAX = 600;

/** Mensaje de error de una parte del paso 1, o `undefined` si se puede avanzar. */
export function errorDelPaso(id: ParteDelPaso1, estado: EstadoDelAsistente): string | undefined {
  if (id === "negocio") {
    if (!estado.tipo) return texto("Choose what your business does.");
    if (!estado.negocio.trim()) return texto("Enter your business name.");
    if (estado.descripcion.trim().length < DESCRIPCION_MIN) return texto("Tell us in one sentence what your business does.");
    if (estado.descripcion.trim().length > DESCRIPCION_MAX) return texto("{DESCRIPCION_MAX} characters max.", { DESCRIPCION_MAX });
  }
  if (id === "identidad") {
    if (!estado.nombreDelAgente.trim()) return texto("Give your agent a name.");
    if (estado.nombreDelAgente.trim().length > NOMBRE_AGENTE_MAX) return texto("{NOMBRE_AGENTE_MAX} characters max.", { NOMBRE_AGENTE_MAX });
  }
  return undefined;
}

/** El primer error del paso 1, o `undefined`. */
export function errorDelPaso1(estado: EstadoDelAsistente): string | undefined {
  return PARTES_DEL_PASO_1.map((id) => errorDelPaso(id, estado)).find(Boolean);
}

/** Tipo de negocio → clave de plantilla de agente (SPEC-39). */
export function plantillaDe(tipo: TipoDeNegocio): string {
  return tipo;
}

/** Respuestas de `POST /admin/agents/from-script` según lo elegido. */
export function respuestasDeCreacion(estado: EstadoDelAsistente): Record<string, string> {
  return { largo_respuesta: estado.largo };
}

/** Cambios que la estación 1 guarda en Configuración › Identidad (el servidor une con lo que ya hay). */
export type CambiosDeIdentidad = Partial<Pick<IdentitySettings, "assistant_name" | "business_description">>;

export function cambiosDelPaso1(estado: EstadoDelAsistente): CambiosDeIdentidad {
  return {
    business_description: [estado.negocio.trim(), estado.descripcion.trim()].filter(Boolean).join(". "),
    assistant_name: estado.nombreDelAgente.trim(),
  };
}

/** Estado inicial a partir de lo ya guardado en Identidad, para retomar donde se quedó. */
export function estadoDesdeIdentidad(
  identidad: Pick<IdentitySettings, "assistant_name" | "business_description">,
  base: EstadoDelAsistente = ESTADO_INICIAL,
): EstadoDelAsistente {
  const nombre = identidad.assistant_name?.trim();
  const negocio = base.negocio.trim();
  let descripcion = identidad.business_description?.trim() ? identidad.business_description : base.descripcion;
  // La identidad guarda «negocio. frase»; al retomar se muestra la frase sola.
  if (negocio && descripcion.startsWith(`${negocio}. `)) descripcion = descripcion.slice(negocio.length + 2);
  return {
    ...base,
    // El alta pone el nombre del negocio (o «Asistente») como nombre del asistente: no es una elección.
    nombreDelAgente: nombre && nombre !== "Asistente" && nombre !== negocio ? nombre : base.nombreDelAgente,
    descripcion,
  };
}

// ------------------------------------------------------------------------ aviso y progreso

/** Estaciones que faltan para terminar (de 5), para el texto del aviso. */
export function pasosQueFaltan(recorrido: Recorrido): number {
  if (recorrido.estado === "completo" || !recorrido.aplica) return 0;
  return Math.max(TOTAL_PASOS - Math.max(pasoDeCinco(recorrido) - 1, 0), 1);
}

/** El aviso persistente cuenta las estaciones que faltan de 5. */
export function textoDelAviso(recorrido: Recorrido): string {
  const faltan = pasosQueFaltan(recorrido);
  return faltan === 1
    ? texto("Your agent isn't ready to reply yet. 1 of {TOTAL_PASOS} steps left.", { TOTAL_PASOS })
    : texto("Your agent isn't ready to reply yet. {faltan} of {TOTAL_PASOS} steps left.", { faltan, TOTAL_PASOS });
}

export function textoDeAvance(paso: number): string {
  return texto("Step {paso} of {TOTAL_PASOS}", { paso, TOTAL_PASOS });
}

/** «Seguir después»: la confirmación dice qué pasa y que lo hecho no se pierde. */
export function textosDeSeguirDespues(nombreDelAgente: string): { titulo: string; detalle: string } {
  return {
    titulo: texto("{nombreDelAgente} won't reply until you finish.", { nombreDelAgente: nombreDelAgente.trim() || texto("Your agent") }),
    detalle: texto("Your progress is saved and you can pick up here from Home."),
  };
}

/** Texto del botón del aviso: retomar si ya había empezado, empezar si no. */
export function accionDelAviso(recorrido: Recorrido): string {
  return recorrido.paso > 1 || recorrido.estado === "en_curso" ? texto("Continue") : texto("Get started");
}

// ---------------------------------------------------------------------------- dejar listo

export type SubPaso = {
  clave: "conexion" | "publicar" | "activar";
  estado: "hecho" | "ya_estaba" | "pendiente_de_revision";
};

/** Frases sugeridas para el chat de prueba real, según el tipo de negocio. */
export const FRASES_DE_PRUEBA: Record<TipoDeNegocio, string[]> = localized(() => ({
  ventas: [texto("Hi, what do you sell?"), texto("How much is it and how can I pay?"), texto("I want to place an order")],
  agenda: [texto("Hi, I want to book an appointment"), texto("What times do you have available?"), texto("I need to cancel my appointment")],
  cobranza: [texto("Hi, how much do I owe?"), texto("I can't pay this week"), texto("How do I pay my installment?")],
  suscripciones: [texto("Hi, what plans do you have?"), texto("I want to change my plan"), texto("When is my next charge?")],
}));

/** Lo que falta para terminar (`faltan_pasos` de `finalizar`), en palabras del dueño. */
export const FALTA_PARA_TERMINAR: Record<string, string> = localized(() => ({
  datos_negocio: texto("You still need to tell us about your business."),
  agente: texto("You still need to create your agent."),
  agente_publicado: texto("You still need to get your agent ready to test."),
  prueba: texto("You still need to test your agent: send it a message."),
}));

/**
 * Chat simulado de la «Ruta de lanzamiento» (HU-APP-23, SPEC-49; mismo guion que `lib/vista-previa.ts` del
 * panel). En las estaciones 1 a 4 el teléfono ofrece mensajes de prueba según el tipo de agente y responde con
 * textos fijos: sin modelo, sin red y sin créditos. La regla de cifras manda: en las estaciones 1 a 3 ninguna
 * respuesta lleva un número; desde la 4 solo aparecen los nombres y detalles (precio incluido) que el dueño
 * cargó. La estación 5 habla con el agente real (`PasoProbar`).
 */
import { numeroDeEstacion, tituloDeEstacion, type EstacionDeLaRuta, type TipoDeNegocio } from "../ruta-de-lanzamiento";
import { localized, t } from "@/core/i18n";

/** Una fila de una tarjeta del chat: el nombre y su detalle tal como lo cargó el dueño. */
export type FilaDeTarjeta = { nombre: string; detalle?: string | null };

export type MensajeDeVistaPrevia =
  | { tipo: "cliente"; texto: string }
  | { tipo: "agente"; texto: string }
  /** Tarjeta de un producto, servicio o plan cargado; el detalle (precio incluido) sale de lo cargado. */
  | { tipo: "tarjeta"; texto: string; filas: readonly FilaDeTarjeta[] };

/** Lo que responde cuando no puede hacer algo: pasa a una persona, como en el runtime. */
export const RESPUESTA_SIN_HABILIDAD = () => t("I can't sort that out here. I'll hand you off to someone on the team.");

/** Lo cargado en «Datos para probar» (`RegistroDePrueba`): `tipo` es el `kind` (`producto`, `tipo`, `cliente`, `plan`). */
export type CargadoDeVistaPrevia = { tipo: string; nombre: string; detalle?: string | null };

export type SugerenciaDePrueba = { id: string; texto: string };

type Respuesta =
  | "quien"
  | "que-hace"
  | "donde"
  | "pedido"
  | "pagos"
  | "encargo"
  | "domicilio"
  | "recoger"
  | "catalogo"
  | "agendar"
  | "cambiar"
  | "horarios"
  | "nombre-cita"
  | "otro-dia"
  | "pagar"
  | "plazo"
  | "ya-pague"
  | "saldo"
  | "planes"
  | "cambiar-plan"
  | "persona";

type Guion = Record<"inicio" | "habilidades" | "datos-cliente" | "datos-probar" | "revisar", readonly [string, Respuesta][]>;

/** Los mensajes de prueba de cada estación, por tipo. La estación 4 suma los que salen de lo cargado. */
const GUIONES: Record<TipoDeNegocio, Guion> = localized(() => ({
  ventas: {
    inicio: [[t("Who are you?"), "quien"], [t("What do you sell?"), "que-hace"], [t("Where are you?"), "donde"]],
    habilidades: [[t("I want to place an order"), "pedido"], [t("How can I pay?"), "pagos"], [t("An order for Saturday"), "encargo"]],
    "datos-cliente": [[t("I want a delivery"), "domicilio"], [t("I'll pick it up"), "recoger"]],
    "datos-probar": [[t("What do you have today?"), "catalogo"]],
    revisar: [[t("I want to place an order"), "pedido"], [t("How can I pay?"), "pagos"], [t("I want to talk to a person"), "persona"]],
  },
  agenda: {
    inicio: [[t("Who are you?"), "quien"], [t("Where are you?"), "donde"], [t("What days are you open?"), "horarios"]],
    habilidades: [[t("I want to book an appointment"), "agendar"], [t("I need to change my appointment"), "cambiar"], [t("How can I pay?"), "pagos"]],
    "datos-cliente": [[t("I want to book an appointment"), "nombre-cita"], [t("I want another day"), "otro-dia"]],
    "datos-probar": [[t("What services do you have?"), "catalogo"]],
    revisar: [[t("I want to book an appointment"), "agendar"], [t("I need to change my appointment"), "cambiar"], [t("I want to talk to a person"), "persona"]],
  },
  cobranza: {
    inicio: [[t("Who's writing to me?"), "quien"], [t("Where can I pay?"), "donde"]],
    habilidades: [[t("I want to pay now"), "pagar"], [t("I need more time"), "plazo"], [t("I already paid"), "ya-pague"]],
    "datos-cliente": [[t("How much do I owe?"), "saldo"], [t("I already paid"), "ya-pague"]],
    "datos-probar": [[t("What's my account statement?"), "catalogo"]],
    revisar: [[t("I need more time"), "plazo"], [t("I want to pay now"), "pagar"], [t("I want to talk to a person"), "persona"]],
  },
  suscripciones: {
    inicio: [[t("Who are you?"), "quien"], [t("Where are you?"), "donde"]],
    habilidades: [[t("I want a plan"), "planes"], [t("How can I pay?"), "pagos"], [t("I want to change my plan"), "cambiar-plan"]],
    "datos-cliente": [[t("I want a plan"), "planes"], [t("I want to change my plan"), "cambiar-plan"]],
    "datos-probar": [[t("What plans do you have?"), "catalogo"]],
    revisar: [[t("I want to change my plan"), "cambiar-plan"], [t("How can I pay?"), "pagos"], [t("I want to talk to a person"), "persona"]],
  },
}));

/** El `kind` de lo cargado que muestra cada tipo en su catálogo de prueba. */
const KIND_DEL_TIPO: Record<TipoDeNegocio, string> = {
  ventas: "producto",
  agenda: "tipo",
  cobranza: "cliente",
  suscripciones: "plan",
};

function claveDelGuion(estacion: EstacionDeLaRuta): keyof Guion {
  return estacion === "negocio" || estacion === "tipo" ? "inicio" : estacion;
}

/** Lo cargado solo cuenta desde la estación 4; antes el chat no sabe de productos ni de precios. */
function cargadosVisibles(tipo: TipoDeNegocio, estacion: EstacionDeLaRuta, cargados: readonly CargadoDeVistaPrevia[]) {
  if (numeroDeEstacion(estacion) < 4) return [];
  const kind = KIND_DEL_TIPO[tipo];
  return cargados.filter((c) => c.tipo === kind && c.nombre.trim());
}

/** Los mensajes de prueba de una estación («toca una»). En la 4 se suman frases con lo cargado. */
export function sugerenciasPorEstacion(
  tipo: TipoDeNegocio,
  estacion: EstacionDeLaRuta,
  cargados: readonly CargadoDeVistaPrevia[] = [],
): SugerenciaDePrueba[] {
  const base = GUIONES[tipo][claveDelGuion(estacion)].map(([texto, r]) => ({ id: r, texto }));
  const visibles = cargadosVisibles(tipo, estacion, cargados);
  if (estacion !== "datos-probar" || visibles.length === 0) return base;
  const [primero, segundo] = visibles;
  const extra: SugerenciaDePrueba[] = [{ id: `precio:${primero.nombre}`, texto: preguntaPorElPrecio(tipo, primero.nombre) }];
  if (segundo) extra.push({ id: `precio:${segundo.nombre}`, texto: preguntaPorElPrecio(tipo, segundo.nombre) });
  return [...base, ...extra];
}

function preguntaPorElPrecio(tipo: TipoDeNegocio, nombre: string): string {
  if (tipo === "cobranza") return t("Hi, I'm {nombre}. How much do I owe?", { nombre });
  if (tipo === "suscripciones") return t("What does the {nombre} plan include?", { nombre });
  return t("How much is {nombre}?", { nombre });
}

/** El rótulo sobre los mensajes de prueba: «Pruebas de «Datos del cliente» · toca una». */
export function rotuloDePruebas(estacion: EstacionDeLaRuta): string {
  return t("“{tituloDeEstacion}” tests · tap one", { tituloDeEstacion: tituloDeEstacion(estacion) });
}

/** La leyenda del chat simulado. */
export const LEYENDA_DEL_CHAT = () => t("This is a preview: it doesn't message anyone");

/** El primer mensaje del agente en el teléfono. */
export function saludoDePrueba(tipo: TipoDeNegocio, agente: string, negocio: string): MensajeDeVistaPrevia {
  const quien = t("Hi, I'm {agente} from {negocio}.", { agente: agente || t("your agent"), negocio: negocio || t("your business") });
  const pregunta: Record<TipoDeNegocio, string> = {
    ventas: t("What are you craving today?"),
    agenda: t("Can I help you book an appointment?"),
    cobranza: t("I'm writing about your account balance."),
    suscripciones: t("Are you looking for a plan or already a member?"),
  };
  return { tipo: "agente", texto: `${quien} ${pregunta[tipo]}` };
}

export type ContextoDePrueba = {
  agente: string;
  negocio: string;
  cargados?: readonly CargadoDeVistaPrevia[];
};

/**
 * La respuesta fija a un mensaje de prueba de `sugerenciasPorEstacion`. Sin red ni modelo. En las estaciones 1 a
 * 3 nunca lleva cifras; en la 4 y la 5, las tarjetas muestran el detalle cargado tal cual.
 */
export function respuestaDePrueba(
  tipo: TipoDeNegocio,
  estacion: EstacionDeLaRuta,
  id: string,
  { agente, negocio, cargados = [] }: ContextoDePrueba,
): MensajeDeVistaPrevia[] {
  const nombre = agente || t("your agent");
  const neg = negocio || t("your business");
  const visibles = cargadosVisibles(tipo, estacion, cargados);
  const di = (texto: string): MensajeDeVistaPrevia => ({ tipo: "agente", texto });

  if (id.startsWith("precio:")) {
    const elegido = visibles.find((c) => c.nombre === id.slice("precio:".length));
    if (elegido) return [di(tipo === "cobranza" ? t("Here's your account statement:") : t("Here's the thing:")), tarjetaDe(elegido.nombre, [elegido])];
    return [di(SIN_CARGADOS[tipo])];
  }

  const catalogo = (): MensajeDeVistaPrevia[] =>
    visibles.length > 0
      ? [di(TITULO_DEL_CATALOGO[tipo].intro), tarjetaDe(TITULO_DEL_CATALOGO[tipo].titulo, visibles.slice(0, 4))]
      : [di(SIN_CARGADOS[tipo])];

  switch (id as Respuesta) {
    case "quien":
      return [di(QUIEN[tipo](nombre, neg))];
    case "que-hace":
      return visibles.length > 0 ? catalogo() : [di(t("At {neg} I can help you choose and place your order. Looking for anything in particular?", { neg }))];
    case "donde":
      return [di(t("I can share {neg}'s address and hours right here. Want me to send them?", { neg }))];
    case "pedido": {
      const [p] = visibles;
      return p
        ? [di(t("Yes, we have {nombre}.", { nombre: p.nombre })), tarjetaDe(p.nombre, [p]), di(t("Will you pick it up or should we send it?"))]
        : [di(t("Sure. Which product do you want, and how many?"))];
    }
    case "pagos":
      return [di(t("I'll tell you which payment methods {neg} has active and send you the details to pay.", { neg }))];
    case "encargo":
      return [di(t("Happy to. What day do you need it, and for how many people?"))];
    case "domicilio":
      return [di(t("Sure. What address and neighborhood should we send it to? I also need your name and a phone number."))];
    case "recoger":
      return [di(t("Done. Whose name should I hold it under?"))];
    case "catalogo":
      return catalogo();
    case "agendar":
      return [di(t("Sure. What day works best for you? I'll show you the open times on the calendar."))];
    case "cambiar":
      return [di(t("Sure. What day do you want to move it to? I'll show you the open times."))];
    case "horarios":
      return [di(t("I'll show you the days and times {neg} is open and book the one that works for you.", { neg }))];
    case "nombre-cita":
      return [di(t("Happy to. Whose name should I book it under, and what email should I send the confirmation to?"))];
    case "otro-dia":
      return [di(t("Sure. Tell me which day you prefer and I'll show you that day's open times."))];
    case "pagar":
      return [di(t("I'll send you the details to pay your balance using the payment methods {neg} has active.", { neg }))];
    case "plazo":
      return [di(t("I understand. What date can you pay? I'll note it as a promise to pay."))];
    case "ya-pague":
      return [di(t("Thanks. Can you send me the receipt? I'll check it and confirm here."))];
    case "saldo":
      return [di(t("To give you your balance, can you confirm your ID number?"))];
    case "planes":
      return visibles.length > 0
        ? catalogo()
        : [di(t("I'll tell you about our plans and what each one includes. Looking for anything in particular?"))];
    case "cambiar-plan":
      return [di(t("Sure. Which plan do you want to move to? I'll tell you what changes before doing it."))];
    case "persona":
      return [di(t("I'll hand you off to someone on the {neg} team so they can continue with you here.", { neg }))];
    default:
      return [di(RESPUESTA_SIN_HABILIDAD())];
  }
}

const QUIEN: Record<TipoDeNegocio, (agente: string, negocio: string) => string> = {
  ventas: (a, n) => t("I'm {a} from {n}. I can help with orders, prices and deliveries.", { a, n }),
  agenda: (a, n) => t("I'm {a} from {n}. I book, change and confirm appointments.", { a, n }),
  cobranza: (a, n) => t("I'm {a} from {n}. I'll give you your account balance and we can agree on a payment date.", { a, n }),
  suscripciones: (a, n) => t("I'm {a} from {n}. I can help with plans, payments and plan changes.", { a, n }),
};

const TITULO_DEL_CATALOGO: Record<TipoDeNegocio, { intro: string; titulo: string }> = localized(() => ({
  ventas: { intro: t("This is what we have:"), titulo: t("Products") },
  agenda: { intro: t("This is what you can book:"), titulo: t("Services") },
  cobranza: { intro: t("Here's your account statement:"), titulo: t("Account statement") },
  suscripciones: { intro: t("These are the plans:"), titulo: t("Plans") },
}));

/** Lo que dice cuando todavía no hay nada cargado: invita a cargar, sin inventar. */
const SIN_CARGADOS: Record<TipoDeNegocio, string> = localized(() => ({
  ventas: t("When you upload your products, I'll show them here with the prices you set."),
  agenda: t("When you upload your services, I'll show them here with their duration and price."),
  cobranza: t("When you upload your portfolio, I'll show each customer's balance here."),
  suscripciones: t("When you upload your plans, I'll show them here with what they include."),
}));

function tarjetaDe(titulo: string, cargados: readonly CargadoDeVistaPrevia[]): MensajeDeVistaPrevia {
  return { tipo: "tarjeta", texto: titulo, filas: cargados.map((c) => ({ nombre: c.nombre, detalle: c.detalle?.trim() || null })) };
}

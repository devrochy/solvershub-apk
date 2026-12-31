/**
 * Datos del cliente que pide cada agente (HU-APP-24, mismo contrato que `lib/datos-cliente.ts` del panel,
 * HU-CRM-28 y HU-AOS-85): lógica pura de la estación 3 de la «Ruta de lanzamiento». El dueño elige, por
 * operación y por dato, si el agente lo pide sí o sí (requerido), si lo pide cuando puede (recomendado) o si no
 * lo pide. El backend (`/admin/agents/{id}/datos-cliente`) guarda solo lo que difiere del valor del módulo; aquí
 * se arma el estado editable, el cuerpo del PUT y los textos legibles.
 *
 * Ojo con las palabras: la etiqueta «Recomendado» de la ruta es el `por_defecto` de cada dato («Lo justo»); el
 * nivel `recomendado` de un dato es otra cosa («lo pide, pero puede seguir sin él»).
 */
import type { components } from "@core/api/schema";
import { quoted, localized, localizedList, t } from "@/core/i18n";

export type AgenteDatos = components["schemas"]["AgenteDatosOut"];
export type PoliticaDatos = AgenteDatos;
export type AccionPolitica = components["schemas"]["AccionPoliticaOut"];
export type CampoPolitica = components["schemas"]["CampoPoliticaOut"];
export type ProcedimientoDatos = components["schemas"]["ProcedimientoDatosOut"];
export type NivelDato = CampoPolitica["nivel"];
export type MetodoEntrega = "domicilio" | "recoger_en_tienda";

/** Métodos de entrega que el agente puede ofrecer («Tipos de pedido», solo en Ventas). */
export const METODOS_ENTREGA: {
  id: MetodoEntrega;
  etiqueta: string;
  ayuda: string;
}[] = localizedList(() => [
  {
    id: "domicilio",
    etiqueta: t("Home delivery"),
    ayuda: t("The agent asks for the address and handles delivery."),
  },
  {
    id: "recoger_en_tienda",
    etiqueta: t("Pick up in store"),
    ayuda: t("The customer picks up the order at the business."),
  },
]);

/** Niveles que ve el dueño, en el orden en que se ofrecen. */
export const NIVELES: { id: NivelDato; etiqueta: string; ayuda: string }[] = localizedList(() => [
  {
    id: "requerido",
    etiqueta: t("Required"),
    ayuda: t("The agent doesn't continue without this detail."),
  },
  {
    id: "recomendado",
    etiqueta: t("Recommended"),
    ayuda: t("The agent asks for it, but can continue without it."),
  },
  { id: "no_pedir", etiqueta: t("Don't ask"), ayuda: t("The agent doesn't ask for it.") },
]);

const ETIQUETA_NIVEL = localized(() => new Map(NIVELES.map((n) => [n.id, n.etiqueta])));

export function etiquetaNivel(nivel: NivelDato): string {
  return ETIQUETA_NIVEL.get(nivel) ?? nivel;
}

const NOMBRE_MODULO: Record<string, string> = localized(() => ({
  ventas: t("Sales"),
  agenda: t("Scheduling"),
  suscripciones: t("Subscriptions"),
  cobranza: t("Collections"),
}));

/** Nombre legible del módulo; si llega uno nuevo, se muestra con la primera letra en mayúscula. */
export function nombreModulo(modulo: string): string {
  const conocido = NOMBRE_MODULO[modulo];
  if (conocido) return conocido;
  const limpio = modulo.replace(/[_-]+/g, " ").trim();
  return limpio ? limpio.charAt(0).toUpperCase() + limpio.slice(1) : t("Others");
}

/** Niveles elegidos: `{ acción: { dato: nivel } }`. */
export type EstadoDatos = Record<string, Record<string, NivelDato>>;

/** Lo que hoy tiene el agente (con los ajustes ya aplicados). */
export function estadoInicial(politica: PoliticaDatos): EstadoDatos {
  const estado: EstadoDatos = {};
  for (const accion of politica.acciones) {
    estado[accion.id] = Object.fromEntries(accion.campos.map((c) => [c.clave, c.nivel]));
  }
  return estado;
}

/** Cambia el nivel de un dato; un dato que el sistema exige (`ajustable=false`) no se cambia. */
export function conNivel(
  politica: PoliticaDatos,
  estado: EstadoDatos,
  accionId: string,
  clave: string,
  nivel: NivelDato,
): EstadoDatos {
  const campo = politica.acciones.find((a) => a.id === accionId)?.campos.find((c) => c.clave === clave);
  if (!campo || !campo.ajustable) return estado;
  return { ...estado, [accionId]: { ...estado[accionId], [clave]: nivel } };
}

/** Deja una acción con los valores por defecto del módulo (lo que no se puede ajustar no cambia). */
export function restablecida(politica: PoliticaDatos, estado: EstadoDatos, accionId: string): EstadoDatos {
  const accion = politica.acciones.find((a) => a.id === accionId);
  if (!accion) return estado;
  const actual = estado[accionId] ?? {};
  return {
    ...estado,
    [accionId]: Object.fromEntries(
      accion.campos.map((c) => [c.clave, c.ajustable ? c.por_defecto : (actual[c.clave] ?? c.nivel)]),
    ),
  };
}

/** ¿Algún dato de la acción está distinto de su valor por defecto? (habilita «Restablecer»). */
export function estaAjustada(politica: PoliticaDatos, estado: EstadoDatos, accionId: string): boolean {
  const accion = politica.acciones.find((a) => a.id === accionId);
  return Boolean(accion?.campos.some((c) => c.ajustable && (estado[accionId]?.[c.clave] ?? c.nivel) !== c.por_defecto));
}

/** ¿Hay cambios sin guardar en los niveles respecto a lo que trajo el servidor? */
export function hayCambios(politica: PoliticaDatos, estado: EstadoDatos): boolean {
  return politica.acciones.some((a) => a.campos.some((c) => (estado[a.id]?.[c.clave] ?? c.nivel) !== c.nivel));
}

/**
 * Cuerpo del PUT: el estado completo de todas las acciones, porque el backend reemplaza los ajustes de las
 * acciones habilitadas. Solo van los datos ajustables que difieren del valor por defecto; una acción en valores
 * por defecto va vacía (así «Usar lo recomendado» borra sus ajustes) y los datos que exige el sistema nunca se
 * envían (el backend los rechaza con 422).
 */
export function cuerpoParaGuardar(
  politica: PoliticaDatos,
  estado: EstadoDatos,
): { politica: Record<string, Record<string, NivelDato>> } {
  const salida: Record<string, Record<string, NivelDato>> = {};
  for (const accion of politica.acciones) {
    const ajustes: Record<string, NivelDato> = {};
    for (const campo of accion.campos) {
      if (!campo.ajustable) continue;
      const nivel = estado[accion.id]?.[campo.clave] ?? campo.nivel;
      if (nivel !== campo.por_defecto) ajustes[campo.clave] = nivel;
    }
    salida[accion.id] = ajustes;
  }
  return { politica: salida };
}

export interface GrupoDeModulo {
  modulo: string;
  nombre: string;
  acciones: AccionPolitica[];
}

/** Agrupa las acciones por módulo, en el orden en que llegan. */
export function agruparPorModulo(acciones: AccionPolitica[]): GrupoDeModulo[] {
  const grupos = new Map<string, GrupoDeModulo>();
  for (const accion of acciones) {
    const grupo = grupos.get(accion.modulo) ?? {
      modulo: accion.modulo,
      nombre: nombreModulo(accion.modulo),
      acciones: [],
    };
    grupo.acciones.push(accion);
    grupos.set(accion.modulo, grupo);
  }
  return [...grupos.values()];
}

/** ¿Este agente cierra pedidos? Solo entonces se muestran los «Tipos de pedido» (igual que el panel). */
export function tieneVentas(politica: PoliticaDatos): boolean {
  return politica.acciones.some((a) => a.modulo === "ventas");
}

/** Pista bajo un dato: solo cuando lo elegido difiere del valor por defecto. */
export function pistaDePorDefecto(campo: CampoPolitica, nivelActual: NivelDato): string | null {
  return nivelActual === campo.por_defecto ? null : t("By default: {etiquetaNivel}.", { etiquetaNivel: etiquetaNivel(campo.por_defecto) });
}

/** «3 requeridos», el resumen de una operación plegada (tablero `rn3`). */
export function resumenDeAccion(accion: AccionPolitica, estado: EstadoDatos): string {
  const requeridos = accion.campos.filter((c) => (estado[accion.id]?.[c.clave] ?? c.nivel) === "requerido").length;
  if (requeridos === 0) return t("No required details");
  return requeridos === 1 ? t("1 required") : t("{requeridos} required", { requeridos });
}

// ------------------------------------------------------------------ «Tipos de pedido»

/** Los métodos que trae el servidor; si no los manda, los dos (lo que el backend aplica sin ajuste). */
export function metodosIniciales(politica: PoliticaDatos): MetodoEntrega[] {
  return politica.metodos_entrega ?? METODOS_ENTREGA.map((m) => m.id);
}

/**
 * Enciende o apaga un tipo de pedido, en el orden de `METODOS_ENTREGA`. El último encendido no se apaga: sin
 * ninguno el agente no puede cerrar pedidos (el backend respondería 422 `metodos_entrega_vacios`).
 */
export function conMetodo(actual: readonly MetodoEntrega[], metodo: MetodoEntrega, activo: boolean): MetodoEntrega[] {
  if (activo) return METODOS_ENTREGA.map((m) => m.id).filter((id) => id === metodo || actual.includes(id));
  if (!actual.includes(metodo)) return [...actual];
  return actual.length === 1 ? [...actual] : actual.filter((id) => id !== metodo);
}

/** ¿Es el único tipo de pedido encendido? Entonces su interruptor queda fijo. */
export function esUltimoMetodo(actual: readonly MetodoEntrega[], metodo: MetodoEntrega): boolean {
  return actual.length === 1 && actual[0] === metodo;
}

export const TEXTO_SIN_METODOS = () => t("Keep at least one order type so it can close orders.");

// ------------------------------------------------------------------ «Cuánto pregunta» (HU-AOS-85)

/**
 * Los tres niveles de «Cuánto pregunta» (SPEC-49, estación 3). «Lo justo» es exactamente el `por_defecto` de
 * cada dato: es lo que se marca «Recomendado». «Lo mínimo» deja solo lo que exige el sistema y lo requerido por
 * defecto; «Completo» pide como requerido todo lo ajustable. Los datos con piso técnico (`ajustable=false`) no
 * cambian en ninguno.
 */
export type CuantoPregunta = "minimo" | "justo" | "completo";

export const CUANTO_PREGUNTA: { id: CuantoPregunta; titulo: string }[] = localizedList(() => [
  { id: "minimo", titulo: t("The minimum") },
  { id: "justo", titulo: t("Just enough") },
  { id: "completo", titulo: t("Complete") },
]);

/** El nivel de «Cuánto pregunta» que se recomienda (el `por_defecto`). */
export const CUANTO_PREGUNTA_RECOMENDADO: CuantoPregunta = "justo";

function nivelEnPreset(campo: CampoPolitica, preset: CuantoPregunta, actual: NivelDato): NivelDato {
  if (!campo.ajustable) return actual;
  if (preset === "justo") return campo.por_defecto;
  if (preset === "completo") return "requerido";
  return campo.por_defecto === "requerido" ? "requerido" : "no_pedir";
}

/** El estado con todos los datos en el nivel de «Cuánto pregunta»; los pisos técnicos quedan como están. */
export function conCuantoPregunta(politica: PoliticaDatos, estado: EstadoDatos, preset: CuantoPregunta): EstadoDatos {
  const salida: EstadoDatos = { ...estado };
  for (const accion of politica.acciones) {
    const actual = estado[accion.id] ?? {};
    salida[accion.id] = Object.fromEntries(
      accion.campos.map((c) => [c.clave, nivelEnPreset(c, preset, actual[c.clave] ?? c.nivel)]),
    );
  }
  return salida;
}

/** «Usar lo recomendado»: todos los datos ajustables vuelven a su `por_defecto`. */
export function alPorDefecto(politica: PoliticaDatos, estado: EstadoDatos): EstadoDatos {
  return conCuantoPregunta(politica, estado, "justo");
}

function mismoEstado(politica: PoliticaDatos, a: EstadoDatos, b: EstadoDatos): boolean {
  return politica.acciones.every((accion) =>
    accion.campos.every((c) => (a[accion.id]?.[c.clave] ?? c.nivel) === (b[accion.id]?.[c.clave] ?? c.nivel)),
  );
}

/**
 * Los niveles que se ofrecen: si un nivel deja todo igual que «Lo justo» (un agente sin datos que los separen),
 * no se muestra. «Lo justo» siempre está.
 */
export function opcionesDeCuantoPregunta(politica: PoliticaDatos): CuantoPregunta[] {
  const base = estadoInicial(politica);
  const justo = conCuantoPregunta(politica, base, "justo");
  return CUANTO_PREGUNTA.map((p) => p.id).filter(
    (id) => id === "justo" || !mismoEstado(politica, conCuantoPregunta(politica, base, id), justo),
  );
}

/** El nivel de «Cuánto pregunta» que coincide dato por dato con el estado, o `null` si es a medida. */
export function cuantoPreguntaActual(politica: PoliticaDatos, estado: EstadoDatos): CuantoPregunta | null {
  // «Lo justo» primero: si dos niveles coinciden, gana el recomendado.
  const orden: CuantoPregunta[] = ["justo", "minimo", "completo"];
  const ofrecidos = new Set(opcionesDeCuantoPregunta(politica));
  return (
    orden.find((id) => ofrecidos.has(id) && mismoEstado(politica, estado, conCuantoPregunta(politica, estado, id))) ??
    null
  );
}

/** Cuántos datos ajustables están distintos de su `por_defecto` (la barra «N cambios»). */
export function cambiosFrenteAPorDefecto(politica: PoliticaDatos, estado: EstadoDatos): number {
  return politica.acciones.reduce(
    (total, accion) =>
      total +
      accion.campos.filter((c) => c.ajustable && (estado[accion.id]?.[c.clave] ?? c.nivel) !== c.por_defecto).length,
    0,
  );
}

/**
 * Qué pide en ese nivel, en palabras: «Pide nombre y teléfono». Los datos se nombran una vez aunque estén en
 * varias operaciones; con más de tres, «y N más».
 */
export function resumenDeCuantoPregunta(politica: PoliticaDatos, preset: CuantoPregunta): string {
  const estado = conCuantoPregunta(politica, estadoInicial(politica), preset);
  const etiquetas: string[] = [];
  for (const accion of politica.acciones) {
    for (const campo of accion.campos) {
      if ((estado[accion.id]?.[campo.clave] ?? campo.nivel) === "no_pedir") continue;
      const etiqueta = campo.etiqueta.trim();
      if (etiqueta && !etiquetas.some((e) => e.toLocaleLowerCase("es-CO") === etiqueta.toLocaleLowerCase("es-CO"))) {
        etiquetas.push(etiqueta);
      }
    }
  }
  if (etiquetas.length === 0) return t("Doesn't ask for details.");
  const nombres = etiquetas.slice(0, 3).map(enMinuscula);
  const resto = etiquetas.length - nombres.length;
  if (resto > 0) return t("Asks for {nombres} and {resto} more.", { nombres: nombres.join(", "), resto });
  if (nombres.length === 1) return t("Asks for {nombres}.", { nombres: nombres[0] });
  return t("Asks for {nombres} and {nombres2}.", { nombres: nombres.slice(0, -1).join(", "), nombres2: nombres[nombres.length - 1] });
}

function enMinuscula(texto: string): string {
  return texto.charAt(0).toLocaleLowerCase("es-CO") + texto.slice(1);
}

/** La pista de un dato que el sistema exige: «Necesario para agendar una cita». */
export function pistaDePiso(accion: Pick<AccionPolitica, "etiqueta">): string {
  const etiqueta = accion.etiqueta.trim();
  if (!etiqueta) return t("Required for this operation.");
  return t("Required for {enMinuscula}.", { enMinuscula: enMinuscula(etiqueta) });
}

/** Lo que quedó en la estación, para «Revisar y publicar» (mismo texto que el panel). */
export function resumenDeDatosCliente(politica: PoliticaDatos | null, estado: EstadoDatos): string {
  if (!politica) return t("Not loaded");
  const preset = cuantoPreguntaActual(politica, estado);
  return preset ? quoted(CUANTO_PREGUNTA.find((c) => c.id === preset)?.titulo ?? preset) : t("Tailored to you");
}

/** Mensaje claro para un error del backend al guardar (el del panel, con «vuelve a abrir» en vez de «recarga»). */
export function mensajeDeErrorAlGuardar(status: number | undefined, error?: string): string {
  if (status === 403) return t("You don't have permission to change this. Ask whoever manages the business for access.");
  if (status === 422) {
    return error && error.trim()
      ? error
      : t("One of those details can no longer be changed. Close this screen, reopen it and try again.");
  }
  return error && error.trim() ? error : t("Couldn't save the customer details.");
}

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AdminApiError } from "@core/api/admin";
import { secureGet, secureSet } from "@core/secure-kv";
import { useAdminSession } from "@core/session/admin-session-context";
import { useAdminApi } from "@core/session/use-admin-api";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import { sugerenciasDePrueba, type RegistroDePrueba } from "@shared/carga-de-datos/carga";
import { PasoProbar } from "@shared/prueba/PasoProbar";
import {
  cambiosFrenteARecomendado,
  ideasDeNombre,
  inicialDe,
  siglasDe,
  textoDeGuardarYSeguir,
  tipoDeLaPlantilla,
  type EstacionDeLaRuta,
} from "@shared/ruta-de-lanzamiento";
import { useAvisoVisible } from "@shared/ruta/aviso-visible";
import type { EstacionDelAgenteId, GuardarEstacion } from "@shared/ruta/estacion-del-agente";
import {
  BarraRecomendado,
  Button,
  Chip,
  Elegible,
  EncabezadoEscenario,
  PildoraDelAgente,
  ResumenDeEstaciones,
  TextField,
  useKit,
  type IconName,
} from "@shared/ui";
import { ChatDeVistaPrevia } from "@shared/vista-previa/ChatDeVistaPrevia";
import {
  activarVersion,
  cargarAgente,
  cargarDestinos,
  cargarPlantillas,
  crearDesdeGuion,
  desarchivarAgente,
  publicarAgente,
  renombrarAgente,
  type DestinoDePublicacion,
  type PlantillaAgente,
} from "../api";
import {
  ESTACIONES,
  NOMBRE_MAX,
  ayudaDeLaPlantilla,
  cambiarTipo,
  claveDeNuevoAgente,
  cuerpoDeCreacion,
  elegirTipo,
  errorDeLaEstacion1,
  estadoRecomendado,
  leerBorradorDeNuevoAgente,
  nombreSugeridoDe,
  ocupadoDe,
  preguntasDelGuion,
  respuestasPorDefecto,
  sePuedeElegir,
  textoDeOcupado,
  textoDeRespuesta,
  valoresDeLaEstacion1,
  type AgenteDelNegocio,
  type EstadoDelAsistente,
  type Ocupado,
} from "../asistente";
import {
  AVISO_SIN_CANAL,
  destinoElegible,
  elegidasIniciales,
  esAsistentePersonal,
  motivoNoElegible,
  sinConexionRestringida,
  TEXTO_SIN_CONEXION_RESTRINGIDA,
} from "../personal";
import { EstacionDelAgente } from "../ruta/EstacionDelAgente";
import { localized, t } from "@/core/i18n";

const MENSAJE_DE_RED = () => t("Connection lost. Your choices are still here: try again.");

const ICONO_DEL_TIPO: Record<string, IconName> = {
  ventas: "storefront",
  agenda: "event",
  cobranza: "payments",
  suscripciones: "autorenew",
};

const ESTACION_DEL_NUMERO: Record<number, EstacionDelAgenteId> = { 2: "habilidades", 3: "datos-cliente", 4: "datos-probar" };

const PREGUNTA: Record<number, string> = localized(() => ({
  1: t("What do you want your agent to do?"),
  2: t("What can {nombre} do?"),
  3: t("What details does {nombre} ask for?"),
  4: t("What data should we test {nombre} with?"),
  5: t("Review and publish {nombre}"),
}));

const BAJADA: Record<number, string> = localized(() => ({
  1: t("It comes with SolversHub's recommendations: review and continue, or change anything you want."),
  2: t("It comes with the recommendations for its type. Change anything you want."),
  3: t("What it asks each customer in order to help them. It comes with just what's needed."),
  4: t("Sample data to test how it replies in the chat. You can continue without loading anything."),
  5: t("Try it once as a customer, choose where it replies, and publish it."),
}));

/** El título de la estación con el nombre; «Datos para probar» va por tipo (tablero `rn4`). */
function preguntaDe(numero: number, nombre: string, key: string | null): string {
  if (numero === 4 && key === "ventas") return t("Give {nombre} something to sell", { nombre });
  if (numero === 4 && key === "agenda") return t("What appointments does {nombre} book?", { nombre });
  return (PREGUNTA[numero] ?? "").replace("{nombre}", nombre);
}

/**
 * Nuevo agente en 5 estaciones a pantalla completa (HU-APP-23, SPEC-49; la misma ruta que el panel, HU-AOS-86):
 * franja con ✕ («Cerrar») y «Nuevo agente · N de 5», mini ruta y pie fijo. 1 Tipo llega con lo recomendado (el
 * primer tipo libre, su guion y su nombre sugerido) y avisa los tipos ocupados antes de crear; al salir nace el
 * borrador (`from-script`) y se recuerda su `agent_id` para retomarlo sin duplicarlo. 2 a 4 escriben sobre él y 5
 * lo prueba (chat real del borrador), elige dónde atiende y lo publica, o lo deja como borrador.
 */
export function AsistenteDeAgente({
  agentes = [],
  onTerminar,
  onAbrirAgente,
}: {
  /** Los agentes del negocio (`/admin/agents/overview`), para saber qué tipos están ocupados. */
  agentes?: readonly AgenteDelNegocio[];
  onTerminar: (agenteId?: string) => void;
  /** Abre la ficha de un agente (el que ocupa el tipo, el desarchivado o el recién publicado). */
  onAbrirAgente?: (agenteId: string) => void;
}) {
  const api = useAdminApi();
  const { sesion } = useAdminSession();
  const { c, tonos } = useKit();
  const insets = useSafeAreaInsets();
  const negocioId = sesion?.tenantId ?? null;
  const negocio = sesion?.tenantName?.trim() ?? "";
  const scroll = useRef<ScrollViewInstance>(null);

  const [plantillas, setPlantillas] = useState<PlantillaAgente[] | null>(null);
  const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);
  const [agenteId, setAgenteId] = useState<string | null>(null);
  // Con el borrador creado, su tipo y su guion quedan fijos: lo recomendado ya no puede cambiarlos.
  const [fijo, setFijo] = useState<{ plantilla: string; respuestas: Record<string, string> } | null>(null);
  const [nombreGuardado, setNombreGuardado] = useState("");
  const [numero, setNumero] = useState(1);
  const [estado, setEstado] = useState<EstadoDelAsistente | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [existente, setExistente] = useState<{ texto: string; ocupado: Ocupado | null } | null>(null);
  const [ocupadoEnCurso, setOcupadoEnCurso] = useState(false);
  const [cargados, setCargados] = useState<RegistroDePrueba[]>([]);
  const [resumenes, setResumenes] = useState<Partial<Record<EstacionDelAgenteId, string>>>({});
  const [destinos, setDestinos] = useState<DestinoDePublicacion[] | null>(null);
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [notas, setNotas] = useState("");
  const [publicado, setPublicado] = useState<string | null>(null);
  const guardarEstacion = useRef<GuardarEstacion | null>(null);

  // Carga los tipos y, si quedó un borrador de esta ruta sin publicar, lo retoma por su `agent_id`.
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [lista, crudo] = await Promise.all([
          cargarPlantillas(api),
          secureGet(claveDeNuevoAgente(negocioId)).catch(() => null),
        ]);
        if (!vivo) return;
        const borrador = leerBorradorDeNuevoAgente(crudo);
        let agente: Awaited<ReturnType<typeof cargarAgente>> | null = null;
        // Solo un 404 dice que el borrador ya no existe; un corte de red no lo olvida (si no, se duplicaría).
        let yaNoExiste = false;
        if (borrador) {
          try {
            agente = await cargarAgente(api, borrador.agentId);
          } catch (e) {
            yaNoExiste = e instanceof AdminApiError && e.status === 404;
          }
        }
        if (!vivo) return;
        const plantilla = agente ? lista.find((p) => p.key === agente.key) : undefined;
        if (borrador && agente && plantilla && agente.latest_version === null && agente.status !== "archived") {
          const respuestas = respuestasPorDefecto(plantilla);
          setAgenteId(agente.id);
          setFijo({ plantilla: plantilla.key, respuestas });
          setNombreGuardado(agente.name);
          setEstado({ plantilla: plantilla.key, respuestas, nombre: agente.name });
          setNumero(borrador.estacion);
        } else if (borrador && (agente || yaNoExiste)) {
          void secureSet(claveDeNuevoAgente(negocioId), "").catch(() => undefined);
        }
        setPlantillas(lista);
      } catch {
        if (vivo) setErrorDeCarga(t("We couldn't load the agent types. Check your connection."));
      }
    })();
    return () => {
      vivo = false;
    };
  }, [api, negocioId]);

  const recomendado = useMemo(() => {
    if (!plantillas) return null;
    const delBorrador = fijo ? plantillas.find((p) => p.key === fijo.plantilla) : undefined;
    // Con el borrador creado, lo recomendado es su propio tipo (con su guion): solo el nombre puede volver.
    if (fijo && delBorrador) return { ...elegirTipo(delBorrador), respuestas: fijo.respuestas };
    return estadoRecomendado(plantillas, agentes, agenteId);
  }, [plantillas, agentes, agenteId, fijo]);
  const actual: EstadoDelAsistente | null = estado ?? recomendado;
  const plantilla = plantillas?.find((p) => p.key === actual?.plantilla) ?? null;
  const key = plantilla?.key ?? null;
  // HU-PERS-09: un asistente personal solo se publica en una conexión restringida.
  const personal = esAsistentePersonal(key);
  const tipo = tipoDeLaPlantilla(key);
  const nombre = actual?.nombre.trim() ?? "";
  const quien = nombre || t("your agent");

  const recordar = useCallback(
    (id: string, estacion: number) => {
      void secureSet(claveDeNuevoAgente(negocioId), JSON.stringify({ agentId: id, estacion })).catch(() => undefined);
    },
    [negocioId],
  );

  const ir = useCallback(
    (destino: number) => {
      setNumero(destino);
      setError(null);
      guardarEstacion.current = null;
      scroll.current?.scrollTo({ y: 0, animated: false });
      if (agenteId && destino >= 2) recordar(agenteId, destino);
    },
    [agenteId, recordar],
  );

  // Al llegar a «Revisar y publicar», «Dónde atiende» llega con lo recomendado: la primera conexión que sirve.
  useEffect(() => {
    if (numero !== 5 || !agenteId || destinos) return;
    let vivo = true;
    cargarDestinos(api, agenteId)
      .then((d) => {
        if (!vivo) return;
        setDestinos(d);
        // HU-PERS-09: un asistente personal nunca llega con una conexión pública marcada.
        setElegidas(elegidasIniciales(d, esAsistentePersonal(key)));
      })
      .catch(() => vivo && setDestinos([]));
    return () => {
      vivo = false;
    };
  }, [api, numero, agenteId, destinos, key]);

  function cambiar(cambios: Partial<EstadoDelAsistente>) {
    if (!actual) return;
    setError(null);
    setEstado({ ...actual, ...cambios });
  }

  function elegir(p: PlantillaAgente) {
    if (!actual || !sePuedeElegir(p, agentes, agenteId)) return;
    // Un agente no cambia de tipo: con el borrador creado, el tipo queda fijo.
    if (agenteId && p.key !== actual.plantilla) return;
    setEstado(cambiarTipo(actual, plantilla, p));
    setError(null);
    setExistente(null);
  }

  /** Sale de «Tipo»: crea el borrador (o lo renombra si ya existe) y sigue en Habilidades. */
  async function salirDeTipo() {
    if (!actual) return;
    const problema = errorDeLaEstacion1(actual, plantilla);
    setError(problema ?? null);
    if (problema || !plantilla) return;
    // Un tipo que el negocio ya tiene nunca intenta crearse: se avisa igual que en su tarjeta.
    const yaOcupado = agenteId ? null : ocupadoDe(plantilla.key, agentes);
    if (yaOcupado) {
      setExistente({ texto: textoDeOcupado(plantilla.name, yaOcupado.archivado), ocupado: yaOcupado });
      return;
    }
    setOcupadoEnCurso(true);
    setExistente(null);
    try {
      let id = agenteId;
      if (id) {
        if (nombre !== nombreGuardado.trim()) {
          await renombrarAgente(api, id, nombre);
          setNombreGuardado(nombre);
        }
      } else {
        const creado = await crearDesdeGuion(api, cuerpoDeCreacion(actual, plantilla));
        id = creado.agent.id;
        setAgenteId(id);
        setFijo({ plantilla: plantilla.key, respuestas: actual.respuestas });
        setNombreGuardado(nombre);
        setEstado(actual);
      }
      recordar(id, 2);
      setNumero(2);
      setError(null);
      scroll.current?.scrollTo({ y: 0, animated: false });
    } catch (e) {
      if (e instanceof AdminApiError && e.code === "key_taken") {
        // Red de seguridad: otro usuario creó el tipo mientras tanto. Va el mismo aviso de la tarjeta.
        const otro = e.fields?.agent_id;
        const delNegocio = otro ? agentes.find((a) => a.id === otro) : undefined;
        const ocupado: Ocupado | null = otro
          ? { id: otro, nombre: delNegocio?.name || plantilla.name, archivado: delNegocio?.status === "archived" }
          : null;
        setExistente({ texto: textoDeOcupado(plantilla.name, ocupado?.archivado ?? false), ocupado });
      } else if (e instanceof AdminApiError) {
        setError(Object.entries(e.fields ?? {}).find(([k]) => k !== "agent_id")?.[1] ?? e.message);
      } else {
        setError(MENSAJE_DE_RED());
      }
    } finally {
      setOcupadoEnCurso(false);
    }
  }

  /** «Guardar y seguir» en las estaciones 2 a 4. */
  async function salirDeEstacion() {
    setOcupadoEnCurso(true);
    try {
      const guardar = guardarEstacion.current;
      if (guardar && !(await guardar())) return;
      ir(numero + 1);
    } finally {
      setOcupadoEnCurso(false);
    }
  }
  const salir = useRef(salirDeEstacion);
  useEffect(() => {
    salir.current = salirDeEstacion;
  });
  const seguirSinDatos = useCallback(() => void salir.current(), []);

  async function publicar() {
    if (!agenteId) return;
    if (elegidas.length === 0) {
      setError(t("Choose at least one connection for it to reply on."));
      return;
    }
    setOcupadoEnCurso(true);
    setError(null);
    try {
      const hecho = await publicarAgente(api, agenteId, elegidas, notas.trim());
      // Al crear, «Publicar» ya es la decisión del dueño: se activa enseguida donde atiende (D-SPEC-49-9).
      const listas = hecho.connections.filter((x) => x.release_id && !x.error);
      const fallidas: string[] = [];
      for (const x of listas) {
        try {
          await activarVersion(api, x.connection_id, x.release_id as string);
        } catch {
          const d = destinos?.find((y) => y.connection_id === x.connection_id);
          fallidas.push(d?.label || d?.channel || t("a connection"));
        }
      }
      void secureSet(claveDeNuevoAgente(negocioId), "").catch(() => undefined);
      const n = nombre || t("Your agent");
      setPublicado(
        listas.length === 0
          ? t("{n} was published, but no connection was ready to activate it: check it in the web panel.", { n })
          : fallidas.length > 0
            ? t("{n} was published, but wasn't activated on {fallidas}: activate it from Connections.", { n, fallidas: fallidas.join(", ") })
            : t("{n} was published and is now replying.", { n }),
      );
    } catch (e) {
      setError(e instanceof AdminApiError ? e.message : MENSAJE_DE_RED());
    } finally {
      setOcupadoEnCurso(false);
    }
  }

  function desarchivar(ocupado: Ocupado) {
    Alert.alert(t("Unarchive {nombre}?", { nombre: ocupado.nombre }), t("It can be edited and published again. To have it serve customers, add it to a connection."), [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Unarchive"),
        onPress: () => {
          void desarchivarAgente(api, ocupado.id)
            .then(() => (onAbrirAgente ? onAbrirAgente(ocupado.id) : onTerminar(ocupado.id)))
            .catch((e: unknown) => setError(e instanceof AdminApiError ? e.message : t("Couldn't unarchive the agent.")));
        },
      },
    ]);
  }

  function accionDeOcupado(ocupado: Ocupado, testID: string) {
    return ocupado.archivado ? (
      <Button variant="link" size="sm" onPress={() => desarchivar(ocupado)} testID={`${testID}-desarchivar`}>
        {t("Unarchive it")}
      </Button>
    ) : (
      <Button
        variant="link"
        size="sm"
        onPress={() => (onAbrirAgente ? onAbrirAgente(ocupado.id) : onTerminar(ocupado.id))}
        testID={`${testID}-editar`}
      >
        {t("Edit {nombre}", { nombre: ocupado.nombre })}
      </Button>
    );
  }

  const cerrar = () => onTerminar(agenteId ?? undefined);
  const atras = () => {
    if (numero > 1 && !ocupadoEnCurso && !publicado) ir(numero - 1);
    else cerrar();
  };

  const registrarGuardar = useCallback((g: GuardarEstacion | null) => {
    guardarEstacion.current = g;
  }, []);
  const alResumir = useCallback((id: EstacionDelAgenteId, resumen: string) => {
    setResumenes((r) => (r[id] === resumen ? r : { ...r, [id]: resumen }));
  }, []);
  // Los avisos de error quedan debajo de la estación y del chat, lejos del pie: se traen a la vista al aparecer.
  const yDeLaEstacion = useRef(0);
  const desplazarA = useCallback((y: number) => {
    scroll.current?.scrollTo({ y: Math.max(0, y - shSpace[4]), animated: true });
  }, []);
  const mostrarAvisoDeEstacion = useCallback((y: number) => desplazarA(yDeLaEstacion.current + y), [desplazarA]);
  const alMedirError = useAvisoVisible(error, desplazarA);

  let cuerpo: ReactNode;
  if (errorDeCarga) {
    cuerpo = (
      <View style={styles.centro}>
        <Text style={[shType.body, { color: tonos.danger.fg }]} accessibilityRole="alert">
          {errorDeCarga}
        </Text>
        <Button variant="secondary" onPress={() => onTerminar()}>
          {t("Back")}
        </Button>
      </View>
    );
  } else if (!plantillas || !actual) {
    cuerpo = (
      <View style={styles.centro}>
        <ActivityIndicator size="large" />
      </View>
    );
  } else if (publicado && agenteId) {
    cuerpo = (
      <View style={[styles.centro, { paddingTop: insets.top, paddingBottom: insets.bottom }]} testID="asistente-publicado">
        <Text style={[shType.h1, { color: c.text }]} accessibilityRole="header">
          {t("{nombre} is now published", { nombre: nombre || t("Your agent") })}
        </Text>
        <Text style={[shType.body, { color: c.textMuted }]}>{publicado}</Text>
        <Button onPress={() => (onAbrirAgente ? onAbrirAgente(agenteId) : onTerminar(agenteId))} fullWidth>
          {t("View {nombre}", { nombre: nombre || t("your agent") })}
        </Button>
        <Button variant="secondary" onPress={() => onTerminar(agenteId)} fullWidth>
          {t("Done")}
        </Button>
      </View>
    );
  } else {
    const valores = valoresDeLaEstacion1(actual);
    const cambios = recomendado ? cambiosFrenteARecomendado(valores, valoresDeLaEstacion1(recomendado)).length : 0;
    const estacion: EstacionDeLaRuta = ESTACIONES[numero - 1].id;
    const estacionDelAgente = ESTACION_DEL_NUMERO[numero];
    const preguntas = preguntasDelGuion(plantilla);
    const sugerido = plantilla ? nombreSugeridoDe(plantilla) : "";
    const textoPrincipal =
      numero === 1
        ? agenteId
          ? t("Save and continue")
          : nombre
            ? t("Create {nombre} and continue", { nombre })
            : t("Create and continue")
        : numero === 5
          ? t("Publish {nombre}", { nombre: nombre || t("your agent") })
          : textoDeGuardarYSeguir(estacion);
    cuerpo = (
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <EncabezadoEscenario
          testID="asistente-escenario"
          insetSuperior={insets.top}
          onCerrar={cerrar}
          titulo={t("New agent · {numero} of 5", { numero })}
          estaciones={ESTACIONES}
          actual={numero - 1}
        >
          <PildoraDelAgente
            siglas={siglasDe(nombre || "?")}
            nombre={nombre || t("Unnamed")}
            detalle={[plantilla?.name ?? t("Choose a type"), t("Draft")].join(" · ")}
          />
        </EncabezadoEscenario>

        <ScrollView ref={scroll} contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled" testID="asistente-contenido">
          <Text accessibilityRole="header" style={[shType.hero, { color: c.text }]} testID="asistente-titulo">
            {preguntaDe(numero, quien, key)}
          </Text>
          <Text style={[shType.body, { color: c.textMuted }]}>{BAJADA[numero]}</Text>

          {numero === 1 ? (
            <View style={styles.estacion}>
              <BarraRecomendado testID="asistente-recomendado" cambios={cambios} onUsar={() => recomendado && setEstado(recomendado)} />
              <View style={styles.grupo} accessibilityRole="radiogroup" accessibilityLabel={t("Agent type")}>
                {plantillas.map((p) => {
                  const ocupado = ocupadoDe(p.key, agentes, agenteId);
                  const otroTipo = Boolean(agenteId) && p.key !== actual.plantilla;
                  const nota = ocupado
                    ? textoDeOcupado(p.name, ocupado.archivado)
                    : !p.available
                      ? ayudaDeLaPlantilla(p)
                      : otroTipo
                        ? t("Your agent was already created with another type.")
                        : undefined;
                  return (
                    <Elegible
                      key={p.key}
                      testID={`asistente-tipo-${p.key}`}
                      titulo={p.name}
                      ayuda={p.available ? p.description : undefined}
                      icono={ICONO_DEL_TIPO[p.key] ?? "smart-toy"}
                      elegido={actual.plantilla === p.key}
                      etiqueta={p.key === recomendado?.plantilla ? t("Recommended") : undefined}
                      deshabilitado={Boolean(nota)}
                      nota={nota}
                      accion={ocupado ? accionDeOcupado(ocupado, `asistente-tipo-${p.key}`) : undefined}
                      onPress={() => elegir(p)}
                    />
                  );
                })}
              </View>
              {plantilla ? (
                <View style={styles.grupo}>
                  <View style={styles.fila}>
                    <Text style={[shType.label, { color: c.text }]}>{t("Agent name")}</Text>
                    {nombre === sugerido ? <Marca texto={t("Suggested")} /> : null}
                  </View>
                  <TextField
                    testID="asistente-nombre"
                    accessibilityLabel={t("Agent name")}
                    value={actual.nombre}
                    maxLength={NOMBRE_MAX}
                    onChangeText={(n) => cambiar({ nombre: n })}
                  />
                  <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t("Name ideas")}>
                    {ideasDeNombre(sugerido, tipo, 3).map((n) => (
                      <Chip
                        key={n}
                        testID={`asistente-idea-${n}`}
                        titulo={n}
                        rol="radio"
                        inicial={inicialDe(n)}
                        elegido={nombre === n}
                        onPress={() => cambiar({ nombre: n })}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
              {preguntas.length > 0 ? (
                <View style={[styles.guion, { borderColor: c.border, backgroundColor: c.surface }]} testID="asistente-guion">
                  <View style={styles.fila}>
                    <Text style={[shType.label, { color: c.text }]}>{t("Its script")}</Text>
                    {preguntas.every((q) => actual.respuestas[q.id] === q.default) ? <Marca texto={t("Recommended")} /> : null}
                  </View>
                  {agenteId ? (
                    <Text style={[shType.caption, { color: c.textMuted }]} testID="asistente-guion-fijo">
                      {t("Its script was saved with the draft; you can adjust it in the web panel.")}
                    </Text>
                  ) : null}
                  {preguntas.map((q) => (
                    <View key={q.id} style={styles.grupo} accessibilityRole="radiogroup" accessibilityLabel={q.text}>
                      <Text style={[shType.dense, { color: c.textMuted }]}>{q.text}</Text>
                      {q.options.map((o) => (
                        <Elegible
                          key={o.id}
                          testID={`asistente-${q.id}-${o.id}`}
                          titulo={o.text}
                          ayuda={o.help || undefined}
                          etiqueta={o.id === q.default ? t("Recommended") : undefined}
                          elegido={actual.respuestas[q.id] === o.id}
                          deshabilitado={Boolean(agenteId)}
                          onPress={() => cambiar({ respuestas: { ...actual.respuestas, [q.id]: o.id } })}
                        />
                      ))}
                    </View>
                  ))}
                </View>
              ) : null}
              {existente ? (
                <View style={styles.grupo} accessibilityRole="alert" testID="asistente-existente">
                  <Text style={[shType.body, { color: tonos.warning.fg }]}>{existente.texto}</Text>
                  {existente.ocupado ? accionDeOcupado(existente.ocupado, "asistente-existente") : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {estacionDelAgente && agenteId ? (
            <View testID="asistente-estacion" onLayout={(e) => (yDeLaEstacion.current = e.nativeEvent.layout.y)}>
              <EstacionDelAgente
                estacion={estacionDelAgente}
                agenteId={agenteId}
                tipo={tipo}
                nombre={quien}
                negocio={negocio}
                registrarGuardar={registrarGuardar}
                onResumen={alResumir}
                onCargados={setCargados}
                onSeguir={seguirSinDatos}
                mostrarAviso={mostrarAvisoDeEstacion}
              />
            </View>
          ) : null}

          {numero === 5 && agenteId ? (
            <View style={styles.estacion}>
              <ResumenDeEstaciones
                testID="asistente-resumen"
                estaciones={[
                  {
                    id: "1",
                    titulo: t("Type"),
                    resumen: [plantilla?.name, ...preguntas.map((q) => textoDeRespuesta(q, actual))].filter(Boolean).join(" · "),
                  },
                  { id: "2", titulo: t("Skills"), resumen: resumenes.habilidades ?? "" },
                  { id: "3", titulo: t("Customer details"), resumen: resumenes["datos-cliente"] ?? "" },
                  { id: "4", titulo: t("Test data"), resumen: resumenes["datos-probar"] ?? t("No test data") },
                ]}
                onEditar={(id) => ir(Number(id))}
              />
              <View style={styles.fila}>
                <Text accessibilityRole="header" style={[shType.block, { color: c.text }]}>
                  {t("Last test")}
                </Text>
                <Marca texto={t("Recommended")} />
              </View>
              {personal && elegidas.length === 0 ? (
                <Text
                  testID="asistente-sin-canal"
                  accessibilityRole="alert"
                  style={[shType.dense, { color: c.statusWarningFg }]}
                >
                  {AVISO_SIN_CANAL()}
                </Text>
              ) : null}
              <PasoProbar
                destino={{ agent_id: agenteId }}
                nombre={quien}
                prefijo={t("assistant")}
                sugerencias={sugerenciasDePrueba(cargados)}
              />
              <Text accessibilityRole="header" style={[shType.block, { color: c.text }]}>
                {t("Where it serves")}
              </Text>
              {destinos === null ? (
                <ActivityIndicator />
              ) : destinos.length === 0 ? (
                <Text style={[shType.body, { color: c.textMuted }]} testID="asistente-sin-conexiones">
                  {t("You have no connections ready for agents. Connect a channel in Connections; meanwhile, save it as a draft.")}
                </Text>
              ) : (
                <View style={styles.grupo} accessibilityLabel={t("Connections where it serves")}>
                  {sinConexionRestringida(destinos, personal) ? (
                    <Text
                      testID="asistente-sin-restringida"
                      accessibilityRole="alert"
                      style={[shType.dense, { color: c.statusWarningFg }]}
                    >
                      {TEXTO_SIN_CONEXION_RESTRINGIDA()}
                    </Text>
                  ) : null}
                  {destinos.map((d, i) => (
                    <Elegible
                      key={d.connection_id}
                      testID={`asistente-conexion-${d.connection_id}`}
                      rol="checkbox"
                      icono="forum"
                      titulo={d.label || d.channel}
                      ayuda={
                        d.covers_skills
                          ? (motivoNoElegible(d, personal) ?? undefined)
                          : t("It's missing skills for this agent.")
                      }
                      etiqueta={i === destinos.findIndex((x) => destinoElegible(x, personal)) ? t("Recommended") : undefined}
                      deshabilitado={!destinoElegible(d, personal)}
                      elegido={elegidas.includes(d.connection_id)}
                      onPress={() =>
                        setElegidas((e) =>
                          e.includes(d.connection_id) ? e.filter((x) => x !== d.connection_id) : [...e, d.connection_id],
                        )
                      }
                    />
                  ))}
                </View>
              )}
              <TextField
                testID="asistente-notas"
                accessibilityLabel={t("Version note")}
                placeholder={t("Version note (optional)")}
                value={notas}
                maxLength={500}
                onChangeText={setNotas}
              />
              <Text style={[shType.caption, { color: c.textMuted }]}>{t("Your customers see it once you activate it.")}</Text>
            </View>
          ) : null}

          {tipo && numero < 5 ? (
            <ChatDeVistaPrevia
              key={`${tipo}:${estacion}:${quien}`}
              tipo={tipo}
              estacion={estacion}
              agente={quien}
              negocio={negocio}
              cargados={cargados}
              testID="asistente-vista-previa"
            />
          ) : null}

          {error ? (
            <Text
              style={[shType.body, { color: tonos.danger.fg }]}
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
              onLayout={alMedirError}
              testID="asistente-aviso"
            >
              {error}
            </Text>
          ) : null}
        </ScrollView>

        <View style={[styles.pie, { borderTopColor: c.border, backgroundColor: c.surface, paddingBottom: insets.bottom + shSpace[2] }]}>
          <View style={styles.acciones}>
            {numero > 1 ? (
              <Button variant="secondary" onPress={atras} disabled={ocupadoEnCurso} testID="asistente-atras" style={styles.alto}>
                {t("Back||atras")}
              </Button>
            ) : null}
            <Button
              testID={numero === 5 ? "asistente-publicar" : "asistente-siguiente"}
              onPress={() => void (numero === 1 ? salirDeTipo() : numero === 5 ? publicar() : salirDeEstacion())}
              loading={ocupadoEnCurso}
              disabled={ocupadoEnCurso || (numero === 5 && (destinos?.length ?? 0) === 0)}
              fullWidth
              style={[styles.principal, styles.alto]}
            >
              {textoPrincipal}
            </Button>
          </View>
          {numero === 5 ? (
            <Button variant="ghost" onPress={() => onTerminar(agenteId ?? undefined)} disabled={ocupadoEnCurso} testID="asistente-borrador">
              {t("Save as draft")}
            </Button>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <Modal visible animationType="slide" onRequestClose={atras} statusBarTranslucent testID="asistente-agente">
      <View style={[styles.flex, { backgroundColor: c.bg }]}>{cuerpo}</View>
    </Modal>
  );
}

function Marca({ texto }: { texto: string }) {
  const { c } = useKit();
  return (
    <View style={[styles.marca, { borderColor: c.link }]}>
      <Text style={[shType.caption, { color: c.link }]}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centro: { flex: 1, padding: shSpace[6], gap: shSpace[4], justifyContent: "center" },
  contenido: { gap: shSpace[4], padding: shSpace[4], paddingBottom: shSpace[8] },
  estacion: { gap: shSpace[4] },
  grupo: { gap: shSpace[3] },
  fila: { flexDirection: "row", alignItems: "center", gap: shSpace[2], flexWrap: "wrap" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: shSpace[2] },
  guion: { gap: shSpace[3], padding: shSpace[3], borderWidth: 1, borderRadius: shRadius.md },
  marca: { borderWidth: 1, borderRadius: shRadius.pill, paddingHorizontal: shSpace[2] },
  pie: { gap: shSpace[1], paddingHorizontal: shSpace[4], paddingTop: shSpace[3], borderTopWidth: 1 },
  acciones: { flexDirection: "row", gap: shSpace[2], alignItems: "center" },
  principal: { flex: 1 },
  /** La acción principal del pie mide 54 dp (tableros `rn1`–`rn5`). */
  alto: { minHeight: 54 },
});


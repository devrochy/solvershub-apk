import { textoDeLaApi } from "@/core/i18n/api";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { File, Paths } from "expo-file-system";
import * as Location from "expo-location";
import { shareAsync } from "expo-sharing";
import { apiErrorStatus, esErrorDeRed } from "@core/api/client";
import { CargaError } from "../components/CargaError";
import { CampoModal } from "../components/CampoModal";
import { colorDeEstado } from "../components/ColorBadge";
import { EvidenciaPicker } from "../components/EvidenciaPicker";
import { HeaderApp } from "../components/HeaderApp";
import { Breadcrumb } from "../components/Breadcrumb";
import { estilosHeader } from "../components/HeaderPantalla";
import { ModalConFooter } from "../components/ModalConFooter";
import { clienteMasCercano } from "../features/cliente/cliente-cercano";
import { MAX_EVIDENCIAS, evidenciasParaOffline, useEvidencias } from "../features/gastos/use-evidencias";
import {
  abrirNavegacion,
  coordenadaDeCliente,
  etiquetaDePosicion,
  ordenarPorRuta,
  posicionEnRuta,
} from "../features/navegacion/navegacion";
import {
  AVISO_UBICACION,
  aceptarAvisoUbicacion,
  avisoUbicacionAceptado,
} from "../features/trayectoria/aviso-ubicacion";
import { useTrayectoria } from "../features/trayectoria/use-trayectoria";
import { usePosicion } from "../features/trayectoria/use-posicion";
import { usePantallaActiva } from "../navigation/pantalla-activa-context";
import { useTrayectosOverlay } from "../navigation/trayectos-overlay-context";
import { useOffline } from "../offline/offline-context";
import { guardarCliente, guardarTrayectoDiario, leerTrayectoDiario } from "../offline/cache";
import { guardarBorrador, leerBorrador, limpiarBorrador } from "../offline/borrador";
import { clientesAprecargar } from "../offline/precarga";
import { useSession } from "../session/session-context";
import { useCarteraActiva } from "../session/cartera-activa-context";
import { shDensity, shRadius, shSpace, shType } from "@core/theme/tokens";
import { Badge, Button, Icono, useKit, type KitTema } from "@shared/ui";

import type { ClienteTrayectoDiarioPublic, LiquidacionPublic, TrayectoPublic } from "@shared/types/gestor";
import { t as texto } from "@/core/i18n";

/** TTL de la precarga offline de clientes (evita re-precargar cada 30s). */
const PRECARGA_TTL_MS = 5 * 60 * 1000;

export function TrayectoDiarioScreen() {
  const kit = useKit();
  const { c } = kit;
  const styles = useMemo(() => crearEstilos(kit), [kit]);
  const { carteraActiva } = useCarteraActiva();
  const carteraId = carteraActiva?.carteraId ?? "";
  const { abrir: abrirPantallaActiva } = usePantallaActiva();
  const { api, logout } = useSession();
  const offline = useOffline();
  // Cliente → timestamp de su última precarga (throttle con TTL por sesión).
  const precargadosRef = useRef<Map<string, number>>(new Map());
  const [clientes, setClientes] = useState<ClienteTrayectoDiarioPublic[] | null>(null);
  const [trayectos, setTrayectos] = useState<TrayectoPublic | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refrescando, setRefrescando] = useState(false);
  const [offlineCache, setOfflineCache] = useState(false);
  const [mensajeCercano, setMensajeCercano] = useState<string | null>(null);

  const [gastoAbierto, setGastoAbierto] = useState(false);
  const [gastoDescripcion, setGastoDescripcion] = useState("");
  const [gastoValor, setGastoValor] = useState("");
  const [gastoEnviando, setGastoEnviando] = useState(false);
  const [gastoMensaje, setGastoMensaje] = useState<{
    texto: string;
    esError: boolean;
  } | null>(null);
  const {
    evidencias,
    cargando: evidenciasCargando,
    error: evidenciasError,
    agregarDesdeLibreria,
    agregarDesdeCamara,
    quitar,
  } = useEvidencias();
  const trayectoria = useTrayectoria();
  // Solo por sus efectos: reporta la posición mientras la trayectoria está activa.
  usePosicion(api, carteraId, trayectoria.activa, trayectoria.puntos.length);
  const [trayectoriaMensaje, setTrayectoriaMensaje] = useState<string | null>(null);
  // Aviso de privacidad antes de compartir la ubicación (HU-COB-11): una vez por versión del texto.
  const [avisoUbicacionAbierto, setAvisoUbicacionAbierto] = useState(false);
  const [generandoTrayecto, setGenerandoTrayecto] = useState(false);
  const [trayectoriaEnviando, setTrayectoriaEnviando] = useState(false);
  const { abrir: abrirTrayectosOverlay } = useTrayectosOverlay();

  // Liquidación del día.
  const [liquidacionAbierta, setLiquidacionAbierta] = useState(false);
  const [liquidacion, setLiquidacion] = useState<LiquidacionPublic | null>(null);
  const [liquidacionCargando, setLiquidacionCargando] = useState(false);
  const [liquidacionMensaje, setLiquidacionMensaje] = useState<string | null>(null);
  const [liquidacionMensajeOk, setLiquidacionMensajeOk] = useState(false);
  const [generandoLiquidacion, setGenerandoLiquidacion] = useState(false);
  const [descargandoPdf, setDescargandoPdf] = useState(false);
  const [pdfMensaje, setPdfMensaje] = useState<string | null>(null);

  const precargarClientes = useCallback(
    async (clientes: ClienteTrayectoDiarioPublic[]) => {
      // Pre-cache de tarjeta + préstamos de cada cliente del día para que
      // estén disponibles offline. Con TTL para no repetir ~2N requests en cada
      // re-fetch periódico (cada 30s).
      const pendientes = clientesAprecargar(
        clientes,
        precargadosRef.current,
        Date.now(),
        PRECARGA_TTL_MS,
      );
      if (pendientes.length === 0) {
        return;
      }
      const ahora = Date.now();
      for (const cliente of pendientes) {
        precargadosRef.current.set(cliente.clienteId, ahora);
      }
      await Promise.allSettled(
        pendientes.map(async (cliente) => {
          try {
            const [t, p] = await Promise.all([
              api.tarjeta(carteraId, cliente.clienteId),
              api.listarPrestamosDeCliente(carteraId, cliente.clienteId),
            ]);
            await guardarCliente(carteraId, cliente.clienteId, {
              tarjeta: t,
              prestamos: p,
            });
          } catch {
            // se ignora: ese cliente se cacheará al abrirlo online
          }
        }),
      );
    },
    [api, carteraId],
  );

  const cargar = useCallback(async () => {
    if (!carteraId) {
      return;
    }
    setError(null);
    setOfflineCache(false);
    try {
      const trayectoDiario = await api.trayectoDiario(carteraId);
      setClientes(trayectoDiario.clientes);
      setTrayectos(trayectoDiario.trayectos);
      await guardarTrayectoDiario(carteraId, trayectoDiario);
      void precargarClientes(trayectoDiario.clientes);
    } catch (err) {
      if (apiErrorStatus(err) === 401) {
        await logout();
      } else if (esErrorDeRed(err)) {
        const cache = await leerTrayectoDiario(carteraId);
        if (cache) {
          setClientes(cache.clientes);
          setTrayectos(cache.trayectos ?? null);
          setOfflineCache(true);
        } else {
          setError(texto("Couldn't load today's list."));
        }
      } else {
        setError(texto("Couldn't load today's list."));
      }
    }
  }, [api, logout, carteraId, precargarClientes]);

  useEffect(() => {
    if (!carteraId) {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount (async; no setState síncrono)
    cargar();
  }, [cargar, carteraId, offline.versionRecarga]);

  useEffect(() => {
    if (!carteraId) {
      return;
    }
    // Auditoría de apertura de la cartera del día (HU-41): registra el momento y
    // las coordenadas en que el gestor abre la cartera. Fire-and-forget.
    api
      .registrarApertura(carteraId, {})
      .catch(() => undefined);
  }, [api, carteraId]);

  useEffect(() => {
    if (!carteraId) {
      return;
    }
    // Re-fetch periódico: la lista del día se va actualizando a medida que se
    // registran visitas (HU-56). No interfiere con el pull-to-refresh ni con
    // el modo offline (cargar() ya maneja la caída al cache).
    const intervalo = setInterval(() => {
      void cargar();
    }, 30000);
    return () => clearInterval(intervalo);
  }, [cargar, carteraId]);

  useEffect(() => {
    // Al cambiar de cartera, permitir precargar de nuevo sus clientes.
    precargadosRef.current = new Map();
  }, [carteraId]);

  // REQ-APK-014: recupera un gasto capturado si un 401 tumbó la sesión.
  const borradorGastoRef = useRef(false);
  useEffect(() => {
    if (borradorGastoRef.current || !carteraId) {
      return;
    }
    borradorGastoRef.current = true;
    void (async () => {
      const borrador = await leerBorrador<{ descripcion: string; valor: string }>(
        `gasto:${carteraId}`,
      );
      if (!borrador) {
        return;
      }
      setGastoDescripcion(borrador.descripcion);
      setGastoValor(borrador.valor);
      setGastoAbierto(true);
      setGastoMensaje({
        texto: texto("We recovered the expense you were entering."),
        esError: false,
      });
      await limpiarBorrador(`gasto:${carteraId}`);
    })().catch(() => undefined);
     
  }, [carteraId]);

  async function registrarGasto() {
    const valor = Number(gastoValor);
    if (!gastoDescripcion.trim() || !Number.isFinite(valor) || valor <= 0) {
      setGastoMensaje({ texto: texto("Enter a description and a valid amount."), esError: true });
      return;
    }
    setGastoEnviando(true);
    setGastoMensaje(null);
    const input = { descripcion: gastoDescripcion.trim(), valor };
    const evidenciasOffline = evidenciasParaOffline(evidencias);
    try {
      await api.registrarGasto(carteraId, input, evidencias);
      setGastoDescripcion("");
      setGastoValor("");
      evidencias.forEach((e) => quitar(e.uri));
      setGastoAbierto(false);
      setGastoMensaje({ texto: texto("Expense recorded."), esError: false });
    } catch (err) {
      if (apiErrorStatus(err) === 401) {
        await guardarBorrador(`gasto:${carteraId}`, {
          descripcion: gastoDescripcion,
          valor: gastoValor,
        });
        await logout();
      } else if (esErrorDeRed(err)) {
        const guardado = await offline.encolar("gasto", {
          ...input,
          carteraId,
          evidencias: evidenciasOffline,
        });
        setGastoDescripcion("");
        setGastoValor("");
        setGastoAbierto(false);
        setGastoMensaje(
          guardado === false
            ? {
                texto: texto("The offline queue is full. Sync before recording more."),
                esError: true,
              }
            : { texto: texto("Saved offline (it'll sync)."), esError: false },
        );
      } else if (apiErrorStatus(err) === 413) {
        setGastoMensaje({
          texto: texto("The evidence files are too large. Try fewer photos."),
          esError: true,
        });
      } else {
        setGastoMensaje({ texto: texto("Couldn't record the expense."), esError: true });
      }
    } finally {
      setGastoEnviando(false);
    }
  }

  async function refrescar() {
    setRefrescando(true);
    await cargar();
    setRefrescando(false);
  }

  async function generarTrayecto() {
    if (!carteraId) {
      return;
    }
    setGenerandoTrayecto(true);
    try {
      await api.generarTrayecto(carteraId);
      await cargar();
    } catch (err) {
      if (apiErrorStatus(err) === 401) {
        await logout();
      } else {
        setError(texto("Couldn't generate the route."));
      }
    } finally {
      setGenerandoTrayecto(false);
    }
  }

  async function irAlClienteCercano() {
    setMensajeCercano(null);
    if (!clientes || clientes.length === 0) {
      setMensajeCercano(texto("There are no customers for today."));
      return;
    }
    try {
      const permiso = await Location.requestForegroundPermissionsAsync();
      if (!permiso.granted) {
        setMensajeCercano(texto("Location permission is needed."));
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const cercano = clienteMasCercano(clientes, {
        latitud: pos.coords.latitude,
        longitud: pos.coords.longitude,
      });
      if (!cercano) {
        setMensajeCercano(texto("No customers have a location."));
        return;
      }
      abrirPantallaActiva({
        tipo: "cliente",
        carteraId,
        clienteId: cercano.clienteId,
        nombre: cercano.nombre ?? texto("Customer"),
        ...(typeof cercano.latitud === "number" && typeof cercano.longitud === "number"
          ? { latitud: cercano.latitud, longitud: cercano.longitud }
          : {}),
        prestamoAutoSeleccionado: true,
      });
    } catch {
      setMensajeCercano(texto("Couldn't get your location."));
    }
  }

  async function iniciarTrayectoria() {
    if (await avisoUbicacionAceptado()) {
      await trayectoria.iniciar();
      return;
    }
    setAvisoUbicacionAbierto(true);
  }

  async function aceptarAvisoEIniciar() {
    setAvisoUbicacionAbierto(false);
    await aceptarAvisoUbicacion();
    await trayectoria.iniciar();
  }

  async function detenerYEnviarTrayectoria() {
    const puntos = trayectoria.detener();
    // El envío también cierra la jornada en el panel (HU-COB-11): se manda aunque haya menos de 2
    // puntos, para que el gestor no quede «sin señal» hasta la medianoche.
    setTrayectoriaEnviando(true);
    setTrayectoriaMensaje(null);
    try {
      await api.registrarTrayectoriaReal(carteraId, { puntos });
      setTrayectoriaMensaje(puntos.length < 2 ? texto("Workday closed.") : texto("Route tracking sent."));
    } catch (err) {
      if (esErrorDeRed(err)) {
        const guardado = await offline.encolar("trayectoria", { carteraId, puntos });
        setTrayectoriaMensaje(
          guardado === false
            ? texto("The offline queue is full. Sync before continuing.")
            : texto("Saved offline (it'll sync)."),
        );
      } else {
        setTrayectoriaMensaje(texto("Couldn't send the route tracking."));
      }
    } finally {
      setTrayectoriaEnviando(false);
    }
  }

  if (!carteraActiva) {
    return (
      <View style={styles.contenedor}>
        <Text style={styles.vacio}>{texto("Select a portfolio to see the day.")}</Text>
      </View>
    );
  }

  if (!clientes) {
    return (
      <SafeAreaView style={styles.contenedor} edges={["left", "right", "bottom"]}>
        <HeaderApp titulo={texto("Today's collections")} />
        <CargaError cargando={!error} error={error} onReintentar={cargar} />
      </SafeAreaView>
    );
  }

  // A12: la lista de cobros solo se habilita con trayecto planificado Y GPS activo.
  const listaHabilitada = Boolean(trayectos) && trayectoria.activa;

  const puedeLiquidarHoy =
    Array.isArray(clientes) &&
    clientes.length > 0 &&
    clientes.every((cliente) => cliente.visitaRegistrada);

  const permisos = carteraActiva?.permisos;
  const tienePermisoReporte =
    !permisos || permisos.some((p) => p.permiso === "generar_reporte" && p.habilitado);
  const liquidacionVisible =
    Boolean(carteraActiva?.config.generarReportesApk) && tienePermisoReporte;

  async function abrirLiquidacion() {
    setLiquidacionMensaje(null);
    setPdfMensaje(null);
    setLiquidacionMensajeOk(false);
    setLiquidacionAbierta(true);
    setLiquidacionCargando(true);
    try {
      const lista = await api.listarLiquidaciones(carteraId);
      const ahora = new Date();
      const hoy = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`;
      const deHoy = lista.find((l) => l.fecha === hoy) ?? null;
      setLiquidacion(deHoy);
      if (!deHoy) {
        setLiquidacionMensaje(texto("No settlement for today yet. Generate today's settlement."));
        setLiquidacionMensajeOk(true);
      } else {
        setLiquidacionMensajeOk(false);
      }
    } catch (err) {
      if (apiErrorStatus(err) === 401) {
        await logout();
      } else {
        setLiquidacionMensaje(texto("Couldn't load the settlements."));
      }
    } finally {
      setLiquidacionCargando(false);
    }
  }

  function cerrarLiquidacion() {
    setLiquidacionAbierta(false);
    setLiquidacion(null);
    setLiquidacionMensaje(null);
    setPdfMensaje(null);
  }

  async function generarLiquidacion() {
    setGenerandoLiquidacion(true);
    setLiquidacionMensaje(null);
    setLiquidacionMensajeOk(false);
    try {
      setLiquidacion(await api.generarLiquidacion(carteraId, {}));
      setLiquidacionMensaje(texto("Today's settlement generated."));
      setLiquidacionMensajeOk(true);
    } catch (err) {
      setLiquidacionMensajeOk(false);
      if (apiErrorStatus(err) === 401) {
        await logout();
      } else if (err instanceof Error && err.message) {
        try {
          const cuerpo = JSON.parse(err.message) as { message?: string };
          setLiquidacionMensaje(
            typeof cuerpo.message === "string"
              ? textoDeLaApi(cuerpo.message)
              : texto("Couldn't generate the settlement."),
          );
        } catch {
          setLiquidacionMensaje(texto("Couldn't generate the settlement."));
        }
      } else {
        setLiquidacionMensaje(texto("Couldn't generate the settlement."));
      }
    } finally {
      setGenerandoLiquidacion(false);
    }
  }

  async function descargarPdf() {
    if (!liquidacion) {
      return;
    }
    setDescargandoPdf(true);
    setPdfMensaje(null);
    try {
      const bytes = await api.exportarLiquidacionPdf(carteraId, liquidacion.id);
      const archivo = new File(Paths.cache, `liquidacion-${liquidacion.fecha}.pdf`);
      await archivo.write(bytes);
      await shareAsync(archivo.uri, {
        mimeType: "application/pdf",
        dialogTitle: texto("Settlement summary"),
      });
    } catch (err) {
      if (apiErrorStatus(err) === 401) {
        await logout();
      } else if (esErrorDeRed(err)) {
        setPdfMensaje(texto("A connection is required to download the PDF."));
      } else {
        setPdfMensaje(texto("Couldn't download the PDF."));
      }
    } finally {
      setDescargandoPdf(false);
    }
  }

  return (
    <SafeAreaView style={styles.contenedor} edges={["left", "right", "bottom"]}>
      <HeaderApp
        titulo={texto("Today's collections")}
        subtitulo={
          clientes
            ? (clientes.length === 1 ? texto("{length} customer", { length: clientes.length }) : texto("{length} customers", { length: clientes.length }))
            : undefined
        }
        acciones={
          <Pressable
            testID="nuevo-gasto"
            accessibilityRole="button"
            accessibilityLabel={texto("Add expense")}
            hitSlop={8}
            style={estilosHeader.accionPill}
            onPress={() => {
              setGastoAbierto(true);
              setGastoMensaje(null);
            }}
          >
            <Text style={estilosHeader.accionPillTexto}>{`+ ${texto("Expenses")}`}</Text>
          </Pressable>
        }
      />
      <Breadcrumb seccion={texto("Daily")} />
      <FlatList
        data={ordenarPorRuta(clientes, trayectos)}
        keyExtractor={(cliente) => String(cliente.clienteId)}
        contentContainerStyle={styles.lista}
        refreshControl={
          <RefreshControl refreshing={refrescando} onRefresh={refrescar} colors={[c.link]} tintColor={c.link} />
        }
        ListHeaderComponent={
          <View style={styles.acciones}>
            {offlineCache ? (
              <Badge testID="aviso-offline" tone="warning" icon="cloud-off" size="md" label={texto("Offline data")} />
            ) : null}
            {error ? (
              <View testID="aviso-refresco" style={styles.avisoFila} accessibilityLiveRegion="polite">
                <Icono name="error-outline" size={18} color={c.statusWarningFg} />
                <Text style={styles.avisoOffline}>{error}</Text>
              </View>
            ) : null}
            {trayectoria.activa ? (
              <View style={styles.trayectoriaActiva} accessibilityLiveRegion="polite">
                <View style={styles.puntoRojo} />
                <Text style={styles.trayectoriaTexto}>
                  {texto("Recording · {length} points", { length: trayectoria.puntos.length })}
                </Text>
                <Button
                  testID="detener-trayectoria"
                  variant="secondary"
                  iconLeft="stop"
                  loading={trayectoriaEnviando}
                  onPress={detenerYEnviarTrayectoria}
                >
                  {texto("Stop and send")}
                </Button>
              </View>
            ) : (
              <Button
                testID="iniciar-trayectoria"
                variant="secondary"
                size="lg"
                iconLeft="my-location"
                fullWidth
                onPress={() => void iniciarTrayectoria()}
              >
                {texto("Start GPS")}
              </Button>
            )}
            {trayectoria.error || trayectoriaMensaje ? (
              <Text style={styles.mensajeTrayectoria}>
                {trayectoria.error ?? trayectoriaMensaje}
              </Text>
            ) : null}
            {!trayectos ? (
              <View style={styles.gating}>
                <View style={styles.avisoFila}>
                  <Icono name="info-outline" size={18} color={c.statusWarningFg} />
                  <Text style={styles.gatingTexto}>
                    {texto("Generate the optimal route to enable today's collections.")}
                  </Text>
                </View>
                <Button
                  testID="generar-trayecto"
                  variant="primary"
                  size="lg"
                  iconLeft="alt-route"
                  fullWidth
                  loading={generandoTrayecto}
                  onPress={generarTrayecto}
                >
                  {texto("Generate route")}
                </Button>
              </View>
            ) : !trayectoria.activa ? (
              <View style={styles.gating}>
                <View style={styles.avisoFila}>
                  <Icono name="info-outline" size={18} color={c.statusWarningFg} />
                  <Text style={styles.gatingTexto}>
                    {texto("Turn on GPS to enable the collections list.")}
                  </Text>
                </View>
              </View>
            ) : null}
            {trayectos ? (
              <Button
                testID="ver-trayectos"
                variant="secondary"
                size="lg"
                iconLeft="alt-route"
                fullWidth
                onPress={() => {
                  if (clientes && trayectos) {
                    abrirTrayectosOverlay({ clientes, trayectos });
                  }
                }}
              >
                {texto("View legs")}
              </Button>
            ) : null}
            <Button
              testID="btn-cliente-cercano"
              variant="secondary"
              size="lg"
              iconLeft="near-me"
              fullWidth
              onPress={() => void irAlClienteCercano()}
            >
              {texto("Nearby customer")}
            </Button>
            {mensajeCercano ? (
              <Text testID="cliente-cercano-mensaje" style={styles.mensajeTrayectoria}>
                {mensajeCercano}
              </Text>
            ) : null}
            {liquidacionVisible ? (
              <Button
                testID="btn-liquidacion"
                variant="secondary"
                size="lg"
                iconLeft="receipt-long"
                fullWidth
                disabled={!puedeLiquidarHoy}
                onPress={() => void abrirLiquidacion()}
              >
                {texto("Today's settlement")}
              </Button>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.vacioCaja}>
            <Icono name="event-available" size={28} color={c.textMuted} />
            <Text style={styles.vacio}>{texto("No customers for today.")}</Text>
          </View>
        }
        renderItem={({ item }) => {
          const coords = coordenadaDeCliente(trayectos, item.clienteId);
          const posicion = posicionEnRuta(trayectos, item.clienteId);
          return (
            <Pressable
              testID={`cliente-${item.clienteId}`}
              accessibilityRole="button"
              accessibilityLabel={item.nombre}
              accessibilityHint={texto("Opens the customer's record")}
              accessibilityState={{ disabled: !listaHabilitada }}
              android_ripple={{ color: kit.ripple.superficie }}
              style={[
                styles.tarjeta,
                !listaHabilitada && styles.tarjetaBloqueada,
              ]}
              disabled={!listaHabilitada}
              onPress={() =>
                abrirPantallaActiva({
                  tipo: "cliente",
                  carteraId,
                  clienteId: item.clienteId,
                  nombre: item.nombre,
                  ...(coords ?? {}),
                  prestamoAutoSeleccionado: true,
                })
              }
            >
              <View
                testID={`acento-${item.clienteId}`}
                style={[
                  styles.acento,
                  { backgroundColor: colorDeEstado(item.color, kit.tema) },
                ]}
              />
              <View style={styles.tarjetaInfo}>
                <Text style={styles.clienteNombre}>{item.nombre}</Text>
                {item.diasMora > 0 ? (
                  <Badge
                    testID={`mora-${item.clienteId}`}
                    tone="danger"
                    icon="warning"
                    label={item.diasMora === 1 ? texto("{diasMora} day past due", { diasMora: item.diasMora }) : texto("{diasMora} days past due", { diasMora: item.diasMora })}
                  />
                ) : null}
                {item.compromisoValor != null ? (
                  <Badge
                    testID={`compromiso-${item.clienteId}`}
                    tone="warning"
                    icon="event"
                    label={texto("Promise to pay today: ${compromisoValor}", { compromisoValor: item.compromisoValor })}
                  />
                ) : null}
                {posicion ? (
                  <Badge testID={`parada-${item.clienteId}`} tone="info" icon="route" label={etiquetaDePosicion(posicion)} />
                ) : item.enTrayecto ? (
                  <Badge tone="info" icon="route" label={texto("On route")} />
                ) : null}
                {coords ? (
                  <Button
                    testID={`llegar-${item.clienteId}`}
                    variant="link"
                    size="sm"
                    iconLeft="directions"
                    style={styles.llegar}
                    onPress={() => abrirNavegacion(coords.latitud, coords.longitud, "maps")}
                  >
                    {texto("Directions")}
                  </Button>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />

      <ModalConFooter
        visible={avisoUbicacionAbierto}
        titulo={AVISO_UBICACION.titulo}
        onCerrar={() => setAvisoUbicacionAbierto(false)}
        onCancelar={() => setAvisoUbicacionAbierto(false)}
        onConfirmar={() => void aceptarAvisoEIniciar()}
        labelCancelar={AVISO_UBICACION.rechazar}
        labelConfirmar={AVISO_UBICACION.aceptar}
        cancelarTestID="aviso-ubicacion-ahora-no"
        confirmarTestID="aviso-ubicacion-aceptar"
        testID="aviso-ubicacion"
      >
        <View style={styles.avisoUbicacion}>
          {AVISO_UBICACION.parrafos.map((parrafo) => (
            <Text key={parrafo} style={styles.avisoUbicacionTexto}>
              {parrafo}
            </Text>
          ))}
        </View>
      </ModalConFooter>

      <ModalConFooter
        visible={gastoAbierto}
        titulo={texto("New expense")}
        onCerrar={() => setGastoAbierto(false)}
        onCancelar={() => setGastoAbierto(false)}
        onConfirmar={registrarGasto}
        confirmando={gastoEnviando}
        confirmarTestID="gasto-guardar"
        testID="gasto-form"
      >
        <CampoModal
          testID="gasto-descripcion"
          label={texto("Description")}
          placeholder={texto("Description")}
          value={gastoDescripcion}
          onChangeText={setGastoDescripcion}
        />
        <CampoModal
          testID="gasto-valor"
          label={texto("Value")}
          placeholder={texto("Value")}
          keyboardType="decimal-pad"
          value={gastoValor}
          onChangeText={setGastoValor}
        />
        <EvidenciaPicker
          evidencias={evidencias}
          cargando={evidenciasCargando}
          error={evidenciasError}
          onAgregarLibreria={agregarDesdeLibreria}
          onAgregarCamara={agregarDesdeCamara}
          onQuitar={quitar}
          max={MAX_EVIDENCIAS}
        />
        {gastoMensaje ? (
          <Text
            testID="gasto-mensaje"
            style={[
              styles.gastoMensaje,
              gastoMensaje.esError ? styles.gastoMensajeError : null,
            ]}
          >
            {gastoMensaje.texto}
          </Text>
        ) : null}
      </ModalConFooter>

      {/* Modal a pantalla completa: liquidación del día */}
      <Modal
        visible={liquidacionAbierta}
        animationType="slide"
        onRequestClose={cerrarLiquidacion}
      >
        <SafeAreaView style={styles.liquidacionContenedor} edges={["top", "left", "right", "bottom"]}>
          <View style={styles.liquidacionHeader}>
            <Text accessibilityRole="header" style={styles.liquidacionTitulo}>{texto("Today's settlement")}</Text>
            <Pressable
              testID="cerrar-liquidacion"
              accessibilityRole="button"
              accessibilityLabel={texto("Close settlement")}
              android_ripple={{ color: kit.ripple.relleno, borderless: true, radius: shDensity.controlLg / 2 }}
              style={styles.liquidacionCerrar}
              onPress={cerrarLiquidacion}
            >
              <Icono name="close" size={24} color={kit.banda.texto} />
            </Pressable>
          </View>

          {liquidacionCargando ? (
            <ActivityIndicator style={styles.liquidacionCarga} color={c.link} />
          ) : (
            <ScrollView contentContainerStyle={styles.liquidacionScroll}>
              {!puedeLiquidarHoy ? (
                <View style={styles.avisoFila}>
                  <Icono name="info-outline" size={18} color={c.statusWarningFg} />
                  <Text style={styles.liquidacionAviso}>
                    {texto("Record a visit for each of today's customers to enable the settlement.")}
                  </Text>
                </View>
              ) : null}

              {liquidacion ? (
                <>
                  <View style={styles.liquidacionResumen}>
                    <Text style={styles.liquidacionLinea}>
                      {texto("Date: {fecha} · Period: {periodo}", { fecha: liquidacion.fecha, periodo: liquidacion.periodo })}
                    </Text>
                    {carteraActiva.config.mostrarCaja ?? true ? (
                      <>
                        <Text style={styles.liquidacionLinea}>
                          {texto("Previous cash: {cajaAnterior}", { cajaAnterior: liquidacion.cajaAnterior })}
                        </Text>
                        <Text style={styles.liquidacionLinea}>
                          {texto("Current cash: {cajaActual}", { cajaActual: liquidacion.cajaActual })}
                        </Text>
                      </>
                    ) : null}
                    {carteraActiva.config.mostrarCobroEstimado ?? true ? (
                      <Text style={styles.liquidacionLinea}>
                        {texto("Expected to collect: {estimadoACobrar}", { estimadoACobrar: liquidacion.estimadoACobrar })}
                      </Text>
                    ) : null}
                    {carteraActiva.config.mostrarCobradoLiquidada ?? true ? (
                      <Text style={styles.liquidacionLinea}>
                        {texto("Total collected today: {totalCobradoDia}", { totalCobradoDia: liquidacion.totalCobradoDia })}
                      </Text>
                    ) : null}
                    <Text style={styles.liquidacionLinea}>
                      {texto("Total injected: {totalInyeccion}", { totalInyeccion: liquidacion.totalInyeccion })}
                    </Text>
                    <Text style={styles.liquidacionLinea}>
                      {texto("Total lent: {totalPrestado}", { totalPrestado: liquidacion.totalPrestado })}
                    </Text>
                    <Text style={styles.liquidacionLinea}>
                      {texto("Total expenses: {totalGastos}", { totalGastos: liquidacion.totalGastos })}
                    </Text>
                    {carteraActiva.config.mostrarPrestamos ?? true ? (
                      <Text style={styles.liquidacionLinea}>
                        {texto("Portfolio total: {sumaCartera}", { sumaCartera: liquidacion.sumaCartera })}
                      </Text>
                    ) : null}
                    <Text style={styles.liquidacionLinea}>
                      {texto("Commission: {comisionPorcentaje}% = {comisionValor}", { comisionPorcentaje: liquidacion.comisionPorcentaje, comisionValor: liquidacion.comisionValor })}
                    </Text>
                    <Text testID="liquidacion-conteos" style={styles.liquidacionLinea}>
                      {texto("Paid: {pagaron} · Remaining: {faltan} of {totalDia}", { pagaron: liquidacion.pagaron, faltan: liquidacion.faltan, totalDia: liquidacion.totalDia })}
                    </Text>
                    <Text style={styles.liquidacionLinea}>
                      {texto("Customers without accounts: {sinCuentas}", { sinCuentas: liquidacion.sinCuentas })}
                    </Text>
                    {liquidacion.horaPrimera ? (
                      <Text style={styles.liquidacionLinea}>
                        {texto("First installment: {horaPrimera} · Last: {horaUltima}", { horaPrimera: liquidacion.horaPrimera, horaUltima: liquidacion.horaUltima ?? "—" })}
                      </Text>
                    ) : null}
                    {liquidacion.comentario ? (
                      <Text style={styles.liquidacionLinea}>
                        {texto("Comment: {comentario}", { comentario: liquidacion.comentario })}
                      </Text>
                    ) : null}
                  </View>

                  <Text style={styles.liquidacionSubtitulo}>{texto("Today's payments")}</Text>
                  {liquidacion.pagos.length === 0 ? (
                    <Text style={styles.liquidacionVacio}>{texto("No payments recorded.")}</Text>
                  ) : (
                    liquidacion.pagos.map((p) => (
                      <View key={p.id} style={styles.liquidacionItem}>
                        <Text style={styles.liquidacionItemTexto}>
                          {p.clienteNombre} · {p.valor} ({p.metodoPago})
                        </Text>
                      </View>
                    ))
                  )}

                  <Text style={styles.liquidacionSubtitulo}>{texto("Today's partial payments")}</Text>
                  {liquidacion.abonos.length === 0 ? (
                    <Text style={styles.liquidacionVacio}>{texto("No payments recorded.||abonos")}</Text>
                  ) : (
                    liquidacion.abonos.map((a) => (
                      <View key={a.id} style={styles.liquidacionItem}>
                        <Text style={styles.liquidacionItemTexto}>
                          {a.clienteNombre} · {a.valor} ({a.metodoPago})
                        </Text>
                      </View>
                    ))
                  )}

                  <Button
                    testID="descargar-pdf"
                    variant="secondary"
                    size="lg"
                    iconLeft="picture-as-pdf"
                    fullWidth
                    loading={descargandoPdf}
                    disabled={!offline.isOnline}
                    onPress={() => void descargarPdf()}
                  >
                    {texto("Download PDF")}
                  </Button>
                  {!offline.isOnline ? (
                    <Text testID="pdf-requiere-conexion" style={styles.liquidacionAviso}>
                      {texto("A connection is required to download the PDF.||requiere-conexion-para")}
                    </Text>
                  ) : null}
                </>
              ) : (
                <Text style={styles.liquidacionVacio}>
                  {texto("No settlement for today yet.")}
                </Text>
              )}

              {liquidacionMensaje ? (
                <Text
                  testID="liquidacion-mensaje"
                  style={[
                    liquidacionMensajeOk
                      ? styles.liquidacionMensajeOk
                      : styles.liquidacionMensaje,
                  ]}
                >
                  {liquidacionMensaje}
                </Text>
              ) : null}
              {pdfMensaje ? (
                <Text style={styles.liquidacionMensaje}>{pdfMensaje}</Text>
              ) : null}

              {!liquidacion ? (
                <Button
                  testID="generar-liquidacion"
                  variant="primary"
                  size="lg"
                  iconLeft="receipt-long"
                  fullWidth
                  loading={generandoLiquidacion}
                  disabled={!puedeLiquidarHoy}
                  onPress={() => void generarLiquidacion()}
                >
                  {texto("Generate settlement")}
                </Button>
              ) : null}
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function crearEstilos({ c, banda }: KitTema) {
  return StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: c.bg },
  lista: { padding: shSpace[4], gap: shSpace[3] },
  vacioCaja: { alignItems: "center", gap: shSpace[2], marginTop: shSpace[6] },
  vacio: { ...shType.body, color: c.textMuted, textAlign: "center" },
  acciones: { marginBottom: shSpace[2], gap: 10 },
  avisoFila: { flexDirection: "row", alignItems: "center", gap: shSpace[2] },
  avisoOffline: { ...shType.label, flex: 1, color: c.statusWarningFg },
  liquidacionContenedor: { flex: 1, backgroundColor: c.bg },
  liquidacionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: shSpace[4],
    paddingRight: shSpace[2],
    paddingVertical: shSpace[1],
    backgroundColor: banda.fondo,
  },
  liquidacionTitulo: { ...shType.block, color: banda.texto },
  liquidacionCerrar: {
    width: shDensity.controlLg,
    height: shDensity.controlLg,
    borderRadius: shRadius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: banda.relleno,
  },
  liquidacionCarga: { marginTop: 40 },
  liquidacionScroll: { padding: shSpace[4], gap: 10 },
  liquidacionAviso: { ...shType.label, flex: 1, color: c.statusWarningFg },
  liquidacionResumen: {
    backgroundColor: c.surface,
    borderRadius: shRadius.md,
    padding: shSpace[3],
    gap: shSpace[1],
    borderWidth: 1,
    borderColor: c.border,
  },
  liquidacionLinea: { ...shType.dense, color: c.text, fontVariant: ["tabular-nums"] },
  liquidacionSubtitulo: { ...shType.label, fontFamily: shType.block.fontFamily, color: c.textMuted, marginTop: shSpace[1] },
  liquidacionVacio: { ...shType.dense, color: c.textMuted },
  liquidacionItem: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: shRadius.sm,
    paddingHorizontal: 10,
    paddingVertical: shSpace[2],
    backgroundColor: c.surface,
  },
  liquidacionItemTexto: { ...shType.dense, color: c.text, fontVariant: ["tabular-nums"] },
  liquidacionMensaje: { ...shType.dense, color: c.statusDangerFg },
  liquidacionMensajeOk: { ...shType.dense, color: c.statusSuccessFg },
  trayectoriaActiva: {
    flexDirection: "row",
    alignItems: "center",
    gap: shSpace[2],
    backgroundColor: c.statusDangerBg,
    borderWidth: 1,
    borderColor: c.statusDangerBorder,
    borderRadius: shRadius.sm,
    padding: 10,
  },
  puntoRojo: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: c.statusDangerFg,
  },
  trayectoriaTexto: { ...shType.label, color: c.text, flex: 1 },
  mensajeTrayectoria: { ...shType.dense, color: c.textMuted },
  gating: {
    backgroundColor: c.statusWarningBg,
    borderWidth: 1,
    borderColor: c.statusWarningBorder,
    borderRadius: shRadius.sm,
    paddingHorizontal: shSpace[3],
    paddingVertical: 10,
    gap: shSpace[2],
  },
  gatingTexto: { ...shType.label, flex: 1, color: c.text },
  tarjetaBloqueada: { opacity: 0.5 },
  tarjeta: {
    flexDirection: "row",
    alignItems: "stretch",
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.borderSoft,
    borderRadius: shRadius.md,
    borderCurve: "continuous",
    overflow: "hidden",
    boxShadow: c.elev1,
  },
  acento: { width: 4 },
  tarjetaInfo: { flex: 1, padding: 14, gap: 6 },
  clienteNombre: { ...shType.block, color: c.text },
  llegar: { marginLeft: -shSpace[2] },
  gastoMensaje: { ...shType.dense, color: c.statusSuccessFg },
  avisoUbicacion: { gap: shSpace[3], paddingVertical: shSpace[2] },
  avisoUbicacionTexto: { ...shType.body, color: c.text },
  gastoMensajeError: { color: c.statusDangerFg },
});
}

import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { AdminApiError } from "@core/api/admin";
import { useAdminSessionOpcional } from "@core/session/admin-session-context";
import { useAdminApi } from "@core/session/use-admin-api";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import { cambiosFrenteARecomendado } from "@shared/ruta-de-lanzamiento";
import { useAvisoVisible } from "@shared/ruta/aviso-visible";
import type { PropsDeEstacionDelAgente } from "@shared/ruta/estacion-del-agente";
import { BarraRecomendado, Button, Elegible, Field, Icono, RadioGroup, TextField, useKit } from "@shared/ui";
import { CampoQr } from "./CampoQr";
import { elegirQr } from "./elegir-qr";
import { SelectorDeEntidad } from "./SelectorDeEntidad";
import {
  cargarCatalogoDeEntidades,
  cargarQr,
  quitarQr,
  subirQr,
  type ArchivoQr,
  cargarBorrador,
  cargarSeleccionDePagos,
  cargarTiposDePago,
  crearTipoDePago,
  editarTipoDePago,
  guardarSeleccionDePagos,
  cargarMinimoDeFrases,
  cargarSuperpoderes,
  guardarBorrador,
  type TipoDePago,
  type Superpoder,
} from "../api";
import {
  agruparPorDominio,
  conFrase,
  contenidoConHabilidades,
  cambioDeCuenta,
  cuentaDeLaRuta,
  entidadesSugeridas,
  mensajeDeErrorDeQr,
  puedeGestionarQr,
  transferenciaDeLaRuta,
  pagosEnLinea,
  seleccionConLinea,
  errorDeHabilidades,
  errorDeLaCuenta,
  estadoDesdeBorrador,
  frasesDistintas,
  habilidadesRecomendadas,
  resumenDeHabilidades,
  textoDeRecomendadoDelGrupo,
  type CuentaDeLaRuta,
  type EstadoDeHabilidades,
} from "./habilidades";

const NOMBRE_DEL_TIPO: Record<string, string> = {
  ventas: "Ventas",
  agenda: "Agenda",
  cobranza: "Cobranza",
  suscripciones: "Suscripciones",
};

type Cargado = {
  catalogo: Superpoder[];
  contenido: Record<string, unknown>;
  lock: number;
  minFrases: number;
  /** Tipos de pago del negocio; `null` = no es Ventas o no se pudieron leer (no se muestra «Al cobrar»). */
  tipos: TipoDePago[] | null;
  /** Lo que ofrece el agente hoy (ids). */
  seleccion: string[];
  /** El agente tiene selección propia (si no, usa el valor por defecto del negocio). */
  personalizada: boolean;
  /** El pago en línea que ofrece el agente hoy. */
  lineaElegida: string | null;
};

/**
 * Estación 2, «Habilidades» (HU-APP-23, tableros `rb2`/`rn2`): los superpoderes del enfoque del agente,
 * agrupados y encendidos con lo recomendado (todos), «Al cobrar» con la cuenta de transferencia y la de Pagos en
 * línea (solo Ventas), y las frases mínimas en «Opciones avanzadas». Guarda con «Guardar y seguir»: el borrador
 * (`procedures`), las formas de pago y la habilidad de Pagos en línea, solo si cambiaron.
 */
export function EstacionHabilidades({ agenteId, tipo, nombre, registrarGuardar, onResumen, mostrarAviso }: PropsDeEstacionDelAgente) {
  const api = useAdminApi();
  const sesion = useAdminSessionOpcional()?.sesion ?? null;
  const puedeQr = puedeGestionarQr(sesion);
  const { c, tonos } = useKit();
  const [datos, setDatos] = useState<Cargado | null>(null);
  const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);
  const [estado, setEstado] = useState<EstadoDeHabilidades>({ activos: [], frases: {} });
  const [cuenta, setCuenta] = useState<CuentaDeLaRuta>({ entidad: "", numero: "" });
  const [cuentaWompi, setCuentaWompi] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Sugerencias de entidad: el catálogo del servidor; si no carga, el respaldo (y el texto libre siempre vale).
  const [sugerencias, setSugerencias] = useState<string[]>(() => entidadesSugeridas(null));
  // QR de la transferencia: vista previa (URL firmada o imagen local), el archivo elegido antes de que exista el tipo, y su estado.
  const [qr, setQr] = useState<{ uri: string | null; pendiente: ArchivoQr | null; ocupado: boolean; error: string | null }>({ uri: null, pendiente: null, ocupado: false, error: null });
  const [avanzadas, setAvanzadas] = useState(false);
  const [escritas, setEscritas] = useState<Record<string, string>>({});
  // El error queda al final del contenido, lejos del pie que lo provocó: se trae a la vista y se anuncia.
  const alMedirError = useAvisoVisible(error, mostrarAviso);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [catalogo, borrador, minFrases, tipos, seleccionDelAgente] = await Promise.all([
          cargarSuperpoderes(api, agenteId),
          cargarBorrador(api, agenteId),
          cargarMinimoDeFrases(api).catch(() => 3),
          tipo === "ventas" ? cargarTiposDePago(api).catch(() => null) : Promise.resolve(null),
          tipo === "ventas" ? cargarSeleccionDePagos(api, agenteId).catch(() => null) : Promise.resolve(null),
        ]);
        if (!vivo) return;
        const items = tipos?.items ?? null;
        const seleccion = (seleccionDelAgente?.items ?? []).map((t) => t.id);
        const elegida = seleccionDelAgente?.items.find((t) => t.kind === "pago_en_linea")?.id ?? null;
        // Sin lectura de la selección no hay con qué guardar: «Al cobrar» no se ofrece.
        setDatos({ catalogo, contenido: borrador.content, lock: borrador.lock_version, minFrases, tipos: seleccionDelAgente ? items : null, seleccion, personalizada: seleccionDelAgente?.personalizada ?? false, lineaElegida: elegida });
        setEstado(estadoDesdeBorrador(borrador.content));
        setCuenta(cuentaDeLaRuta(items));
        setCuentaWompi(elegida);
      } catch {
        if (vivo) setErrorDeCarga("No pudimos cargar sus habilidades. Revisa tu conexión e inténtalo de nuevo.");
      }
    })();
    return () => {
      vivo = false;
    };
  }, [api, agenteId, tipo]);

  const catalogo = datos?.catalogo ?? [];

  const hayTipos = datos?.tipos != null;
  useEffect(() => {
    if (!hayTipos) return;
    let vivo = true;
    cargarCatalogoDeEntidades(api)
      .then((c) => vivo && setSugerencias(entidadesSugeridas(c)))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, hayTipos]);

  const idConQr = transferenciaDeLaRuta(datos?.tipos ?? null)?.tiene_qr ? transferenciaDeLaRuta(datos?.tipos ?? null)?.id : undefined;
  useEffect(() => {
    if (!idConQr) return;
    let vivo = true;
    cargarQr(api, idConQr)
      .then((r) => vivo && r && setQr((q) => (q.pendiente || q.uri ? q : { ...q, uri: r.url })))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, idConQr]);

  useEffect(() => {
    if (datos) onResumen("habilidades", resumenDeHabilidades(estado, datos.catalogo));
  }, [datos, estado, onResumen]);

  // «Guardar y seguir» lee siempre lo último que hay en pantalla.
  const actual = useRef({ datos, estado, cuenta, cuentaWompi, qr, sesion });
  useEffect(() => {
    actual.current = { datos, estado, cuenta, cuentaWompi, qr, sesion };
  });

  const guardar = useCallback(async (): Promise<boolean> => {
    const { datos: d, estado: e, cuenta: cu, cuentaWompi: wompi, qr: qrActual, sesion: ses } = actual.current;
    if (!d) {
      setError("Espera a que carguen sus habilidades.");
      return false;
    }
    const problema = errorDeHabilidades(e, d.catalogo, d.minFrases) ?? (d.tipos ? errorDeLaCuenta(cu) : null);
    if (problema) {
      setError(problema);
      return false;
    }
    setError(null);
    try {
      const nuevo = contenidoConHabilidades(d.contenido, e, d.catalogo);
      let lock = d.lock;
      let contenido = d.contenido;
      if (JSON.stringify(nuevo.procedures) !== JSON.stringify(d.contenido.procedures)) {
        const guardado = await guardarBorrador(api, agenteId, nuevo, d.lock);
        lock = guardado.lock_version;
        contenido = guardado.content;
      }
      let tipos = d.tipos;
      let seleccion = d.seleccion;
      const cambio = d.tipos ? cambioDeCuenta(d.tipos, cu) : null;
      if (d.tipos && cambio) {
        const escrito = cambio.accion === "crear" ? await crearTipoDePago(api, cambio.cuerpo) : await editarTipoDePago(api, cambio.id, cambio.config);
        tipos = cambio.accion === "crear" ? [...d.tipos, escrito] : d.tipos.map((t) => (t.id === escrito.id ? escrito : t));
        // Sin selección propia el servidor ya incluye lo encendido que no es en línea; con ella, el tipo nuevo hay que sumarlo.
        if (cambio.accion === "crear" && d.personalizada) {
          seleccion = [...seleccion, escrito.id];
          await guardarSeleccionDePagos(api, agenteId, seleccion);
        }
      }
      let lineaElegida = d.lineaElegida;
      if (d.tipos && wompi && wompi !== d.lineaElegida) {
        seleccion = seleccionConLinea(d.seleccion, d.tipos, wompi);
        await guardarSeleccionDePagos(api, agenteId, seleccion);
        lineaElegida = wompi;
      }
      setDatos({ ...d, contenido, lock, tipos, seleccion, lineaElegida });
      // El QR elegido antes de que existiera el tipo se sube ya con su id. Lo demás quedó guardado: si esto falla, se
      // avisa, el archivo sigue pendiente y «Guardar y seguir» lo reintenta sin crear nada dos veces.
      const destino = transferenciaDeLaRuta(tipos);
      if (qrActual.pendiente && !destino) {
        setError("Para subir el QR completa la entidad y el número de cuenta, o quita el QR para seguir sin él.");
        return false;
      }
      if (qrActual.pendiente && destino && ses) {
        try {
          const subido = await subirQr(ses, destino.id, qrActual.pendiente);
          setDatos((x) => (x ? { ...x, tipos: (x.tipos ?? []).map((t) => (t.id === subido.id ? subido : t)) } : x));
          setQr((q) => ({ ...q, pendiente: null, error: null }));
        } catch (errQr) {
          const msg = mensajeDeErrorDeQr(errQr instanceof AdminApiError ? errQr.code : undefined, "No pudimos subir el QR. Revisa tu conexión e inténtalo de nuevo.");
          setQr((q) => ({ ...q, error: msg }));
          setError(`La cuenta quedó guardada, pero el QR no se subió. ${msg} También puedes quitarlo para seguir sin él.`);
          return false;
        }
      }
      return true;
    } catch (err) {
      setError(
        err instanceof AdminApiError && err.code === "stale_lock_version"
          ? "Otra persona guardó este agente mientras lo editabas. Cierra y vuelve a abrirlo para ver sus cambios."
          : err instanceof AdminApiError
            ? err.message
            : "Se cortó la conexión. Lo que elegiste sigue aquí: vuelve a intentarlo.",
      );
      return false;
    }
  }, [api, agenteId]);

  useEffect(() => {
    registrarGuardar(guardar);
    return () => registrarGuardar(null);
  }, [guardar, registrarGuardar]);

  if (errorDeCarga) {
    return (
      <Text style={[shType.body, { color: tonos.danger.fg }]} accessibilityRole="alert">
        {errorDeCarga}
      </Text>
    );
  }
  if (!datos) return <ActivityIndicator testID="habilidades-cargando" />;

  const recomendadas = habilidadesRecomendadas(catalogo);
  // Un cambio por interruptor distinto de lo recomendado.
  const cambios = cambiosFrenteARecomendado(
    Object.fromEntries(catalogo.map((p) => [p.id, estado.activos.includes(p.id)])),
    Object.fromEntries(catalogo.map((p) => [p.id, recomendadas.includes(p.id)])),
  ).length;

  const transferencia = transferenciaDeLaRuta(datos.tipos);

  async function adjuntarQr() {
    setQr((q) => ({ ...q, error: null }));
    try {
      const elegido = await elegirQr();
      if (!elegido) return;
      if ("error" in elegido) {
        setQr((q) => ({ ...q, error: elegido.error }));
        return;
      }
      const { archivo } = elegido;
      if (!transferencia || !sesion) {
        // Aún no hay tipo de pago (se crea al guardar): el archivo queda pendiente y se sube después.
        setQr((q) => ({ ...q, uri: archivo.uri, pendiente: archivo }));
        return;
      }
      setQr((q) => ({ ...q, ocupado: true }));
      const subido = await subirQr(sesion, transferencia.id, archivo);
      setDatos((x) => (x ? { ...x, tipos: (x.tipos ?? []).map((t) => (t.id === subido.id ? subido : t)) } : x));
      setQr({ uri: archivo.uri, pendiente: null, ocupado: false, error: null });
    } catch (err) {
      setQr((q) => ({ ...q, ocupado: false, error: mensajeDeErrorDeQr(err instanceof AdminApiError ? err.code : undefined, err instanceof AdminApiError ? err.message : "No pudimos subir el QR. Revisa tu conexión e inténtalo de nuevo.") }));
    }
  }

  async function sacarQr() {
    if (qr.pendiente || !transferencia) {
      setQr({ uri: null, pendiente: null, ocupado: false, error: null });
      setError(null);
      return;
    }
    setQr((q) => ({ ...q, ocupado: true, error: null }));
    try {
      await quitarQr(api, transferencia.id);
      setDatos((x) => (x ? { ...x, tipos: (x.tipos ?? []).map((t) => (t.id === transferencia.id ? { ...t, tiene_qr: false } : t)) } : x));
      setQr({ uri: null, pendiente: null, ocupado: false, error: null });
    } catch (err) {
      setQr((q) => ({ ...q, ocupado: false, error: err instanceof AdminApiError ? err.message : "No pudimos quitar el QR. Inténtalo de nuevo." }));
    }
  }

  function alternar(id: string) {
    setError(null);
    setEstado((e) => ({ ...e, activos: e.activos.includes(id) ? e.activos.filter((x) => x !== id) : [...e.activos, id] }));
  }

  return (
    <View style={styles.estacion} testID="estacion-habilidades">
      <View style={styles.linea}>
        <Icono name="check" size={18} color={tonos.success.fg} />
        <Text style={[shType.dense, styles.flex, { color: c.text }]}>
          <Text style={shType.label}>Solver para {NOMBRE_DEL_TIPO[tipo ?? ""] ?? "tu negocio"}</Text> · activada por el
          tipo, en el paso 1
        </Text>
      </View>
      <BarraRecomendado
        testID="habilidades-recomendado"
        cambios={cambios}
        onUsar={() => setEstado((e) => ({ ...e, activos: recomendadas }))}
      />
      {catalogo.length === 0 ? (
        <Text style={[shType.body, { color: c.textMuted }]}>
          Tu negocio no tiene habilidades con superpoderes activas todavía.
        </Text>
      ) : null}
      {agruparPorDominio(catalogo).map((dominio) => (
        <View key={dominio.key} style={styles.grupo} accessibilityLabel={dominio.label}>
          <View style={styles.fila}>
            <Text accessibilityRole="header" style={[shType.block, { color: c.text }]}>
              {dominio.label}
            </Text>
            <View style={[styles.marca, { borderColor: c.link }]}>
              <Text style={[shType.caption, { color: c.link }]}>{textoDeRecomendadoDelGrupo(dominio.items.length)}</Text>
            </View>
          </View>
          <View style={styles.grilla}>
            {dominio.items.map((poder) => (
              <Elegible
                key={poder.id}
                testID={`habilidad-${poder.id}`}
                rol="checkbox"
                baldosa
                icono="bolt"
                titulo={poder.title}
                ayuda={poder.description || undefined}
                elegido={estado.activos.includes(poder.id)}
                onPress={() => alternar(poder.id)}
              />
            ))}
          </View>
        </View>
      ))}

      {datos.tipos ? (
        <View style={styles.grupo} testID="habilidades-al-cobrar">
          <Text accessibilityRole="header" style={[shType.block, { color: c.text }]}>
            Al cobrar
          </Text>
          <Text style={[shType.dense, { color: c.textMuted }]}>
            La cuenta a la que {nombre} pide las transferencias. Los demás tipos de pago se ajustan en Configuración › Pagos del panel web.
          </Text>
          <SelectorDeEntidad value={cuenta.entidad} onChange={(entidad) => setCuenta((x) => ({ ...x, entidad }))} opciones={sugerencias} />
          <Field label="Número de cuenta">
            <TextField
              testID="habilidades-numero"
              value={cuenta.numero}
              keyboardType="number-pad"
              maxLength={40}
              onChangeText={(numero) => setCuenta((x) => ({ ...x, numero }))}
            />
          </Field>
          <CampoQr uri={qr.uri} pendiente={Boolean(qr.pendiente)} ocupado={qr.ocupado} error={qr.error} puedeEditar={puedeQr} onElegir={adjuntarQr} onQuitar={sacarQr} />
          {pagosEnLinea(datos.tipos).length > 0 ? (
            <RadioGroup
              label="Pago en línea"
              testID="habilidades-wompi"
              value={cuentaWompi ?? undefined}
              onValueChange={setCuentaWompi}
              options={pagosEnLinea(datos.tipos).map((t) => ({ value: t.id, label: t.nombre, description: t.is_default ? "Predeterminado" : undefined }))}
            />
          ) : null}
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: avanzadas }}
        onPress={() => setAvanzadas((v) => !v)}
        style={styles.avanzadas}
        testID="habilidades-avanzadas"
      >
        <Icono name={avanzadas ? "expand-less" : "expand-more"} size={20} color={c.link} />
        <Text style={[shType.label, { color: c.link }]}>Opciones avanzadas</Text>
      </Pressable>
      {avanzadas
        ? catalogo
            .filter((p) => estado.activos.includes(p.id))
            .map((poder) => {
              const propias = estado.frases[poder.id] ?? [];
              const total = frasesDistintas(poder, propias);
              const escrita = escritas[poder.id] ?? "";
              return (
                <View key={poder.id} style={[styles.frases, { borderColor: c.border }]}>
                  <Text style={[shType.label, { color: c.text }]}>{poder.title}</Text>
                  <Text style={[shType.caption, { color: total >= datos.minFrases ? tonos.success.fg : tonos.warning.fg }]}>
                    {total} frases (mínimo {datos.minFrases})
                  </Text>
                  {propias.map((f) => (
                    <Text key={f} style={[shType.dense, { color: c.text }]}>
                      «{f}»
                    </Text>
                  ))}
                  <TextField
                    testID={`habilidad-frase-${poder.id}`}
                    accessibilityLabel={`Otra frase para ${poder.title}`}
                    placeholder="Cómo lo pide un cliente tuyo"
                    value={escrita}
                    onChangeText={(t) => setEscritas((x) => ({ ...x, [poder.id]: t }))}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!escrita.trim()}
                    onPress={() => {
                      setEstado((e) => ({ ...e, frases: { ...e.frases, [poder.id]: conFrase(propias, escrita) } }));
                      setEscritas((x) => ({ ...x, [poder.id]: "" }));
                    }}
                  >
                    Agregar frase
                  </Button>
                </View>
              );
            })
        : null}

      {error ? (
        <Text
          style={[shType.body, { color: tonos.danger.fg }]}
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          onLayout={alMedirError}
          testID="habilidades-error"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  estacion: { gap: shSpace[4] },
  grupo: { gap: shSpace[2] },
  fila: { flexDirection: "row", alignItems: "center", gap: shSpace[2], flexWrap: "wrap" },
  flex: { flexShrink: 1 },
  linea: { flexDirection: "row", alignItems: "center", gap: shSpace[2] },
  grilla: { flexDirection: "row", flexWrap: "wrap", gap: shSpace[3] },
  marca: { borderWidth: 1, borderRadius: shRadius.pill, paddingHorizontal: shSpace[2] },
  avanzadas: { flexDirection: "row", alignItems: "center", gap: shSpace[1], minHeight: 48 },
  frases: { gap: shSpace[2], padding: shSpace[3], borderWidth: 1, borderRadius: shRadius.md },
});

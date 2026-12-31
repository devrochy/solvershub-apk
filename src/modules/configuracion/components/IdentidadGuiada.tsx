import { useEffect, useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { useTheme } from "@core/theme/theme-context";
import { useAdminApi } from "@core/session/use-admin-api";
import { AdminApiError } from "@core/api/admin";
import { cargarBajas, guardarBajas, type BajasSettings } from "../api";
import {
  GRUPOS_IDENTIDAD,
  ayudaDeOpcion,
  dependencia,
  etiquetaDeValor,
  opcionesDelGrupo,
  valoresConActual,
  valoresDeEstado,
  type CatalogoConfig,
  type EstadoCampo,
  type EstadoIdentidad,
  type OpcionConfig,
} from "../catalogo";
import { usePendientes, type Pendiente } from "../frases";
import type { Franja } from "../horarioAtencion";
import { Campo, Chips, InputCampo, ListaDeFrases } from "./campos";
import { HorarioSemanal } from "./HorarioSemanal";
import { t } from "@/core/i18n";

const MUCHAS_OPCIONES = 6;
/** Tope de frases por lista de Identidad, igual al del panel. */
const MAX_FRASES = 100;
/** Tope de palabras de baja que acepta el backend. */
const MAX_PALABRAS_BAJA = 50;
const ID_BAJAS = "ajustes-palabras_de_baja";

/** Una opción del catálogo con el control que corresponde a su tipo (SPEC-37, HU-CFG-06). */
function CampoGuiado({
  opcion,
  estado,
  valores,
  onCambio,
  error,
  ayudaExtra,
  etiquetaDe,
  onPendiente,
}: {
  opcion: OpcionConfig;
  estado: EstadoCampo;
  valores: Record<string, unknown>;
  onCambio: (clave: string, valor: EstadoCampo) => void;
  error?: string;
  ayudaExtra?: string;
  etiquetaDe: (clave: string) => string | undefined;
  /** Texto escrito y no agregado de una lista de textos, para sumarlo al guardar. */
  onPendiente?: (pendiente: Pendiente | null) => void;
}) {
  const { colores } = useTheme();
  const id = `ajustes-${opcion.clave}`;
  const dep = dependencia(opcion, valores);
  const bloqueado = opcion.solo_lectura || !dep.activa;
  const ayuda = dep.activa ? (ayudaExtra ?? ayudaDeOpcion(opcion)) : dep.motivo;
  const enlace = !dep.activa && dep.de ? ` ${t("Complete “{etiquetaDe}” first.", { etiquetaDe: etiquetaDe(dep.de) ?? dep.de })}` : "";

  if (opcion.tipo === "booleano") {
    return (
      <View style={{ marginBottom: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ color: colores.texto, fontSize: 13, fontWeight: "600", flex: 1 }}>{opcion.etiqueta}</Text>
          <Switch
            testID={id}
            value={estado === true}
            disabled={bloqueado}
            onValueChange={(v) => onCambio(opcion.clave, v)}
          />
        </View>
        <Text style={{ color: colores.textoSuave, fontSize: 11, marginTop: 2 }}>{error ?? ayuda}</Text>
      </View>
    );
  }

  if (opcion.tipo === "elegir_varias") {
    const apagadas = Array.isArray(estado) ? (estado as string[]) : [];
    const posibles = opcion.valores ?? [];
    if (posibles.length === 0) return null;
    return (
      <Campo id={id} label={opcion.etiqueta} ayuda={ayuda} error={error}>
        {posibles.map((p) => (
          <View
            key={p.valor}
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4 }}
          >
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={{ color: colores.texto, fontSize: 13 }}>{p.etiqueta}</Text>
              {/* Qué evita esta validación (la declara el pack o el core, SPEC-37). */}
              {p.nota ? <Text style={{ color: colores.textoSuave, fontSize: 11 }}>{p.nota}</Text> : null}
            </View>
            <Switch
              testID={`${id}-${p.valor}`}
              value={!apagadas.includes(p.valor)}
              disabled={bloqueado}
              onValueChange={(activa) =>
                onCambio(opcion.clave, activa ? apagadas.filter((g) => g !== p.valor) : [...apagadas, p.valor])
              }
            />
          </View>
        ))}
      </Campo>
    );
  }

  if (opcion.tipo === "franjas") {
    return (
      <Campo id={id} label={opcion.etiqueta} ayuda={ayuda} error={error}>
        <HorarioSemanal
          id={id}
          franjas={Array.isArray(estado) ? (estado as Franja[]) : []}
          modoInformativo={valores.business_hours_mode === "informativo"}
          disabled={bloqueado}
          onChange={(franjas) => onCambio(opcion.clave, franjas)}
        />
      </Campo>
    );
  }

  let control: React.ReactNode;
  if (opcion.tipo === "elegir_una") {
    const actual = typeof estado === "string" ? estado : "";
    const opciones = valoresConActual(opcion, actual).map((v) => ({ value: v.valor, label: etiquetaDeValor(v) }));
    const chips = <Chips id={id} opciones={opciones} valor={actual} onChange={(v) => !bloqueado && onCambio(opcion.clave, v)} />;
    control =
      opciones.length > MUCHAS_OPCIONES ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {chips}
        </ScrollView>
      ) : (
        chips
      );
  } else if (opcion.tipo === "lista_de_textos") {
    control = (
      <ListaDeFrases
        id={id}
        frases={Array.isArray(estado) ? (estado as string[]) : []}
        onChange={(frases) => onCambio(opcion.clave, frases)}
        minLargo={opcion.clave === "persona_forbidden" ? 3 : 2}
        max={MAX_FRASES}
        onPendiente={onPendiente}
        deshabilitado={bloqueado}
      />
    );
  } else {
    control = (
      <InputCampo
        id={id}
        valor={typeof estado === "string" ? estado : ""}
        onChange={(v) => onCambio(opcion.clave, v)}
        multiline={opcion.tipo === "texto_largo"}
        numeric={opcion.tipo === "entero" || opcion.tipo === "decimal"}
        decimal={opcion.tipo === "decimal"}
        deshabilitado={bloqueado}
      />
    );
  }

  return (
    <Campo id={id} label={opcion.etiqueta} ayuda={`${ayuda}${enlace}`.trim()} error={error}>
      {control}
    </Campo>
  );
}

/**
 * Identidad del agente pintada desde el catálogo del backend: etiquetas con segundos, ayuda,
 * rango, dependencias y errores por campo, iguales a los del panel. Sin listas de valores aquí.
 */
export function IdentidadGuiada({
  catalogo,
  estado,
  onCambio,
  errores,
  ayudaFueraDeHorario,
  registrarPendiente,
}: {
  catalogo: CatalogoConfig | null;
  estado: EstadoIdentidad;
  onCambio: (clave: string, valor: EstadoCampo) => void;
  errores: Record<string, string>;
  /** Ayuda que depende del estado (mensaje por defecto fuera de horario). */
  ayudaFueraDeHorario: (valores: Record<string, unknown>) => string;
  /** Enlaza cada lista de frases (por su clave) con el texto pendiente del formulario (`usePendientes`). */
  registrarPendiente?: (clave: string) => (pendiente: Pendiente | null) => void;
}) {
  const { colores } = useTheme();
  if (!catalogo) {
    return (
      <Text testID="ajustes-sin-catalogo" style={{ color: colores.peligro, marginTop: 12 }}>
        {t("We couldn't load the identity options. Check your connection and open Settings again.")}
      </Text>
    );
  }
  const valores = valoresDeEstado(catalogo, estado);
  const etiquetaDe = (clave: string) => catalogo.opciones.find((o) => o.clave === clave)?.etiqueta;
  return (
    <View testID="ajustes-identidad">
      {GRUPOS_IDENTIDAD.map((grupo) => {
        const opciones = opcionesDelGrupo(catalogo, grupo.id, estado);
        if (opciones.length === 0) return null;
        return (
          <View key={grupo.id} style={{ marginBottom: 8 }}>
            <Text style={{ color: colores.texto, fontSize: 14, fontWeight: "700", marginBottom: 8 }}>{grupo.titulo}</Text>
            {opciones.map((opcion) => (
              <CampoGuiado
                key={opcion.clave}
                opcion={opcion}
                estado={estado[opcion.clave]}
                valores={valores}
                onCambio={onCambio}
                error={errores[opcion.clave]}
                ayudaExtra={opcion.clave === "out_of_hours_message" ? ayudaFueraDeHorario(valores) : undefined}
                etiquetaDe={etiquetaDe}
                onPendiente={registrarPendiente?.(opcion.clave)}
              />
            ))}
          </View>
        );
      })}
      <BajasSeccion catalogo={catalogo} />
    </View>
  );
}

/** Palabras con las que un cliente pide dejar de recibir mensajes: se guardan aparte (HU-CFG-05). */
function BajasSeccion({ catalogo }: { catalogo: CatalogoConfig }) {
  const { colores } = useTheme();
  const api = useAdminApi();
  const opcion = catalogo.opciones.find((o) => o.clave === "palabras_de_baja");
  const [bajas, setBajas] = useState<BajasSettings | null>(null);
  const [palabras, setPalabras] = useState<string[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const pendientes = usePendientes();

  useEffect(() => {
    if (!opcion) return;
    cargarBajas(api)
      .then((b) => {
        setBajas(b);
        setPalabras(b.palabras);
      })
      .catch(() => setBajas(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- carga inicial
  }, [Boolean(opcion)]);

  if (!opcion || !bajas) return null;

  const guardar = async () => {
    setError(undefined);
    setMensaje(null);
    // La palabra escrita y no agregada se suma antes de guardar; si no cabe, se avisa y no se guarda.
    const pendiente = pendientes.completar((id) => (id === ID_BAJAS ? palabras : undefined));
    if (pendiente.errores[ID_BAJAS]) {
      setError(pendiente.errores[ID_BAJAS]);
      return;
    }
    const completas = pendiente.listas[ID_BAJAS] ?? palabras;
    setPalabras(completas);
    pendiente.limpiar();
    setGuardando(true);
    try {
      await guardarBajas(api, completas);
      setMensaje(t("Opt-out words saved."));
    } catch (e) {
      setError(
        e instanceof AdminApiError ? (e.fields?.palabras ?? e.message) : t("Couldn't save the opt-out words."),
      );
    } finally {
      setGuardando(false);
    }
  };

  const porDefecto = bajas.por_defecto.length > 0 ? ` ${t("Default: {por_defecto}.", { por_defecto: bajas.por_defecto.join(", ") })}` : "";
  return (
    <View testID="ajustes-bajas" style={{ marginTop: 8 }}>
      <Text style={{ color: colores.texto, fontSize: 14, fontWeight: "700", marginBottom: 8 }}>{t("Opt out")}</Text>
      <Campo id={ID_BAJAS} label={opcion.etiqueta} ayuda={`${ayudaDeOpcion(opcion)}${porDefecto}`} error={error}>
        <ListaDeFrases
          id={ID_BAJAS}
          frases={palabras}
          onChange={setPalabras}
          placeholder={t("For example: baja")}
          minLargo={2}
          max={MAX_PALABRAS_BAJA}
          onPendiente={pendientes.registrar(ID_BAJAS)}
        />
      </Campo>
      {mensaje ? <Text style={{ color: colores.acento, fontSize: 12, marginBottom: 6 }}>{mensaje}</Text> : null}
      <Pressable
        testID="ajustes-bajas-guardar"
        disabled={guardando}
        onPress={() => void guardar()}
        style={{ alignSelf: "flex-start", paddingHorizontal: 18, paddingVertical: 9, borderRadius: 8, backgroundColor: colores.primario }}
      >
        <Text style={{ color: colores.sobrePrimario, fontWeight: "700", fontSize: 12 }}>
          {guardando ? t("Saving…") : t("Save opt-out words")}
        </Text>
      </Pressable>
    </View>
  );
}

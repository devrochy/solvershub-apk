import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  Switch,
  View,
} from "react-native";
import {
  abrirPestanaAjena,
  usePestanasDeEntrada,
  type EntradaPestanas,
  type SolicitudPestana,
} from "@shared/pestana-inicial";
import { detalleDeConexion } from "@shared/domain/conexiones";
import { useTheme } from "@core/theme/theme-context";
import { useAdminApi } from "@core/session/use-admin-api";
import { useAdminSession } from "@core/session/admin-session-context";
import { CLAVE_PUSH_HABILITADO, guardarAjuste, leerAjuste } from "@data/ajustes";
import { AccesoSheet } from "../components/AccesoSheet";
import { AjustesTab } from "../components/AjustesTab";
import { CoordinadorReceptor, type HabilidadDelCoordinador } from "../components/CoordinadorReceptor";
import { GoogleCalendarCard } from "../components/GoogleCalendarCard";
import { MetaChecklist } from "../components/MetaChecklist";
import {
  borrarPlantilla,
  cargarAtencion,
  cargarConexiones,
  cargarHabilidades,
  cargarPlantillas,
  habilidadDelCoordinador,
  reintentarHabilidad,
  sincronizarPlantillas,
  type PlantillaMeta,
  type ConnectionItem,
  type PluginSummary,
} from "../api";
import { puedeAdministrarAcceso, tieneAcceso, tipoDeAcceso } from "../acceso";
import { EquipoTab } from "../equipo/EquipoTab";
import { emitirNavegacion } from "@shared/navegacion-evento";
import { t, tr } from "@/core/i18n";

type Pestana =
  | "colaboradores"
  | "habilidades"
  | "conexiones"
  | "ajustes"
  | "notificaciones";
const PESTANAS: readonly Pestana[] = ["colaboradores", "habilidades", "conexiones", "ajustes", "notificaciones"];

export function ConfiguracionScreen({
  pestanaInicial,
  entrada,
}: { pestanaInicial?: SolicitudPestana; entrada?: EntradaPestanas } = {}) {
  const { colores } = useTheme();
  const api = useAdminApi();
  const { sesion } = useAdminSession();
  const esMaster = sesion?.role === "master";
  const puedeEditarConexiones = esMaster || sesion?.permissions?.connections === "write";
  // Solo las pestañas de la entrada del cajón (Equipo, Conexiones, Configuración);
  // las de otra pantalla (Mensajes fallidos) se abren por el bus.
  const { pestana, setPestana, propias, ajenas } = usePestanasDeEntrada<Pestana>(
    "configuracion",
    "colaboradores",
    PESTANAS,
    pestanaInicial,
    entrada,
  );
  const [habilidades, setHabilidades] = useState<PluginSummary[]>([]);
  const [conexiones, setConexiones] = useState<ConnectionItem[]>([]);
  const [coordinadorDe, setCoordinadorDe] = useState<Map<string, string>>(new Map());
  const [habilidadesFijas, setHabilidadesFijas] = useState<Record<string, HabilidadDelCoordinador | null>>({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [conexionPlantillas, setConexionPlantillas] = useState<ConnectionItem | null>(null);
  const [conexionAcceso, setConexionAcceso] = useState<ConnectionItem | null>(null);
  const [plantillas, setPlantillas] = useState<PlantillaMeta[]>([]);
  const [plantillasCargando, setPlantillasCargando] = useState(false);
  const [pushOn, setPushOn] = useState(true);
  const [subConexiones, setSubConexiones] = useState<"canales" | "meta">("canales");
  const google = conexiones.filter((conexion) => conexion.type_id === "google_calendar");
  const canales = conexiones.filter((conexion) => conexion.type_id !== "google_calendar");

  const cargar = useCallback(async () => {
    try {
      const [h, cx, atencion] = await Promise.all([
        cargarHabilidades(api),
        cargarConexiones(api),
        cargarAtencion(api),
      ]);
      setError(null);
      setHabilidades(h);
      // Por si el servidor llega a incluir el chat web en la lista: no repetirlo.
      const listadas = new Set(cx.items.map((c) => c.id));
      setConexiones([...cx.items, ...atencion.chatWeb.filter((c) => !listadas.has(c.id))]);
      setCoordinadorDe(atencion.coordinadorDe);
    } catch {
      setError(t("We couldn't load the settings. Check your connection."));
    }
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial: los setState ocurren después del await (no síncronos)
    void cargar().finally(() => setCargando(false));
  }, [cargar]);

  // Aparte de `cargar` para no demorar la lista; el Coordinador es uno por negocio.
  useEffect(() => {
    let vigente = true;
    for (const agenteId of new Set(coordinadorDe.values())) {
      void habilidadDelCoordinador(api, agenteId).then((habilidad) => {
        if (vigente) setHabilidadesFijas((previas) => ({ ...previas, [agenteId]: habilidad }));
      });
    }
    return () => {
      vigente = false;
    };
  }, [api, coordinadorDe]);

  useEffect(() => {
    if (pestana === "notificaciones") {
      leerAjuste(CLAVE_PUSH_HABILITADO)
        .then((v) => setPushOn(v !== "0"))
        .catch(() => undefined);
    }
     
  }, [pestana, api]);

  const alternarPush = (valor: boolean) => {
    setPushOn(valor);
    void guardarAjuste(CLAVE_PUSH_HABILITADO, valor ? "1" : "0").catch(() => undefined);
  };

  const abrirPlantillas = (c: ConnectionItem) => {
    setConexionPlantillas(c);
    setPlantillasCargando(true);
    cargarPlantillas(api, c.id)
      .then((r) => setPlantillas(r.templates))
      .catch(() => setError(t("We couldn't load the templates.")))
      .finally(() => setPlantillasCargando(false));
  };

  /** Limpia el error de salud de la habilidad (`retry`); no la activa ni la desactiva. */
  const reintentar = (h: PluginSummary) => {
    void reintentarHabilidad(api, h.id)
      .then(cargar)
      .catch(() => setError(t("Couldn't retry the skill.")));
  };

  return (
    <View style={[styles.contenedor, { backgroundColor: colores.fondo }]}>
      {propias.length + ajenas.length > 1 ? (
        <View style={[styles.pestanas, { borderColor: colores.borde }]}>
          {propias.map((p) => (
            <Pressable
              key={p}
              testID={`config-${p}`}
              onPress={() => setPestana(p)}
              style={[
                styles.pestana,
                pestana === p && { borderBottomColor: colores.acento, borderBottomWidth: 2 },
              ]}
            >
              <Text
                style={{
                  color: pestana === p ? colores.texto : colores.textoSuave,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {p === "colaboradores"
                  ? t("Team")
                  : p === "habilidades"
                    ? t("Skills||habil")
                    : p === "conexiones"
                      ? t("Conn.")
                      : p === "ajustes"
                        ? t("Settings||ajustes")
                        : "Push"}
              </Text>
            </Pressable>
          ))}
          {ajenas.map((a) => (
            <Pressable
              key={`${a.tab}-${a.pestana}`}
              testID={`config-${a.pestana}`}
              onPress={() => abrirPestanaAjena(a)}
              style={styles.pestana}
            >
              <Text style={{ color: colores.textoSuave, fontSize: 12, fontWeight: "600" }} numberOfLines={1}>
                {a.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {error && pestana !== "colaboradores" ? (
        <Text testID="config-error" style={{ color: colores.peligro, marginBottom: 8 }}>
          {error}
        </Text>
      ) : null}

      {pestana === "colaboradores" ? (
        <EquipoTab />
      ) : cargando ? (
        <ActivityIndicator size="large" style={{ marginTop: 30 }} />
      ) : pestana === "habilidades" ? (
        <FlatList
          testID="config-lista-habilidades"
          data={habilidades}
          keyExtractor={(h) => h.id}
          ListEmptyComponent={
            <Text style={{ color: colores.textoSuave, textAlign: "center", marginTop: 20 }}>
              {t("No skills.")}
            </Text>
          }
          renderItem={({ item }) => (
            <View
              testID={`habilidad-${item.id}`}
              style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.tarjeta }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: colores.texto, fontWeight: "600" }}>
                  {item.display_name ?? item.name}
                </Text>
                <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
                  v{item.version} · {item.status}
                  {item.error_message ? ` · ${item.error_message}` : ""}
                </Text>
                {item.tenant_health_error ? (
                  <Text style={{ color: colores.peligro, fontSize: 12 }}>{item.tenant_health_error}</Text>
                ) : null}
                {item.enabled_for_tenant ? null : (
                  <Text testID={`habilidad-${item.id}-ayuda`} style={{ color: colores.textoSuave, fontSize: 12 }}>
                    {tr("It's installed in the agent that uses it. <0>Go to Agents</0>", {}, [(dentro) => <Text
                      testID={`habilidad-${item.id}-agentes`}
                      onPress={() => emitirNavegacion({ tab: "agentes" })}
                      style={{ color: colores.acento, fontWeight: "600" }}
                    >{dentro}</Text>])}
                  </Text>
                )}
              </View>
              {item.tenant_health_error ? (
                <Pressable testID={`habilidad-${item.id}-reintentar`} onPress={() => reintentar(item)}>
                  <Text style={{ color: colores.acento, fontSize: 12, fontWeight: "600" }}>{t("Retry")}</Text>
                </Pressable>
              ) : (
                <Text
                  style={{
                    color: item.enabled_for_tenant ? colores.acento : colores.textoSuave,
                    fontSize: 12,
                  }}
                >
                  {item.enabled_for_tenant ? t("in use") : t("not installed")}
                </Text>
              )}
            </View>
          )}
        />
      ) : pestana === "conexiones" ? (
        <View style={{ flex: 1 }}>
          <View style={[styles.chips, { marginBottom: 8 }]}>
            {(["canales", "meta"] as const).map((sc) => (
              <Pressable
                key={sc}
                testID={`subconex-${sc}`}
                onPress={() => setSubConexiones(sc)}
                style={[
                  styles.chip,
                  { borderColor: subConexiones === sc ? colores.acento : colores.borde },
                ]}
              >
                <Text
                  style={{
                    color: subConexiones === sc ? colores.acento : colores.textoSuave,
                    fontSize: 12,
                    fontWeight: "600",
                  }}
                >
                  {sc === "canales" ? t("Channels") : "Meta"}
                </Text>
              </Pressable>
            ))}
          </View>
          {subConexiones === "meta" ? (
            <MetaChecklist />
          ) : (
            <FlatList
              testID="config-lista-conexiones"
              data={canales}
              keyExtractor={(c) => c.id}
              ListHeaderComponent={
                <GoogleCalendarCard
                  conexiones={google}
                  tenantId={sesion?.tenantId ?? null}
                  puedeEditar={puedeEditarConexiones}
                />
              }
              ListEmptyComponent={
                <Text style={{ color: colores.textoSuave, textAlign: "center", marginTop: 20 }}>
                  {t("No other channels.")}
                </Text>
              }
              renderItem={({ item }) => {
                const detalle = detalleDeConexion(item);
                return (
                  <Pressable
                    testID={`conexion-${item.id}`}
                    // Las plantillas son de WhatsApp: el chat web no tiene.
                    disabled={item.type_id === "webchat"}
                    onPress={() => abrirPlantillas(item)}
                    style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.tarjeta }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colores.texto, fontWeight: "600" }}>
                        {item.is_primary ? t("{label} · main", { label: item.label }) : item.label}
                      </Text>
                      <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
                        {item.channel}
                        {detalle ? ` · ${detalle}` : ""}
                      </Text>
                      {coordinadorDe.has(item.id) ? (
                        <CoordinadorReceptor
                          conexionId={item.id}
                          habilidad={habilidadesFijas[coordinadorDe.get(item.id) ?? ""] ?? null}
                          puedeCrear={puedeEditarConexiones}
                        />
                      ) : null}
                      {tieneAcceso(tipoDeAcceso(item)) ? (
                        <Text
                          testID={`conexion-${item.id}-acceso`}
                          accessibilityRole="button"
                          onPress={() => setConexionAcceso(item)}
                          style={{ color: colores.acento, fontWeight: "600", fontSize: 12 }}
                        >
                          {t("Access")}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={{ color: item.active ? colores.acento : colores.peligro, fontSize: 12 }}>
                      {item.active ? t("active") : t("inactive")}
                    </Text>
                  </Pressable>
                );
              }}
            />
          )}
        </View>
      ) : pestana === "ajustes" ? (
        <AjustesTab />
      ) : (
        <View style={{ padding: 4 }}>
          <View style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.tarjeta }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colores.texto, fontWeight: "600" }}>{t("Push notifications")}</Text>
              <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
                {t("Notices about conversations, promises, and business activity.")}
              </Text>
            </View>
            <Switch
              testID="push-toggle"
              value={pushOn}
              onValueChange={alternarPush}
              trackColor={{ true: colores.acento, false: colores.borde }}
            />
          </View>
        </View>
      )}

      <AccesoSheet
        visible={conexionAcceso !== null}
        onClose={() => setConexionAcceso(null)}
        conexion={
          conexionAcceso
            ? { id: conexionAcceso.id, label: conexionAcceso.label, type_id: tipoDeAcceso(conexionAcceso) }
            : null
        }
        puedeAdministrar={puedeAdministrarAcceso(sesion)}
      />

      <Modal visible={conexionPlantillas !== null} transparent animationType="fade">
        <View style={styles.modalFondo}>
          <View style={[styles.modalCaja, { backgroundColor: colores.tarjeta }]}>
            <Text style={[styles.modalTitulo, { color: colores.texto }]}>
              {t("Templates · {label}", { label: conexionPlantillas?.label ?? "" })}
            </Text>
            <Pressable
              testID="plantillas-sync"
              onPress={() => {
                if (!conexionPlantillas) {
                  return;
                }
                void sincronizarPlantillas(api, conexionPlantillas.id)
                  .then(() => abrirPlantillas(conexionPlantillas))
                  .catch(() => setError(t("Couldn't sync with Meta.")));
              }}
              style={[styles.modalBoton, { backgroundColor: colores.primario, alignSelf: "flex-start" }]}
            >
              <Text style={{ color: "#ffffff", fontWeight: "700", fontSize: 12 }}>{t("Sync")}</Text>
            </Pressable>
            {plantillasCargando ? (
              <ActivityIndicator style={{ marginTop: 16 }} />
            ) : plantillas.length === 0 ? (
              <Text style={{ color: colores.textoSuave, marginTop: 12 }}>
                {t("No templates. Templates are created in Meta Business and synced here.")}
              </Text>
            ) : (
              plantillas.map((plantilla) => (
                <View
                  key={plantilla.id}
                  style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.fondo }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colores.texto, fontWeight: "600" }}>{plantilla.name}</Text>
                    <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
                      {plantilla.quality_score ? t("{language} · {status} · quality {quality_score}", { language: plantilla.language, status: plantilla.status, quality_score: plantilla.quality_score }) : `${plantilla.language} · ${plantilla.status}`}
                    </Text>
                  </View>
                  <Pressable
                    testID={`plantilla-borrar-${plantilla.id}`}
                    onPress={() => {
                      if (!conexionPlantillas) {
                        return;
                      }
                      Alert.alert(
                        t("Delete template"),
                        t("All language versions are deleted."),
                        [
                          { text: t("Cancel"), style: "cancel" },
                          {
                            text: t("Delete||borrar"),
                            style: "destructive",
                            onPress: () => {
                              void borrarPlantilla(api, conexionPlantillas.id, plantilla.id)
                                .then(() => abrirPlantillas(conexionPlantillas))
                                .catch(() => setError(t("Couldn't delete the template.")));
                            },
                          },
                        ],
                      );
                    }}
                    style={{ padding: 6 }}
                  >
                    <Text style={{ color: colores.peligro, fontSize: 12 }}>{t("Delete||borrar")}</Text>
                  </Pressable>
                </View>
              ))
            )}
            <Pressable
              testID="plantillas-cerrar"
              onPress={() => setConexionPlantillas(null)}
              style={[styles.modalBoton, { backgroundColor: colores.borde, alignSelf: "flex-end" }]}
            >
              <Text style={{ color: colores.texto, fontWeight: "700" }}>{t("Close")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, padding: 12 },
  pestanas: { flexDirection: "row", borderBottomWidth: 1, marginBottom: 10 },
  pestana: { flex: 1, paddingVertical: 10, alignItems: "center" },
  fila: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  modalFondo: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 24 },
  modalCaja: { borderRadius: 14, padding: 18, gap: 10 },
  modalTitulo: { fontSize: 16, fontWeight: "700" },
  chips: { flexDirection: "row", gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  modalBoton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8 },
});

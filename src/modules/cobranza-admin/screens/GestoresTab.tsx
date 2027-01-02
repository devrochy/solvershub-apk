import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useTheme } from "@core/theme/theme-context";
import { AdminApiError, type ClienteAdmin } from "@core/api/admin";
import {
  cargarGestores,
  cargarPermisosGestor,
  crearGestor,
  editarGestor,
  eliminarGestor,
  guardarPermisosGestor,
  type GestorOut,
} from "../api";
import { PasswordField } from "@shared/ui";
import { localized, t } from "@/core/i18n";

const ETIQUETAS_PERMISO: Record<string, string> = localized(() => ({
  registrar_prestamo: t("Record loan"),
  registrar_pago: t("Record payment"),
  registrar_abono: t("Record partial payment"),
  registrar_gasto: t("Record expense"),
  registrar_no_pago: t("Record non-payment"),
  anotar_notas_cartera: t("Portfolio notes"),
  actualizar_cliente: t("Update customer"),
  eliminar_prestamo: t("Delete loan"),
  eliminar_pago: t("Delete payment"),
  eliminar_abono: t("Delete partial payment"),
  eliminar_gasto: t("Delete expense"),
  registrar_inyeccion: t("Record cash injection"),
  ver_cartera: t("View portfolio"),
  generar_reporte: t("Generate report"),
}));

export function GestoresTab({ api }: { api: ClienteAdmin }) {
  const { colores } = useTheme();
  const [gestores, setGestores] = useState<GestorOut[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState<GestorOut | null>(null);
  const [creando, setCreando] = useState(false);
  const [campoNombre, setCampoNombre] = useState("");
  const [campoTelefono, setCampoTelefono] = useState("");
  const [campoCorreo, setCampoCorreo] = useState("");
  const [campoPassword, setCampoPassword] = useState("");
  const [catalogoPermisos, setCatalogoPermisos] = useState<string[]>([]);
  const [permisosActivos, setPermisosActivos] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setError(null);
      setGestores(await cargarGestores(api));
    } catch {
      setError(t("We couldn't load the collectors."));
    }
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial: setState tras await
    void cargar().finally(() => setCargando(false));
  }, [cargar]);

  const abrirEditor = (gestor: GestorOut | null) => {
    setEditando(gestor);
    setCreando(gestor === null);
    setCampoNombre(gestor?.nombre ?? "");
    setCampoTelefono(gestor?.telefono ?? "");
    setCampoCorreo(gestor?.correo ?? "");
    setCampoPassword("");
    setCatalogoPermisos([]);
    setPermisosActivos([]);
    if (gestor) {
      cargarPermisosGestor(api, gestor.id)
        .then((p) => {
          setCatalogoPermisos(p.catalogo);
          setPermisosActivos(p.activos);
        })
        .catch(() => setError(t("We couldn't load the collector's permissions.")));
    }
  };

  const alternarPermiso = (permiso: string) => {
    setPermisosActivos((previas) =>
      previas.includes(permiso) ? previas.filter((p) => p !== permiso) : [...previas, permiso],
    );
  };

  const guardar = async () => {
    if (!campoNombre.trim()) {
      setError(t("The name is required."));
      return;
    }
    setEnviando(true);
    try {
      if (creando) {
        const res = await crearGestor(api, {
          nombre: campoNombre.trim(),
          correo: campoCorreo.trim(),
          telefono: campoTelefono.trim(),
          password: campoPassword || undefined,
        });
        if (res.resultado === "invitado") {
          Alert.alert(t("Invitation sent"), t("A collaborator with that email already existed: they were invited to the team."));
        }
      } else if (editando) {
        await editarGestor(api, editando.id, {
          nombre: campoNombre.trim(),
          correo: campoCorreo.trim(),
          telefono: campoTelefono.trim(),
        });
        await guardarPermisosGestor(api, editando.id, permisosActivos);
      }
      setEditando(null);
      setCreando(false);
      await cargar();
    } catch (err) {
      // El alta puede chocar con el tope del plan (409 `plan_limit_*`): va su mensaje.
      setError(err instanceof AdminApiError ? err.message : t("Couldn't save. Check the details."));
    } finally {
      setEnviando(false);
    }
  };

  const eliminar = (gestor: GestorOut) => {
    Alert.alert(t("Delete collector"), t("{nombre} will stop working in the field.", { nombre: gestor.nombre }), [
      { text: t("Cancel"), style: "cancel" },
      {
        text: t("Delete"),
        style: "destructive",
        onPress: () => {
          void eliminarGestor(api, gestor.id)
            .then(cargar)
            .catch(() => setError(t("Couldn't delete the collector.")));
        },
      },
    ]);
  };

  return (
    <View style={styles.contenedor}>
      {error ? (
        <Text testID="gestores-error" style={{ color: colores.peligro, marginBottom: 8 }}>
          {error}
        </Text>
      ) : null}

      <Pressable
        testID="gestores-nuevo"
        onPress={() => abrirEditor(null)}
        style={[styles.botonNuevo, { backgroundColor: colores.primario }]}
      >
        <Text style={{ color: "#ffffff", fontWeight: "700" }}>{`+ ${t("New collector")}`}</Text>
      </Pressable>

      {cargando ? (
        <ActivityIndicator size="large" style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          testID="gestores-lista"
          data={gestores}
          keyExtractor={(g) => g.id}
          ListEmptyComponent={<Text style={styles.vacio}>{t("No collectors.")}</Text>}
          renderItem={({ item }) => (
            <Pressable
              testID={`gestor-${item.id}`}
              onPress={() => abrirEditor(item)}
              style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.tarjeta }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: colores.texto, fontWeight: "600" }}>{item.nombre}</Text>
                <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
                  {item.telefono || t("no phone")} · {item.correo || t("no email")}
                </Text>
              </View>
              <Text style={{ color: item.estatus === "activo" ? colores.acento : colores.peligro, fontSize: 11 }}>
                {item.estatus}
              </Text>
            </Pressable>
          )}
        />
      )}

      <Modal visible={editando !== null || creando} transparent animationType="fade">
        <View style={styles.modalFondo}>
          <View style={[styles.modalCaja, { backgroundColor: colores.tarjeta }]}>
            <Text style={[styles.modalTitulo, { color: colores.texto }]}>
              {creando ? t("New collector") : t("Edit collector")}
            </Text>
            <TextInput testID="gestor-nombre" value={campoNombre} onChangeText={setCampoNombre}
              placeholder={t("Name")} placeholderTextColor={colores.textoSuave}
              style={[styles.campo, { borderColor: colores.borde, color: colores.texto }]} />
            <TextInput testID="gestor-telefono" value={campoTelefono} onChangeText={setCampoTelefono}
              placeholder={t("Phone")} placeholderTextColor={colores.textoSuave} keyboardType="phone-pad"
              style={[styles.campo, { borderColor: colores.borde, color: colores.texto }]} />
            <TextInput testID="gestor-correo" value={campoCorreo} onChangeText={setCampoCorreo}
              placeholder={t("Email")} placeholderTextColor={colores.textoSuave} autoCapitalize="none"
              style={[styles.campo, { borderColor: colores.borde, color: colores.texto }]} />
            {creando ? (
              <PasswordField testID="gestor-password" value={campoPassword} onChangeText={setCampoPassword}
                placeholder={t("Password (if they'll use the app)")}
                style={[styles.campo, { borderColor: colores.borde, color: colores.texto, backgroundColor: "transparent" }]} />
            ) : null}

            {!creando && catalogoPermisos.length > 0 ? (
              <>
                <Text style={[styles.seccion, { color: colores.texto }]}>{t("Field permissions")}</Text>
                <View style={styles.chips}>
                  {catalogoPermisos.map((p) => (
                    <Pressable
                      key={p}
                      testID={`permiso-${p}`}
                      onPress={() => alternarPermiso(p)}
                      style={[
                        styles.chip,
                        {
                          borderColor: permisosActivos.includes(p) ? colores.acento : colores.borde,
                          backgroundColor: permisosActivos.includes(p) ? colores.acento : "transparent",
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: permisosActivos.includes(p) ? "#ffffff" : colores.textoSuave,
                          fontSize: 12,
                        }}
                      >
                        {ETIQUETAS_PERMISO[p] ?? p}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            <View style={styles.modalBotones}>
              {!creando && editando ? (
                <Pressable testID="gestor-eliminar" onPress={() => eliminar(editando)} style={{ padding: 10 }}>
                  <Text style={{ color: colores.peligro }}>{t("Delete")}</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => {
                  setEditando(null);
                  setCreando(false);
                }}
                style={{ padding: 10 }}
              >
                <Text style={{ color: colores.textoSuave }}>{t("Cancel")}</Text>
              </Pressable>
              <Pressable testID="gestor-guardar" disabled={enviando} onPress={() => void guardar()}
                style={[styles.modalBoton, { backgroundColor: colores.primario }]}>
                <Text style={{ color: "#ffffff", fontWeight: "700" }}>{t("Save")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1 },
  botonNuevo: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, alignSelf: "center", marginBottom: 8 },
  fila: { borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 8, flexDirection: "row", alignItems: "center" },
  vacio: { color: "#8695B0", textAlign: "center", marginTop: 20 },
  modalFondo: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 24 },
  modalCaja: { borderRadius: 14, padding: 18, gap: 10 },
  modalTitulo: { fontSize: 16, fontWeight: "700" },
  campo: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 10 },
  seccion: { fontSize: 14, fontWeight: "700", marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  modalBotones: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 8, marginTop: 4 },
  modalBoton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8 },
});

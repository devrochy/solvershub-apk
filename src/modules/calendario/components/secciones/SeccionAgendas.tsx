import { useState } from "react";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { AdminApiError } from "@core/api/admin";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import { Badge, Button, EmptyState, IconButton, useKit } from "@shared/ui";
import { useAdminApi } from "@core/session/use-admin-api";

import {
  cargarConfigPlugin,
  eliminarAgenda,
  guardarConfigPlugin,
  type CalendarListOut,
  type CalendarOut,
  type CollaboratorItem,
} from "../../api";
import { inicialDeAgenda } from "../../domain/agenda";
import { urlPanelAgenda, urlPanelConexion } from "@shared/panel-urls";
import { FormularioAgenda } from "./FormularioAgenda";
import { t } from "@/core/i18n";

function Muestra({ color }: { color: string }) {
  const { c } = useKit();
  const serie = /^cat-[1-4]$/.test(color) ? Number(color.slice(4)) : null;
  const fondo = serie ? [c.dataCat1, c.dataCat2, c.dataCat3, c.dataCat4][serie - 1] : c.borderStrong;
  return <View style={[styles.muestra, { backgroundColor: fondo }]} />;
}

/** Agendas del negocio dentro del cajón de Ajustes (HU-CAL-08). */
export function SeccionAgendas({
  datos,
  colaboradores,
  zonaNegocio,
  tenantId,
  puedeEscribir,
  config,
  onRefrescar,
}: {
  datos: CalendarListOut;
  colaboradores: CollaboratorItem[];
  zonaNegocio: string;
  tenantId: string | null;
  puedeEscribir: boolean;
  config: Record<string, unknown> | null;
  onRefrescar: () => void;
}) {
  const { c } = useKit();
  const api = useAdminApi();
  const [editando, setEditando] = useState<string | "nueva" | null>(null);
  const [modo, setModo] = useState(datos.multi_agenda_modo);
  const [mover, setMover] = useState<{ agenda: CalendarOut; destino: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const activas = datos.calendars.filter((agenda) => agenda.active);

  async function cambiarModo(encendido: boolean) {
    const nuevo = encendido ? "cliente_elige" : "desactivado";
    const previo = modo;
    setModo(nuevo);
    setError(null);
    setMensaje(null);
    try {
      const actual = config ?? (await cargarConfigPlugin(api, "pack_calendar")).values;
      await guardarConfigPlugin(api, "pack_calendar", { ...actual, multi_agenda_modo: nuevo });
      setMensaje(encendido ? t("The customer chooses the calendar.") : t("Always books in the main one."));
      onRefrescar();
    } catch (fallo) {
      setModo(previo);
      setError(fallo instanceof Error ? fallo.message : t("Couldn't save the change."));
    }
  }

  async function eliminar(agenda: CalendarOut, destino?: string) {
    const aceptado = await new Promise<boolean>((resolver) => {
      Alert.alert(
        t("Delete “{name}”", { name: agenda.name }),
        agenda.source === "google"
          ? t("The calendar is removed from the module. The Google account stays connected: disconnect it from Connections.")
          : t("The calendar will be removed. This can't be undone."),
        [
          { text: t("Cancel"), style: "cancel", onPress: () => resolver(false) },
          { text: t("Delete"), style: "destructive", onPress: () => resolver(true) },
        ],
        { cancelable: true, onDismiss: () => resolver(false) },
      );
    });
    if (!aceptado) return;
    setError(null);
    try {
      await eliminarAgenda(api, agenda.id, destino);
      setMover(null);
      onRefrescar();
    } catch (fallo) {
      if (fallo instanceof AdminApiError && fallo.status === 409) {
        const otras = datos.calendars.filter((otra) => otra.id !== agenda.id && otra.active);
        if (otras.length > 0) {
          setMover({ agenda, destino: otras[0].id });
          setError(t("It has upcoming appointments: choose which calendar to move them to before deleting it."));
          return;
        }
      }
      setError(fallo instanceof Error ? fallo.message : t("Couldn't delete the calendar."));
    }
  }

  return (
    <View style={styles.contenedor}>
      <View style={[styles.multi, { borderColor: c.border }]}>
        <View style={styles.multiTexto}>
          <Text style={[shType.label, { color: c.text }]}>{t("The customer chooses the calendar")}</Text>
          <Text style={[shType.caption, { color: c.textMuted }]}>
            {t("With 2 or more calendars, the assistant asks who they want the appointment with. When off, it always books in the main one.")}
          </Text>
          {activas.length < 2 && modo === "cliente_elige" ? (
            <Text style={[shType.caption, { color: c.textMuted }]}>{t("Turns on once there are at least 2 active calendars.")}</Text>
          ) : null}
        </View>
        <Switch
          testID="agenda-multi"
          value={modo === "cliente_elige"}
          disabled={!puedeEscribir}
          onValueChange={(valor) => void cambiarModo(valor)}
          trackColor={{ true: c.link, false: c.controlBorder }}
          thumbColor={c.surface}
        />
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={{ color: c.statusDangerFg }}>
          {error}
        </Text>
      ) : null}
      {mensaje ? (
        <Text testID="agenda-multi-mensaje" style={{ color: c.statusSuccessFg }}>
          {mensaje}
        </Text>
      ) : null}

      {datos.calendars.length === 0 ? (
        <EmptyState
          icon="event"
          title={t("No calendars yet")}
          description={t("Connect a Google Calendar account or create an internal calendar to get started.")}
          action={{ label: t("Add internal calendar"), onPress: () => setEditando("nueva") }}
        />
      ) : (
        <View style={[styles.lista, { borderColor: c.border }]}>
          {datos.calendars.map((agenda) => (
            <View key={agenda.id} style={[styles.item, { borderColor: c.borderSoft }]}>
              <View style={styles.fila}>
                <View style={[styles.inicial, { borderColor: c.border }]}>
                  <Muestra color={agenda.color} />
                  <Text style={[shType.caption, { color: c.text }]}>{inicialDeAgenda(agenda.name)}</Text>
                </View>
                <View style={styles.principal}>
                  <Text style={[shType.label, { color: c.text }]} numberOfLines={1}>
                    {agenda.name}
                  </Text>
                  <Text style={[shType.caption, { color: c.textMuted }]} numberOfLines={1}>
                    {agenda.source === "google" ? `${agenda.account_email || "Google Calendar"}${agenda.description ? ` · ${agenda.description}` : ""}` : t("Internal calendar{value}", { value: agenda.description ? ` · ${agenda.description}` : "" })}
                  </Text>
                  <View style={styles.badges}>
                    {agenda.is_default ? <Badge label={t("Main")} tone="accent" /> : null}
                    {!agenda.active ? <Badge label={t("Inactive")} /> : null}
                    {agenda.source === "google" && !agenda.connected ? (
                      <Badge label={t("No connection")} tone="warning" icon="cloud-off" />
                    ) : null}
                  </View>
                </View>
                {puedeEscribir ? (
                  <View style={styles.acciones}>
                    <IconButton
                      icon="edit"
                      label={t("Edit {name}", { name: agenda.name })}
                      onPress={() => setEditando(editando === agenda.id ? null : agenda.id)}
                      testID={`agenda-editar-${agenda.id}`}
                    />
                    {!agenda.is_default ? (
                      <IconButton
                        icon="delete-outline"
                        label={t("Delete {name}", { name: agenda.name })}
                        tone="danger"
                        onPress={() => void eliminar(agenda)}
                        testID={`agenda-eliminar-${agenda.id}`}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>

              {agenda.source === "google" && agenda.connection_id ? (
                <Pressable
                  accessibilityRole="link"
                  onPress={() => void Linking.openURL(urlPanelConexion(agenda.connection_id!))}
                >
                  <Text style={[shType.caption, { color: c.link }]}>{t("View the Google connection ↗")}</Text>
                </Pressable>
              ) : null}

              {mover?.agenda.id === agenda.id ? (
                <View style={styles.mover}>
                  <Text style={[shType.caption, { color: c.textMuted }]}>{t("Move appointments to:")}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.opciones}>
                    {datos.calendars
                      .filter((otra) => otra.id !== agenda.id && otra.active)
                      .map((otra) => (
                        <Pressable
                          key={otra.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: mover.destino === otra.id }}
                          onPress={() => setMover({ ...mover, destino: otra.id })}
                          style={[
                            styles.opcion,
                            {
                              borderColor: mover.destino === otra.id ? c.link : c.border,
                              backgroundColor: c.surface,
                            },
                          ]}
                        >
                          <Text style={[shType.label, { color: c.text }]}>{otra.name}</Text>
                        </Pressable>
                      ))}
                  </ScrollView>
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => void eliminar(agenda, mover.destino)}
                    testID={`agenda-mover-${agenda.id}`}
                  >
                    {t("Move appointments and delete")}
                  </Button>
                </View>
              ) : null}

              {editando === agenda.id ? (
                <View style={[styles.formulario, { borderColor: c.borderSoft }]}>
                  <FormularioAgenda
                    key={agenda.id}
                    agenda={agenda}
                    colaboradores={colaboradores}
                    zonaNegocio={zonaNegocio}
                    puedeEscribir={puedeEscribir}
                    onGuardado={() => {
                      setEditando(null);
                      onRefrescar();
                    }}
                    onCancelar={() => setEditando(null)}
                  />
                </View>
              ) : null}
            </View>
          ))}
        </View>
      )}

      {puedeEscribir ? (
        <View style={styles.botones}>
          <Button
            variant="secondary"
            size="sm"
            onPress={() => void Linking.openURL(urlPanelAgenda(tenantId, "agendas"))}
            testID="agenda-conectar-google"
          >
            {t("Connect another Google account ↗")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onPress={() => setEditando(editando === "nueva" ? null : "nueva")}
            testID="agenda-nueva-interna"
          >
            {t("Add internal calendar")}
          </Button>
        </View>
      ) : (
        <Text style={[shType.caption, { color: c.textMuted }]}>{t("You don't have permission to edit the calendars.")}</Text>
      )}

      {editando === "nueva" ? (
        <View style={[styles.formulario, { borderColor: c.border }]}>
          <FormularioAgenda
            key="nueva"
            colaboradores={colaboradores}
            zonaNegocio={zonaNegocio}
            puedeEscribir={puedeEscribir}
            onGuardado={() => {
              setEditando(null);
              onRefrescar();
            }}
            onCancelar={() => setEditando(null)}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { gap: shSpace[3] },
  multi: { flexDirection: "row", alignItems: "flex-start", borderWidth: 1, borderRadius: 10, padding: shSpace[3], gap: shSpace[3] },
  multiTexto: { flex: 1, gap: 2 },
  lista: { borderWidth: 1, borderRadius: shRadius.sm, overflow: "hidden" },
  item: { borderTopWidth: 1, padding: shSpace[3], gap: shSpace[2] },
  fila: { flexDirection: "row", alignItems: "center", gap: shSpace[2] },
  inicial: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
  },
  principal: { flex: 1, gap: 1 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: shSpace[1], marginTop: 2 },
  acciones: { flexDirection: "row" },
  muestra: { width: 10, height: 4, borderRadius: 2 },
  mover: { gap: shSpace[2] },
  opciones: { gap: shSpace[2], paddingRight: shSpace[2] },
  opcion: { borderWidth: 1, borderRadius: 999, paddingHorizontal: shSpace[3], paddingVertical: shSpace[2] },
  formulario: { borderTopWidth: 1, paddingTop: shSpace[3] },
  botones: { flexDirection: "row", flexWrap: "wrap", gap: shSpace[2] },
});

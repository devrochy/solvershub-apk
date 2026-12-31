import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAdminApi } from "@core/session/use-admin-api";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import { Button, Icono, Sheet, useKit, type IconName } from "@shared/ui";
import { TarjetaDatosDePrueba } from "@shared/datos-prueba";

import type { CalendarListOut, CollaboratorItem, TypeOut } from "../api";
import { SeccionAgendas } from "./secciones/SeccionAgendas";
import { SeccionHorario } from "./secciones/SeccionHorario";
import { SeccionTipos } from "./secciones/SeccionTipos";
import { t } from "@/core/i18n";

export type SeccionAjustes = "tipos" | "horario" | "agendas";
const SECCIONES: SeccionAjustes[] = ["tipos", "horario", "agendas"];

export function esSeccionAjustes(valor: string | null | undefined): valor is SeccionAjustes {
  return SECCIONES.includes(valor as SeccionAjustes);
}

/** Cajón de Ajustes de Agenda (HU-CAL-08): tipos, horario y agendas sin salir del calendario. */
export function HojaAjustes({
  visible,
  seccionInicial,
  nonce,
  tipos,
  agendaList,
  horario,
  config,
  colaboradores,
  zonaNegocio,
  tenantId,
  puedeEscribir,
  onCerrar,
  onRefrescar,
}: {
  visible: boolean;
  seccionInicial: string | null;
  /** Cambia cuando el shell pide abrir una sección otra vez (aunque sea la misma). */
  nonce?: number;
  tipos: TypeOut[] | null;
  agendaList: CalendarListOut | null;
  horario: string | null;
  config: Record<string, unknown> | null;
  colaboradores: CollaboratorItem[];
  zonaNegocio: string;
  tenantId: string | null;
  puedeEscribir: boolean;
  onCerrar: () => void;
  onRefrescar: () => void;
}) {
  const { c } = useKit();
  const api = useAdminApi();
  const [seccion, setSeccion] = useState<SeccionAjustes | null>(esSeccionAjustes(seccionInicial) ? seccionInicial : null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- el cajón se sincroniza con la sección pedida al abrirse
    if (visible) setSeccion(esSeccionAjustes(seccionInicial) ? seccionInicial : null);
  }, [visible, seccionInicial, nonce]);

  const disponibles: { id: SeccionAjustes; titulo: string; resumen: string; icono: IconName }[] = [];
  if (tipos) {
    disponibles.push({
      id: "tipos",
      titulo: t("Appointment types"),
      resumen: t("{length} services the assistant can book", { length: tipos.filter((tipo) => tipo.active !== false).length }),
      icono: "category",
    });
  }
  if (horario !== null) {
    disponibles.push({
      id: "horario",
      titulo: t("Business hours"),
      resumen: t("Days and times open for booking"),
      icono: "schedule",
    });
  }
  if (agendaList) {
    disponibles.push({
      id: "agendas",
      titulo: t("Calendars"),
      resumen: agendaList.calendars.length === 1 ? t("{length} calendar · Google and customer's choice", { length: agendaList.calendars.length }) : t("{length} calendars · Google and customer's choice", { length: agendaList.calendars.length }),
      icono: "event",
    });
  }

  const actual = disponibles.find((item) => item.id === seccion) ?? null;
  const titulo = actual ? actual.titulo : t("Schedule settings");
  const descripcion = actual ? undefined : t("Everything that sets up the schedule, without leaving the calendar.");

  return (
    <Sheet visible={visible} onClose={onCerrar} title={titulo} description={descripcion} testID="hoja-ajustes">
      <>
      {actual ? (
        <View style={styles.contenedor}>
          <Button variant="ghost" size="sm" onPress={() => setSeccion(null)} testID="ajustes-volver">
            {t("← All settings")}
          </Button>
          {actual.id === "tipos" && tipos ? (
            <SeccionTipos
              tipos={tipos}
              colaboradores={colaboradores}
              puedeEscribir={puedeEscribir}
              onRefrescar={onRefrescar}
            />
          ) : null}
          {actual.id === "horario" && horario !== null ? (
            <SeccionHorario
              horario={horario}
              config={config}
              puedeEscribir={puedeEscribir}
              onGuardado={onRefrescar}
            />
          ) : null}
          {actual.id === "agendas" && agendaList ? (
            <SeccionAgendas
              datos={agendaList}
              colaboradores={colaboradores}
              zonaNegocio={zonaNegocio}
              tenantId={tenantId}
              puedeEscribir={puedeEscribir}
              config={config}
              onRefrescar={onRefrescar}
            />
          ) : null}
        </View>
      ) : disponibles.length === 0 ? (
        <View style={styles.vacio}>
          <Icono name="lock-outline" size={28} color={c.textMuted} />
          <Text style={[shType.block, { color: c.text }]}>{t("You don't have permission to change the calendar")}</Text>
          <Text style={[shType.dense, { color: c.textMuted }]}>
            {t("Ask a business owner for access to Appointment types, Business hours, or Calendars.")}
          </Text>
        </View>
      ) : (
        <View style={styles.contenedor}>
          {disponibles.map((item) => (
            <Pressable
              key={item.id}
              testID={`ajustes-${item.id}`}
              accessibilityRole="button"
              onPress={() => setSeccion(item.id)}
              style={[styles.fila, { borderColor: c.border }]}
            >
              <Icono name={item.icono} size={22} color={c.link} />
              <View style={styles.texto}>
                <Text style={[shType.label, { color: c.text }]}>{item.titulo}</Text>
                <Text style={[shType.caption, { color: c.textMuted }]}>{item.resumen}</Text>
              </View>
              <Icono name="chevron-right" size={22} color={c.textMuted} />
            </Pressable>
          ))}
        </View>
      )}
      {visible ? (
        <TarjetaDatosDePrueba api={api} modulo="agenda" testID="datos-prueba-agenda" />
      ) : null}
      </>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  contenedor: { gap: shSpace[3] },
  fila: {
    flexDirection: "row",
    alignItems: "center",
    gap: shSpace[3],
    borderWidth: 1,
    borderRadius: shRadius.sm,
    padding: shSpace[3],
    minHeight: 64,
  },
  texto: { flex: 1, gap: 2 },
  vacio: { alignItems: "center", gap: shSpace[2], paddingVertical: shSpace[8], paddingHorizontal: shSpace[4] },
});

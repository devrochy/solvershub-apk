import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { shSpace, shType } from "@core/theme/tokens";
import { Button, Field, Sheet, TextField, useKit } from "@shared/ui";

import { actualizarTipo, crearTipo, type CollaboratorItem, type TypeOut } from "../../api";
import { CODIGO_MAX, normalizarCodigo, type ColorTipo } from "../../domain/agenda";
import { SelectorColor } from "../SelectorColor";
import { useAdminApi } from "@core/session/use-admin-api";
import { t } from "@/core/i18n";

/** Alta o edición de un tipo de cita (HU-UX-08: color y código). */
export function FormularioTipo({
  visible,
  tipo,
  colaboradores,
  onCerrar,
  onGuardado,
}: {
  visible: boolean;
  tipo: TypeOut | "nuevo" | null;
  colaboradores: CollaboratorItem[];
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const { c } = useKit();
  const api = useAdminApi();
  const esNuevo = tipo === "nuevo";
  const datos = tipo && tipo !== "nuevo" ? tipo : null;
  const [nombre, setNombre] = useState(datos?.name ?? "");
  const [duracion, setDuracion] = useState(String(datos?.duration_minutes ?? 60));
  const [descripcion, setDescripcion] = useState(datos?.description ?? "");
  const [color, setColor] = useState<string | null>(datos?.color ?? null);
  const [codigo, setCodigo] = useState(datos?.codigo ?? "");
  const [responsable, setResponsable] = useState(datos?.responsable_admin_id ?? "");
  const [enlace, setEnlace] = useState(datos?.enlace_reunion ?? "");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const activos = colaboradores.filter((colaborador) => colaborador.active);

  async function guardar() {
    if (!nombre.trim()) {
      setError(t("The name is required."));
      return;
    }
    if (enlace.trim() && !/^https?:\/\//i.test(enlace.trim())) {
      setError(t("The meeting link has to start with https://."));
      return;
    }
    setCargando(true);
    setError(null);
    const cuerpo = {
      name: nombre.trim(),
      duration_minutes: Number(duracion) || 60,
      description: descripcion.trim(),
      responsable_admin_id: responsable || null,
      enlace_reunion: enlace.trim(),
      ...(color ? { color: color as ColorTipo } : {}),
      codigo: normalizarCodigo(codigo),
    };
    try {
      if (esNuevo) await crearTipo(api, cuerpo);
      else if (datos) await actualizarTipo(api, datos.id, cuerpo);
      onGuardado();
      onCerrar();
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : t("Couldn't save the type."));
    } finally {
      setCargando(false);
    }
  }

  return (
    <Sheet
      visible={visible}
      onClose={onCerrar}
      title={esNuevo ? t("New appointment type") : t("Edit {name}", { name: datos?.name ?? "tipo" })}
      description={t("The color and code tell its appointments apart on the calendar.")}
      testID="hoja-tipo"
      footer={
        <View style={styles.pie}>
          <Button variant="ghost" onPress={onCerrar}>
            {t("Cancel")}
          </Button>
          <Button loading={cargando} onPress={() => void guardar()} testID="hoja-tipo-guardar">
            {esNuevo ? t("Create type") : t("Save")}
          </Button>
        </View>
      }
    >
      {error ? (
        <Text accessibilityRole="alert" style={{ color: c.statusDangerFg }}>
          {error}
        </Text>
      ) : null}

      <Field label={t("Name")} required>
        <TextField value={nombre} onChangeText={setNombre} maxLength={80} testID="hoja-tipo-nombre" />
      </Field>
      <Field label={t("Duration (min)")}>
        <TextField
          value={duracion}
          onChangeText={setDuracion}
          keyboardType="number-pad"
          testID="hoja-tipo-duracion"
        />
      </Field>
      <Field label={t("Description")}>
        <TextField value={descripcion} onChangeText={setDescripcion} testID="hoja-tipo-descripcion" />
      </Field>

      <Field label="Color">
        <SelectorColor valor={color} onChange={setColor} testID="hoja-tipo-color" />
      </Field>
      <Field label={t("Code")} hint={t("Short, shown on each appointment (max. {CODIGO_MAX}).", { CODIGO_MAX })}>
        <TextField
          value={codigo}
          onChangeText={(valor) => setCodigo(normalizarCodigo(valor))}
          autoCapitalize="characters"
          maxLength={CODIGO_MAX}
          testID="hoja-tipo-codigo"
        />
      </Field>

      <Field label={t("Person in charge")} hint={t("Gets the notice for each appointment of this type.")}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.opciones}>
          <Opcion
            activo={!responsable}
            etiqueta={t("Owners")}
            onPress={() => setResponsable("")}
          />
          {activos.map((colaborador) => (
            <Opcion
              key={colaborador.id}
              activo={responsable === colaborador.id}
              etiqueta={colaborador.email}
              onPress={() => setResponsable(colaborador.id)}
            />
          ))}
        </ScrollView>
      </Field>

      <Field label={t("Meeting link")} hint={t("Meet, Zoom… (empty = the general one).")}>
        <TextField
          value={enlace}
          onChangeText={setEnlace}
          autoCapitalize="none"
          keyboardType="url"
          testID="hoja-tipo-enlace"
        />
      </Field>
    </Sheet>
  );
}

function Opcion({ activo, etiqueta, onPress }: { activo: boolean; etiqueta: string; onPress: () => void }) {
  const { c } = useKit();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: activo }}
      onPress={onPress}
      style={[
        styles.opcion,
        {
          borderColor: activo ? c.link : c.border,
          backgroundColor: activo ? c.surfaceRaised : c.surface,
        },
      ]}
    >
      <Text style={[shType.label, { color: c.text }]} numberOfLines={1}>
        {etiqueta}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pie: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flex: 1 },
  opciones: { gap: shSpace[2], paddingRight: shSpace[2] },
  opcion: { borderWidth: 1, borderRadius: 999, paddingHorizontal: shSpace[3], paddingVertical: shSpace[2], maxWidth: 240 },
});

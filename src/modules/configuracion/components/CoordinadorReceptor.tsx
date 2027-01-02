import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "@core/theme/theme-context";
import type { components } from "@core/api/schema";
import { emitirNavegacion } from "@shared/navegacion-evento";
import { t } from "@/core/i18n";

export type HabilidadDelCoordinador = components["schemas"]["Skill"];

/**
 * Conexión sin especialistas (HU-AOS-95, D-78), como en la ficha del panel web: la atiende el
 * Coordinador. Muestra su habilidad fija en solo lectura y el camino a «Crear agente especialista».
 * Si la habilidad no cargó quedan el estado y la acción.
 */
export function CoordinadorReceptor({
  conexionId,
  habilidad,
  puedeCrear,
}: {
  conexionId: string;
  habilidad: HabilidadDelCoordinador | null;
  puedeCrear: boolean;
}) {
  const { colores } = useTheme();
  const suave = { color: colores.textoSuave, fontSize: 12 };
  return (
    <View style={styles.caja}>
      <Text testID={`conexion-${conexionId}-coordinador`} style={suave}>
        {t("Replying with the Coordinator (reception and lead capture)")}
      </Text>
      {habilidad ? (
        <View
          testID={`conexion-${conexionId}-habilidades`}
          style={[styles.habilidad, { borderColor: colores.borde }]}
        >
          <Text style={suave}>{t("Fixed skills")}</Text>
          <Text style={{ color: colores.texto, fontWeight: "600", fontSize: 13 }}>{habilidad.name}</Text>
          {habilidad.description ? <Text style={suave}>{habilidad.description}</Text> : null}
          {habilidad.tools.length > 0 ? (
            <View style={styles.acciones}>
              {habilidad.tools.map((accion) => (
                <Text
                  key={accion.name}
                  style={[styles.accion, { color: colores.texto, borderColor: colores.borde }]}
                >
                  {accion.name}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      {puedeCrear ? (
        <Text
          testID={`conexion-${conexionId}-crear-agente`}
          accessibilityRole="button"
          onPress={() => emitirNavegacion({ tab: "agentes" })}
          style={{ color: colores.acento, fontWeight: "600", fontSize: 12 }}
        >
          {t("Create specialist agent")}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { gap: 6, marginTop: 2 },
  habilidad: { borderWidth: 1, borderRadius: 8, padding: 8, gap: 4 },
  acciones: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  accion: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, fontSize: 11 },
});

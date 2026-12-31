import { StyleSheet, Text, View } from "react-native";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import { inicialDe } from "@shared/ruta-de-lanzamiento";
import { Chip, Elegible, Field, TextField, useKit, type IconName } from "@shared/ui";
import {
  DESCRIPCION_MAX,
  NOMBRE_AGENTE_MAX,
  NOMBRE_SUGERIDO_DE_LA_BIENVENIDA,
  TIPO_RECOMENDADO,
  TIPOS_DE_NEGOCIO,
  fraseDelTipo,
  ideasDeLaBienvenida,
  type EstadoDelAsistente,
  type TipoDeNegocio,
} from "../logica";
import { t as i18nT } from "@/core/i18n";

export const ICONOS_DE_TIPO: Record<TipoDeNegocio, IconName> = {
  ventas: "storefront",
  agenda: "event",
  cobranza: "payments",
  suscripciones: "autorenew",
};

function Mensaje({ texto }: { texto?: string }) {
  const { tonos } = useKit();
  if (!texto) return null;
  return (
    <Text
      style={[shType.body, { color: tonos.danger.fg }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID="onb-error"
    >
      {texto}
    </Text>
  );
}

/** «Recomendado» o «Sugerido» junto a una etiqueta de campo: en palabra, no solo color. */
export function Marca({ texto }: { texto: string }) {
  const { c } = useKit();
  return (
    <View style={[styles.marca, { borderColor: c.link }]}>
      <Text style={[shType.caption, { color: c.link }]}>{texto}</Text>
    </View>
  );
}

/**
 * Estación 1 de la bienvenida, «Tu negocio» (HU-APP-23, tablero `rb1`): a qué se dedica (con «Vendo productos»
 * recomendado), el nombre del negocio, el del agente («Laura» sugerida y editable, con ideas) y una frase sugerida
 * por tipo. No pide ningún producto: eso va en «Datos para probar». Con el agente ya creado, su tipo queda fijo.
 */
export function PasoNegocio({
  estado,
  cambiar,
  elegirTipo,
  tipoFijo = null,
  error,
}: {
  estado: EstadoDelAsistente;
  cambiar: (cambios: Partial<EstadoDelAsistente>) => void;
  elegirTipo: (tipo: TipoDeNegocio) => void;
  /** El tipo del agente ya creado: los demás no se eligen (un agente no cambia de tipo). */
  tipoFijo?: TipoDeNegocio | null;
  error?: string;
}) {
  const { c } = useKit();
  const recomendado = TIPOS_DE_NEGOCIO.find((t) => t.id === TIPO_RECOMENDADO);
  const fraseRecomendada = Boolean(estado.tipo) && estado.descripcion === fraseDelTipo(estado.tipo);
  const nombre = estado.nombreDelAgente.trim();
  return (
    <View style={styles.paso}>
      <View style={styles.grupo} accessibilityRole="radiogroup" accessibilityLabel={i18nT("What does your business do?")}>
        <Text style={[shType.label, { color: c.text }]}>{i18nT("What does your business do?")}</Text>
        <View style={styles.grilla}>
          {TIPOS_DE_NEGOCIO.map((t) => {
            const otroTipo = tipoFijo !== null && t.id !== tipoFijo;
            return (
              <Elegible
                key={t.id}
                testID={`onb-tipo-${t.id}`}
                titulo={t.titulo}
                ayuda={t.ayuda}
                icono={ICONOS_DE_TIPO[t.id]}
                elegido={estado.tipo === t.id}
                etiqueta={t.id === TIPO_RECOMENDADO ? i18nT("Recommended") : undefined}
                deshabilitado={otroTipo}
                nota={otroTipo ? i18nT("Your agent was already created with another type.") : undefined}
                baldosa
                onPress={() => elegirTipo(t.id)}
              />
            );
          })}
        </View>
        <Text style={[shType.caption, { color: c.textMuted }]} testID="onb-tipo-ayuda">
          {tipoFijo
            ? i18nT("Your agent has already been created as “{titulo}”.", { titulo: TIPOS_DE_NEGOCIO.find((t) => t.id === tipoFijo)?.titulo })
            : estado.tipo === TIPO_RECOMENDADO
              ? i18nT("Recommended for businesses that sell products.")
              : i18nT("We recommend “{titulo}”, for businesses that sell products.", { titulo: recomendado?.titulo })}
        </Text>
      </View>

      <Field label={i18nT("Your business name")} required>
        <TextField
          testID="onb-negocio"
          value={estado.negocio}
          maxLength={80}
          onChangeText={(negocio) => cambiar({ negocio })}
        />
      </Field>

      <View style={styles.grupo}>
        <View style={styles.etiqueta}>
          <Text style={[shType.label, { color: c.text }]}>{i18nT("Your agent's name")}</Text>
          {nombre === NOMBRE_SUGERIDO_DE_LA_BIENVENIDA ? <Marca texto={i18nT("Suggested")} /> : null}
        </View>
        <TextField
          testID="onb-nombre"
          accessibilityLabel={i18nT("Your agent's name")}
          value={estado.nombreDelAgente}
          maxLength={NOMBRE_AGENTE_MAX}
          onChangeText={(nombreDelAgente) => cambiar({ nombreDelAgente })}
        />
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={i18nT("Name ideas")}>
          {ideasDeLaBienvenida(estado.tipo).map((n) => (
            <Chip
              key={n}
              testID={`onb-sugerido-${n}`}
              titulo={n}
              rol="radio"
              inicial={inicialDe(n)}
              elegido={nombre === n}
              onPress={() => cambiar({ nombreDelAgente: n })}
            />
          ))}
        </View>
      </View>

      <View style={styles.grupo}>
        <View style={styles.etiqueta}>
          <Text style={[shType.label, { color: c.text }]}>{i18nT("Your business in one sentence")}</Text>
          {fraseRecomendada ? <Marca texto={i18nT("Recommended")} /> : null}
        </View>
        <TextField
          testID="onb-descripcion"
          accessibilityLabel={i18nT("Your business in one sentence")}
          value={estado.descripcion}
          maxLength={DESCRIPCION_MAX}
          multiline
          placeholder={i18nT("E.g. Artisan bread and custom cakes")}
          onChangeText={(descripcion) => cambiar({ descripcion })}
        />
        <Text style={[shType.caption, { color: c.textMuted }]}>
          {fraseRecomendada
            ? i18nT("Suggested for your type of business; adjust it to your area and hours. {nombre} uses it to introduce itself.", { nombre: nombre || i18nT("Your agent") })
            : i18nT("{usados}/{maximo}. {nombre} uses it to introduce itself.", { usados: estado.descripcion.length, maximo: DESCRIPCION_MAX, nombre: nombre || i18nT("Your agent") })}
        </Text>
      </View>
      <Mensaje texto={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  paso: { gap: shSpace[6] },
  grupo: { gap: shSpace[2] },
  grilla: { flexDirection: "row", flexWrap: "wrap", gap: shSpace[3], paddingTop: shSpace[2] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: shSpace[2] },
  etiqueta: { flexDirection: "row", alignItems: "center", gap: shSpace[2] },
  marca: { borderWidth: 1, borderRadius: shRadius.pill, paddingHorizontal: shSpace[2] },
});

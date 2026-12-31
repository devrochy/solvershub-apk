import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAdminApi } from "@core/session/use-admin-api";
import { shSpace, shType } from "@core/theme/tokens";
import { Badge, Button, Card, ListItem, PageHeader, useKit } from "@shared/ui";
import {
  cargarAcciones,
  cargarSeleccionDePagos,
  cargarHabilidades,
  type AccionDeAgente,
  type SeleccionDePagos,
  type HabilidadDeAgente,
} from "../api";
import {
  cobra,
  estadoDeAccion,
  agruparAcciones,
  estadoDeHabilidad,
  nombreDeAccion,
  textoDeHabilidad,
  type EstadoDeHabilidad,
} from "../habilidades";
import { localized, t as texto } from "@/core/i18n";

type Datos = {
  habilidades: HabilidadDeAgente[];
  acciones: AccionDeAgente[];
  /** Con qué formas de pago cobra; `null` si no se pudieron leer (otro permiso). */
  pagos: SeleccionDePagos | null;
};

const ESTADO: Record<EstadoDeHabilidad, { texto: string; tono: "success" | "warning" | null }> = localized(() => ({
  sin_agregar: { texto: texto("Not added"), tono: null },
  lista: { texto: texto("List"), tono: "success" },
  falta_configurar: { texto: texto("Needs setup"), tono: "warning" },
}));

/**
 * Ficha del agente, de solo lectura (ADR-0190, HU-AOS-66): sus habilidades —Pagos en línea con la cuenta Wompi
 * elegida y Conocimiento— y sus acciones agrupadas por lo que hacen. Se edita en el panel web.
 */
export function FichaDeAgente({
  agentId,
  nombre,
  onVolver,
}: {
  agentId: string;
  nombre: string;
  onVolver: () => void;
}) {
  const api = useAdminApi();
  const { c, tonos } = useKit();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const reintentar = useCallback(() => {
    setError(null);
    setIntento((n) => n + 1);
  }, []);

  useEffect(() => {
    let vivo = true;
    // Las formas de pago piden otro permiso: si no llegan, la ficha se muestra igual, sin esa sección.
    Promise.all([
      cargarHabilidades(api, agentId),
      cargarAcciones(api, agentId),
      cargarSeleccionDePagos(api, agentId).catch(() => null),
    ])
      .then(([habilidades, acciones, pagos]) => vivo && setDatos({ habilidades, acciones, pagos }))
      .catch(() => vivo && setError(texto("We couldn't load this agent. Check your connection and try again.")));
    return () => {
      vivo = false;
    };
  }, [api, agentId, intento]);

  const encabezado = <PageHeader title={nombre} onBack={onVolver} backLabel={texto("Back to agents")} testID="ficha-agente" />;

  if (error) {
    return (
      <View style={styles.centro}>
        {encabezado}
        <Text style={[shType.body, { color: tonos.danger.fg }]} accessibilityRole="alert">
          {error}
        </Text>
        <Button variant="secondary" onPress={reintentar}>
          {texto("Retry")}
        </Button>
      </View>
    );
  }
  if (!datos) {
    return (
      <View style={styles.centro}>
        {encabezado}
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const grupos = agruparAcciones(datos.acciones);
  return (
    <ScrollView contentContainerStyle={styles.contenido} testID="ficha-agente-contenido">
      {encabezado}

      <Text accessibilityRole="header" style={[shType.block, { color: c.text }]}>
        {texto("Skills")}
      </Text>
      {datos.habilidades.length === 0 ? (
        <Text style={[shType.body, { color: c.textMuted }]}>{texto("This agent has no skills to add.")}</Text>
      ) : (
        datos.habilidades.map((h) => {
          const { nombre: titulo, descripcion } = textoDeHabilidad(h.pack_id);
          const estado = ESTADO[estadoDeHabilidad(h)];
          return (
            <Card key={h.pack_id} testID={`habilidad-${h.pack_id}`}>
              <View style={styles.fila}>
                <Text style={[shType.body, styles.flex, { color: c.text }]}>{titulo}</Text>
                {estado.tono ? (
                  <Badge
                    tone={estado.tono}
                    icon={estado.tono === "success" ? "check-circle" : "warning"}
                    label={estado.texto}
                  />
                ) : (
                  <Badge label={estado.texto} />
                )}
              </View>
              {descripcion ? <Text style={[shType.dense, { color: c.textMuted }]}>{descripcion}</Text> : null}
            </Card>
          );
        })
      )}

      {datos.pagos && cobra(datos.acciones) ? (
        <View style={styles.grupo} testID="formas-de-pago">
          <Text accessibilityRole="header" style={[shType.block, { color: c.text }]}>
            {texto("Payment methods")}
          </Text>
          {datos.pagos.items.map((t) => (
            <ListItem key={t.id} title={t.nombre} subtitle={SUBTITULO_DE_PAGO[t.kind]} />
          ))}
        </View>
      ) : null}

      <Text accessibilityRole="header" style={[shType.block, { color: c.text }]}>
        {texto("Actions")}
      </Text>
      {grupos.length === 0 ? (
        <Text style={[shType.body, { color: c.textMuted }]}>{texto("This agent doesn't have any actions yet.")}</Text>
      ) : (
        grupos.map((g) => (
          <View key={g.id} style={styles.grupo} testID={`grupo-${g.id}`}>
            <Text accessibilityRole="header" style={[shType.caption, { color: c.textMuted }]}>
              {g.titulo}
            </Text>
            {g.acciones.map((a) => (
              <ListItem
                key={a.tool}
                title={nombreDeAccion(a.tool)}
                subtitle={a.requires_confirmation ? texto("Asks for confirmation before doing it") : undefined}
                badge={
                  estadoDeAccion(a) === "encendida" ? (
                    <Badge tone="success" icon="check-circle" label={texto("On")} />
                  ) : estadoDeAccion(a) === "por_superpoder" ? (
                    <Badge tone="success" icon="check-circle" label={texto("Used by a superpower")} />
                  ) : (
                    <Badge label={texto("Off")} />
                  )
                }
              />
            ))}
          </View>
        ))
      )}

      <Text style={[shType.caption, { color: c.textMuted }]}>
        {texto("To change this agent's skills, payment methods, or actions, go to the web panel.")}
      </Text>
    </ScrollView>
  );
}

const SUBTITULO_DE_PAGO = localized(() => ({
  contra_entrega: texto("Cash on delivery||contra-entrega"),
  transferencia: texto("Payment by bank transfer"),
  pago_en_linea: texto("Online payment"),
} as const));

const styles = StyleSheet.create({
  contenido: { padding: shSpace["4"], gap: shSpace["3"] },
  centro: {
    flex: 1,
    padding: shSpace["6"],
    gap: shSpace["4"],
    justifyContent: "center",
  },
  fila: { flexDirection: "row", alignItems: "center", gap: shSpace["2"] },
  flex: { flex: 1 },
  grupo: { gap: shSpace["2"] },
});

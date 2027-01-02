import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { useAdminSession } from "@core/session/admin-session-context";
import { useAdminApi } from "@core/session/use-admin-api";
import { shSpace, shType } from "@core/theme/tokens";
import { Badge, Button, EmptyState, ListItem, useKit } from "@shared/ui";
import { cargarAgentes, type VistaDeAgentes } from "../api";
import { avisoDeTopeDeAgentes, etiquetaDeAgente, puedeCrearAgentes } from "../asistente";
import { AsistenteDeAgente } from "./AsistenteDeAgente";
import { FichaDeAgente } from "./FichaDeAgente";
import { t } from "@/core/i18n";

/**
 * Agentes del negocio (HU-AOS-56): lista mínima —nombre, tipo y si está publicado— y el asistente
 * de creación para quien puede crear. Cada agente abre su ficha de solo lectura (habilidades y acciones,
 * HU-AOS-66). Lo avanzado (frases, modelo, versiones) sigue en el panel web.
 */
export function AgentesScreen() {
  const api = useAdminApi();
  const { sesion } = useAdminSession();
  const { c, tonos } = useKit();
  const [vista, setVista] = useState<VistaDeAgentes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [abierto, setAbierto] = useState<{ id: string; nombre: string } | null>(null);

  // Cada cambio de `intento` vuelve a pedir la lista (reintentar, y al volver del asistente).
  const [intento, setIntento] = useState(0);
  const cargar = useCallback(() => {
    setError(null);
    setIntento((n) => n + 1);
  }, []);

  useEffect(() => {
    let vivo = true;
    cargarAgentes(api)
      .then((v) => vivo && setVista(v))
      .catch(
        () => vivo && setError(t("We couldn't load your agents. Check your connection and try again.")),
      );
    return () => {
      vivo = false;
    };
  }, [api, intento]);

  // Nuevo agente va a pantalla completa (HU-APP-23), encima de la lista; al cerrarlo la lista se recarga.
  const asistente = creando ? (
    <AsistenteDeAgente
      agentes={vista?.items ?? []}
      onTerminar={() => {
        setCreando(false);
        cargar();
      }}
      onAbrirAgente={(id) => {
        setCreando(false);
        cargar();
        setAbierto({ id, nombre: vista?.items.find((a) => a.id === id)?.name ?? t("Agent") });
      }}
    />
  ) : null;

  if (abierto?.id) {
    return <FichaDeAgente agentId={abierto.id} nombre={abierto.nombre} onVolver={() => setAbierto(null)} />;
  }

  if (error) {
    return (
      <View style={styles.centro}>
        <Text style={[shType.body, { color: tonos.danger.fg }]} accessibilityRole="alert">
          {error}
        </Text>
        <Button variant="secondary" onPress={() => void cargar()}>
          {t("Retry")}
        </Button>
      </View>
    );
  }
  if (!vista) {
    return (
      <View style={styles.centro}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const puedeCrear = puedeCrearAgentes(sesion ?? {});
  const avisoTope = avisoDeTopeDeAgentes(vista.cuota_agentes);
  const abrirAsistente = () => {
    if (avisoTope) {
      Alert.alert(t("You've reached the agent limit"), avisoTope, [{ text: t("Got it") }]);
      return;
    }
    setCreando(true);
  };
  return (
    <ScrollView contentContainerStyle={styles.contenido} testID="agentes-lista">
      {asistente}
      {puedeCrear && (
        <Button variant="primary" onPress={abrirAsistente} fullWidth testID="agentes-nuevo">
          {t("New agent")}
        </Button>
      )}
      {vista.items.length === 0 ? (
        puedeCrear ? (
          <EmptyState
            icon="smart-toy"
            title={t("You don't have any agents yet")}
            description={t("Create the first one with the assistant: it asks you a few questions and sets it up.")}
            action={{ label: t("New agent"), onPress: abrirAsistente }}
          />
        ) : (
          <EmptyState
            icon="smart-toy"
            title={t("You don't have any agents yet")}
            description={t("Ask whoever manages your business to create the first one.")}
            secondaryAction={{ label: t("Refresh"), onPress: () => void cargar() }}
          />
        )
      ) : (
        vista.items.map((a) => (
          <ListItem
            key={a.ref}
            title={a.name}
            subtitle={etiquetaDeAgente(a)}
            // Los agentes virtuales (sin id) no tienen ficha propia.
            onPress={a.id ? () => setAbierto({ id: a.id as string, nombre: a.name }) : undefined}
            testID={`agente-${a.ref}`}
            badge={
              a.published ? (
                <Badge tone="success" icon="check-circle" label={t("Published")} />
              ) : (
                <Badge tone="warning" icon="edit" label={t("Draft")} />
              )
            }
          />
        ))
      )}
      {!puedeCrear && (
        <Text style={[shType.caption, { color: c.textMuted }]}>
          {t("To create or edit agents you need edit permission in Settings.")}
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: shSpace["4"], gap: shSpace["3"] },
  centro: { flex: 1, padding: shSpace["6"], gap: shSpace["4"], justifyContent: "center" },
});

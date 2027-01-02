import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useIsFocused } from "@react-navigation/native";
import { shSpace, shType } from "@core/theme/tokens";
import { AdminApiError } from "@core/api/admin";
import { useAdminSessionOpcional } from "@core/session/admin-session-context";
import { useAdminApi } from "@core/session/use-admin-api";
import { emitirNavegacion } from "@shared/navegacion-evento";
import { avisoDeHistorial, type AvisoDeHistorial } from "@shared/plan/historial";
import { puedeMejorarPlan, TEXTO_MEJORAR_PLAN } from "@shared/plan/plan-free";
import { Button, EmptyState, Sheet, useKit } from "@shared/ui";
import {
  agregarNotaConversacion,
  alternarBot,
  detalleConversacion,
  devolverAlAgente,
  resolverConversacion,
  responderConversacion,
  tomarConversacion,
  type ConversationDetail,
} from "../api";
import { nombreDelChat } from "../presentacion";
import { useDetalleEnVivo } from "../use-en-vivo";
import { ChatHeader } from "../components/ChatHeader";
import { Composer } from "../components/Composer";
import { HiloMensajes } from "../components/HiloMensajes";
import { NotasInternas } from "../components/NotasInternas";
import { SelectorPlantilla } from "../components/SelectorPlantilla";
import { TicketEscalacion } from "../components/TicketEscalacion";
import type { OperacionStackParamList } from "../navigation";
import { t } from "@/core/i18n";

type Props = NativeStackScreenProps<OperacionStackParamList, "ConversacionDetalle">;

function mensajeDeError(error: unknown, porDefecto: string): string {
  if (error instanceof AdminApiError) {
    if (error.code === "already_taken" || error.code === "no_escalation") return error.message;
    if (error.code === "connection_paused") return error.message;
    return error.message || porDefecto;
  }
  return porDefecto;
}

/** Carga inicial del detalle; una vez listo, el contenido se actualiza solo. */
export function ConversacionDetalleScreen({ route, navigation }: Props) {
  const { c } = useKit();
  const api = useAdminApi();
  const { id } = route.params;
  const [detalle, setDetalle] = useState<ConversationDetail | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // HU-BILL-25: una conversación más vieja que el historial del plan (409); no es una falla de conexión.
  const [fueraDelHistorial, setFueraDelHistorial] = useState<AvisoDeHistorial | null>(null);
  const sesion = useAdminSessionOpcional()?.sesion ?? null;

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setDetalle(await detalleConversacion(api, id));
      setError(null);
      setFueraDelHistorial(null);
    } catch (fallo) {
      const aviso = fallo instanceof AdminApiError ? avisoDeHistorial(fallo) : null;
      setFueraDelHistorial(aviso);
      if (!aviso) setError(t("We couldn't load the conversation. Check your connection."));
    } finally {
      setCargando(false);
    }
  }, [api, id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la carga inicial ocurre tras el await
    void cargar();
  }, [cargar]);

  if (cargando) {
    return (
      <View style={[styles.centro, { backgroundColor: c.bg }]}>
        <ActivityIndicator size="large" color={c.link} />
        <Text style={[shType.caption, { color: c.textSoft }]}>{t("Loading conversation…")}</Text>
      </View>
    );
  }

  if (!detalle && fueraDelHistorial) {
    const volver = { label: t("Back"), onPress: () => navigation.goBack() };
    return (
      <View style={[styles.centro, { backgroundColor: c.bg }]}>
        {sesion && puedeMejorarPlan(sesion.permissions, sesion.role === "master") ? (
          <EmptyState
            icon="history"
            title={fueraDelHistorial.titulo}
            description={fueraDelHistorial.descripcion}
            action={{ label: TEXTO_MEJORAR_PLAN(), onPress: () => emitirNavegacion({ tab: "negocio", pestana: "plan" }) }}
            secondaryAction={volver}
            testID="detalle-fuera-del-historial"
          />
        ) : (
          <EmptyState
            icon="history"
            title={fueraDelHistorial.titulo}
            description={fueraDelHistorial.descripcion}
            secondaryAction={volver}
            testID="detalle-fuera-del-historial"
          />
        )}
      </View>
    );
  }

  if (!detalle) {
    return (
      <View style={[styles.centro, { backgroundColor: c.bg }]}>
        <EmptyState
          icon="wifi-off"
          title={t("We couldn't open the conversation")}
          description={error ?? t("Try again.")}
          action={{ label: t("Retry"), onPress: () => void cargar() }}
          testID="detalle-error-vacio"
        />
      </View>
    );
  }

  return <ConversacionDetalleContenido inicial={detalle} id={id} navigation={navigation} />;
}

function ConversacionDetalleContenido({
  inicial,
  id,
  navigation,
}: {
  inicial: ConversationDetail;
  id: string;
  navigation: Props["navigation"];
}) {
  const { c } = useKit();
  const insets = useSafeAreaInsets();
  const api = useAdminApi();
  const enfocada = useIsFocused();
  const { detalle, recargar } = useDetalleEnVivo(api, id, inicial, enfocada);

  const [respuesta, setRespuesta] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [accionEnCurso, setAccionEnCurso] = useState(false);
  const [ventanaVencida, setVentanaVencida] = useState(false);
  const [accionesAbiertas, setAccionesAbiertas] = useState(false);
  const [notasAbiertas, setNotasAbiertas] = useState(false);
  const [plantillasAbiertas, setPlantillasAbiertas] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  const nombre = nombreDelChat(detalle);
  const atiendePersona = detalle.escalation?.status === "asignada";
  const puedeResponder =
    detalle.status !== "closed" && (atiendePersona || (detalle.bot_paused && detalle.escalation == null));
  const hayMasAcciones =
    puedeResponder || Boolean(detalle.customer_id) || detalle.status === "escalated";

  function limpiarMensajes() {
    setError(null);
    setExito(null);
  }

  async function enviar() {
    const texto = respuesta.trim();
    if (!texto || enviando) return;
    limpiarMensajes();
    setEnviando(true);
    try {
      await responderConversacion(api, id, texto);
      setRespuesta("");
      setVentanaVencida(false);
      setExito(t("Message sent."));
      await recargar();
    } catch (fallo) {
      if (fallo instanceof AdminApiError && fallo.code === "window_expired") {
        setVentanaVencida(true);
      } else {
        setError(mensajeDeError(fallo, t("Couldn't send the message.")));
      }
    } finally {
      setEnviando(false);
    }
  }

  async function alternar() {
    if (accionEnCurso) return;
    limpiarMensajes();
    setAccionEnCurso(true);
    setAccionesAbiertas(false);
    try {
      await alternarBot(api, id);
      await recargar();
      setExito(detalle.bot_paused ? t("Agent resumed.") : t("Agent paused."));
    } catch (fallo) {
      setError(mensajeDeError(fallo, t("Couldn't change the agent's status.")));
    } finally {
      setAccionEnCurso(false);
    }
  }

  function resolver() {
    setAccionesAbiertas(false);
    Alert.alert(
      t("Resolve conversation"),
      t("The conversation will be closed and the customer will stop getting replies from the assistant."),
      [
        { text: t("Cancel"), style: "cancel" },
        {
          text: t("Resolve"),
          style: "destructive",
          onPress: () => {
            limpiarMensajes();
            setAccionEnCurso(true);
            void resolverConversacion(api, id)
              .then(async () => {
                await recargar();
                setExito(t("Conversation resolved."));
              })
              .catch((fallo: unknown) =>
                setError(mensajeDeError(fallo, t("Couldn't resolve the conversation."))),
              )
              .finally(() => setAccionEnCurso(false));
          },
        },
      ],
    );
  }

  async function tomar() {
    if (accionEnCurso) return;
    limpiarMensajes();
    setAccionEnCurso(true);
    try {
      await tomarConversacion(api, id);
      await recargar();
      setExito(t("You took over the conversation. The agent is paused in this chat."));
    } catch (fallo) {
      setError(mensajeDeError(fallo, t("Couldn't take over the conversation.")));
      if (fallo instanceof AdminApiError && fallo.code === "already_taken") {
        await recargar().catch(() => undefined);
      }
    } finally {
      setAccionEnCurso(false);
    }
  }

  function devolver() {
    Alert.alert(
      t("Hand back to agent"),
      t("The handoff to a person ends and the agent replies in this conversation again."),
      [
        { text: t("Cancel"), style: "cancel" },
        {
          text: t("Hand back to agent"),
          style: "destructive",
          onPress: () => {
            limpiarMensajes();
            setAccionEnCurso(true);
            void devolverAlAgente(api, id)
              .then(async () => {
                await recargar();
                setExito(t("The agent is handling this conversation again."));
              })
              .catch((fallo: unknown) =>
                setError(mensajeDeError(fallo, t("Couldn't hand it back to the agent."))),
              )
              .finally(() => setAccionEnCurso(false));
          },
        },
      ],
    );
  }

  async function guardarNota(texto: string) {
    await agregarNotaConversacion(api, id, texto);
    await recargar();
    setExito(t("Note saved."));
  }

  function abrirNotas() {
    setAccionesAbiertas(false);
    setNotasAbiertas(true);
  }

  function abrirPlantillas() {
    limpiarMensajes();
    setVentanaVencida(true);
    setPlantillasAbiertas(true);
  }

  function verFicha() {
    setAccionesAbiertas(false);
    if (!detalle.customer_id) return;
    navigation.navigate("ClienteDetalle", { id: detalle.customer_id, titulo: nombre });
  }

  return (
    <KeyboardAvoidingView
      style={[styles.raiz, { backgroundColor: c.bg }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ChatHeader
        detalle={detalle}
        onTomar={() => void tomar()}
        onDevolver={devolver}
        onAlternarAgente={() => void alternar()}
        onAbrirNotas={abrirNotas}
        onAbrirMas={() => setAccionesAbiertas(true)}
        hayMasAcciones={hayMasAcciones}
        notas={detalle.notes?.length ?? 0}
        ocupado={accionEnCurso}
      />

      {detalle.escalation ? (
        <View style={styles.ticket}>
          <TicketEscalacion detalle={detalle} />
        </View>
      ) : null}

      {error ? (
        <Text
          testID="detalle-error"
          accessibilityLiveRegion="polite"
          style={[shType.caption, styles.aviso, { color: c.statusDangerFg }]}
        >
          {error}
        </Text>
      ) : null}
      {exito ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[shType.caption, styles.aviso, { color: c.statusSuccessFg }]}
        >
          {exito}
        </Text>
      ) : null}

      <HiloMensajes mensajes={detalle.messages} />

      <View
        style={[
          styles.pie,
          {
            borderColor: c.borderSoft,
            paddingBottom: insets.bottom + shSpace[2],
          },
        ]}
      >
        {!puedeResponder ? (
          <View style={styles.sinComposer}>
            <Text style={[shType.caption, styles.textoSinComposer, { color: c.textSoft }]}>
              {detalle.status === "closed"
                ? t("This conversation is closed.")
                : detalle.escalation?.status === "pendiente"
                  ? t("Take over the conversation to reply as a person.")
                  : t("The agent is handling it. Pause the agent in the header to write.")}
            </Text>
          </View>
        ) : null}

        {ventanaVencida ? (
          <View style={[styles.avisoPlantilla, { backgroundColor: c.statusWarningBg, borderColor: c.statusWarningBorder }]}>
            <Text style={[shType.caption, { color: c.statusWarningFg }]}>
              {t("The 24 h window expired: WhatsApp only lets you reply with an approved template.")}
            </Text>
            <Button size="sm" variant="secondary" onPress={abrirPlantillas} testID="detalle-abrir-plantilla">
              {t("Choose template")}
            </Button>
          </View>
        ) : null}

        {puedeResponder ? (
          <Composer
            valor={respuesta}
            onChange={setRespuesta}
            onEnviar={() => void enviar()}
            enviando={enviando}
          />
        ) : null}
      </View>

      <SheetAcciones
        visible={accionesAbiertas}
        onClose={() => setAccionesAbiertas(false)}
        detalle={detalle}
        accionEnCurso={accionEnCurso}
        onResolver={resolver}
        onPlantilla={abrirPlantillas}
        onVerFicha={verFicha}
      />

      <NotasInternas
        visible={notasAbiertas}
        onClose={() => setNotasAbiertas(false)}
        notas={detalle.notes ?? []}
        onGuardar={guardarNota}
      />

      <SelectorPlantilla
        visible={plantillasAbiertas}
        onClose={() => setPlantillasAbiertas(false)}
        conversationId={id}
        onEnviado={() => {
          setVentanaVencida(false);
          setRespuesta("");
          setExito(t("Template sent."));
          void recargar();
        }}
      />
    </KeyboardAvoidingView>
  );
}

function SheetAcciones({
  visible,
  onClose,
  detalle,
  accionEnCurso,
  onResolver,
  onPlantilla,
  onVerFicha,
}: {
  visible: boolean;
  onClose: () => void;
  detalle: ConversationDetail;
  accionEnCurso: boolean;
  onResolver: () => void;
  onPlantilla: () => void;
  onVerFicha: () => void;
}) {
  const { c } = useKit();
  const puedeResponder =
    detalle.status !== "closed" &&
    (detalle.escalation?.status === "asignada" ||
      (detalle.bot_paused && detalle.escalation == null));

  return (
    <Sheet visible={visible} onClose={onClose} title={t("Conversation actions")} testID="sheet-acciones">
      {detalle.status === "escalated" ? (
        <Button
          variant="secondary"
          fullWidth
          iconLeft="check-circle-outline"
          onPress={onResolver}
          disabled={accionEnCurso}
          testID="detalle-resolver"
        >
          {t("Resolve conversation")}
        </Button>
      ) : null}
      {puedeResponder ? (
        <Button
          variant="secondary"
          fullWidth
          iconLeft="description"
          onPress={onPlantilla}
          testID="detalle-plantilla"
        >
          {t("Reply with template")}
        </Button>
      ) : null}
      {detalle.customer_id ? (
        <Button
          variant="secondary"
          fullWidth
          iconLeft="person"
          onPress={onVerFicha}
          testID="detalle-ver-ficha"
        >
          {t("View customer profile")}
        </Button>
      ) : null}
      <Text style={[shType.caption, { color: c.textSoft }]}>
        {detalle.bot_paused ? t("The agent is paused in this chat.") : t("The agent is active in this chat.")}
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1 },
  centro: { flex: 1, alignItems: "center", justifyContent: "center", gap: shSpace[2] },
  ticket: { paddingHorizontal: shSpace[3], paddingTop: shSpace[3] },
  aviso: { paddingHorizontal: shSpace[4], paddingTop: shSpace[1] },
  pie: { borderTopWidth: 1 },
  sinComposer: {
    flexDirection: "row",
    alignItems: "center",
    gap: shSpace[2],
    paddingHorizontal: shSpace[3],
    paddingTop: shSpace[2],
  },
  textoSinComposer: { flex: 1 },
  avisoPlantilla: {
    gap: shSpace[2],
    borderWidth: 1,
    borderRadius: 8,
    marginHorizontal: shSpace[3],
    marginTop: shSpace[2],
    padding: shSpace[3],
  },
});

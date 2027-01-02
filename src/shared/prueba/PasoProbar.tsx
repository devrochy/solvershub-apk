import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { AdminApiError } from "@core/api/admin";
import { useAdminApi } from "@core/session/use-admin-api";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import { Button, Chip, TextField, useKit } from "@shared/ui";
import { cargarPrueba, cerrarPrueba, enviarPrueba, reiniciarPrueba, type DestinoDePrueba, type TurnoDePrueba } from "./api";
import { t as i18nT } from "@/core/i18n";

export interface PasoProbarProps {
  /** Conexión de pruebas (bienvenida) o borrador del agente (Nuevo agente). */
  destino: DestinoDePrueba;
  nombre: string;
  sugerencias: readonly string[];
  /** El agente respondió y el turno no pasó a una persona: cuenta como prueba. */
  alRecibir?: (turnos: TurnoDePrueba[]) => void;
  /** Prefijo de los testID (`onb` en la bienvenida, `asistente` en Nuevo agente). */
  prefijo?: string;
}

/**
 * Chat de prueba real de la estación 5 (HU-APP-23; antes dentro de `RecorridoScreen`): habla con el agente por
 * `/admin/playground`. Las frases sugeridas se tocan para enviarlas y «Empezar de nuevo» limpia la conversación.
 */
export function PasoProbar({ destino, nombre, sugerencias, alRecibir, prefijo = "prueba" }: PasoProbarProps) {
  const api = useAdminApi();
  const { c, tonos } = useKit();
  const [turnos, setTurnos] = useState<TurnoDePrueba[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  // El historial del servidor trae los dos lados; lo que se está enviando se muestra mientras llega la respuesta.
  const [pendiente, setPendiente] = useState<string | null>(null);
  const clave = JSON.stringify(destino);

  useEffect(() => {
    let vivo = true;
    const d = JSON.parse(clave) as DestinoDePrueba;
    cargarPrueba(api, d)
      .then((t) => {
        if (vivo) setTurnos(t);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      void cerrarPrueba(api, d).catch(() => undefined);
    };
  }, [api, clave]);

  async function enviar(mensaje: string) {
    const limpio = mensaje.trim();
    if (!limpio || enviando) return;
    setEnviando(true);
    setAviso(null);
    setTexto("");
    setPendiente(limpio);
    try {
      const respuesta = await enviarPrueba(api, destino, limpio);
      const t = await cargarPrueba(api, destino);
      setTurnos(t);
      // Solo cuenta una respuesta del agente: si pasó a una persona (falló el modelo, p. ej.) no hubo prueba.
      // El historial no guarda `escalated`: lo dice la respuesta del envío.
      if (!respuesta?.escalated) alRecibir?.(t);
    } catch (e) {
      setTexto(limpio);
      setAviso(e instanceof AdminApiError ? e.message : i18nT("We couldn't send your message. Try again."));
    } finally {
      setPendiente(null);
      setEnviando(false);
    }
  }

  return (
    <View style={styles.bloque}>
      <Text style={[shType.body, { color: c.textMuted }]}>
        {i18nT("Message {nombre} the way a customer would. It's a test chat: no one else sees it.", { nombre })}
      </Text>
      <View style={styles.chips}>
        {sugerencias.map((s) => (
          <Chip key={s} titulo={s} rol="button" elegido={false} onPress={() => void enviar(s)} testID={`${prefijo}-prueba-${s}`} />
        ))}
      </View>
      <View style={styles.bloque} testID={`${prefijo}-chat`}>
        {turnos.map((t, i) =>
          t.role === "user" ? (
            <BurbujaMia key={i} texto={t.content} />
          ) : (
            <View
              key={i}
              style={[styles.burbuja, { borderColor: c.border, backgroundColor: c.surface2 }]}
              accessible
              accessibilityLabel={`${nombre}: ${t.content}`}
            >
              <Text style={[shType.body, { color: c.text }]}>{t.content}</Text>
            </View>
          ),
        )}
        {pendiente ? <BurbujaMia texto={pendiente} /> : null}
        {enviando ? <ActivityIndicator accessibilityLabel={i18nT("{nombre} is typing", { nombre })} /> : null}
      </View>
      {aviso ? (
        <Text style={[shType.body, { color: tonos.danger.fg }]} accessibilityRole="alert">
          {aviso}
        </Text>
      ) : null}
      <TextField
        testID={`${prefijo}-prueba-texto`}
        accessibilityLabel={i18nT("Test message")}
        placeholder={i18nT("Type a message")}
        value={texto}
        onChangeText={setTexto}
        returnKeyType="send"
        onSubmitEditing={() => void enviar(texto)}
      />
      <View style={styles.acciones}>
        <Button testID={`${prefijo}-prueba-enviar`} onPress={() => void enviar(texto)} loading={enviando} disabled={!texto.trim()}>
          {i18nT("Send")}
        </Button>
        <Button
          variant="ghost"
          onPress={() => {
            void reiniciarPrueba(api, destino)
              .then(() => {
                setTurnos([]);
              })
              .catch(() => undefined);
          }}
          disabled={enviando || turnos.length === 0}
        >
          {i18nT("Start over")}
        </Button>
      </View>
    </View>
  );
}

function BurbujaMia({ texto }: { texto: string }) {
  const { c } = useKit();
  return (
    <View style={[styles.burbuja, styles.mia, { borderColor: c.link }]} accessible accessibilityLabel={i18nT("You: {texto}", { texto })}>
      <Text style={[shType.body, { color: c.text }]}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bloque: { gap: shSpace[3] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: shSpace[2] },
  acciones: { flexDirection: "row", gap: shSpace[2], alignItems: "center" },
  mia: { alignSelf: "flex-end", maxWidth: "85%" },
  burbuja: { padding: shSpace[3], borderWidth: 1, borderRadius: shRadius.md },
});

import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { AdminApiError, type ClienteAdmin } from "@core/api/admin";
import { useTheme } from "@core/theme/theme-context";
import { Sheet } from "@shared/ui/Sheet";
import { confirmarPedido, rechazarPedido, type OrderOut } from "../api";
import { explicacionDeConfirmar } from "../confirmar-pedido";
import { ContactoDelComprador } from "./ContactoDelComprador";

/**
 * Confirmar o rechazar un pedido de la tienda (HU-TDA-13). Exige conexión: en cola podría llegar cuando el pedido
 * ya venció y sus productos se vendieron.
 */
export function PedidoPorConfirmarModal({
  pedido,
  api,
  alCerrar,
  alResolver,
}: {
  pedido: OrderOut;
  api: ClienteAdmin;
  alCerrar: () => void;
  /** La lista se vuelve a cargar; con `cerrar`, el pedido quedó resuelto. */
  alResolver: (cerrar: boolean) => void;
}) {
  const { colores } = useTheme();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reabrir = Boolean(pedido.can_reopen_and_confirm);
  const bloqueado = enviando || (rechazando && !motivo.trim());

  async function enviar() {
    setError(null);
    setEnviando(true);
    try {
      if (rechazando) await rechazarPedido(api, pedido.id, motivo.trim());
      else await confirmarPedido(api, pedido.id, reabrir);
      alResolver(true);
    } catch (e) {
      const deLaApi = e instanceof AdminApiError;
      setError(deLaApi ? e.message : "Necesitas conexión para confirmar o rechazar un pedido. Inténtalo de nuevo.");
      if (deLaApi && e.status === 409) {
        setRechazando(false);
        alResolver(false); // alguien llegó antes o venció: se muestra cómo quedó
      }
    } finally {
      setEnviando(false);
    }
  }

  const principal = rechazando ? "Rechazar pedido" : reabrir ? "Reabrir y confirmar" : "Confirmar pedido";
  return (
    <Sheet
      visible
      onClose={alCerrar}
      title={`Pedido ${pedido.public_order_number}`}
      description={rechazando ? "El pedido queda cancelado y sus productos vuelven al inventario." : explicacionDeConfirmar(pedido)}
      footer={
        <View style={styles.botones}>
          {pedido.awaiting_confirmation ? (
            <Pressable
              testID={rechazando ? "pedido-volver" : "pedido-rechazar"}
              accessibilityRole="button"
              disabled={enviando}
              onPress={() => setRechazando(!rechazando)}
              style={styles.boton}
            >
              <Text style={{ color: rechazando ? colores.textoSuave : colores.peligro }}>{rechazando ? "Volver" : "Rechazar"}</Text>
            </Pressable>
          ) : null}
          <Pressable
            testID="pedido-enviar"
            accessibilityRole="button"
            accessibilityState={{ disabled: bloqueado }}
            disabled={bloqueado}
            onPress={() => void enviar()}
            style={[styles.boton, { backgroundColor: colores.primario, opacity: bloqueado ? 0.5 : 1 }]}
          >
            {enviando ? (
              <ActivityIndicator color={colores.sobrePrimario} />
            ) : (
              <Text style={{ color: colores.sobrePrimario, fontWeight: "700" }}>{principal}</Text>
            )}
          </Pressable>
        </View>
      }
    >
      <View style={{ gap: 10 }}>
        <Text style={{ color: colores.texto }}>
          {pedido.delivery_full_name ?? pedido.customer_name ?? "Sin destinatario"} · ${pedido.total}
        </Text>
        {pedido.delivery_address ? <Text style={{ color: colores.textoSuave }}>{pedido.delivery_address}</Text> : null}
        <ContactoDelComprador pedidoId={pedido.id} api={api} />
        {pedido.line_items.map((l, i) => (
          <Text key={`${l.name}-${i}`} style={{ color: colores.texto }}>
            {l.quantity} × {l.name}
          </Text>
        ))}
        {rechazando ? (
          <TextInput
            testID="pedido-motivo"
            accessibilityLabel="Motivo del rechazo"
            value={motivo}
            onChangeText={setMotivo}
            maxLength={300}
            placeholder="Motivo. Por ejemplo: no hacemos entregas en esa zona."
            placeholderTextColor={colores.textoSuave}
            style={[styles.campo, { borderColor: colores.borde, color: colores.texto }]}
          />
        ) : null}
        {error ? (
          <Text testID="pedido-error" accessibilityRole="alert" style={{ color: colores.peligro }}>
            {error}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  botones: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 12 },
  boton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 8 },
  campo: { borderWidth: 1, borderRadius: 8, padding: 10, minHeight: 44 },
});

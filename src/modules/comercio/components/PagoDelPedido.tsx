import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import type { ClienteAdmin } from "@core/api/admin";
import { useTheme } from "@core/theme/theme-context";
import { formatearCop } from "@shared/domain/formato-clientes";
import { Badge, Button } from "@shared/ui";
import { cargarComprobantes, type ComprobantesOut, type OrderOut } from "../api";
import {
  datosLeidos,
  DECISIONES_DE_PAGO,
  decisionesDePago,
  efectoDeLaDecision,
  explicacionDelPago,
  motivosEnPalabras,
  pedidoCerrado,
  RESULTADO,
  type AccionDePago,
  type DecisionDePago,
} from "../pedido";
import { ConMotivo } from "./ConMotivo";

export type ResolverPago = (accion: AccionDePago, nota?: string, comprobante?: string) => void;

/** Salidas de un pago por resolver (HU-TDA-06). El dinero se devuelve en la pasarela o el banco, no aquí. */
export function PagoPorResolver({ pedido, enviando, resolver }: { pedido: OrderOut; enviando: boolean; resolver: ResolverPago }) {
  const { colores } = useTheme();
  const [decision, setDecision] = useState<DecisionDePago | null>(null);
  const opciones = decisionesDePago(pedido);
  if (opciones.length === 0) return null;
  if (decision) {
    return (
      <ConMotivo
        testID="pago"
        etiqueta="Motivo"
        efecto={efectoDeLaDecision(decision, pedido)}
        ejemplo={DECISIONES_DE_PAGO[decision].ejemplo}
        boton={DECISIONES_DE_PAGO[decision].label}
        enviando={enviando}
        destructivo={decision !== "aceptar_pago"}
        alEnviar={(nota) => resolver(decision, nota)}
        alVolver={() => setDecision(null)}
      />
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colores.texto }}>{explicacionDelPago(pedido)}</Text>
      {opciones.map((d) => (
        <Button key={d} testID={`pago-${d}`} variant="secondary" fullWidth disabled={enviando} onPress={() => setDecision(d)}>
          {DECISIONES_DE_PAGO[d].label}
        </Button>
      ))}
    </View>
  );
}

/** El comprobante de una transferencia (HU-COM-22): la foto, lo que se leyó y, si está en revisión, la decisión. */
export function ComprobanteDelPedido({
  pedido,
  api,
  puedeEscribir,
  enviando,
  resolver,
}: {
  pedido: OrderOut;
  api: ClienteAdmin;
  puedeEscribir: boolean;
  enviando: boolean;
  resolver: ResolverPago;
}) {
  const { colores } = useTheme();
  const [datos, setDatos] = useState<ComprobantesOut | "cargando" | "error">("cargando");
  const [intento, setIntento] = useState(0);
  const [rechazando, setRechazando] = useState(false);
  const [marcando, setMarcando] = useState(false);

  useEffect(() => {
    let vigente = true;
    cargarComprobantes(api, pedido.id).then(
      (d) => vigente && setDatos(d),
      () => vigente && setDatos("error"),
    );
    return () => {
      vigente = false;
    };
  }, [api, pedido.id, intento]);

  const texto = { color: colores.texto };
  const suave = { color: colores.textoSuave };
  if (datos === "cargando") return <ActivityIndicator accessibilityLabel="Cargando el comprobante" />;
  if (datos === "error") {
    return (
      <View style={{ gap: 8 }}>
        <Text style={suave}>No pudimos cargar el comprobante. Revisa tu conexión.</Text>
        <Button
          testID="comprobante-reintentar"
          variant="secondary"
          onPress={() => {
            setDatos("cargando");
            setIntento((n) => n + 1);
          }}
        >
          Reintentar
        </Button>
      </View>
    );
  }

  const pagado = datos.payment_status === "pagado";
  const devuelto = datos.payment_status === "devuelto";
  const puedeDecidir = puedeEscribir && !pagado && !devuelto && !pedidoCerrado(pedido.status);
  // El que espera decisión manda: si después llegó otro que no sirvió, el pago sigue en revisión por el primero.
  // Ya pagado no: al confirmar uno, el servidor no cierra los demás.
  const ultimo = (pagado ? undefined : datos.items.find((c) => c.status === "en_revision")) ?? datos.items[0];

  if (!ultimo) {
    if (marcando) {
      return (
        <ConMotivo
          testID="marcar-pagado"
          etiqueta="Motivo"
          efecto="El pago está en revisión: escribe cómo lo verificaste."
          ejemplo="Por ejemplo: la transferencia aparece en el banco."
          boton="Marcar pagado"
          enviando={enviando}
          destructivo={false}
          alEnviar={(nota) => resolver("marcar_pagado", nota)}
          alVolver={() => setMarcando(false)}
        />
      );
    }
    const confirmarPago = () =>
      Alert.alert(
        "¿Marcar el pedido como pagado?",
        "Úsalo si verificaste la transferencia en tu banco. El agente le podrá decir al cliente que su pago quedó confirmado.",
        [
          { text: "Volver", style: "cancel" },
          { text: "Marcar pagado", onPress: () => resolver("marcar_pagado") },
        ],
        { cancelable: true },
      );
    return (
      <View style={{ gap: 8 }}>
        <Text style={suave}>
          {devuelto
            ? "El pago se devolvió. No hay comprobante."
            : pagado
              ? "El pago se marcó a mano, sin comprobante."
              : "Aún no llega un comprobante. El agente lo pide cuando el cliente dice que transfirió."}
        </Text>
        {puedeDecidir ? (
          <Button testID="comprobante-marcar-pagado" variant="secondary" loading={enviando}
            // Con el pago en revisión el servidor exige el motivo.
            onPress={datos.payment_status === "en_revision" ? () => setMarcando(true) : confirmarPago}
          >
            Marcar pagado
          </Button>
        ) : null}
      </View>
    );
  }

  const url = ultimo.image_url;
  const leidos = datosLeidos(ultimo.extracted, formatearCop);
  const enRevision = ultimo.status === "en_revision";
  return (
    <View testID="comprobante" style={{ gap: 10 }}>
      <Badge {...RESULTADO[ultimo.status]} />
      {datos.items.length > 1 ? <Text style={suave}>{`Este pedido tiene ${datos.items.length} comprobantes`}</Text> : null}
      {url ? (
        <Pressable accessibilityRole="link" accessibilityLabel="Abrir la foto del comprobante" onPress={() => void Linking.openURL(url)}>
          <Image source={{ uri: url }} resizeMode="contain" style={[styles.foto, { borderColor: colores.borde }]} />
        </Pressable>
      ) : (
        <Text style={suave}>La foto ya no está disponible.</Text>
      )}
      {leidos.length === 0 ? <Text style={suave}>No se leyeron datos del comprobante.</Text> : null}
      {leidos.map((d) => (
        <Text key={d.label} style={texto}>{`${d.label}: ${d.valor}`}</Text>
      ))}
      {motivosEnPalabras(ultimo.match).map((m) => (
        <Text key={m} style={texto}>{`• ${m}`}</Text>
      ))}
      {ultimo.review_note ? <Text style={suave}>{`Nota: ${ultimo.review_note}`}</Text> : null}
      {puedeDecidir && enRevision && rechazando ? (
        <ConMotivo
          testID="comprobante"
          etiqueta="Motivo del rechazo"
          ejemplo="Por ejemplo: el monto no coincide con el pedido."
          boton="Rechazar comprobante"
          enviando={enviando}
          alEnviar={(nota) => resolver("rechazar", nota, ultimo.id)}
          alVolver={() => setRechazando(false)}
        />
      ) : puedeDecidir && enRevision ? (
        <View style={styles.botones}>
          <Button testID="comprobante-confirmar" loading={enviando} onPress={() => resolver("confirmar", "", ultimo.id)}>
            Confirmar pago
          </Button>
          <Button testID="comprobante-rechazar" variant="secondary" disabled={enviando} onPress={() => setRechazando(true)}>
            Rechazar
          </Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  foto: { width: "100%", height: 260, borderWidth: 1, borderRadius: 8 },
  botones: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { AdminApiError, type ClienteAdmin } from "@core/api/admin";
import { useTheme } from "@core/theme/theme-context";
import { shType } from "@core/theme/tokens";
import { baseActual } from "@data/bootstrap";
import { formatearCop, formatearFechaHora } from "@shared/domain/formato-clientes";
import { emitirNavegacion } from "@shared/navegacion-evento";
import { Badge, Button } from "@shared/ui";
import { Sheet } from "@shared/ui/Sheet";
import { cargarPedido, confirmarPedido, rechazarPedido, resolverPago, type OrderDetailOut, type OrderOut } from "../api";
import { esperaConfirmacion, explicacionDeConfirmar } from "../confirmar-pedido";
import { cambiarEstadoPedidoConOffline } from "../offline";
import {
  etiquetaDelPago,
  etiquetaDelPedido,
  formaDeEntrega,
  metodoDePago,
  nombreDelCliente,
  origenDelPedido,
  otrosCambios,
  pedidoCerrado,
  siguientePaso,
  type CambioDeEstado,
} from "../pedido";
import { ConMotivo } from "./ConMotivo";
import { ContactoDelComprador } from "./ContactoDelComprador";
import { ComprobanteDelPedido, PagoPorResolver, type ResolverPago } from "./PagoDelPedido";

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  const { colores } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text accessibilityRole="header" style={[shType.label, { color: colores.textoSuave }]}>
        {titulo}
      </Text>
      {children}
    </View>
  );
}

/**
 * Un pedido abierto, venga del asistente, del mostrador o de la tienda: qué pidió, a dónde va, cómo paga y un solo
 * botón con el paso siguiente. Confirmar y resolver pagos exigen conexión: en cola podrían llegar cuando el pedido ya
 * venció. Los demás cambios de estado sí se encolan (ADR-0097).
 */
export function PedidoDetalleSheet({
  pedidoId,
  inicial,
  api,
  puedeEscribir,
  puedeVerClientes,
  alCerrar,
  alCambiar,
}: {
  pedidoId: string;
  /** El de la lista, si ya está cargado: se ve mientras llega el detalle. Un aviso puede traer uno que no está. */
  inicial?: OrderOut;
  api: ClienteAdmin;
  puedeEscribir: boolean;
  puedeVerClientes: boolean;
  alCerrar: () => void;
  /** Algo cambió en el servidor: la lista se vuelve a cargar. */
  alCambiar: () => void;
}) {
  const { colores } = useTheme();
  const [detalle, setDetalle] = useState<OrderDetailOut | "cargando" | "error">("cargando");
  const [noExiste, setNoExiste] = useState(false);
  const [version, setVersion] = useState(0);
  const [rechazando, setRechazando] = useState(false);
  const [masAcciones, setMasAcciones] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // El estado tarda un render en deshabilitar los botones: esto frena el doble toque.
  const ocupado = useRef(false);
  const enPantalla = useRef(true);
  useEffect(() => {
    enPantalla.current = true;
    return () => {
      enPantalla.current = false;
    };
  }, []);

  const leer = useCallback(async (): Promise<boolean> => {
    try {
      const d = await cargarPedido(api, pedidoId);
      setDetalle(d);
      setVersion((n) => n + 1);
      return true;
    } catch (e) {
      if (e instanceof AdminApiError && e.status === 404) setNoExiste(true);
      return false;
    }
  }, [api, pedidoId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial: los setState ocurren después del await (no síncronos)
    void leer().then((ok) => {
      if (!ok) setDetalle("error");
    });
  }, [leer]);

  const cargado = typeof detalle === "string" ? null : detalle;
  const pedido: OrderOut | undefined = cargado ?? inicial;
  const texto = { color: colores.texto };
  const suave = { color: colores.textoSuave };
  const cargando = detalle === "cargando";
  /** Sin el detalle no hay acciones: la lista puede estar vieja y el servidor aceptaría devolver un pedido ya entregado. */
  const puedeActuar = puedeEscribir && !cargando && !noExiste;
  const reintentar = () => {
    setDetalle("cargando");
    void leer().then((ok) => {
      if (!ok) setDetalle("error");
    });
  };
  const sinCargar =
    detalle === "error" ? (
      <View testID="pedido-sin-cargar" style={{ gap: 8 }}>
        <Text style={suave}>
          {noExiste ? "No encontramos este pedido." : pedido ? "No pudimos actualizar este pedido: puede haber cambiado." : "No pudimos cargar el pedido. Revisa tu conexión."}
        </Text>
        {noExiste ? null : (
          <Button testID="pedido-reintentar" variant="secondary" disabled={enviando} onPress={reintentar}>
            Reintentar
          </Button>
        )}
      </View>
    ) : null;

  if (!pedido) {
    return (
      <Sheet visible testID="pedido-detalle" onClose={alCerrar} title="Pedido">
        {sinCargar ?? <ActivityIndicator accessibilityLabel="Cargando el pedido" />}
      </Sheet>
    );
  }

  async function ejecutar(accion: () => Promise<"ok" | "encolado" | void>, sinConexion: string) {
    if (ocupado.current) return;
    ocupado.current = true;
    setError(null);
    setEnviando(true);
    try {
      if ((await accion()) === "encolado") {
        Alert.alert("Sin conexión", "El cambio quedó encolado y se sincronizará al reconectar.");
        alCerrar();
        return;
      }
      alCambiar();
      setRechazando(false);
      setMasAcciones(false);
      // Sin el pedido al día se ofrecería otra vez lo que ya se hizo.
      if (!(await leer())) alCerrar();
    } catch (e) {
      const deLaApi = e instanceof AdminApiError;
      const mensaje = deLaApi ? e.message : sinConexion;
      setError(mensaje);
      // Cerró la hoja a mitad del envío: sin esto creería que el cambio quedó.
      if (!enPantalla.current) Alert.alert(`Pedido ${pedido?.public_order_number}`, mensaje);
      if (deLaApi && e.status === 409) {
        // Alguien llegó antes o venció: se muestra cómo quedó.
        setRechazando(false);
        alCambiar();
        await leer();
      }
    } finally {
      ocupado.current = false;
      setEnviando(false);
    }
  }

  const { id, public_order_number: numero } = pedido;
  const reabrir = Boolean(pedido.can_reopen_and_confirm);
  const porConfirmar = puedeEscribir && esperaConfirmacion(pedido);
  const paso = puedeEscribir ? siguientePaso(pedido) : null;
  const cambios = puedeActuar ? otrosCambios(pedido) : [];
  const necesitaRed = "Necesitas conexión para confirmar o rechazar un pedido. Inténtalo de nuevo.";

  const cambiar = (c: CambioDeEstado) => {
    const hacer = () =>
      void ejecutar(async () => {
        const red = await NetInfo.fetch();
        return cambiarEstadoPedidoConOffline(baseActual(), api, id, c.estado, red.isConnected !== false, numero);
      }, "No pudimos cambiar el pedido. Revisa tu conexión e inténtalo de nuevo.");
    if (c.estado !== "cancelado") return hacer();
    Alert.alert(
      `¿Cancelar el pedido ${numero}?`,
      "Deja de contar como venta. Si el cliente ya pagó, la devolución se hace por fuera de la app.",
      [
        { text: "No, dejarlo", style: "cancel" },
        { text: "Cancelar el pedido", style: "destructive", onPress: hacer },
      ],
      { cancelable: true },
    );
  };

  const resolver: ResolverPago = (accion, nota = "", comprobante) =>
    void ejecutar(
      () => resolverPago(api, id, { accion, nota, proof_id: comprobante ?? null }),
      "Necesitas conexión para resolver el pago. Inténtalo de nuevo.",
    );

  const verCliente = () => {
    alCerrar();
    emitirNavegacion({ tab: "conversaciones", pestana: "leads", cliente: pedido.customer_id });
  };

  const nombre = nombreDelCliente(pedido);
  const origen = origenDelPedido(pedido.origin);
  const cerrado = pedidoCerrado(pedido.status);
  const otros = pedido.total - pedido.line_items.reduce((suma, l) => suma + l.quantity * l.unit_price, 0);
  const direccion = [pedido.delivery_address, cargado?.delivery_city].filter(Boolean).join(", ");
  const conBotones = !noExiste && !rechazando && (porConfirmar || paso !== null);

  return (
    <Sheet
      visible
      testID="pedido-detalle"
      onClose={alCerrar}
      title={`Pedido ${numero}`}
      description={formatearFechaHora(pedido.created_at)}
      footer={
        error || conBotones ? (
          <View style={styles.pie}>
            {error ? (
              <Text testID="pedido-error" accessibilityRole="alert" style={{ color: colores.peligro }}>
                {error}
              </Text>
            ) : null}
            {conBotones ? (
              <View style={styles.botones}>
                {porConfirmar && pedido.awaiting_confirmation ? (
                  <Button testID="pedido-rechazar" variant="secondary" disabled={enviando || cargando} onPress={() => setRechazando(true)}>
                    Rechazar
                  </Button>
                ) : null}
                {porConfirmar ? (
                  <Button testID="pedido-enviar" loading={enviando} disabled={cargando} onPress={() => void ejecutar(() => confirmarPedido(api, id, reabrir), necesitaRed)}>
                    {reabrir ? "Reabrir y confirmar" : "Confirmar pedido"}
                  </Button>
                ) : paso ? (
                  <Button testID="pedido-siguiente" loading={enviando} disabled={cargando} onPress={() => cambiar(paso)}>
                    {paso.label}
                  </Button>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : undefined
      }
    >
      <View style={{ gap: 18 }}>
        <View style={styles.etiquetas}>
          <Badge {...etiquetaDelPedido(pedido)} />
          <Badge {...etiquetaDelPago(pedido.payment_status)} />
          {origen ? <Badge label={origen} /> : null}
        </View>
        {sinCargar}

        {rechazando ? (
          <Bloque titulo="Rechazar el pedido">
            <ConMotivo
              testID="pedido-rechazo"
              etiqueta="Motivo del rechazo"
              efecto="El pedido queda cancelado y sus productos vuelven al inventario."
              ejemplo="Por ejemplo: no hacemos entregas en esa zona."
              boton="Rechazar pedido"
              enviando={enviando}
              alEnviar={(motivo) => void ejecutar(() => rechazarPedido(api, id, motivo), necesitaRed)}
              alVolver={() => setRechazando(false)}
            />
          </Bloque>
        ) : porConfirmar ? (
          <Text style={texto}>{explicacionDeConfirmar(pedido)}</Text>
        ) : null}
        {pedido.confirmed_at && !cerrado ? <Text style={suave}>{`Confirmado: ${formatearFechaHora(pedido.confirmed_at)}`}</Text> : null}
        {cerrado && pedido.status_reason ? <Text style={texto}>{`Motivo del cierre: ${pedido.status_reason}`}</Text> : null}

        <Bloque titulo={pedido.origin === "tienda" ? "Comprador" : "Cliente"}>
          <Text style={texto}>{nombre}</Text>
          {pedido.origin === "tienda" ? <ContactoDelComprador detalle={detalle} /> : null}
          {puedeVerClientes && cargado?.customer_visible ? (
            <Button testID="pedido-ver-cliente" variant="link" onPress={verCliente}>
              Ver la ficha del cliente
            </Button>
          ) : null}
        </Bloque>

        <Bloque titulo="Productos">
          {pedido.line_items.length === 0 ? <Text style={suave}>El pedido no tiene productos.</Text> : null}
          {pedido.line_items.map((l, i) => (
            <View key={`${l.name}-${i}`} style={styles.linea}>
              <Text style={[texto, styles.crece]}>
                {`${l.quantity} × ${l.name}${l.quantity > 1 ? ` (${formatearCop(l.unit_price)} c/u)` : ""}`}
              </Text>
              <Text style={texto}>{formatearCop(l.quantity * l.unit_price)}</Text>
            </View>
          ))}
          {Math.abs(otros) >= 1 ? (
            <View style={styles.linea}>
              <Text style={[suave, styles.crece]}>{otros > 0 ? "Envío y otros cargos" : "Descuentos"}</Text>
              <Text style={texto}>{formatearCop(otros)}</Text>
            </View>
          ) : null}
          <View style={[styles.linea, styles.total, { borderTopColor: colores.borde }]}>
            <Text style={[shType.label, texto, styles.crece]}>Total</Text>
            <Text testID="pedido-total" style={[shType.label, texto]}>{formatearCop(pedido.total)}</Text>
          </View>
        </Bloque>

        <Bloque titulo="Entrega">
          <Text style={texto}>{`${formaDeEntrega(pedido.delivery_method)}${direccion ? `: ${direccion}` : ""}`}</Text>
          {pedido.delivery_full_name && pedido.delivery_full_name !== nombre ? (
            <Text style={suave}>{`Recibe ${pedido.delivery_full_name}`}</Text>
          ) : null}
        </Bloque>

        <Bloque titulo="Pago">
          <Text style={texto}>{metodoDePago(pedido.payment_method)}</Text>
          {puedeActuar ? <PagoPorResolver key={version} pedido={pedido} enviando={enviando} resolver={resolver} /> : null}
        </Bloque>

        {pedido.payment_method === "transferencia" ? (
          <Bloque titulo="Comprobante">
            {cargando ? (
              <ActivityIndicator accessibilityLabel="Cargando el comprobante" />
            ) : (
              <ComprobanteDelPedido key={version} pedido={pedido} api={api} puedeEscribir={puedeActuar} enviando={enviando} resolver={resolver} />
            )}
          </Bloque>
        ) : null}

        {cambios.length > 0 && !rechazando ? (
          <View style={{ gap: 8 }}>
            <Button
              testID="pedido-mas-acciones"
              variant="ghost"
              iconRight={masAcciones ? "expand-less" : "expand-more"}
              onPress={() => setMasAcciones(!masAcciones)}
            >
              Más acciones
            </Button>
            {masAcciones
              ? cambios.map((c) => (
                  <Button
                    key={c.estado}
                    testID={`pedido-a-${c.estado}`}
                    variant={c.estado === "cancelado" ? "danger" : "secondary"}
                    fullWidth
                    disabled={enviando}
                    onPress={() => cambiar(c)}
                  >
                    {c.label}
                  </Button>
                ))
              : null}
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  pie: { flex: 1, gap: 10 },
  botones: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 12 },
  etiquetas: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  linea: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  crece: { flex: 1 },
  total: { borderTopWidth: 1, paddingTop: 8, marginTop: 2 },
});

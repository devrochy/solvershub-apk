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
import {
  cancelarPedido,
  cargarPedido,
  confirmarPedido,
  devolverProductos,
  rechazarPedido,
  registrarCobro,
  resolverPago,
  type OrderDetailOut,
  type OrderOut,
} from "../api";
import { useClaveDeIntento } from "../clave-de-intento";
import { motivoDelCierre, sePuedeCobrar, sePuedeDevolver } from "../cobro-y-devolucion";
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
import { CancelarPedido, DevolverProductos, HistoriaDeDevoluciones, RegistrarPago } from "./CobroYDevolucion";
import { ConMotivo } from "./ConMotivo";
import { ContactoDelComprador } from "./ContactoDelComprador";
import { ComprobanteDelPedido, PagoPorResolver, type ResolverPago } from "./PagoDelPedido";
import { t } from "@/core/i18n";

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
 * botón con el paso siguiente. Confirmar, cancelar, devolver, cobrar y resolver pagos exigen conexión: en cola podrían
 * llegar cuando el pedido ya cambió. Los demás cambios de estado sí se encolan (ADR-0097).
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
  /** Mientras se llena, ocupa la hoja en lugar del pedido. */
  const [formulario, setFormulario] = useState<"cobrar" | "cancelar" | "devolver" | null>(null);
  const clave = useClaveDeIntento();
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
          {noExiste ? t("We couldn't find this order.") : pedido ? t("We couldn't update this order: it may have changed.") : t("We couldn't load the order. Check your connection.")}
        </Text>
        {noExiste ? null : (
          <Button testID="pedido-reintentar" variant="secondary" disabled={enviando} onPress={reintentar}>
            {t("Retry")}
          </Button>
        )}
      </View>
    ) : null;

  if (!pedido) {
    return (
      <Sheet visible testID="pedido-detalle" onClose={alCerrar} title={t("Order")}>
        {sinCargar ?? <ActivityIndicator accessibilityLabel={t("Loading the order")} />}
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
        Alert.alert(t("No connection"), t("The change was queued and will sync when you reconnect."));
        alCerrar();
        return;
      }
      alCambiar();
      setRechazando(false);
      setFormulario(null);
      setMasAcciones(false);
      // Sin el pedido al día se ofrecería otra vez lo que ya se hizo.
      if (!(await leer())) alCerrar();
    } catch (e) {
      const deLaApi = e instanceof AdminApiError;
      const mensaje = deLaApi ? e.message : sinConexion;
      setError(mensaje);
      // Cerró la hoja a mitad del envío: sin esto creería que el cambio quedó.
      if (!enPantalla.current) Alert.alert(t("Order {public_order_number}", { public_order_number: pedido?.public_order_number }), mensaje);
      if (deLaApi && e.status === 409) {
        // Alguien llegó antes o venció: se muestra cómo quedó.
        setRechazando(false);
        setFormulario(null);
        alCambiar();
        await leer();
      } else if (deLaApi && e.status === 400 && formulario) {
        // Datos que ya no valen (otra persona devolvió antes): el formulario sigue abierto, con lo que queda al día.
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
  // Cancelar avisa de la factura y del dinero por devolver: sin el detalle al día no se ofrece.
  const cambios = puedeActuar ? otrosCambios(pedido).filter((c) => cargado || c.estado !== "cancelado") : [];
  const necesitaRed = t("You need a connection to confirm or reject an order. Try again.");

  const abrir = (f: typeof formulario) => {
    setError(null);
    setFormulario(f);
  };
  /** Con la misma clave mientras no cambie lo que se envía; confirmado, el siguiente intento es otra operación. */
  const registrar = <C,>(hacer: (api: ClienteAdmin, id: string, cuerpo: C, clave: string) => Promise<void>, cuerpo: C) =>
    void ejecutar(async () => {
      await hacer(api, id, cuerpo, clave.para(JSON.stringify([formulario, cuerpo])));
      clave.soltar();
    }, t("No connection to the server. Try again."));

  const cambiar = (c: CambioDeEstado) =>
    c.estado === "cancelado"
      ? abrir("cancelar")
      : void ejecutar(async () => {
          const red = await NetInfo.fetch();
          return cambiarEstadoPedidoConOffline(baseActual(), api, id, c.estado, red.isConnected !== false, numero);
        }, t("We couldn't change the order. Check your connection and try again."));

  const resolver: ResolverPago = (accion, nota = "", comprobante) =>
    void ejecutar(
      () => resolverPago(api, id, { accion, nota, proof_id: comprobante ?? null }),
      t("You need a connection to resolve the payment. Try again."),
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

  const avisoDeError = error ? (
    <Text testID="pedido-error" accessibilityRole="alert" style={{ color: colores.peligro }}>
      {error}
    </Text>
  ) : null;

  if (formulario) {
    const comun = { enviando, alVolver: () => abrir(null) };
    return (
      <Sheet visible testID="pedido-detalle" onClose={alCerrar} title={t("Order {numero}||pedido", { numero })} seccion={formulario} footer={avisoDeError ?? undefined}>
        {formulario === "cobrar" ? (
          <RegistrarPago {...comun} pedido={pedido} alEnviar={(c) => registrar(registrarCobro, c)} />
        ) : formulario === "cancelar" ? (
          <CancelarPedido {...comun} pedido={pedido} conFactura={Boolean(cargado?.has_invoice)} alEnviar={(c) => registrar(cancelarPedido, c)} />
        ) : cargado ? (
          <DevolverProductos {...comun} pedido={cargado} alEnviar={(c) => registrar(devolverProductos, c)} />
        ) : null}
      </Sheet>
    );
  }

  return (
    <Sheet
      visible
      testID="pedido-detalle"
      onClose={alCerrar}
      title={t("Order {numero}||pedido", { numero })}
      description={formatearFechaHora(pedido.created_at)}
      footer={
        error || conBotones ? (
          <View style={styles.pie}>
            {avisoDeError}
            {conBotones ? (
              <View style={styles.botones}>
                {porConfirmar && pedido.awaiting_confirmation ? (
                  <Button testID="pedido-rechazar" variant="secondary" disabled={enviando || cargando} onPress={() => setRechazando(true)}>
                    {t("Decline")}
                  </Button>
                ) : null}
                {porConfirmar ? (
                  <Button testID="pedido-enviar" loading={enviando} disabled={cargando} onPress={() => void ejecutar(() => confirmarPedido(api, id, reabrir), necesitaRed)}>
                    {reabrir ? t("Reopen and confirm") : t("Confirm order")}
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
          <Bloque titulo={t("Reject the order")}>
            <ConMotivo
              testID="pedido-rechazo"
              etiqueta={t("Rejection reason")}
              efecto={t("The order is canceled and its products go back to inventory.")}
              ejemplo={t("For example: we don't deliver to that area.")}
              boton={t("Reject order")}
              enviando={enviando}
              alEnviar={(motivo) => void ejecutar(() => rechazarPedido(api, id, motivo), necesitaRed)}
              alVolver={() => setRechazando(false)}
            />
          </Bloque>
        ) : porConfirmar ? (
          <Text style={texto}>{explicacionDeConfirmar(pedido)}</Text>
        ) : null}
        {pedido.confirmed_at && !cerrado ? <Text style={suave}>{t("Confirmed: {formatearFechaHora}", { formatearFechaHora: formatearFechaHora(pedido.confirmed_at) })}</Text> : null}
        {cerrado && motivoDelCierre(pedido) ? <Text style={texto}>{t("Reason for closing: {status_reason}", { status_reason: motivoDelCierre(pedido) })}</Text> : null}
        {cerrado && pedido.cancelled_at ? <Text style={suave}>{t("Canceled: {cuando}", { cuando: formatearFechaHora(pedido.cancelled_at) })}</Text> : null}

        <Bloque titulo={pedido.origin === "tienda" ? t("Buyer") : t("Customer")}>
          <Text style={texto}>{nombre}</Text>
          {pedido.origin === "tienda" ? <ContactoDelComprador detalle={detalle} /> : null}
          {puedeVerClientes && cargado?.customer_visible ? (
            <Button testID="pedido-ver-cliente" variant="link" onPress={verCliente}>
              {t("View the customer's record")}
            </Button>
          ) : null}
        </Bloque>

        <Bloque titulo={t("Products")}>
          {pedido.line_items.length === 0 ? <Text style={suave}>{t("The order has no products.")}</Text> : null}
          {pedido.line_items.map((l, i) => (
            <View key={`${l.name}-${i}`} style={styles.linea}>
              <View style={styles.crece}>
                <Text style={texto}>
                  {`${l.quantity} × ${l.name}${l.quantity > 1 ? ` (${t("{precio} each", { precio: formatearCop(l.unit_price) })})` : ""}`}
                </Text>
                {l.returned_quantity ? <Text style={suave}>{t("Returned: {n}", { n: l.returned_quantity })}</Text> : null}
              </View>
              <Text style={texto}>{formatearCop(l.quantity * l.unit_price)}</Text>
            </View>
          ))}
          {Math.abs(otros) >= 1 ? (
            <View style={styles.linea}>
              <Text style={[suave, styles.crece]}>{otros > 0 ? t("Delivery and other charges") : t("Discounts")}</Text>
              <Text style={texto}>{formatearCop(otros)}</Text>
            </View>
          ) : null}
          <View style={[styles.linea, styles.total, { borderTopColor: colores.borde }]}>
            <Text style={[shType.label, texto, styles.crece]}>Total</Text>
            <Text testID="pedido-total" style={[shType.label, texto]}>{formatearCop(pedido.total)}</Text>
          </View>
        </Bloque>

        {cargado && ((cargado.returns ?? []).length > 0 || (puedeActuar && sePuedeDevolver(cargado))) ? (
          <Bloque titulo={t("Returns")}>
            <HistoriaDeDevoluciones pedido={cargado} />
            {puedeActuar && sePuedeDevolver(cargado) ? (
              <Button testID="pedido-devolver" variant="secondary" disabled={enviando} onPress={() => abrir("devolver")}>
                {t("Return products")}
              </Button>
            ) : null}
          </Bloque>
        ) : null}

        <Bloque titulo={t("Delivery||entrega")}>
          <Text style={texto}>{`${formaDeEntrega(pedido.delivery_method)}${direccion ? `: ${direccion}` : ""}`}</Text>
          {pedido.delivery_full_name && pedido.delivery_full_name !== nombre ? (
            <Text style={suave}>{t("{delivery_full_name} receives it", { delivery_full_name: pedido.delivery_full_name })}</Text>
          ) : null}
        </Bloque>

        <Bloque titulo={t("Payment")}>
          <Text style={texto}>{metodoDePago(pedido.paid_method ?? pedido.payment_method)}</Text>
          {pedido.cash_received ? (
            <Text style={suave}>
              {t("Received {recibido} · Change {cambio}", { recibido: formatearCop(pedido.cash_received), cambio: formatearCop(pedido.cash_change ?? 0) })}
            </Text>
          ) : null}
          {pedido.paid_reference ? <Text style={suave}>{t("Reference: {referencia}", { referencia: pedido.paid_reference })}</Text> : null}
          {pedido.paid_method && pedido.paid_at ? <Text style={suave}>{t("Recorded: {cuando}", { cuando: formatearFechaHora(pedido.paid_at) })}</Text> : null}
          {puedeActuar && cargado && sePuedeCobrar(cargado) ? (
            <Button testID="pedido-cobrar" variant="secondary" disabled={enviando} onPress={() => abrir("cobrar")}>
              {t("Record payment")}
            </Button>
          ) : null}
          {puedeActuar ? <PagoPorResolver key={version} pedido={pedido} enviando={enviando} resolver={resolver} /> : null}
        </Bloque>

        {pedido.payment_method === "transferencia" ? (
          <Bloque titulo={t("Receipt")}>
            {cargando ? (
              <ActivityIndicator accessibilityLabel={t("Loading receipt")} />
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
              {t("More actions")}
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

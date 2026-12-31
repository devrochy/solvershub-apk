import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Sheet } from "@shared/ui/Sheet";
import { useTheme } from "@core/theme/theme-context";
import { AdminApiError, type ClienteAdmin } from "@core/api/admin";
import { crearPedidoDeMostrador, type OrderOut } from "../api";
import {
  METODOS_DE_MOSTRADOR,
  cuerpoDeVenta,
  falta,
  subtotalDe,
  type ClienteDeVenta,
  type LineaDeVenta,
  type VarianteVendible,
} from "../pedido-de-mostrador";
import { localeTag, t as i18nT } from "@/core/i18n";

/** Clave de idempotencia por intento de venta (RFC 4122 v4 con Math.random: solo debe ser única por intento). */
function nuevaClave(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r % 4) + 8).toString(16);
  });
}

const dinero = (n: number) => `$${Math.round(n).toLocaleString(localeTag())}`;

/**
 * «Nuevo pedido» de mostrador (HU-MOS-01): venta presencial a mano. Productos y cantidades, descuento,
 * cómo paga y a quién (sin datos o cliente nuevo). El pedido queda abierto con el pago pendiente.
 */
export function NuevoPedidoModal({
  visible,
  api,
  catalogo,
  alCerrar,
  alCrear,
}: {
  visible: boolean;
  api: ClienteAdmin;
  catalogo: VarianteVendible[];
  alCerrar: () => void;
  alCrear: (pedido: OrderOut) => void;
}) {
  const { colores } = useTheme();
  const clave = useRef(nuevaClave());
  const [lineas, setLineas] = useState<LineaDeVenta[]>([]);
  const [descuento, setDescuento] = useState("");
  const [metodo, setMetodo] = useState<string>(METODOS_DE_MOSTRADOR[0].valor);
  const [cliente, setCliente] = useState<ClienteDeVenta>({ modo: "generico", nombre: "", telefono: "", correo: "" });
  const [estado, setEstado] = useState<{ enviando?: boolean; error?: string; sinStock?: boolean }>({});

  const valorDescuento = Number(descuento.replace(/[^0-9]/g, "")) || 0;
  const subtotal = subtotalDe(lineas, catalogo);
  const total = Math.max(0, subtotal - valorDescuento);
  const pendiente = falta(lineas, valorDescuento, subtotal, cliente);
  const disponibles = catalogo.filter((v) => !lineas.some((l) => l.variantId === v.variantId));

  const cambiarCantidad = (variantId: string, texto: string) => {
    const n = Number(texto.replace(/[^0-9]/g, "")) || 0;
    setLineas((ls) => ls.map((l) => (l.variantId === variantId ? { ...l, cantidad: n } : l)));
  };

  async function vender(venderSinStock: boolean) {
    setEstado({ enviando: true });
    try {
      const pedido = await crearPedidoDeMostrador(
        api,
        cuerpoDeVenta({ lineas, descuento: valorDescuento, metodo, cliente, venderSinStock }),
        clave.current,
      );
      clave.current = nuevaClave();
      setLineas([]);
      setDescuento("");
      setCliente({ modo: "generico", nombre: "", telefono: "", correo: "" });
      setEstado({});
      alCrear(pedido);
    } catch (e) {
      if (e instanceof AdminApiError && e.code === "sin_stock") {
        // Con otro contenido la misma clave daría 409: «vender igual» lleva una clave nueva.
        clave.current = nuevaClave();
        setEstado({ sinStock: true, error: i18nT("Not enough stock of some product.") });
        return;
      }
      setEstado({ error: e instanceof AdminApiError ? e.message : i18nT("Couldn't create the order. Try again.") });
    }
  }

  const enviar = () => {
    if (pendiente) {
      setEstado({ error: pendiente });
      return;
    }
    void vender(false);
  };

  const campo = [styles.campo, { borderColor: colores.borde, color: colores.texto }];

  return (
    <Sheet
      visible={visible}
      onClose={alCerrar}
      title={i18nT("New order")}
      description={i18nT("A sale at the counter. The order stays open and stock goes down when you create it.")}
      footer={
        <View style={styles.botones}>
          <Pressable onPress={alCerrar} style={{ padding: 10 }}>
            <Text style={{ color: colores.textoSuave }}>{i18nT("Cancel")}</Text>
          </Pressable>
          <Pressable
            testID="nuevo-pedido-crear"
            disabled={estado.enviando || Boolean(pendiente)}
            onPress={enviar}
            style={[styles.boton, { backgroundColor: colores.primario, opacity: estado.enviando || pendiente ? 0.5 : 1 }]}
          >
            {estado.enviando ? <ActivityIndicator color={colores.sobrePrimario} /> : <Text style={{ color: colores.sobrePrimario, fontWeight: "700" }}>{i18nT("Create order")}</Text>}
          </Pressable>
        </View>
      }
    >
      <View style={{ gap: 10 }}>
            <Text style={[styles.seccion, { color: colores.texto }]}>{i18nT("Products")}</Text>
            {lineas.map((l) => {
              const v = catalogo.find((x) => x.variantId === l.variantId);
              if (!v) return null;
              return (
                <View key={l.variantId} style={[styles.linea, { borderColor: colores.borde }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colores.texto }}>{v.nombre}</Text>
                    <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
                      {v.stock > 0 ? i18nT("{dinero} · {stock} in stock", { dinero: dinero(v.precio), stock: v.stock }) : i18nT("{dinero} · Out of stock", { dinero: dinero(v.precio) })}
                    </Text>
                  </View>
                  <TextInput
                    testID={`cantidad-${l.variantId}`}
                    accessibilityLabel={i18nT("Quantity of {nombre}", { nombre: v.nombre })}
                    value={String(l.cantidad)}
                    onChangeText={(t) => cambiarCantidad(l.variantId, t)}
                    keyboardType="numeric"
                    style={[...campo, { width: 56, textAlign: "center" }]}
                  />
                  <Pressable
                    accessibilityLabel={i18nT("Remove {nombre}", { nombre: v.nombre })}
                    onPress={() => setLineas((ls) => ls.filter((x) => x.variantId !== l.variantId))}
                    style={{ padding: 8 }}
                  >
                    <Text style={{ color: colores.peligro }}>✕</Text>
                  </Pressable>
                </View>
              );
            })}
            <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
              {disponibles.length ? i18nT("Tap a product to add it:") : i18nT("There are no more products to add.")}
            </Text>
            <View style={styles.chips}>
              {disponibles.map((v) => (
                <Pressable
                  key={v.variantId}
                  testID={`agregar-${v.variantId}`}
                  onPress={() => setLineas((ls) => [...ls, { variantId: v.variantId, cantidad: 1 }])}
                  style={[styles.chip, { borderColor: colores.borde }]}
                >
                  <Text style={{ color: colores.texto, fontSize: 12 }}>
                    {v.nombre} — {dinero(v.precio)}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.seccion, { color: colores.texto }]}>{i18nT("Order discount")}</Text>
            <TextInput
              testID="nuevo-pedido-descuento"
              value={descuento}
              onChangeText={setDescuento}
              placeholder={i18nT("0 (optional)")}
              placeholderTextColor={colores.textoSuave}
              keyboardType="numeric"
              style={campo}
            />

            <Text style={[styles.seccion, { color: colores.texto }]}>{i18nT("How they pay")}</Text>
            <View style={styles.chips}>
              {METODOS_DE_MOSTRADOR.map((m) => (
                <Pressable
                  key={m.valor}
                  testID={`metodo-${m.valor}`}
                  onPress={() => setMetodo(m.valor)}
                  style={[styles.chip, { borderColor: metodo === m.valor ? colores.acento : colores.borde }]}
                >
                  <Text style={{ color: metodo === m.valor ? colores.acento : colores.textoSuave, fontSize: 12 }}>{m.etiqueta}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.seccion, { color: colores.texto }]}>{i18nT("Customer")}</Text>
            <View style={styles.chips}>
              {(["generico", "nuevo"] as const).map((modo) => (
                <Pressable
                  key={modo}
                  testID={`cliente-${modo}`}
                  onPress={() => setCliente((c) => ({ ...c, modo }))}
                  style={[styles.chip, { borderColor: cliente.modo === modo ? colores.acento : colores.borde }]}
                >
                  <Text style={{ color: cliente.modo === modo ? colores.acento : colores.textoSuave, fontSize: 12 }}>
                    {modo === "generico" ? i18nT("Counter / no details") : i18nT("New customer||cliente-nuevo")}
                  </Text>
                </Pressable>
              ))}
            </View>
            {cliente.modo === "nuevo" ? (
              <>
                <TextInput
                  testID="nuevo-pedido-nombre"
                  value={cliente.nombre}
                  onChangeText={(t) => setCliente((c) => ({ ...c, nombre: t }))}
                  placeholder={i18nT("Name")}
                  placeholderTextColor={colores.textoSuave}
                  maxLength={120}
                  style={campo}
                />
                <TextInput
                  testID="nuevo-pedido-telefono"
                  value={cliente.telefono}
                  onChangeText={(t) => setCliente((c) => ({ ...c, telefono: t }))}
                  placeholder={i18nT("Phone (or email)")}
                  placeholderTextColor={colores.textoSuave}
                  keyboardType="phone-pad"
                  maxLength={40}
                  style={campo}
                />
                <TextInput
                  testID="nuevo-pedido-correo"
                  value={cliente.correo}
                  onChangeText={(t) => setCliente((c) => ({ ...c, correo: t }))}
                  placeholder={i18nT("Email (or phone)")}
                  placeholderTextColor={colores.textoSuave}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  maxLength={254}
                  style={campo}
                />
              </>
            ) : null}

            <View style={[styles.totales, { borderColor: colores.borde }]}>
              <Text style={{ color: colores.textoSuave }}>Subtotal: {dinero(subtotal)}</Text>
              {valorDescuento > 0 ? <Text style={{ color: colores.textoSuave }}>{i18nT("Discount: −{dinero}", { dinero: dinero(valorDescuento) })}</Text> : null}
              <Text testID="nuevo-pedido-total" style={{ color: colores.texto, fontWeight: "700" }}>
                Total: {dinero(total)}
              </Text>
            </View>

            {estado.sinStock ? (
              <View style={[styles.totales, { borderColor: colores.borde }]}>
                <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
                  {i18nT("If the business allows selling without stock, you can sell anyway: stock stays at 0, never negative. If it doesn't, the order is rejected.")}
                </Text>
                <Pressable
                  testID="nuevo-pedido-vender-igual"
                  disabled={estado.enviando}
                  onPress={() => void vender(true)}
                  style={[styles.chip, { borderColor: colores.acento, alignSelf: "flex-start" }]}
                >
                  <Text style={{ color: colores.acento, fontSize: 12 }}>{i18nT("Sell anyway")}</Text>
                </Pressable>
              </View>
            ) : null}
            {estado.error ? (
              <Text testID="nuevo-pedido-error" style={{ color: colores.peligro }}>
                {estado.error}
              </Text>
            ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  seccion: { fontSize: 13, fontWeight: "600", marginTop: 4 },
  campo: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 10 },
  linea: { flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, paddingTop: 8 },
  chips: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  totales: { borderWidth: 1, borderRadius: 8, padding: 10, gap: 4 },
  botones: { flexDirection: "row", justifyContent: "flex-end", gap: 16, marginTop: 4 },
  boton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, minWidth: 110, alignItems: "center" },
});

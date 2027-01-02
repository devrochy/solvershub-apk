import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
 Modal, TextInput } from "react-native";
import { usePestanaInicial, type SolicitudPestana } from "@shared/pestana-inicial";
import { suscribirNavegacion } from "@shared/navegacion-evento";
import { formatearCop } from "@shared/domain/formato-clientes";
import { useTheme } from "@core/theme/theme-context";
import { useAdminApi } from "@core/session/use-admin-api";
import { baseActual } from "@data/bootstrap";
import { TarjetaDatosDePrueba } from "@shared/datos-prueba";
import { useAdminSession } from "@core/session/admin-session-context";
import { AvisosDeSeguimiento } from "../components/AvisosDeSeguimiento";
import { NuevoPedidoModal } from "../components/NuevoPedidoModal";
import { variantesVendibles } from "../pedido-de-mostrador";
import { PedidoDetalleSheet } from "../components/PedidoDetalleSheet";
import { etiquetaDelPago, etiquetaDelPedido, nombreDelCliente } from "../pedido";
import { cambiosRechazados, descartarRechazado, type CambioRechazado } from "../offline";
import { crearCategoria, crearProducto, crearPromocion, editarProducto } from "../api";
import { FOTO_URL_MAX, esFotoValida, fotoMini } from "../foto";
import { leerPrecio } from "../precio";
import {
  alternarPromocion,
  cargarCategorias,
  cargarPedidos,
  cargarProductos,
  cargarPromociones,
  cargarResumenComercio,
  type KpiComercio,
  type CategoryOut,
  type OrderOut,
  type ProductOut,
  type PromotionOut,
} from "../api";
import { t } from "@/core/i18n";

type Pestana = "resumen" | "pedidos" | "productos" | "promociones" | "categorias";
const PESTANAS: readonly Pestana[] = ["resumen", "pedidos", "productos", "promociones", "categorias"];

export function ComercioScreen({
  pestanaInicial,
  pedidoInicial,
}: {
  pestanaInicial?: SolicitudPestana;
  /** Pedido que se abre al llegar desde un aviso o la búsqueda; `n` distingue dos seguidos al mismo. */
  pedidoInicial?: { id: string; n: number };
} = {}) {
  const { colores } = useTheme();
  const api = useAdminApi();
  const { sesion } = useAdminSession();
  // Los avisos son ajustes del pack: los guarda quien puede escribir habilidades (HU-CRM-22).
  const puedeEditarAvisos = sesion?.role === "master" || sesion?.permissions?.plugins === "write";
  // HU-MOS-01: crear un pedido a mano es escribir en Comercio.
  const puedeVender = sesion?.role === "master" || sesion?.permissions?.pack_commerce === "write";
  const puedeVerClientes = sesion?.role === "master" || Boolean(sesion?.permissions?.leads);
  const [ventaAbierta, setVentaAbierta] = useState(false);
  const [pestana, setPestana] = usePestanaInicial<Pestana>("resumen", PESTANAS, pestanaInicial);
  const [kpis, setKpis] = useState<KpiComercio | null>(null);
  const [pedidos, setPedidos] = useState<OrderOut[]>([]);
  const [productos, setProductos] = useState<ProductOut[]>([]);
  const [promos, setPromos] = useState<PromotionOut[]>([]);
  const [categorias, setCategorias] = useState<CategoryOut[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalNuevo, setModalNuevo] = useState<"producto" | "categoria" | "promocion" | null>(null);
  const [campoNuevo, setCampoNuevo] = useState("");
  const [campoPrecio, setCampoPrecio] = useState("");
  const [campoTipo, setCampoTipo] = useState("temporada");
  const [campoFoto, setCampoFoto] = useState("");
  const [editando, setEditando] = useState<ProductOut | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(pedidoInicial?.id ?? null);
  const [avisoAtendido, setAvisoAtendido] = useState(pedidoInicial?.n);
  if (pedidoInicial && pedidoInicial.n !== avisoAtendido) {
    setAvisoAtendido(pedidoInicial.n);
    setAbierto(pedidoInicial.id);
  }
  const [rechazados, setRechazados] = useState<CambioRechazado[]>([]);

  const cargar = useCallback(async () => {
    setRechazados(await cambiosRechazados(baseActual()).catch(() => []));
    try {
      const [k, p, pr, pm, c] = await Promise.all([
        cargarResumenComercio(api),
        cargarPedidos(api),
        cargarProductos(api),
        cargarPromociones(api),
        cargarCategorias(api),
      ]);
      setError(null);
      setKpis(k);
      setPedidos(p);
      setProductos(pr);
      setPromos(pm);
      setCategorias(c);
    } catch {
      setError(t("We couldn't load the store. Check your connection."));
    }
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial: los setState ocurren después del await (no síncronos)
    void cargar().finally(() => setCargando(false));
  }, [cargar, avisoAtendido]); // un aviso trae un pedido nuevo: la lista también se pone al día

  // La hoja es una ventana aparte: si un aviso lleva a otro módulo, quedaría encima.
  useEffect(() => {
    if (!abierto) return;
    return suscribirNavegacion((destino) => {
      if (destino.tab !== "comercio") setAbierto(null);
    });
  }, [abierto]);

  // La foto subida manda sobre el link y se cambia en el panel: aquí se muestra y no se toca (HU-CRM-30).
  const conFotoSubida = Boolean(editando?.image_key);
  const fotoInvalida = campoFoto.trim() !== "" && !esFotoValida(campoFoto);

  const precio = leerPrecio(campoPrecio);

  const abrirEdicion = (producto: ProductOut) => {
    setEditando(producto);
    setCampoNuevo(producto.name);
    setCampoPrecio(producto.price ? String(producto.price) : "");
    // El link crudo: `image_url` puede venir firmada y vence.
    setCampoFoto(producto.image_url_externa ?? "");
    setModalNuevo("producto");
  };

  const cerrarModal = () => {
    setModalNuevo(null);
    setEditando(null);
    setCampoNuevo("");
    setCampoPrecio("");
    setCampoFoto("");
  };

  const crearNuevo = async () => {
    if (modalNuevo === "producto" && !campoNuevo.trim()) {
      setError(t("Enter the product name."));
      return;
    }
    if (modalNuevo === "producto" && !conFotoSubida && fotoInvalida) {
      setError(t("The photo has to be an https:// link"));
      return;
    }
    if (modalNuevo === "producto" && precio === null) return; // el motivo está bajo el campo
    setEnviando(true);
    try {
      if (modalNuevo === "producto" && editando) {
        await editarProducto(api, editando, {
          name: campoNuevo.trim(),
          price: precio || undefined,
          image_url: conFotoSubida ? undefined : campoFoto.trim(),
        });
      } else if (modalNuevo === "producto") {
        await crearProducto(api, {
          name: campoNuevo.trim(),
          price: precio || undefined,
          image_url: campoFoto.trim() || undefined,
        });
      } else if (modalNuevo === "categoria") {
        await crearCategoria(api, { name: campoNuevo.trim() });
      } else if (modalNuevo === "promocion") {
        await crearPromocion(api, { type: campoTipo });
      }
      cerrarModal();
      setError(null);
      await cargar();
    } catch {
      setError(t("Couldn't create it. Check the details."));
    } finally {
      setEnviando(false);
    }
  };

  const alternarPromo = (promo: PromotionOut) => {
    void alternarPromocion(api, promo.id)
      .then(cargar)
      .catch(() => setError(t("Couldn't change the promotion.")));
  };

  return (
    <View style={[styles.contenedor, { backgroundColor: colores.fondo }]}>
      <View style={[styles.pestanas, { borderColor: colores.borde }]}>
        {(["resumen", "pedidos", "productos", "promociones", "categorias"] as Pestana[]).map((p) => (
          <Pressable
            key={p}
            testID={`comercio-${p}`}
            onPress={() => setPestana(p)}
            style={[
              styles.pestana,
              pestana === p && { borderBottomColor: colores.acento, borderBottomWidth: 2 },
            ]}
          >
            <Text
              style={{
                color: pestana === p ? colores.texto : colores.textoSuave,
                fontSize: 12,
                fontWeight: "600",
              }}
            >
              {p === "resumen"
                ? t("Overview")
                : p === "pedidos"
                  ? t("Orders")
                  : p === "productos"
                    ? t("Products")
                    : p === "promociones"
                      ? "Promos"
                      : t("Categories")}
            </Text>
          </Pressable>
        ))}
      </View>

      {error ? (
        <Text testID="comercio-error" style={{ color: colores.peligro, marginBottom: 8 }}>
          {error}
        </Text>
      ) : null}

      {pestana === "pedidos" && puedeVender ? (
        <Pressable
          testID="comercio-nuevo-pedido"
          onPress={() => setVentaAbierta(true)}
          style={[styles.fab, { backgroundColor: colores.primario }]}
        >
          <Text style={{ color: colores.sobrePrimario, fontWeight: "700" }}>{`+ ${t("New order")}`}</Text>
        </Pressable>
      ) : null}

      <NuevoPedidoModal
        visible={ventaAbierta}
        api={api}
        catalogo={variantesVendibles(productos)}
        alCerrar={() => setVentaAbierta(false)}
        alCrear={(pedido) => {
          setVentaAbierta(false);
          Alert.alert(t("Order {public_order_number} created", { public_order_number: pedido.public_order_number }), t("The payment still needs to be recorded."));
          void cargar();
        }}
      />

      {pestana === "productos" || pestana === "categorias" || pestana === "promociones" ? (
        <Pressable
          testID="comercio-nuevo"
          onPress={() => {
            setModalNuevo(pestana === "productos" ? "producto" : pestana === "categorias" ? "categoria" : "promocion");
          }}
          style={[styles.fab, { backgroundColor: colores.primario }]}
        >
          <Text style={{ color: "#ffffff", fontWeight: "700" }}>{`+ ${t("New")}`}</Text>
        </Pressable>
      ) : null}

      <Modal visible={modalNuevo !== null} transparent animationType="fade">
        <View style={styles.modalFondo}>
          <View style={[styles.modalCaja, { backgroundColor: colores.tarjeta }]}>
            <Text style={[styles.modalTitulo, { color: colores.texto }]}>
              {modalNuevo === "producto" ? (editando ? t("Edit product") : t("New product")) : modalNuevo === "categoria" ? t("New category") : t("New promotion")}
            </Text>
            {modalNuevo === "promocion" ? (
              <View style={styles.chips}>
                {["temporada", "volumen", "campaña"].map((tipo) => (
                  <Pressable key={tipo} onPress={() => setCampoTipo(tipo)} style={[styles.chip, { borderColor: campoTipo === tipo ? colores.acento : colores.borde }]}>
                    <Text style={{ color: campoTipo === tipo ? colores.acento : colores.textoSuave, fontSize: 12 }}>{tipo}</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <>
                <TextInput testID="modal-nombre" value={campoNuevo} onChangeText={setCampoNuevo}
                  placeholder={t("Name")} placeholderTextColor={colores.textoSuave}
                  style={[styles.campo, { borderColor: colores.borde, color: colores.texto }]} />
                {modalNuevo === "producto" ? (
                  <TextInput testID="modal-precio" value={campoPrecio} onChangeText={setCampoPrecio}
                    placeholder={t("Price (optional)")} placeholderTextColor={colores.textoSuave} keyboardType="numeric"
                    accessibilityLabel={t("Product price")}
                    style={[styles.campo, { borderColor: precio === null ? colores.peligro : colores.borde, color: colores.texto }]} />
                ) : null}
                {modalNuevo === "producto" && precio === null ? (
                  <Text testID="modal-precio-error" style={{ color: colores.peligro, fontSize: 12 }}>
                    {t("We couldn't read the price. Write it like this: 25000 or 25.000")}
                  </Text>
                ) : null}
                {modalNuevo === "producto" && editando && conFotoSubida ? (
                  <View style={styles.filaFoto}>
                    <Text testID="modal-foto-subida" style={{ flex: 1, color: colores.textoSuave, fontSize: 12 }}>
                      {t("This product has an uploaded photo. To change or remove it, use the web panel.")}
                    </Text>
                    <FotoProducto url={fotoMini(editando)} nombre={editando.name} grande />
                  </View>
                ) : modalNuevo === "producto" ? (
                  <View style={styles.filaFoto}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <TextInput testID="modal-foto" value={campoFoto} onChangeText={setCampoFoto}
                        placeholder={t("Photo (https link, optional)")} placeholderTextColor={colores.textoSuave}
                        keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={FOTO_URL_MAX}
                        accessibilityLabel={t("Product photo (URL)")}
                        style={[styles.campo, { borderColor: fotoInvalida ? colores.peligro : colores.borde, color: colores.texto }]} />
                      {fotoInvalida ? (
                        <Text testID="modal-foto-error" style={{ color: colores.peligro, fontSize: 12 }}>
                          {t("It has to be an https:// link")}
                        </Text>
                      ) : null}
                    </View>
                    <FotoProducto url={campoFoto} nombre={campoNuevo || t("the product")} grande />
                  </View>
                ) : null}
              </>
            )}
            <View style={styles.modalBotones}>
              <Pressable onPress={cerrarModal} style={{ padding: 10 }}>
                <Text style={{ color: colores.textoSuave }}>{t("Cancel")}</Text>
              </Pressable>
              <Pressable testID="modal-crear" disabled={enviando} onPress={() => void crearNuevo()}
                style={[styles.modalBoton, { backgroundColor: colores.primario }]}>
                <Text style={{ color: "#ffffff", fontWeight: "700" }}>{editando ? t("Save") : t("Create")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {abierto ? (
        <PedidoDetalleSheet
          key={abierto}
          pedidoId={abierto}
          inicial={pedidos.find((p) => p.id === abierto)}
          api={api}
          puedeEscribir={puedeVender}
          puedeVerClientes={puedeVerClientes}
          // Un envío que termina tarde no cierra el pedido que se abrió después.
          alCerrar={() => setAbierto((actual) => (actual === abierto ? null : actual))}
          alCambiar={() => void cargar()}
        />
      ) : null}

      {cargando ? (
        <ActivityIndicator size="large" style={{ marginTop: 30 }} />
      ) : pestana === "resumen" ? (
        <>
        <View style={styles.grid}>
          {[
            { clave: "leads", valor: kpis?.leads ?? 0 },
            { clave: "productos", valor: kpis?.products ?? 0 },
            { clave: "promociones", valor: kpis?.promotions ?? 0 },
            { clave: "pedidos", valor: kpis?.orders ?? 0 },
          ].map((k) => (
            <View key={k.clave} style={[styles.kpi, { borderColor: colores.borde, backgroundColor: colores.tarjeta }]}>
              <Text testID={`comercio-kpi-${k.clave}`} style={[styles.kpiValor, { color: colores.texto }]}>{k.valor}</Text>
              <Text style={{ color: colores.textoSuave, fontSize: 12 }}>{k.clave}</Text>
            </View>
          ))}
        </View>
        <View style={styles.avisos}>
          <AvisosDeSeguimiento puedeEscribir={puedeEditarAvisos} />
        </View>
        </>
      ) : pestana === "pedidos" ? (
        <FlatList
          testID="comercio-lista-pedidos"
          data={pedidos}
          keyExtractor={(o) => o.id}
          ListHeaderComponent={
            <>
              {rechazados.map((r) => (
                <View key={r.id} testID="pedido-rechazado" style={[styles.fila, { borderColor: colores.peligro, backgroundColor: colores.tarjeta, gap: 10 }]}>
                  <Text accessibilityRole="alert" style={{ flex: 1, color: colores.texto }}>{r.texto}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setRechazados((lista) => lista.filter((x) => x.id !== r.id));
                      void descartarRechazado(baseActual(), r.id);
                    }}
                    style={{ minHeight: 44, justifyContent: "center" }}
                  >
                    <Text style={{ color: colores.acento }}>{t("Got it")}</Text>
                  </Pressable>
                </View>
              ))}
            </>
          }
          ListEmptyComponent={
            <Text style={{ color: colores.textoSuave, textAlign: "center", marginTop: 20 }}>
              {t("No orders for now.")}
            </Text>
          }
          renderItem={({ item }) => {
            const pago = etiquetaDelPago(item.payment_status).label;
            const estado = etiquetaDelPedido(item).label;
            const origen = item.origin === "tienda" ? ` · ${t("Store")}` : "";
            return (
              <Pressable
                testID={`pedido-${item.public_order_number}`}
                accessibilityRole="button"
                accessibilityHint={t("View the order")}
                onPress={() => setAbierto(item.id)}
                style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.tarjeta, gap: 10 }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colores.texto, fontWeight: "600" }}>
                    {`${item.public_order_number}${origen} · ${formatearCop(item.total)}`}
                  </Text>
                  <Text style={{ color: colores.textoSuave, fontSize: 12 }}>{`${nombreDelCliente(item)} · ${pago}`}</Text>
                </View>
                <Text style={{ color: colores.acento, fontSize: 12 }}>{`${estado} ›`}</Text>
              </Pressable>
            );
          }}
        />
      ) : pestana === "productos" ? (
        <FlatList
          testID="comercio-lista-productos"
          data={productos}
          keyExtractor={(p) => p.id}
          ListHeaderComponent={
            <TarjetaDatosDePrueba api={api} modulo="ventas" testID="datos-prueba-ventas" />
          }
          ListEmptyComponent={
            <Text style={{ color: colores.textoSuave, textAlign: "center", marginTop: 20 }}>
              {t("No products.")}
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`producto-${item.id}`}
              onPress={() => abrirEdicion(item)}
              accessibilityRole="button"
              accessibilityHint={t("Edit the product")}
              style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.tarjeta, gap: 10 }]}
            >
              <FotoProducto url={fotoMini(item)} nombre={item.name} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colores.texto, fontWeight: "600" }}>{item.name}</Text>
                <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
                  {item.variants?.length ? t("{category} · {length} variants", { category: item.category ?? t("No category"), length: item.variants.length }) : item.category ?? t("No category")}
                </Text>
              </View>
              {item.price != null ? (
                <Text style={{ color: colores.texto }}>${item.price}</Text>
              ) : null}
            </Pressable>
          )}
        />
      ) : pestana === "promociones" ? (
        <FlatList
          testID="comercio-lista-promos"
          data={promos}
          keyExtractor={(p) => p.id}
          ListEmptyComponent={
            <Text style={{ color: colores.textoSuave, textAlign: "center", marginTop: 20 }}>
              {t("No promotions.")}
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => alternarPromo(item)}
              style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.tarjeta }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: colores.texto, fontWeight: "600" }}>{item.type}</Text>
                <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
                  {item.valid_from ?? t("no start")} → {item.valid_to ?? t("no end")}
                </Text>
              </View>
              <Text style={{ color: item.active ? colores.acento : colores.textoSuave, fontSize: 12 }}>
                {item.active ? t("active") : t("inactive")}
              </Text>
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          testID="comercio-lista-categorias"
          data={categorias}
          keyExtractor={(c) => c.id}
          ListEmptyComponent={
            <Text style={{ color: colores.textoSuave, textAlign: "center", marginTop: 20 }}>
              {t("No categories.")}
            </Text>
          }
          renderItem={({ item }) => (
            <View style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.tarjeta }]}>
              <Text style={{ color: colores.texto, flex: 1 }}>{item.name}</Text>
              <Text style={{ color: item.active ? colores.acento : colores.textoSuave, fontSize: 12 }}>
                {item.active ? t("active") : t("inactive")}
              </Text>
            </View>
          )}
        />
      )}
    </View>
  );
}

/** Miniatura de la foto del producto (HU-CRM-01). Sin foto o con un link roto, una inicial. */
function FotoProducto({ url, nombre, grande = false }: { url: string | null | undefined; nombre: string; grande?: boolean }) {
  const { colores } = useTheme();
  const [rota, setRota] = useState<string | null>(null);
  const lado = grande ? 64 : 40;
  const marco = [styles.foto, { width: lado, height: lado, borderColor: colores.borde, backgroundColor: colores.fondo }];
  const limpia = (url ?? "").trim();
  if (!esFotoValida(limpia) || rota === limpia) {
    return (
      <View testID="foto-producto-vacia" style={marco} accessibilityLabel={t("{nombre} without a photo", { nombre })}>
        <Text style={{ color: colores.textoSuave, fontWeight: "700" }}>{(nombre.trim()[0] ?? "?").toUpperCase()}</Text>
      </View>
    );
  }
  return (
    <View style={marco}>
      <Image
        testID="foto-producto"
        source={{ uri: limpia }}
        accessibilityLabel={t("Photo of {nombre}", { nombre })}
        style={{ width: lado, height: lado }}
        resizeMode="cover"
        onError={() => setRota(limpia)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  foto: { borderWidth: 1, borderRadius: 8, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  filaFoto: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  contenedor: { flex: 1, padding: 12 },
  pestanas: { flexDirection: "row", borderBottomWidth: 1, marginBottom: 10 },
  pestana: { flex: 1, paddingVertical: 10, alignItems: "center" },
  fila: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 8 },
  avisos: { marginTop: 8 },
  kpi: { borderWidth: 1, borderRadius: 12, padding: 12, minWidth: 140, flexGrow: 1, flexBasis: "45%" },
  kpiValor: { fontSize: 20, fontWeight: "700" },
  fab: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, alignSelf: "center", marginTop: 4 },
  modalFondo: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 24 },
  modalCaja: { borderRadius: 14, padding: 18, gap: 10 },
  modalTitulo: { fontSize: 16, fontWeight: "700" },
  campo: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 10 },
  chips: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  modalBotones: { flexDirection: "row", justifyContent: "flex-end", gap: 16, marginTop: 4 },
  modalBoton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8 },
});

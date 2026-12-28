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
import { useTheme } from "@core/theme/theme-context";
import { AdminApiError } from "@core/api/admin";
import { useAdminApi } from "@core/session/use-admin-api";
import NetInfo from "@react-native-community/netinfo";
import { baseActual } from "@data/bootstrap";
import { TarjetaDatosDePrueba } from "@shared/datos-prueba";
import { useAdminSession } from "@core/session/admin-session-context";
import { AvisosDeSeguimiento } from "../components/AvisosDeSeguimiento";
import { NuevoPedidoModal } from "../components/NuevoPedidoModal";
import { variantesVendibles } from "../pedido-de-mostrador";
import { ContactoDelComprador } from "../components/ContactoDelComprador";
import { PedidoPorConfirmarModal } from "../components/PedidoPorConfirmarModal";
import { esperaConfirmacion, estadosPosibles } from "../confirmar-pedido";
import { cambiarEstadoPedidoConOffline, cambiosRechazados, descartarRechazado, type CambioRechazado } from "../offline";
import { crearCategoria, crearProducto, crearPromocion, editarProducto } from "../api";
import { FOTO_URL_MAX, esFotoValida, fotoMini } from "../foto";
import {
  alternarPromocion,
  cargarCategorias,
  cargarPedidos,
  cargarProductos,
  cargarPromociones,
  cargarResumenComercio,
  ESTADOS_PEDIDO,
  type KpiComercio,
  type CategoryOut,
  type OrderOut,
  type ProductOut,
  type PromotionOut,
} from "../api";

type Pestana = "resumen" | "pedidos" | "productos" | "promociones" | "categorias";
const PESTANAS: readonly Pestana[] = ["resumen", "pedidos", "productos", "promociones", "categorias"];

export function ComercioScreen({ pestanaInicial }: { pestanaInicial?: SolicitudPestana } = {}) {
  const { colores } = useTheme();
  const api = useAdminApi();
  const { sesion } = useAdminSession();
  // Los avisos son ajustes del pack: los guarda quien puede escribir habilidades (HU-CRM-22).
  const puedeEditarAvisos = sesion?.role === "master" || sesion?.permissions?.plugins === "write";
  // HU-MOS-01: crear un pedido a mano es escribir en Comercio.
  const puedeVender = sesion?.role === "master" || sesion?.permissions?.pack_commerce === "write";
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
  const [porConfirmarId, setPorConfirmarId] = useState<string | null>(null);
  const [rechazados, setRechazados] = useState<CambioRechazado[]>([]);
  const [contactoDe, setContactoDe] = useState<string | null>(null);
  const porConfirmar = pedidos.find((p) => p.id === porConfirmarId && esperaConfirmacion(p));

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
      setError("No pudimos cargar el comercio. Revisa tu conexión.");
    }
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial: los setState ocurren después del await (no síncronos)
    void cargar().finally(() => setCargando(false));
  }, [cargar]);

  const cambiarEstado = (pedido: OrderOut) => {
    if (esperaConfirmacion(pedido) && puedeVender) {
      setPorConfirmarId(pedido.id);
      return;
    }
    const opciones = estadosPosibles(pedido, ESTADOS_PEDIDO);
    if (opciones.length === 0) return;
    Alert.alert(
      `Pedido ${pedido.public_order_number}`,
      "¿A qué estado lo movemos?",
      [
        ...opciones.map((estado) => ({
          text: estado,
          onPress: () => {
            void (async () => {
              try {
                const red = await NetInfo.fetch();
                const resultado = await cambiarEstadoPedidoConOffline(
                  baseActual(),
                  api,
                  pedido.id,
                  estado,
                  red.isConnected !== false,
                  pedido.public_order_number,
                );
                if (resultado === "encolado") {
                  Alert.alert(
                    "Sin conexión",
                    "El cambio quedó encolado y se sincronizará al reconectar.",
                  );
                } else {
                  await cargar();
                }
              } catch (e) {
                // Un 409 dice por qué (p. ej. ya venció): se muestra tal cual.
                setError(e instanceof AdminApiError ? e.message : "No se pudo cambiar el estado del pedido.");
              }
            })();
          },
        })),
        { text: "Cancelar", style: "cancel" as const },
      ],
    );
  };

  // La foto subida manda sobre el link y se cambia en el panel: aquí se muestra y no se toca (HU-CRM-30).
  const conFotoSubida = Boolean(editando?.image_key);
  const fotoInvalida = campoFoto.trim() !== "" && !esFotoValida(campoFoto);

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
      setError("Escribe el nombre del producto.");
      return;
    }
    if (modalNuevo === "producto" && !conFotoSubida && fotoInvalida) {
      setError("La foto tiene que ser un link https://");
      return;
    }
    setEnviando(true);
    try {
      if (modalNuevo === "producto" && editando) {
        await editarProducto(api, editando, {
          name: campoNuevo.trim(),
          price: Number(campoPrecio) || undefined,
          image_url: conFotoSubida ? undefined : campoFoto.trim(),
        });
      } else if (modalNuevo === "producto") {
        await crearProducto(api, {
          name: campoNuevo.trim(),
          price: Number(campoPrecio) || undefined,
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
      setError("No se pudo crear. Revisa los datos.");
    } finally {
      setEnviando(false);
    }
  };

  const alternarPromo = (promo: PromotionOut) => {
    void alternarPromocion(api, promo.id)
      .then(cargar)
      .catch(() => setError("No se pudo cambiar la promoción."));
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
                ? "Resumen"
                : p === "pedidos"
                  ? "Pedidos"
                  : p === "productos"
                    ? "Productos"
                    : p === "promociones"
                      ? "Promos"
                      : "Categorías"}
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
          <Text style={{ color: colores.sobrePrimario, fontWeight: "700" }}>+ Nuevo pedido</Text>
        </Pressable>
      ) : null}

      <NuevoPedidoModal
        visible={ventaAbierta}
        api={api}
        catalogo={variantesVendibles(productos)}
        alCerrar={() => setVentaAbierta(false)}
        alCrear={(pedido) => {
          setVentaAbierta(false);
          Alert.alert(`Pedido ${pedido.public_order_number} creado`, "Falta registrar el pago.");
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
          <Text style={{ color: "#ffffff", fontWeight: "700" }}>+ Nuevo</Text>
        </Pressable>
      ) : null}

      <Modal visible={modalNuevo !== null} transparent animationType="fade">
        <View style={styles.modalFondo}>
          <View style={[styles.modalCaja, { backgroundColor: colores.tarjeta }]}>
            <Text style={[styles.modalTitulo, { color: colores.texto }]}>
              {modalNuevo === "producto" ? (editando ? "Editar producto" : "Nuevo producto") : modalNuevo === "categoria" ? "Nueva categoría" : "Nueva promoción"}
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
                  placeholder="Nombre" placeholderTextColor={colores.textoSuave}
                  style={[styles.campo, { borderColor: colores.borde, color: colores.texto }]} />
                {modalNuevo === "producto" ? (
                  <TextInput testID="modal-precio" value={campoPrecio} onChangeText={setCampoPrecio}
                    placeholder="Precio (opcional)" placeholderTextColor={colores.textoSuave} keyboardType="numeric"
                    style={[styles.campo, { borderColor: colores.borde, color: colores.texto }]} />
                ) : null}
                {modalNuevo === "producto" && editando && conFotoSubida ? (
                  <View style={styles.filaFoto}>
                    <Text testID="modal-foto-subida" style={{ flex: 1, color: colores.textoSuave, fontSize: 12 }}>
                      Este producto tiene una foto subida. Para cambiarla o quitarla, usa el panel web.
                    </Text>
                    <FotoProducto url={fotoMini(editando)} nombre={editando.name} grande />
                  </View>
                ) : modalNuevo === "producto" ? (
                  <View style={styles.filaFoto}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <TextInput testID="modal-foto" value={campoFoto} onChangeText={setCampoFoto}
                        placeholder="Foto (link https, opcional)" placeholderTextColor={colores.textoSuave}
                        keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={FOTO_URL_MAX}
                        accessibilityLabel="Foto del producto (URL)"
                        style={[styles.campo, { borderColor: fotoInvalida ? colores.peligro : colores.borde, color: colores.texto }]} />
                      {fotoInvalida ? (
                        <Text testID="modal-foto-error" style={{ color: colores.peligro, fontSize: 12 }}>
                          Tiene que ser un link https://
                        </Text>
                      ) : null}
                    </View>
                    <FotoProducto url={campoFoto} nombre={campoNuevo || "el producto"} grande />
                  </View>
                ) : null}
              </>
            )}
            <View style={styles.modalBotones}>
              <Pressable onPress={cerrarModal} style={{ padding: 10 }}>
                <Text style={{ color: colores.textoSuave }}>Cancelar</Text>
              </Pressable>
              <Pressable testID="modal-crear" disabled={enviando} onPress={() => void crearNuevo()}
                style={[styles.modalBoton, { backgroundColor: colores.primario }]}>
                <Text style={{ color: "#ffffff", fontWeight: "700" }}>{editando ? "Guardar" : "Crear"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {porConfirmar ? (
        <PedidoPorConfirmarModal
          key={porConfirmar.id}
          pedido={porConfirmar}
          api={api}
          alCerrar={() => setPorConfirmarId(null)}
          alResolver={(cerrar) => {
            if (cerrar) setPorConfirmarId(null);
            void cargar();
          }}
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
                    <Text style={{ color: colores.acento }}>Entendido</Text>
                  </Pressable>
                </View>
              ))}
            </>
          }
          ListEmptyComponent={
            <Text style={{ color: colores.textoSuave, textAlign: "center", marginTop: 20 }}>
              Sin pedidos por ahora.
            </Text>
          }
          renderItem={({ item }) => (
            <View>
              <Pressable
                testID={`pedido-${item.public_order_number}`}
                onPress={() => cambiarEstado(item)}
                style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.tarjeta }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colores.texto, fontWeight: "600" }}>
                    {item.public_order_number}{item.origin === "tienda" ? " · Tienda" : ""} · ${item.total}
                  </Text>
                  <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
                    {item.delivery_full_name ?? "Sin destinatario"} · pago {item.payment_status}
                  </Text>
                </View>
                <Text style={{ color: colores.acento, fontSize: 12 }}>{item.awaiting_confirmation ? "por confirmar" : item.status} ›</Text>
              </Pressable>
              {item.origin === "tienda" ? (
                <View style={{ paddingHorizontal: 12 }}>
                  <Pressable
                    testID={`contacto-${item.public_order_number}`}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: contactoDe === item.id }}
                    onPress={() => setContactoDe(contactoDe === item.id ? null : item.id)}
                    style={{ minHeight: 44, justifyContent: "center" }}
                  >
                    <Text style={{ color: colores.acento }}>{contactoDe === item.id ? "Ocultar contacto" : "Ver contacto del comprador"}</Text>
                  </Pressable>
                  {contactoDe === item.id ? <ContactoDelComprador pedidoId={item.id} api={api} /> : null}
                </View>
              ) : null}
            </View>
          )}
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
              Sin productos.
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`producto-${item.id}`}
              onPress={() => abrirEdicion(item)}
              accessibilityRole="button"
              accessibilityHint="Editar el producto"
              style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.tarjeta, gap: 10 }]}
            >
              <FotoProducto url={fotoMini(item)} nombre={item.name} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colores.texto, fontWeight: "600" }}>{item.name}</Text>
                <Text style={{ color: colores.textoSuave, fontSize: 12 }}>
                  {item.category ?? "Sin categoría"}
                  {item.variants?.length ? ` · ${item.variants.length} variantes` : ""}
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
              Sin promociones.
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
                  {item.valid_from ?? "sin inicio"} → {item.valid_to ?? "sin fin"}
                </Text>
              </View>
              <Text style={{ color: item.active ? colores.acento : colores.textoSuave, fontSize: 12 }}>
                {item.active ? "activa" : "inactiva"}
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
              Sin categorías.
            </Text>
          }
          renderItem={({ item }) => (
            <View style={[styles.fila, { borderColor: colores.borde, backgroundColor: colores.tarjeta }]}>
              <Text style={{ color: colores.texto, flex: 1 }}>{item.name}</Text>
              <Text style={{ color: item.active ? colores.acento : colores.textoSuave, fontSize: 12 }}>
                {item.active ? "activa" : "inactiva"}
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
      <View testID="foto-producto-vacia" style={marco} accessibilityLabel={`${nombre} sin foto`}>
        <Text style={{ color: colores.textoSuave, fontWeight: "700" }}>{(nombre.trim()[0] ?? "?").toUpperCase()}</Text>
      </View>
    );
  }
  return (
    <View style={marco}>
      <Image
        testID="foto-producto"
        source={{ uri: limpia }}
        accessibilityLabel={`Foto de ${nombre}`}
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

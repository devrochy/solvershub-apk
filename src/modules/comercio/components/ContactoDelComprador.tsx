import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@core/theme/theme-context";
import { enlaceTelefono, enlaceWhatsApp } from "@shared/domain/formato-clientes";
import type { OrderDetailOut } from "../api";

/** Quién compró en la tienda (HU-TDA-07). Llega con el detalle: la lista no lleva datos personales. */
export function ContactoDelComprador({ detalle }: { detalle: OrderDetailOut | "cargando" | "error" }) {
  const { colores } = useTheme();
  const suave = { color: colores.textoSuave };
  if (detalle === "cargando") return <ActivityIndicator accessibilityLabel="Cargando el contacto" />;
  if (detalle === "error") return <Text style={suave}>No pudimos cargar el contacto. Revisa tu conexión y vuelve a abrir el pedido.</Text>;
  if (!detalle.buyer_phone && !detalle.buyer_email) return <Text style={suave}>Este pedido ya no guarda los datos del comprador.</Text>;
  const enlaces = [
    { texto: "Llamar", url: enlaceTelefono(detalle.buyer_phone) },
    { texto: "WhatsApp", url: enlaceWhatsApp(detalle.buyer_phone, detalle.delivery_full_name) },
  ];
  return (
    <View testID="contacto-comprador" style={{ gap: 4 }}>
      {detalle.buyer_phone ? <Text selectable style={{ color: colores.texto }}>{detalle.buyer_phone}</Text> : null}
      {detalle.buyer_email ? <Text selectable style={{ color: colores.texto }}>{detalle.buyer_email}</Text> : null}
      <View style={styles.enlaces}>
        {enlaces.map(({ texto, url }) =>
          url ? (
            <Pressable key={texto} accessibilityRole="link" onPress={() => void Linking.openURL(url)} style={styles.enlace}>
              <Text style={{ color: colores.acento, fontWeight: "600" }}>{texto}</Text>
            </Pressable>
          ) : null,
        )}
      </View>
      <Text style={[suave, { fontSize: 12 }]}>Estos datos los escribió quien compró. Compruébalos antes de despachar.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  enlaces: { flexDirection: "row", gap: 20 },
  enlace: { minHeight: 48, justifyContent: "center" },
});

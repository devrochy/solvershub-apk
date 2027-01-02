import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@core/theme/theme-context";
import { enlaceTelefono, enlaceWhatsApp } from "@shared/domain/formato-clientes";
import type { OrderDetailOut } from "../api";
import { t } from "@/core/i18n";

/** Quién compró en la tienda (HU-TDA-07). Llega con el detalle: la lista no lleva datos personales. */
export function ContactoDelComprador({ detalle }: { detalle: OrderDetailOut | "cargando" | "error" }) {
  const { colores } = useTheme();
  const suave = { color: colores.textoSuave };
  if (detalle === "cargando") return <ActivityIndicator accessibilityLabel={t("Loading the contact")} />;
  if (detalle === "error") return <Text style={suave}>{t("We couldn't load the contact. Check your connection and open the order again.")}</Text>;
  if (!detalle.buyer_phone && !detalle.buyer_email) return <Text style={suave}>{t("This order no longer keeps the buyer's details.")}</Text>;
  const enlaces = [
    { texto: t("Call"), url: enlaceTelefono(detalle.buyer_phone) },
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
      <Text style={[suave, { fontSize: 12 }]}>{t("Whoever bought entered these details. Check them before shipping.")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  enlaces: { flexDirection: "row", gap: 20 },
  enlace: { minHeight: 48, justifyContent: "center" },
});

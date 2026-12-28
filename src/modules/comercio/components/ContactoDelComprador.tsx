import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import type { ClienteAdmin } from "@core/api/admin";
import { useTheme } from "@core/theme/theme-context";
import { enlaceTelefono, enlaceWhatsApp } from "@shared/domain/formato-clientes";
import { cargarPedido, type OrderDetailOut } from "../api";

/** Quién compró en la tienda (HU-TDA-07). Se pide al abrirlo: la lista no lleva datos personales. */
export function ContactoDelComprador({ pedidoId, api }: { pedidoId: string; api: ClienteAdmin }) {
  const { colores } = useTheme();
  const [estado, setEstado] = useState<OrderDetailOut | "cargando" | "error">("cargando");

  useEffect(() => {
    let vigente = true;
    cargarPedido(api, pedidoId).then(
      (p) => vigente && setEstado(p),
      () => vigente && setEstado("error"),
    );
    return () => {
      vigente = false;
    };
  }, [api, pedidoId]);

  const suave = { color: colores.textoSuave };
  if (estado === "cargando") return <ActivityIndicator accessibilityLabel="Cargando el contacto" />;
  if (estado === "error") return <Text style={suave}>No pudimos cargar el contacto. Revisa tu conexión y vuelve a abrirlo.</Text>;
  if (!estado.buyer_phone && !estado.buyer_email) return <Text style={suave}>Este pedido ya no guarda los datos del comprador.</Text>;
  const enlaces = [
    { texto: "Llamar", url: enlaceTelefono(estado.buyer_phone) },
    { texto: "WhatsApp", url: enlaceWhatsApp(estado.buyer_phone, estado.delivery_full_name) },
  ];
  return (
    <View testID="contacto-comprador" style={{ gap: 4 }}>
      {estado.buyer_phone ? <Text selectable style={{ color: colores.texto }}>{estado.buyer_phone}</Text> : null}
      {estado.buyer_email ? <Text selectable style={{ color: colores.texto }}>{estado.buyer_email}</Text> : null}
      {estado.delivery_city ? <Text style={{ color: colores.texto }}>{estado.delivery_city}</Text> : null}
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
  enlace: { minHeight: 44, justifyContent: "center" },
});

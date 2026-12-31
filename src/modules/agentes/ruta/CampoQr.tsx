import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import { shRadius, shSpace, shType } from "@core/theme/tokens";
import { Button, useKit } from "@shared/ui";
import { t } from "@/core/i18n";

export interface CampoQrProps {
  /** Vista previa: la URL firmada del QR guardado o la imagen local elegida. */
  uri: string | null;
  /** Elegida pero aún sin subir (el tipo de pago todavía no existe). */
  pendiente: boolean;
  ocupado: boolean;
  error: string | null;
  /** Solo dueño y master pueden subir o quitar; el resto solo lo ve. */
  puedeEditar: boolean;
  onElegir: () => void;
  onQuitar: () => void;
}

/** QR de la cuenta de transferencia: vista previa y adjuntar, reemplazar o quitar. */
export function CampoQr({ uri, pendiente, ocupado, error, puedeEditar, onElegir, onQuitar }: CampoQrProps) {
  const { c, tonos } = useKit();
  if (!uri && !puedeEditar) return null;
  return (
    <View style={styles.contenedor} testID="habilidades-qr">
      <Text style={[shType.label, { color: c.text }]}>{t("Account QR (optional)")}</Text>
      <Text style={[shType.dense, { color: c.textMuted }]}>
        {pendiente
          ? t("Uploads when you save. PNG, JPG or WEBP image up to 2 MB.")
          : t("Your customer gets it with the account details. PNG, JPG or WEBP image up to 2 MB.")}
      </Text>
      {uri ? (
        <Image testID="habilidades-qr-vista" source={{ uri }} style={[styles.vista, { borderColor: c.border }]} accessibilityLabel={t("Account QR code")} />
      ) : null}
      {puedeEditar ? (
        <View style={styles.botones}>
          <Button testID="habilidades-qr-elegir" variant="secondary" size="sm" iconLeft="photo-library" disabled={ocupado} onPress={onElegir}>
            {uri ? t("Replace QR") : t("Attach QR")}
          </Button>
          {uri ? (
            <Button testID="habilidades-qr-quitar" variant="secondary" size="sm" disabled={ocupado} onPress={onQuitar}>
              {t("Remove QR")}
            </Button>
          ) : null}
          {ocupado ? <ActivityIndicator testID="habilidades-qr-ocupado" /> : null}
        </View>
      ) : null}
      {error ? (
        <Text testID="habilidades-qr-error" accessibilityRole="alert" style={[shType.dense, { color: tonos.danger.fg }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { gap: shSpace[2] },
  vista: { width: 160, height: 160, borderRadius: shRadius.md, borderWidth: 1, resizeMode: "contain" },
  botones: { flexDirection: "row", flexWrap: "wrap", gap: shSpace[2], alignItems: "center" },
});

import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import type { ArchivoQr } from "../api";
import { errorDelArchivoQr } from "./habilidades";
import { t } from "@/core/i18n";

export type QrElegido = { archivo: ArchivoQr } | { error: string } | null;

const EXTENSION: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/**
 * Abre la galería y valida la imagen (PNG/JPEG/WEBP, ≤ 2 MB). No se recomprime ni se recorta: un QR debe llegar
 * intacto para que se pueda leer. `null` = canceló.
 */
export async function elegirQr(): Promise<QrElegido> {
  const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permiso.granted) return { error: t("Permission is needed to access your photos.") };
  const resultado = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: false, quality: 1 });
  const asset = resultado.canceled ? undefined : resultado.assets[0];
  if (!asset) return null;
  const type = (asset.mimeType ?? tipoPorExtension(asset.fileName ?? asset.uri)).toLowerCase();
  let bytes = asset.fileSize ?? 0;
  if (!bytes) {
    try {
      bytes = new File(asset.uri).size ?? 0;
    } catch {
      bytes = 0;
    }
  }
  const problema = errorDelArchivoQr({ type, bytes });
  if (problema) return { error: problema };
  return { archivo: { uri: asset.uri, name: asset.fileName ?? `qr.${EXTENSION[type] ?? "jpg"}`, type } };
}

function tipoPorExtension(nombre: string): string {
  const ext = /\.([a-z0-9]+)(?:\?.*)?$/i.exec(nombre)?.[1]?.toLowerCase();
  return ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "webp" ? "image/webp" : "";
}

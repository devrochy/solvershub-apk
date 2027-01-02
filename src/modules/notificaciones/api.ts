import { apiV1 } from "@core/config";
import { fetchApi } from "@core/api/http";
import { t } from "@/core/i18n";

/**
 * Cliente de registro de dispositivos de push (ADR-0095, HU-APP-05).
 * Contrato: `POST/DELETE /api/v1/me/push-token` del backend (core/api/routers/push.py).
 */

export async function registrarPushToken(
  adminToken: string,
  tenantId: string,
  expoToken: string,
  platform: "android" | "ios",
): Promise<void> {
  const res = await fetchApi(apiV1("/me/push-token"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${adminToken}`,
      "X-Tenant-Id": tenantId,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ token: expoToken, platform }),
  });
  if (!res.ok) {
    throw new Error(t("push-token registration failed: {status}", { status: res.status }));
  }
}

export async function darDeBajaPushToken(
  adminToken: string,
  tenantId: string,
  expoToken: string,
): Promise<void> {
  const res = await fetchApi(apiV1("/me/push-token"), {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${adminToken}`,
      "X-Tenant-Id": tenantId,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ token: expoToken, platform: "android" }),
  });
  if (!res.ok) {
    throw new Error(t("push-token removal failed: {status}", { status: res.status }));
  }
}

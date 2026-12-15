---
estado: completado en código (sin OTA ni prueba en dispositivo)
tags: [conexiones, acceso, asistente-personal, spec-61, hu-pers-04, hu-pers-09]
---

# Acceso restringido por conexión y asistente personal en la APK

- **Origen:** SPEC-61. El backend (agent-core#1111, #1113, #1116) ya trae el acceso por conexión y el tipo `personal`;
  el panel (solvershub-panel#447 y #448) tiene sus pantallas. Aquí va lo mismo para la APK.
- **Acceso (HU-PERS-04):** `src/modules/configuracion/acceso.ts` (reglas y llamadas a
  `/admin/connections/{id}/access…`) y `components/AccesoSheet.tsx`. La fila de conexión de Configuración suma «Acceso»
  en WhatsApp oficial, QR, Twilio, Telegram y chat web: modo público/restringido con confirmación, contactos con
  etiqueta, alta por número (oficial y Twilio) o código de vínculo con vencimiento (Telegram y QR), baja con
  confirmación y rechazos recientes sin contenido. El chat web solo explica por qué no se puede restringir. Solo el
  propietario y el master cambian el acceso (`tenantRole === "owner"`).
- **Asistente personal (HU-PERS-09):** `src/modules/agentes/personal.ts` y el paso «Dónde atiende» de
  `AsistenteDeAgente`: un personal solo enciende conexiones restringidas, las públicas quedan deshabilitadas con su
  motivo, nunca llega con una pública marcada, y sin restringida avisa que debe elegir o crear una. Un personal sin
  canal se prueba igual, con el aviso «aún no atiende por ningún canal». Las preguntas propias del tipo ya llegan de
  `GET /admin/agent-types`.
- **Tipos:** regenerados de `origin/develop`. El esquema estaba atrasado: dos usos quedaron al descubierto y se
  corrigieron (`guardarBrain` omite `nivel_ia` a propósito —la API solo lo cambia si viene en el cuerpo— y el fixture
  de `TipoDePago` suma `tiene_qr`).

## Verificación

- `npm run check` (fronteras, tipos, lint, typecheck, tests).
- Pruebas nuevas: `acceso.test.ts`, `AccesoSheet.test.tsx`, `personal.test.ts`, y casos en `ConfiguracionScreen.test.tsx`
  y `AsistenteDeAgente.test.tsx`.
- Sin probar en un dispositivo ni publicar por OTA.

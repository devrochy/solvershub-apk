# Smoke E2E de la app oficial (Maestro)

Flujos de regresión de cobranza (HU-APP-07). Se corren contra el **APK preview**
(build EAS `preview`) instalado en un emulador o dispositivo, con la API de test
(`EXPO_PUBLIC_API_URL` horneada en el build).

## Requisitos

1. Build: `eas build --profile preview` (o `eas build --profile development` con dev client).
2. `maestro` CLI (`curl -fsSL https://get.maestro.mobile.dev | bash`) y un emulador
   arrancado (`adb devices` con un dispositivo).
3. Credenciales demo en test: `gestor@demo.test` / `demo12345` (seed `seed_demo_login.py`).

## Corrida

```bash
maestro test e2e/smoke-cobranza.yaml     # campo (gestor)
maestro test e2e/smoke-panel-dueno.yaml  # panel (dueño)
maestro test e2e/smoke-asistente-agentes.yaml  # Nuevo agente en 5 estaciones (dueño; no crea nada)
```

Cada flujo arranca sin sesión: entre corridas, `adb uninstall com.solvershub.apk` +
`adb install <apk>` (`install -r` conserva la sesión y `pm clear` está bloqueado en
OPPO). El dispositivo sigue aprobado porque el ANDROID_ID no cambia con la misma
clave de firma.

## Casos cubiertos

1. Login unificado → selector de negocio → "Cobranza Demo".
2. Campo: carteras → diario del día.
3. Registro de una visita de pago (cuota + método efectivo).
4. Modo avión → segundo pago queda en la cola → reconectar → sincronización
   (contador "N sin subir" llega a 0, sin duplicados).
5. Liquidación del día (flujo completo si el día tiene eventos).

### Panel del dueño (`smoke-panel-dueno.yaml`)

1. Login del dueño (`dueno-a@demo.test`) → selector de negocio → "Cobranza Demo".
2. Cobranza → área Equipo → Gestores (modal con permisos finos, sin guardar).
3. Ventas → Resumen con KPIs.
4. Agenda → pestaña Horario (guarda los valores sin cambios → "Horario guardado.") → pestaña Google Calendar.
5. Configuración → General → guarda Identidad sin cambios ("Identidad guardada.").
6. Conexiones → Meta → Producción → corre las comprobaciones.
7. El tema se alterna desde la tarjeta de la cuenta del cajón (`cajon-cuenta` → `cajon-tema`).
8. Perfil se abre desde la tarjeta (`cajon-perfil`) y se vuelve con `back`.

Desde HU-DS-11 (D-34) el panel en la app navega con el header (`panel-menu`,
`panel-buscar`) y el cajón lateral. El tema vive en la tarjeta de la cuenta. Con el menú v2 (HU-UX-11) el
cajón tiene grupos por tarea `cajon-grupo-<id>` (`operacion`, `asistente`,
`negocio`, `cuenta`, `plataforma`) que arrancan plegados (hay que abrir el grupo
antes de buscar su `cajon-item-<id>`) y una fila por entrada `cajon-item-<id>`
(`resumen`, `conversaciones`, `clientes`, `agentes`, `conexiones`, `agenda`,
`ventas`, `cobranza`, `consumo`, `equipo`, `configuracion`, `negocios`). Cada
entrada abre su primera pestaña permitida y la pantalla muestra solo las
pestañas de esa entrada (Equipo → Colaboradores, sin barra; Configuración →
General, Habilidades, Push y `config-fallos`, que abre Mensajes fallidos); las
demás se tocan dentro de la pantalla. Cobranza va en dos niveles (HU-UX-12): las
áreas Resumen, Carteras, Actividad, Equipo y Asistente son `cobranza-area-<area>`
(fila `cobranza-pestanas`) y las secciones del área, `cobranza-<seccion>` (fila
`cobranza-secciones`, solo si el área tiene más de una).

## Estado

Verificado en dispositivo real (OPPO CPH2603) el 2026-10-07:

- Build `preview` (EAS) instalado por `adb install`, con
  `EXPO_PUBLIC_API_URL=https://test.solvershub.site/api/pack/pack_cobranza`
  (definido en `eas.json`, perfil preview).
- Smoke completo en verde: login unificado → negocio → cartera → diario →
  liquidación → generar trayecto → cliente cercano.
- **Certificate pinning (positivo)**: el smoke corre sobre HTTPS contra
  `test.solvershub.site`, así que todo el flujo pasa por el pin de la CA
  (LE YE2 / ISRG Root X2); si el pin no coincidiera, el login fallaría con
  error TLS.
- **Certificate pinning (negativo)**: para probar el rechazo, editar el
  plugin `solvershub-nsc` con un pin de otra CA, reconstruir y verificar que
  el login falla con error de certificado (no con 401/403).

APK preview v5 (EAS `04fbf0ed-3d3e-4479-ba14-f30d88f71533`, fix de área segura
#134), mismo dispositivo, 2026-10-07: `smoke-cobranza.yaml` y
`smoke-panel-dueno.yaml` completos en verde.

## Semilla requerida

El smoke asume el tenant demo sembrado (`seed_demo_login.py`):

- `gestor@demo.test` con membresía de campo en "Cobranza Demo".
- Dispositivo del equipo de prueba vinculado y **aprobado** por el dueño
  (`dueno-a@demo.test`, `POST /pack/cobranza/devices/{id}/status`).
- Cartera "Cobranza Demo" asignada al gestor
  (`PUT /portfolios/{id}` con `gestor_id`).
- Permisos del gestor (`PUT /collectors/{id}/permissions`) incluyendo
  `registrar_pago` (sin fila, el servidor responde 403 y la app dice «No se pudo registrar el pago.») y
  `generar_reporte`, y config de cartera `generar_reportes_apk: true`
  (`PUT /portfolios/{id}/config`).

## Visita con ubicación simulada (HU-COB-07)

`cobranza-visita-en-zona.yaml` y `cobranza-visita-fuera-de-zona.yaml` registran un pago de $100 con la posición
del gestor simulada con `setLocation` y comprueban el aviso que da la app (D-84: fuera de zona no bloquea el cobro).
Usan dos sub-flujos: `_cobranza-abrir-cliente.yaml` (entra, abre el diario y el cliente más cercano) y
`_cobranza-llenar-pago.yaml` (abre la cuota actual y deja el pago listo, sin guardar).

```bash
maestro test e2e/cobranza-visita-en-zona.yaml -e CLIENTE_LAT=<lat del cliente> -e CLIENTE_LNG=<lng>
maestro test e2e/cobranza-visita-fuera-de-zona.yaml -e GESTOR_LAT=<lat a >150 m> -e GESTOR_LNG=<lng>
```

- **Sesión**: si el gestor ya inició sesión en el equipo, el login y el selector de negocio se saltan; así la
  contraseña de una cuenta real no pasa por el flujo. Sin sesión, usa `GESTOR_USUARIO`, `GESTOR_PASSWORD` y
  `NEGOCIO` (por defecto, el gestor demo).
- **El punto fuera de zona** debe dejar al mismo cliente como el más cercano del diario, a más de 150 m (radio por
  defecto). Ensáyalo antes sin guardar: los dos sub-flujos solos, con el mismo `setLocation`.
- **Requisitos del gestor**: permiso `registrar_pago` y el equipo aprobado por el dueño (Seguridad).
- **Dónde corre**: en un emulador. En el OPPO (ColorOS) `setLocation` falla: ColorOS niega `pm grant` a adb aun con
  «Desactivar supervisión de permisos». La APK debe traer `x86_64` para el emulador; la preview de EAS es solo arm64
  y se cierra al abrir. Build local: `npx expo prebuild --platform android` con `EXPO_PUBLIC_API_URL` de test y
  `./gradlew :app:assembleRelease -PreactNativeArchitectures=x86_64`.
- **Teclado**: con el teclado abierto, la hoja de la cuota (`ModalConFooter`) salta entre dos posiciones y el toque
  en guardar se pierde; el sub-flujo lo cierra tocando la etiqueta «Pagos» (`hideKeyboard` cierra la hoja).
- **adb**: en este emulador la conexión se corta a veces al abrir la app (`device offline`); repetir la corrida.

### Resultado (2026-12-22)

Emulador Android 15 (x86_64) con la APK de `develop` 62777c1, contra test, PrestaYa, gestora juanis,
clienta Luz Marina Castillo (radio 150 m):

| Flujo | Posición simulada | App | Base de test |
|---|---|---|---|
| En zona | la del cliente | «Pago registrado.», sin aviso | pago y visita `en_zona`, 0 m, posición guardada |
| Fuera de zona | 308 m al sur | «Registrado, pero estás lejos del cliente (a 308 m del cliente)…» | pago y visita `fuera_de_zona`, 308 m; notificación «Visita fuera de zona» al dueño con push enviado |

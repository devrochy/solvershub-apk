---
name: publicar-ota
description: >
  Publica un OTA (EAS Update) de solvershub-apk a `preview`, `pin-negativo` o `staging` desde un
  worktree limpio con `npm ci`, comprueba que el runtime coincide con el del canal, publica con
  `scripts/publicar-ota.sh`, registra el grupo para rollback y guía la verificación en el OPPO.
  Úsala cuando el usuario diga "publica un OTA", "sube esto por OTA", "manda el update a preview"
  o "que llegue al teléfono". Nunca publica a `production`: eso lo corre el dueño.
argument-hint: "<preview|pin-negativo|staging> \"mensaje\" [ref=origin/develop]"
disable-model-invocation: true
---

# Publicar un OTA (EAS Update)

Un OTA reemplaza **solo JS y assets** y llega únicamente a los binarios con el **mismo runtime**
(el fingerprint). Contexto: `docs/build-release.md` (§ OTA y § Rollback).
`S=.claude/skills/publicar-ota/scripts/preparar.sh`

## Reglas que no se saltan

1. **Siempre con `scripts/publicar-ota.sh`**, nunca `eas update` a mano: `EXPO_PUBLIC_API_URL` se
   incrusta en el bundle y `eas update` no lee el `env` de `eas.json`; sin el script el bundle toma
   `.env.local` (la API de la LAN) y la app queda apuntando a otro lado.
2. **Desde un worktree limpio con `npm ci`** (lo hace `preparar.sh`), no desde tu checkout de trabajo.
   Con `node_modules` enlazado o reutilizado, el runtime sale distinto (`12b919…`, `859c84eb…`) y el
   OTA **no le llega a ningún teléfono sin avisar**. Y un OTA sale del *árbol de trabajo*, no de un
   commit: publicar desde un checkout con cambios sin commitear sube cambios que nadie revisó.
3. **`production` no se publica desde una sesión.** Si piden ese canal, no ejecutes nada: prepara
   (`$S production`), explica el comando `scripts/publicar-ota.sh production "…"` y que lo corra el
   dueño. `preview`, `pin-negativo` y `staging` apuntan a la API de **test**.
4. **Publicar es hacia afuera** (llega a teléfonos reales): pedir el OK del usuario en el chat antes
   del paso 3, mostrando canal, mensaje, rama y commit.
5. Falta canal o mensaje → pedirlos; no inventarlos. El mensaje queda en el historial de EAS.
6. **Un cambio nativo no va por OTA** (dependencia con código nativo, plugin, `app.json`, ícono, SDK
   de Expo, pinning): cambia el fingerprint; hace falta un build (ver `apk-build-local` en memoria).

## Pasos

### 1. Preparar y comprobar el runtime

```bash
$S preview origin/develop            # o la rama/commit que toque; etiqueta opcional como 3.er argumento
```

Crea `../solvershub-apk-ota-<etiqueta>` en el commit pedido, corre `npm ci`, calcula el runtime
local y lo compara con el del último OTA del canal. Termina con:

- `RESULTADO: OK` → seguir.
- `RESULTADO: DISTINTO` (exit 3) → **detenerse**. Es un cambio nativo o `node_modules` no es el de
  `npm ci`. No publicar; avisar al usuario (build nuevo, `docs/build-release.md` § ¿OTA o AAB nuevo?).
- `sin referencia en el canal` → confirmar el runtime del APK instalado
  (`unzip -p <apk> assets/fingerprint`) antes de seguir.

Si publicas una **rama sin mergear** (para revisar antes), dilo en el mensaje del OTA y recuerda que,
si luego se mergea con más cambios, hay que **republicar desde `develop`**.

### 2. Verificar el código (solo si no viene de `develop`)

El CI de `develop` ya corrió todo. Si el ref es una rama o hay duda: `cd <worktree> && npm run check`
(fronteras, tipos de API, lint, typecheck, tests). Si falla, no publicar.

### 3. Publicar (con OK del usuario)

```bash
cd ../solvershub-apk-ota-<etiqueta>
scripts/publicar-ota.sh preview "Qué cambia, en una línea (HU/PR)"
```

- Necesita sesión de EAS (`npx eas-cli whoami`); si no hay, pedirle al usuario el login.
- **Red:** `api.expo.dev` corta seguido (ETIMEDOUT, o `graphql` fallando). Reintentar cada 40–60 s,
  hasta ~5 veces. Un error que no es de red (auth, canal inválido, runtime) no se reintenta.
- **Navidad:** `EXPO_PUBLIC_XMAS_DOODLE=on|off` fuerza el doodle y se resuelve al empaquetar, por eso
  un OTA basta. Para revisarlo: `EXPO_PUBLIC_XMAS_DOODLE=on scripts/publicar-ota.sh preview "…"`.
  Con `on`, el canal muestra Navidad **todo el año**: después de la revisión hay que **republicar sin
  la variable** para que vuelva a mandar la fecha. Anotar el pendiente si se deja `on`.
- El CLI es `npx eas-cli`, no `eas`.

### 4. Registrar el rollback

```bash
npx eas-cli update:list --branch <canal> --limit 3 --json --non-interactive
```

Anotar el **grupo nuevo** y el **grupo anterior** (el de rollback), el runtime y el commit. Dejarlo en
la memoria `ota-eas-update` del proyecto (una línea por OTA) y en el `CHANGELOG.md` solo si el
usuario lo pide.

### 5. Verificar en el teléfono (OPPO)

La app baja el OTA **al abrirse** y lo aplica **en el arranque siguiente**: hay que abrirla **dos
veces**, cerrando del todo entre una y otra (`adb shell am force-stop com.solvershub.apk`, abrir,
repetir). `adb` está en `~/Android/platform-tools/adb`; si `adb devices` sale vacío, el cable USB (es
inestable) o el modo MTP. Comprobar que se ve el cambio en pantalla (captura con
`adb exec-out screencap -p > captura.png`). Si el backend de test aún no tiene lo que el OTA espera
(endpoints, banderas como `FEEDBACK_ENABLED`), la pantalla puede salir vacía o con la entrada oculta:
no es un fallo del OTA. Sin teléfono conectado, reportarlo como «publicado, **sin verificar en el
dispositivo**», nunca como verificado.

Para un smoke completo con Maestro: skill `smoke-apk`.

## Rollback

```bash
npx eas-cli update:republish --group <grupo-anterior> --non-interactive
```

Al mismo canal. Solo si el usuario lo pide. Si el problema es de pinning o nativo, el OTA no alcanza:
AAB nuevo (`docs/seguridad.md`).

## Limpieza

Los worktrees `solvershub-apk-ota-*` pesan ~1 GB cada uno (`node_modules`): borrarlos al terminar
(`git worktree remove <ruta>`, sin forzar: el hook de guardas bloquea los comandos que llevan la
opción de forzado, y no hace falta porque `node_modules` está ignorado por git). Si el worktree tiene
cambios sin commitear, no forzar: avisar. No tocar worktrees de otras sesiones.

## Informe final

Canal, mensaje, commit, runtime, **grupo nuevo y grupo anterior**, reintentos que hicieron falta,
estado de la verificación en el dispositivo (hecha / pendiente), y si quedó Navidad forzada.

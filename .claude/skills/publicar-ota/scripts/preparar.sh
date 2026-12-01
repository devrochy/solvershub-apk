#!/usr/bin/env bash
# Prepara un worktree LIMPIO para publicar un OTA y comprueba que llegará a los teléfonos.
# No publica nada: solo deja listo el directorio y dice si el runtime coincide con el del canal.
#
#   preparar.sh <preview|pin-negativo|staging|production> [ref=origin/develop] [etiqueta]
#
# Por qué un worktree limpio con `npm ci` (lección de 2026-10-26 y 2026-10-31): el runtime del OTA
# es el fingerprint del proyecto. Con `node_modules` enlazado o reutilizado de otro checkout sale
# otro hash (12b919…, 859c84eb…) y el OTA no le llega a ningún teléfono, sin ningún error visible.
set -euo pipefail

CANAL="${1:-}"
REF="${2:-origin/develop}"
case "$CANAL" in preview | pin-negativo | staging | production) ;; *)
  echo "Uso: $0 <preview|pin-negativo|staging|production> [ref] [etiqueta]" >&2; exit 1;; esac

PRINCIPAL="$(git worktree list --porcelain | awk '/^worktree /{print substr($0,10); exit}')"
ETQ="${3:-$(date +%m%d-%H%M)}"
DIR="$(dirname "$PRINCIPAL")/solvershub-apk-ota-$ETQ"
[ -e "$DIR" ] && { echo "Ya existe $DIR; elige otra etiqueta o bórralo." >&2; exit 1; }

echo "==> worktree limpio en $DIR ($REF)"
git -C "$PRINCIPAL" fetch -q origin
git -C "$PRINCIPAL" worktree add --detach "$DIR" "$REF" >/dev/null 2>&1
cd "$DIR"
COMMIT="$(git log -1 --format='%h %s')"
echo "    commit: $COMMIT"

echo "==> npm ci (1-2 min)"
npm ci --no-audit --no-fund >/tmp/ota-npm-ci.$$.log 2>&1 || { echo "npm ci falló; ver /tmp/ota-npm-ci.$$.log" >&2; exit 1; }
rm -f /tmp/ota-npm-ci.$$.log

echo "==> runtime (fingerprint) del código local"
LOCAL="$(npx expo-updates fingerprint:generate --platform android 2>/dev/null | python3 -I -c "
import json,sys
t=sys.stdin.read(); print(json.loads(t[t.index('{'):])['hash'])")"
echo "    local : $LOCAL"

echo "==> último OTA del canal '$CANAL'"
if LISTA="$(timeout 90 npx eas-cli update:list --branch "$CANAL" --limit 3 --json --non-interactive 2>/dev/null)"; then
  echo "$LISTA" | python3 -I -c "
import json,sys
t=sys.stdin.read(); d=json.loads(t[t.index('{'):])
for u in d.get('currentPage', []):
    print('    grupo %s  runtime %s  %s' % (u['group'], u['runtimeVersion'][:8], u['message'][:80]))
" || echo "    (no se pudo leer la lista)"
  REMOTO="$(echo "$LISTA" | python3 -I -c "
import json,sys
t=sys.stdin.read(); d=json.loads(t[t.index('{'):]); p=d.get('currentPage', [])
print(p[0]['runtimeVersion'] if p else '')")"
else
  REMOTO=""; echo "    (sin respuesta de EAS: red o sesión; ver 'npx eas-cli whoami')"
fi

echo
if [ -z "$REMOTO" ]; then
  echo "RESULTADO: sin referencia en el canal; confirma el runtime del APK instalado (unzip -p <apk> assets/fingerprint)."
elif [ "$LOCAL" = "$REMOTO" ]; then
  echo "RESULTADO: OK — el runtime coincide con el del canal ($LOCAL). El OTA llegará a los teléfonos."
else
  echo "RESULTADO: DISTINTO — local $LOCAL, canal $REMOTO."
  echo "  El cambio es nativo (dependencia, plugin, app.json, ícono) o node_modules no es el de 'npm ci'."
  echo "  No publiques: un OTA así no llega a los APK instalados. Hace falta un build nuevo (docs/build-release.md)."
  exit 3
fi
echo "Siguiente: cd $DIR && scripts/publicar-ota.sh $CANAL \"mensaje\""

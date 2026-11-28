# Edición navideña de la marca (2026)

Capa **aditiva** sobre el logo oficial: la geometría del isotipo y del wordmark no cambia.

- **Temporada:** 1 dic – 6 ene, hora de Bogotá (`src/core/navidad.ts`). `EXPO_PUBLIC_XMAS_DOODLE=on|off` fuerza el
  resultado al empaquetar el bundle; sin valor manda la fecha. Jest fija `off`.
- **Qué cambia (llega por OTA):** logo vertical del login y logo horizontal con ícono (`LogoHorizontal`), con la edición ronda 10:
  guirnaldas enrolladas en las líneas de HUB con luces amarillas pegadas y gorro de felpa a la derecha. PNG en
  `assets/marca/navidad/`, derivados del set `navidad-2026`.
- **Qué NO cambia:** el ícono de la app (gorro a la derecha + hilo de luces amarillas) y la pantalla de arranque
  son del build nativo; un OTA no los toca. Si se quiere en la tienda, hace falta un build nuevo con
  `assets/icon.png` y `android-icon-*` de la edición navideña y volver a los neutros el 7 de enero.
- **Retirada:** el 7 de enero vuelve solo el neutro. Para quitar el código, borrar `assets/marca/navidad/`,
  `src/core/navidad.ts` y sus usos en `marca.ts`, `LogoHorizontal.tsx` y `LoginUnificadoScreen.tsx`.
- No usar en facturas, contratos ni documentos legales.

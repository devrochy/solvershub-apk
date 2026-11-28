# navidad-2026-marca

Edición navideña de la marca (1 dic – 6 ene) como capa aditiva sobre el logo oficial.

## Resultado

- `src/core/navidad.ts` (`esNavidad`, hora de Bogotá, `EXPO_PUBLIC_XMAS_DOODLE=on|off`) con pruebas.
- Login (`marca.ts`, `LoginUnificadoScreen`) y `LogoHorizontal` cambian a los PNG de `assets/marca/navidad/`.
- Jest fija `off` en `jest.setup.ts`; `marca.test.ts` cubre las dos ediciones.
- Fuera de alcance: ícono nativo y pantalla de arranque (requieren build); ver `docs/navidad-2026.md`.
- Verificado: eslint, tsc y jest (`src/core`, auth, onboarding) en verde; no se corrió `npm run check` completo.

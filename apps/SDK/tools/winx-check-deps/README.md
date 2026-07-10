# winx-check-deps

Linter que valida el `package.json` de una `.wxapp` contra la política de dependencias permitidas en WinX.

## Reglas (canónicas)

1. **Permitidas siempre**: `react`, `react-dom`, `@mui/material`, `@emotion/react`, `@emotion/styled`, cualquier `@winx/*`, `winx-af`.
2. **Prohibidas**:
   - `@mui/icons-material` (usar `@winx/icons`).
   - `axios`, `node-fetch` (usar `fetch` nativo de Bun).
   - `electron`, `tauri`, `nw.js` (WinX usa winx-jr).
   - Cualquier paquete que requiera **cuenta cloud** (analytics, telemetría, etc.).
   - Paquetes con licencias **no OSI-approved** o **CC BY-NC**.
3. **Bajo permiso explícito** (PR review): nuevas deps fuera de la lista anterior.

## Uso (cuando esté implementado)

```bash
bun winx-check-deps              # valida ./package.json
bun winx-check-deps ./apps/foo   # valida apps/foo/package.json
bun winx-check-deps --json       # output JSON para CI
```

## Salida

```
✗ @mui/icons-material            FORBIDDEN — use @winx/icons instead
✗ axios                          FORBIDDEN — use native fetch
✓ react                          allowed
✓ @winx/aki                      allowed (workspace)
⚠ some-random-pkg                UNKNOWN — needs review (license: MIT)
```

Exit codes: `0` = OK, `1` = forbidden deps found, `2` = arguments error.

## Estado

🚧 Stub. Implementación real en `src/index.ts`.

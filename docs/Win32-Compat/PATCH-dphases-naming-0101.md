# PATCH — D1–D4: reconciliar naming `winx-*` / `@winx/*` → `winxos-*` / `@winxos/*` (ADR-0101)

- **Tipo**: parche de documentación (reconciliación de naming)
- **Fecha**: 2026-06-30
- **ADR**: [ADR-0101](ADR-0101-win32-compat-differentiation-layer.md)
- **Objetivo**: alinear los nombres de trabajo de los documentos de fase `D1`–`D4` con el convenio canónico `winxos-*` / `@winxos/*` ya usado en el catálogo y en ADR-0101/su patch. Regla 2 de ADR-0101.
- **Alcance**: solo `Win32-Compat/D1_Glass_Theming.md`, `D2_AI_Accessibility_Bridge.md`, `D3_Transparent_Crypto_ZPM.md`, `D4_Capability_Sandboxing.md`. No cambia contenido técnico; solo identificadores de componente/paquete.
- **Aplicación**: renombrado global de tokens (sed-style) para WSL. Cada token de origen es un identificador único y seguro de reemplazar globalmente en su archivo.

---

## NO renombrar (preservar tal cual)

Estos tokens contienen `winx`/`WinX` pero **no** deben tocarse:

- `WinXOS`, `WinX`, `WinX-NT`, `JarWinX` — marca / nombres de producto y subsistema.
- `WinXCryptoProvider` — nombre de interfaz canónico ([ADR-0091](ADR-0091_CryptoPolicy_WinXOS.md)).
- `winx-akid` — broker AKI, nombre canónico preexistente ([ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md)); fuera del alcance de esta reconciliación.
- `.wxapp`, `.wxpkg` — extensiones.

---

## D1 — `D1_Glass_Theming.md` (renombrado global)

| Buscar (todas las apariciones) | Reemplazar por |
| --- | --- |
| `winx-win32-decorator` | `winxos-win32-decorator` |
| `@winx/uxtheme-shim` | `@winxos/uxtheme-shim` |
| `winx-dpi-bridge` | `winxos-dpi-bridge` |
| `@winx/ui` | `@winxos/ui` |

## D2 — `D2_AI_Accessibility_Bridge.md` (renombrado global)

| Buscar (todas las apariciones) | Reemplazar por |
| --- | --- |
| `winx-uia-bridge` | `winxos-uia-bridge` |
| `@winx/uia-adapter` | `@winxos/uia-adapter` |
| `@winx/ui` | `@winxos/ui` |

> `winx-akid` permanece sin cambios (ver «NO renombrar»).

## D3 — `D3_Transparent_Crypto_ZPM.md` (renombrado global)

| Buscar (todas las apariciones) | Reemplazar por |
| --- | --- |
| `winx-crypto-provider` | `winxos-crypto-provider` |
| `@winx/signal-protocol` | `@winxos/signal-protocol` |
| `@winx/simplex-adapter` | `@winxos/simplex-adapter` |
| `winx-win32-fs-crypto` | `winxos-win32-fs-crypto` |

> `WinXCryptoProvider` (interfaz) permanece sin cambios.

## D4 — `D4_Capability_Sandboxing.md` (renombrado global)

| Buscar (todas las apariciones) | Reemplazar por |
| --- | --- |
| `winx-capability-broker` | `winxos-capability-broker` |
| `winx-win32-sandbox` | `winxos-win32-sandbox` |
| `@winx/capability-profile` | `@winxos/capability-profile` |

---

## Comando de verificación (opcional, WSL)

Tras aplicar, no debe quedar ningún identificador de componente `winx-*`/`@winx/*` de la lista anterior:

```
grep -nE '(winx-win32-decorator|winx-dpi-bridge|winx-uia-bridge|winx-crypto-provider|winx-win32-fs-crypto|winx-capability-broker|winx-win32-sandbox|@winx/(uxtheme-shim|ui|uia-adapter|signal-protocol|simplex-adapter|capability-profile))' Win32-Compat/D[1-4]_*.md
```

Salida vacía = reconciliación completa. (Nota: `winx-akid` y `WinX*` seguirán apareciendo y es correcto.)

---

## Resultado

Los identificadores de componente y paquete de `D1`–`D4` quedan alineados con `winxos-*` / `@winxos/*`, coherentes con `ADR-0101`, su patch de catálogo y el convenio del catálogo. Sin cambios de contenido técnico; `winx-akid`, `WinXCryptoProvider` y la marca `WinX*` se preservan.

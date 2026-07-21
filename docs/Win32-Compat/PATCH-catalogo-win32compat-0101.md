# PATCH — `10_Catalogo_Servicios.md`: registrar componentes y tools AKI de Win32-Compat (ADR-0101)

- **Tipo**: parche de catálogo (registro previo a desarrollo)
- **Fecha**: 2026-06-30
- **ADR**: [ADR-0101](Win32-Compat/ADR-0101-win32-compat-differentiation-layer.md)
- **Objetivo**: dar de alta los **9 componentes** y **8 herramientas AKI** de la capa de diferenciación Win32 (fases D1–D4), cumpliendo la regla de registro previo. Naming reconciliado al convenio `winxos-*` / `@winxos/*`.
- **Alcance**: añade un subapartado de servicios (§5.2), un subapartado de tools AKI (§7.3), una nota en el resumen §10 y una fila en el historial §11.1. **No** reescribe filas existentes; solo añade.
- **Aplicación**: ediciones de buscar/reemplazar para WSL. Cada **Buscar** es una ancla única ya presente en el archivo; se reemplaza por sí misma + el bloque nuevo.

---

## Edición 1 — alta de componentes (nuevo §5.2, antes de «## 6. Tier 4»)

**Buscar:**
```
## 6. Tier 4 — Addons (paquetes `.wxpkg` del Store)
```

**Reemplazar por:**
```
### 5.2 Win32-Compat — Theming, puente IA, cripto-FS y sandbox (ADR-0101)

> Componentes de la **capa de diferenciación Win32** ([ADR-0101](Win32-Compat/ADR-0101-win32-compat-differentiation-layer.md)).
> Se montan sobre el substrato (Wine 11 + ejecutivo WinX-NT, [ADR-0086](decisions/ADR-0086-winx-nt-executive-architecture.md)); no lo reimplementan.
> Tier por componente en la columna correspondiente. Todos 🟡 planificados (D3 bloqueado por §8.3 de ADR-0091).

| Componente | Display | Tipo | Lenguaje | Origen | Estado | Doc |
| --- | --- | --- | --- | --- | --- | --- |
| `winxos-win32-decorator` | WinX Win32 Decorator | daemon (SSD, Tier 2) | C + Rust | propio | 🟡 D1 | [ADR-0101 · D1](Win32-Compat/D1_Glass_Theming.md) |
| `@winxos/uxtheme-shim` | WinX UxTheme Shim | dll/sdk (Tier 1/2) | C | propio | 🟡 D1 | [ADR-0101 · D1](Win32-Compat/D1_Glass_Theming.md) |
| `winxos-dpi-bridge` | WinX DPI Bridge | servicio (Tier 2) | Rust | propio | 🟡 D1 | [ADR-0101 · D1](Win32-Compat/D1_Glass_Theming.md) |
| `winxos-uia-bridge` | WinX UIA Bridge | daemon (Tier 1) | Rust | propio | 🟡 D2 | [ADR-0101 · D2](Win32-Compat/D2_AI_Accessibility_Bridge.md) |
| `@winxos/uia-adapter` | WinX UIA Adapter | sdk (Tier 1/3) | TypeScript + Rust | propio | 🟡 D2 | [ADR-0101 · D2](Win32-Compat/D2_AI_Accessibility_Bridge.md) |
| `winxos-win32-fs-crypto` | WinX Win32 FS Crypto | servicio (Tier 1) | Rust | propio | 🟡 §8.3 (D3) | [ADR-0101 · D3](Win32-Compat/D3_Transparent_Crypto_ZPM.md) |
| `winxos-capability-broker` | WinX Capability Broker | servicio (Tier 0/1) | Rust | propio | 🟡 D4 | [ADR-0101 · D4](Win32-Compat/D4_Capability_Sandboxing.md) |
| `winxos-win32-sandbox` | WinX Win32 Sandbox | servicio (Tier 1) | Rust | propio | 🟡 D4 | [ADR-0101 · D4](Win32-Compat/D4_Capability_Sandboxing.md) |
| `@winxos/capability-profile` | WinX Capability Profile | sdk (Tier 1) | TypeScript | propio | 🟡 D4 | [ADR-0101 · D4](Win32-Compat/D4_Capability_Sandboxing.md) |

- **`winxos-uia-bridge`** (Tier 1, **núcleo**) — implementa el lado servidor UIA/MSAA del subsistema Win32 y lo expone a AKI. Es la base de D2; pilota apps Win32 arbitrarias sin que estas tengan integración. Sujeto a K0/K1/K2.
- **`winxos-win32-fs-crypto`** (Tier 1) — interpone `WinXCryptoProvider` ([ADR-0091](decisions/ADR-0091_CryptoPolicy_WinXOS.md)) en la capa FS del subsistema (mapeo `C:\`); cifrado transparente y ZPM para apps legacy. **No se desarrolla hasta §8.3.**
- **`winxos-capability-broker`** + **`winxos-win32-sandbox`** (Tier 0/1) — doble confinamiento: filtro de syscalls NT en el ejecutivo + namespaces/seccomp en kernel. Una app pilotada por D2 sigue confinada por D4.

---

## 6. Tier 4 — Addons (paquetes `.wxpkg` del Store)
```

## Edición 2 — alta de tools AKI (nuevo §7.3, antes de «## 8. Infraestructura externa»)

**Buscar:**
```
## 8. Infraestructura externa (no es tier WinX)
```

**Reemplazar por:**
```
### 7.3 Catálogo AKI — extensión v1.5 (ADR-0101)

> Grupos `uia.*` (lectura, K0) y `app.control.*` (acción, K1/K2), provistos por `winxos-uia-bridge`.
> **+8 tools → catálogo AKI v1.5.** El core AKI (43 tools v1.2) y la extensión crypto v1.4 no se tocan.
> El alta efectiva en `syscalls.def`/OpenAPI requiere el check de implementación §8.3 (diff explícito), igual que la familia crypto.

**Grupo `uia.*`** (nuevo — 4 tools, lectura)

| Tool | Nivel | Proveedor | Descripción |
| --- | --- | --- | --- |
| `uia.tree.snapshot` | K0 | `winxos-uia-bridge` | Árbol de elementos UIA/MSAA de una ventana |
| `uia.element.read` | K0 | `winxos-uia-bridge` | Valor/estado de un elemento concreto |
| `uia.table.extract` | K0 | `winxos-uia-bridge` | Extrae control Grid/Table como datos estructurados |
| `uia.window.list` | K0 | `winxos-uia-bridge` | Enumera ventanas/apps activas y su estado |

**Grupo `app.control.*`** (nuevo — 4 tools, acción)

| Tool | Nivel | Proveedor | Descripción |
| --- | --- | --- | --- |
| `app.control.invoke` | K1 | `winxos-uia-bridge` | Acciona un control (botón/menú) en foreground |
| `app.control.set_value` | K1 | `winxos-uia-bridge` | Escribe en un campo |
| `app.control.select` | K1 | `winxos-uia-bridge` | Selección en listas/combos |
| `app.window.manage` | K2 | `winxos-uia-bridge` | Focus/mover/cerrar; secuencias autónomas / background |

> **Seguridad (D2 ↔ D4):** leer la UI (K0) ≠ pilotarla (K1) ≠ secuencias autónomas/background (K2). La capacidad del agente (K*) y el perfil de la app pilotada (`winxos-capability-broker`, D4) son ortogonales: ambas deben permitir la acción. Toda acción K1+ queda auditada.

---

## 8. Infraestructura externa (no es tier WinX)
```

## Edición 3 — nota en el resumen por tier (§10)

**Buscar:**
```
> Todos 🟡 planificados, pendientes de revisión de seguridad §8.3 antes de desarrollo.
```

**Reemplazar por:**
```
> Todos 🟡 planificados, pendientes de revisión de seguridad §8.3 antes de desarrollo.

> **ADR-0101 (v1.2):** +9 componentes Win32-Compat (`winxos-win32-decorator`, `@winxos/uxtheme-shim`,
> `winxos-dpi-bridge`, `winxos-uia-bridge`, `@winxos/uia-adapter`, `winxos-win32-fs-crypto`,
> `winxos-capability-broker`, `winxos-win32-sandbox`, `@winxos/capability-profile`) en Tier 1/2,
> y **+8 tools AKI** (`uia.*` 4 · `app.control.*` 4 → catálogo AKI v1.5). Todos 🟡; D3 (`winxos-win32-fs-crypto`)
> bloqueado por §8.3 de ADR-0091. Habilitados por los hitos M2/M3 (ver `Win32-Compat/`).
```

## Edición 4 — historial de versiones (§11.1)

**Buscar:**
```
| v1.1    | 2026-06-27 | ADR-0091 | Merge del patch crypto:
```

**Reemplazar por:**
```
| v1.2    | 2026-06-30 | ADR-0101 | Alta de la capa Win32-Compat (D1–D4): +9 componentes (`winxos-win32-decorator`, `@winxos/uxtheme-shim`, `winxos-dpi-bridge`, `winxos-uia-bridge`, `@winxos/uia-adapter`, `winxos-win32-fs-crypto`, `winxos-capability-broker`, `winxos-win32-sandbox`, `@winxos/capability-profile`); grupos AKI `uia.*` (4, K0) · `app.control.*` (4, K1/K2) → catálogo AKI v1.5. D3 bloqueado por §8.3. |
| v1.1    | 2026-06-27 | ADR-0091 | Merge del patch crypto:
```

---

## Resultado

Tras aplicar las 4 ediciones, el catálogo registra los 9 componentes y 8 tools AKI de la capa de diferenciación Win32 (ADR-0101), cumpliendo el requisito de registro previo al desarrollo. No se modifica ninguna fila existente; solo se añaden subapartados (§5.2, §7.3), una nota (§10) y una fila de historial (§11.1). El alta efectiva en `syscalls.def`/OpenAPI de los tools sigue sujeta al check §8.3, y `winxos-win32-fs-crypto` (D3) permanece bloqueado hasta la aprobación de §8.3 de ADR-0091.

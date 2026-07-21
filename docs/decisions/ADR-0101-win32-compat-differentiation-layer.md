# ADR-0101: Win32-Compat — Capa de diferenciación (Glass, puente IA, cripto-FS, sandbox)

- **Estado**: aceptado (ratificado 2026-06-30 · §8.3 aprobado)
- **Tier afectado**: 1 (subsistema Win32, `subsystems/`) y 2 (compositor/escritorio)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-30
- **Documentos relacionados**: [ADR-0086](ADR-0086-winx-nt-executive-architecture.md) (ejecutivo WinX-NT), [ADR-0087](ADR-0087-csrss-win32-environment-subsystem.md) (csrss), [ADR-0091](ADR-0091_CryptoPolicy_WinXOS.md) (política de cifrado / LEP), [ADR-0016](ADR-0016-aki-hardened-isolation.md) (aislamiento AKI), [ADR-0078](ADR-0078-catalog-nativization-strategy.md) (nativización). Mapa y fases: [`Win32-Compat/00_Win32_Compat_Map.md`](../Win32-Compat/00_Win32_Compat_Map.md), `D1`–`D4`, `M1`–`M5` (en `../Win32-Compat/`).

> **Promoción a decisión troncal (2026-06-30).** Este ADR fue ratificado y su gate §8.3 aprobado;
> se promueve desde el paquete de análisis `Win32-Compat/` a `decisions/` como decisión troncal.
> El paquete de análisis (mapa, fases D1–D4, hitos M1–M5) permanece en
> [`Win32-Compat/`](../Win32-Compat/) como material de soporte; esta es la copia canónica.

---

## Contexto

WinXOS importa el **substrato** de compatibilidad Win32 (Wine 11 + ejecutivo WinX-NT, [ADR-0086](ADR-0086-winx-nt-executive-architecture.md)) en lugar de reimplementarlo. Ese substrato hace que un `.exe` *funcione*, pero por sí solo no diferencia a WinXOS de cualquier otra capa de compatibilidad: Wine y derivados ya cubren ese terreno con dos décadas de ventaja.

La oportunidad de WinXOS no está en *igualar* a Windows sino en hacer que **las apps Win32 sean mejores en WinXOS que en Windows**, apoyándose en las dos apuestas que el proyecto ya tiene y que nadie más combina: personalidad Win32 propia (control del subsistema) e IA ciudadana de primera clase (AKI/JarWinX, [ADR-0016](ADR-0016-aki-hardened-isolation.md)).

El mapa `00_Win32_Compat_Map.md` separa el trabajo en **substrato** (hitos secuenciales M1–M5) y **capa diferenciadora** (fases D1–D4 montadas en paralelo sobre M2–M3). Este ADR fija la capa diferenciadora como decisión arquitectónica y registra sus componentes y herramientas AKI, cumpliendo la regla de **registro previo** al desarrollo.

## Decisión

Adoptar las cuatro fases de diferenciación como línea de trabajo de Tier 1/2, habilitadas por los hitos de substrato:

- **D1 · Theming Glass nativo** (habilitado por M2): el compositor decora ventanas Win32 con server-side decoration Glass; HiDPI por monitor; dark mode forzado vía shim de `uxtheme`/`GetSysColor`. Cosmético, con degradación elegante.
- **D2 · Puente de accesibilidad para control por IA** (habilitado por M3) — **núcleo**: WinXOS implementa el lado servidor UIA/MSAA del subsistema y lo expone a AKI, de modo que JarWinX puede **leer y pilotar apps Win32 arbitrarias** sin que estas tengan integración alguna.
- **D3 · Cripto/ZPM transparente** (habilitado por M3): interposición de `WinXCryptoProvider` ([ADR-0091](ADR-0091_CryptoPolicy_WinXOS.md)) en la capa FS del subsistema; la app escribe «plaintext», el SO impone cifrado. Gobernado por §8.3 de ADR-0091.
- **D4 · Sandbox por capacidades** (habilitado por M3): cada app Win32 corre con perfil *deny-by-default*, filtrado de syscalls NT en el ejecutivo + namespaces/seccomp en el kernel, gobernado por la misma clasificación **K0/K1/K2** de AKI.

Reglas:

1. **No se reimplementa substrato.** D1–D4 se montan sobre Wine 11 + WinX-NT; el esfuerzo propio se reserva a la capa diferenciadora.
2. **Naming canónico.** Los nombres de trabajo de las fases (`winx-*`, `@winx/*`) se reconcilian al convenio vigente `winxos-*` / `@winxos/*` (ver tabla de componentes y patch del catálogo).
3. **K0/K1/K2 no es opcional en D2.** Leer la UI de otra app (K0) ≠ pilotarla (K1) ≠ secuencias autónomas / background (K2). La capacidad del *agente* (K*) y la del *app pilotada* (perfil D4) son ortogonales: ambas deben permitir una acción.
4. **D3 vía `winxos-crypto-provider`.** Algoritmos siempre a través del provider central ([ADR-0091](ADR-0091_CryptoPolicy_WinXOS.md)), nunca cripto ad-hoc.
5. **Registro previo.** Todos los componentes y herramientas AKI se registran en [`10_Catalogo_Servicios.md`](../10_Catalogo_Servicios.md) (patch `PATCH-catalogo-win32compat-0101.md`) antes de iniciar desarrollo. **Aplicado.**

### Componentes registrados

| Componente | Fase | Tier | Tipo | Estado |
| --- | --- | --- | --- | --- |
| `winxos-win32-decorator` | D1 | 2 | daemon (SSD) | 🟡 planificado |
| `@winxos/uxtheme-shim` | D1 | 1/2 | dll/sdk | 🟡 planificado |
| `winxos-dpi-bridge` | D1 | 2 | servicio | 🟡 planificado |
| `winxos-uia-bridge` | D2 | 1 | daemon (servidor UIA/MSAA + broker AKI) | 🟡 planificado |
| `@winxos/uia-adapter` | D2 | 1/3 | sdk (AKI↔UIA) | 🟡 planificado |
| `winxos-win32-fs-crypto` | D3 | 1 | servicio (interposición FS) | 🟡 §8.3 |
| `winxos-capability-broker` | D4 | 0/1 | servicio (evaluador de perfiles) | 🟡 planificado |
| `winxos-win32-sandbox` | D4 | 1 | servicio (namespaces/seccomp) | 🟡 planificado |
| `@winxos/capability-profile` | D4 | 1 | sdk (esquema de perfiles) | 🟡 planificado |

### Herramientas AKI registradas (→ catálogo AKI v1.5)

Grupo **`uia.*`** (lectura, K0) y grupo **`app.control.*`** (acción, K1/K2), provistos por `winxos-uia-bridge`:

| Tool | Nivel | Descripción |
| --- | --- | --- |
| `uia.tree.snapshot` | K0 | Árbol de elementos UIA/MSAA de una ventana |
| `uia.element.read` | K0 | Valor/estado de un elemento |
| `uia.table.extract` | K0 | Extrae control Grid/Table como datos estructurados |
| `uia.window.list` | K0 | Enumera ventanas/apps activas y su estado |
| `app.control.invoke` | K1 | Acciona un control (botón/menú) en foreground |
| `app.control.set_value` | K1 | Escribe en un campo |
| `app.control.select` | K1 | Selección en listas/combos |
| `app.window.manage` | K2 | Focus/mover/cerrar; secuencias autónomas / background |

## Consecuencias

- **Positivas**: posiciona a WinXOS en el único territorio defendible frente a Windows/macOS/Wine — *el SO nativo de IA que también corre tus apps de Windows, y las hace más bonitas (D1), operables por IA (D2), cifradas (D3) y confinadas (D4) de lo que nunca fueron en Windows*. D2 es una capacidad que ningún SO de consumo ofrece a nivel de sistema con apps de terceros arbitrarias.
- **Riesgos**:
  - D2 sobre apps con dibujo 100% custom (sin árbol UIA/MSAA) es opaco; el fallback OCR+coordenadas es frágil. Límite documentado.
  - D2 es un vector de seguridad serio; depende por completo de K0/K1/K2 + auditabilidad (cruce con D4).
  - Toda la capa depende de que M2/M3 cierren con UIA/MSAA server-side correctamente expuesto (requisito duro de M3, no extra).

## Verificación

- [ ] `uia.tree.snapshot` devuelve árbol navegable de una app MFC/Win32 estándar.
- [ ] `uia.table.extract` extrae una rejilla real de una app no cooperante (caso «contabilidad 2005»).
- [ ] `app.control.invoke` (K1) acciona un control y el cambio queda auditado por AKI.
- [ ] Una app pilotada por JarWinX (D2) no excede su perfil de capacidades (D4).
- [ ] D1: app GUI clásica con chrome Glass + HiDPI + dark mode por colores de sistema.
- [ ] D3: round-trip transparente cifrado en `C:\`, con bloqueo en ZPM de escrituras que evadan el provider.
- [x] Componentes y tools dados de alta en [`10_Catalogo_Servicios.md`](../10_Catalogo_Servicios.md) (patch aplicado, v1.2 → AKI v1.5).

## Referencias

- [`Win32-Compat/00_Win32_Compat_Map.md`](../Win32-Compat/00_Win32_Compat_Map.md) (mapa maestro), `D1`–`D4`, `M1`–`M5`.
- [`Win32-Compat/PATCH-catalogo-win32compat-0101.md`](../Win32-Compat/PATCH-catalogo-win32compat-0101.md) (registro en el catálogo).
- [ADR-0086](ADR-0086-winx-nt-executive-architecture.md), [ADR-0091](ADR-0091_CryptoPolicy_WinXOS.md), [ADR-0016](ADR-0016-aki-hardened-isolation.md), [ADR-0078](ADR-0078-catalog-nativization-strategy.md).

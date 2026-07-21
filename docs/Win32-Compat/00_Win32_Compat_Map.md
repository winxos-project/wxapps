# WinXOS — Mapa de Compatibilidad Win32 y Estrategia de Diferenciación

**Documento maestro.** Estado: borrador de trabajo · Tier 1 (Win32 compatibility layer)
Relacionado: `WX_Sdk-improve.md`, ADR-0074 (firmware no libre), serie de hitos M1–M5 y fases D1–D4 (este directorio).

---

## 0. Propósito

Este documento fija la **estrategia de compatibilidad Windows de WinXOS** y separa de forma explícita dos tipos de trabajo que NO deben recibir la misma inversión de equipo:

- **Substrato (capas 1–6):** lo que hace que un `.exe` simplemente funcione. ~20M LOC y dos décadas de trabajo en Wine. **Se importa, no se reimplementa.**
- **Capa diferenciadora (D1–D4):** donde WinXOS puede ser *mejor que Windows*, no solo "Windows-compatible". Aquí va el esfuerzo escaso del equipo.

La tesis del proyecto en una frase: **el SO nativo de IA que también corre tus apps de Windows de siempre — y las hace más seguras, más bonitas y operables por IA de lo que nunca fueron en Windows.**

---

## 1. Cómo se apila la compatibilidad Windows (la realidad)

Una app de Windows nunca habla con el kernel directamente. El camino real es:

```
app.exe → user32/gdi32/kernel32 → ntdll.dll → syscalls NT → ejecutivo NT
```

Wine implementa esa "personalidad NT" en espacio de usuario y la traduce a syscalls de Linux. El **WinX-NT executive** de WinXOS complica y mejora esa historia, porque construye semántica NT real en lugar de solo traducirla. Es una decisión de alto coste que condiciona todo lo demás.

### Las siete capas (de abajo hacia arriba)

| # | Capa | Contenido | Notas para WinXOS |
|---|------|-----------|-------------------|
| 1 | **Semántica NT** | Object manager, handles, namespace (`\Device`, `\??`), APCs, secciones, TEB/PEB, sincronización | **NTSYNC** (mainline ≥6.10) es clave. Capa invisible donde mueren los proyectos. |
| 2 | **Cargador PE/COFF** | Imports, relocations, TLS callbacks, delay-load, SxS/WinSxS, activation contexts, manifests | Aquí vive el enfoque MANIFEST-ONLY. **Declarado ≠ implementado** (trampa principal). |
| 3 | **DLLs de subsistema** | ntdll, kernel32/kernelbase, user32, gdi32, advapi32, ole32, comctl32… | La pregunta no es "cuántas" sino "qué subconjunto lleva a *útil*". |
| 4 | **Ventanas + GDI + DirectX** | user32/gdi32 → compositor Wayland; D3D 9/10/11/12 → Vulkan (DXVK-style) | **Mayor oportunidad de diferenciación visual (D1).** |
| 5 | **Registro, FS, COM/RPC** | Registro, letras de unidad, case-insensitivity, ADS, apartamentos COM (STA/MTA), DCOM | Superficie gigante, imprescindible para apps reales. |
| 6 | **Subsistemas de E/S** | Winsock→BSD sockets, WASAPI/DirectSound→PipeWire, DirectWrite/Uniscribe | PipeWire ya está en el stack. |
| 7 | **Cross-arch (ARM64EC)** | Interop ARM64 nativo ↔ x64 emulado en el mismo proceso | Requiere FEX-Emu/box64. Milestone tardío (M5). |

---

## 2. Principio estratégico: substrato vs. diferenciación

> **No reimplementes el substrato. Impórtalo (Wine 11). Reserva el equipo para D1–D4.**

Wine tiene una filosofía: ser invisible, ser Windows. La oportunidad de WinXOS es la contraria — **hacer que las apps Win32 sean mejores en WinXOS que en Windows**. Esa es la única posición desde la que "mejor que cualquier otro OS" es una afirmación defendible y no marketing.

Métrica de progreso correcta: **avance M2→M3**, no "número de syscalls". `39/450` mide superficie, no utilidad. El milestone real no es el catálogo completo de manifests; es el primer `.exe` no trivial dibujando una ventana Glass.

---

## 3. La capa diferenciadora (resumen — detalle en docs D1–D4)

| Fase | Nombre | Una línea | Riesgo si falla |
|------|--------|-----------|-----------------|
| **D1** | Theming Glass nativo de apps Win32 | Apps de 2008 con chrome Glass, HiDPI y dark mode coherentes | Cosmético; degradación elegante |
| **D2** | Puente de accesibilidad para control por IA | JarWinX *opera* apps legacy vía AKI sin que tengan integración | **Es la killer feature.** Sin esto, WinXOS es "otro Wine bonito" |
| **D3** | Crypto/ZPM transparente | El SO impone cifrado sobre el almacenamiento que ve la app Win32 | Seguridad; depende de ADR-0091 §8.3 |
| **D4** | Sandboxing por capacidades | Apps Win32 sobre-privilegiadas confinadas por el modelo AKI K0/K1/K2 | Seguridad y estabilidad |

**D2 es el centro de gravedad del proyecto.** Si una app Win32 arbitraria de 2005 puede ser pilotada por JarWinX vía AKI —leer su árbol UI Automation/MSAA, accionar controles, extraer datos— eso no lo hace ningún SO a nivel de sistema. Conecta directo con la clasificación K0/K1/K2: pilotar una app ajena es una capacidad de mayor confianza.

---

## 4. Roadmap por hitos (detalle en docs M1–M5)

El substrato es **secuencial**; la diferenciación se monta encima en **paralelo**.

| Hito | Objetivo | Prueba de superación | Fases D que habilita |
|------|----------|----------------------|----------------------|
| **M1** | "Arranca un .exe" | App de consola Win32 corre | — |
| **M2** | "Una ventana real" | App GUI clase notepad dibuja con chrome Glass | **D1** |
| **M3** | "Apps de productividad reales" | Instalador real + app MFC media corren | **D2, D3, D4** |
| **M4** | "GPU / juegos" | D3D→Vulkan, app/juego acelerado | — |
| **M5** | "ARM64EC / emulación x64" | x64 emulado interopera con ARM64 nativo | — |

M3 es donde nace la historia única. M4 y M5 son opcionales según nicho.

---

## 5. Riesgos transversales

1. **Confundir superficie declarada con implementada.** La gobernanza-primero es buena para *declarar*; el hito real es ejecución. Vigilar la brecha manifest ↔ implementación en cada componente del catálogo.
2. **Hardware real.** Todo M-* debe validarse fuera de QEMU antes de considerarse cerrado.
3. **Win32 a medias.** La compatibilidad parcial es peor que ninguna: genera bugs infinitos sin valor. Preferir "pocas apps perfectas" a "muchas apps rotas".
4. **Dependencia de §8.3.** D3 está bloqueado por el review de seguridad de ADR-0091.

---

## 6. Gobernanza

Cada componente derivado de D1–D4 y M1–M5 debe registrarse en `10_Catalogo_Servicios.md` **antes** de iniciar desarrollo (regla dura del proyecto). Las herramientas AKI nuevas (especialmente las de D2, grupo `uia.*` / `app.control.*` propuesto) se declaran vía patch sobre el catálogo, no por reescritura.

---

## 7. Índice de documentos de este directorio

- `00_Win32_Compat_Map.md` — este documento.
- `D1_Glass_Theming.md` — theming nativo de apps Win32.
- `D2_AI_Accessibility_Bridge.md` — puente de control por IA (núcleo).
- `D3_Transparent_Crypto_ZPM.md` — cifrado transparente.
- `D4_Capability_Sandboxing.md` — confinamiento por capacidades.
- `M1_Arranca_un_exe.md` … `M5_ARM64EC.md` — un documento por hito.

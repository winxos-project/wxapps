# M4 — "GPU / juegos"

**Hito de substrato · Capa 4 (DirectX)** · OPCIONAL según nicho · Habilita: gaming / apps gráficas pesadas
Dependencias: M3 cerrado, Vulkan en el kernel/drivers, compositor con passthrough de GPU.

> **Hito duro y opcional.** No bloquea la tesis del proyecto (que se completa en M3). Acometer solo si el nicho objetivo de WinXOS incluye juegos o software gráfico/CAD/edición pesado. Es caro y profundo.

---

## 1. Objetivo

Software que depende de aceleración gráfica — juegos, CAD, edición de vídeo, apps Direct3D — corre con rendimiento aceptable, traduciendo DirectX a Vulkan.

Prueba de superación: un juego o app Direct3D real corre acelerado por GPU a framerate jugable/usable.

## 2. Qué hay que tener

### 2.1 Traducción DirectX → Vulkan
El trabajo aquí es esencialmente **DXVK / vkd3d-proton-style**:
- **D3D9/10/11 → Vulkan** (vía DXVK): la capa más madura y la que cubre el grueso del catálogo de juegos y apps.
- **D3D12 → Vulkan** (vía vkd3d-proton): para títulos modernos.
- Traducción de shaders (DXBC/DXIL → SPIR-V).

Como con el resto del substrato: **importar, no reimplementar.** DXVK y vkd3d-proton son proyectos maduros; el trabajo es integrarlos sobre el subsistema Win32 de WinXOS y el compositor, no reescribirlos.

### 2.2 Integración con el compositor
- Passthrough de superficies de GPU: la app renderiza directo a una superficie acelerada que el compositor compone sin copia costosa.
- Sincronización (fences, vsync), manejo de fullscreen/exclusive vs. composición.
- Soporte HDR si el nicho lo pide.

### 2.3 Stack de GPU del kernel
- Drivers Vulkan funcionando sobre el hardware objetivo (Mesa para AMD/Intel; NVIDIA según situación de drivers).
- Esto conecta con el reto de "hardware real": M4 *exige* drivers de GPU sólidos, no solo QEMU/llvmpipe.

### 2.4 Audio de baja latencia
- DirectSound/WASAPI → PipeWire (ya en el stack) con latencia adecuada para juegos.

## 3. Interacción con las fases diferenciadoras

M4 es mayormente ortogonal a D1–D4, con matices:

- **D1 (Glass):** los juegos en fullscreen exclusivo normalmente eluden el chrome — D1 aplica poco. Apps gráficas en ventana sí se benefician.
- **D2 (IA):** apps gráficas que renderizan en canvas propio son opacas a UIA/MSAA. D2 brilla menos aquí (límite ya documentado en `D2`).
- **D3/D4:** aplican normalmente (datos y confinamiento), con cuidado de no penalizar el rendimiento en el camino caliente de GPU/IO.

## 4. Criterios de aceptación

- [ ] Un juego Direct3D 11 real corre acelerado a framerate jugable.
- [ ] Un título Direct3D 12 moderno arranca y renderiza (vía vkd3d-proton).
- [ ] Audio de baja latencia sin glitches durante el juego.
- [ ] Fullscreen exclusivo y modo ventana funcionan; alt-tab no rompe.
- [ ] Validado en hardware real con GPU dedicada/integrada de cada vendor objetivo.

## 5. Riesgos

- **Drivers de GPU = el muro.** Es el reto de "hardware real" en su forma más aguda. Sin drivers Vulkan sólidos sobre el hardware objetivo, M4 no es posible. NVIDIA en particular puede ser problemático según el estado de sus drivers libres/propietarios.
- **Coste/beneficio cuestionable.** El gaming es un nicho enorme y exigente donde competir con Windows+Proton es muy duro. Preguntar: ¿es el nicho de WinXOS? Si el foco es productividad + IA (la tesis fuerte), M4 puede ser baja prioridad indefinida.
- **Anti-cheat y DRM.** Muchos juegos modernos usan anti-cheat a nivel kernel incompatible con capas de traducción. Límite estructural, no solo de esfuerzo.
- **Mantenimiento continuo.** El catálogo de juegos cambia constantemente; soportarlo es un compromiso perpetuo, no un hito que se "cierra".

## 6. Recomendación estratégica

Tratar M4 como **opt-in dependiente de nicho**, no como parte del camino crítico. La tesis de WinXOS ("SO nativo de IA que corre tus apps de Windows, más seguras/bonitas/operables") se cumple plenamente con M1–M3 + D1–D4. M4 amplía el mercado direccionable pero no es necesario para ser "mejor que cualquier otro" en el territorio elegido. Decidir M4 *después* de validar tracción con el núcleo.

→ **M5 (ARM64EC)** es el último hito: cross-arch y emulación x64. Aún más nicho y caro.

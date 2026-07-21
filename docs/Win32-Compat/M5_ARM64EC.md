# M5 — "ARM64EC / Emulación x64"

**Hito de substrato · Capa 7 (cross-arch)** · ÚLTIMA PRIORIDAD · OPCIONAL según nicho
Dependencias: M1–M3 cerrados, emulador x64 (FEX-Emu o box64), toolchain ARM64.

> El hito más ambicioso y caro del roadmap. Estratégico para un futuro en hardware ARM (portátiles ARM, SBCs), pero no necesario para la tesis. Acometer solo con tracción demostrada y hardware ARM como objetivo real.

---

## 1. Objetivo

En una máquina ARM64, código ARM64 **nativo** y código x64 **emulado** coexisten e interoperan **dentro del mismo proceso**, al estilo del ARM64EC de Microsoft. Una app x64 corre sobre WinXOS en un portátil ARM, llamando a DLLs ARM64 nativas sin barrera de proceso.

Prueba de superación: un `.exe` x64 corre en WinXOS sobre hardware ARM64, con al menos algunas DLLs servidas nativamente en ARM64 (interop EC funcional).

## 2. Qué es ARM64EC y por qué es difícil

ARM64EC ("Emulation Compatible") es el ABI de Microsoft que permite mezclar, en un mismo proceso, código ARM64 nativo y x64 emulado, con thunks de transición entre ambos mundos. La dificultad esencial:

- **ABI híbrido:** convenciones de llamada que funcionan en ambos lados, con thunks de entrada/salida en cada cruce.
- **Emulador x64 integrado:** ejecutar el código x64 con rendimiento aceptable mientras se entrelaza con ARM64 nativo.
- **Cargador consciente de arquitectura:** decidir, por DLL/función, si servir la versión nativa o emulada.

Esto es ingeniería de muy alto nivel; Microsoft lo construyó con recursos enormes.

## 3. Qué hay que tener

### 3.1 Emulador x64
- **FEX-Emu** o **box64** como motor de emulación x86-64 sobre ARM64. Maduros en Linux; el trabajo es integrarlos con el subsistema Win32 y el modelo de proceso del executive.
- JIT con rendimiento razonable; manejo de SIMD (SSE/AVX → NEON/SVE).

### 3.2 ABI EC y thunks
- Convención de llamada compatible ARM64↔x64.
- Generación de thunks de transición en los límites.
- Marshaling de parámetros entre mundos.

### 3.3 Cargador híbrido (extensión de capa 2)
- Resolución por arquitectura: servir DLL nativa ARM64 cuando exista, emular x64 cuando no.
- Esto multiplica la complejidad del cargador PE de M1.

### 3.4 DLLs de subsistema en ARM64 nativo
- Recompilar/portar el subconjunto caliente de ntdll/kernel32/user32/gdi32 a ARM64 nativo para que el código emulado llame a implementaciones rápidas en los cruces frecuentes (el truco de rendimiento de EC).

## 4. Interacción con fases diferenciadoras

D1–D4 deben funcionar **independientemente de la arquitectura** si están bien diseñadas:
- D2 (IA) opera sobre UIA/MSAA, que es agnóstico de arquitectura — debería "simplemente funcionar" sobre apps emuladas.
- D3/D4 (crypto, sandboxing) operan a nivel de FS/syscall/namespace — también agnósticos.
- D1 (Glass) opera a nivel de compositor — agnóstico.

Esto es una **buena noticia de diseño**: si D1–D4 se construyeron limpiamente sobre M1–M3, M5 amplía el hardware soportado sin reescribir la capa diferenciadora. Es un test de la calidad arquitectónica del proyecto.

## 5. Criterios de aceptación

- [ ] Un `.exe` x64 corre sobre WinXOS en hardware ARM64.
- [ ] Al menos algunas DLLs se sirven nativamente en ARM64 con interop EC funcional (no todo emulado).
- [ ] Rendimiento de la emulación dentro de un rango usable para apps de productividad.
- [ ] Las fases D1–D4 funcionan sobre apps emuladas sin cambios específicos de arquitectura.
- [ ] Validado en hardware ARM64 real (portátil ARM o SBC objetivo).

## 6. Riesgos

- **Complejidad extrema.** Es, con diferencia, el hito de mayor coste de ingeniería. Microsoft lo hizo con equipos grandes; un equipo pequeño debe apoyarse al máximo en FEX/box64 y aceptar un alcance reducido.
- **Rendimiento de emulación.** SIMD y código caliente x64 emulado puede ser lento. El truco EC (DLLs nativas en los cruces) mitiga, pero implica portar superficie a ARM64.
- **¿Existe el nicho?** Solo tiene sentido si hay un objetivo real de hardware ARM. Si no, es esfuerzo enorme sin mercado. Decisión de producto, no técnica.
- **Mantenimiento perpetuo.** Como M4, no se "cierra": seguir el catálogo de apps y la evolución de los emuladores es compromiso continuo.

## 7. Recomendación estratégica

M5 es el último hito por una razón: **valor estratégico real, coste prohibitivo, nicho incierto.** Tiene sentido si y solo si WinXOS apunta deliberadamente al ecosistema ARM (donde "corre tus apps x64 de Windows + es nativo de IA" sería una propuesta potente en portátiles ARM). Sin ese objetivo explícito, M5 queda como visión a largo plazo, no como trabajo planificado.

El mejor resultado de M5 no es completarlo pronto, sino que cuando llegue, **D1–D4 funcionen sin tocarse** — prueba de que la arquitectura del proyecto fue correcta desde el principio.

---

**Fin de la serie de hitos.** Resumen del camino: M1 (fontanería) → M2 (primera ventana, +D1) → **M3 (productividad real, +D2/D3/D4 — la tesis)** → M4 (gráficos, opcional) → M5 (ARM, opcional/visión).

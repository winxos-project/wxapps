# Informe técnico — ¿Qué partes de una IA deberían ir dentro del kernel?

> Análisis de qué componentes de la pila de IA de WinX OS justifican ejecutarse en
> **Ring 0** (kernel) y cuáles deben vivir en **userspace**, alineado con la postura de
> la comunidad Linux/LWN sobre qué pertenece al kernel.
>
> **Fuente / investigación de base**: [¿Qué partes de una IA deberían ir dentro del
> kernel?](que-partes-ia-en-kernel.md) (visión Linux/LWN, sched_ext, LearnedCache,
> subsistema `accel`, eBPF, timer 250→1000 Hz). Este informe **aplica** esa
> investigación al caso concreto de WinX/AKI.
>
> Estado: **informe exploratorio**. No es ADR. Sirve como base técnica de
> [ADR-0071](../decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md), que
> reclasifica el broker AKI a un daemon userspace (`winx-akid`).
>
> Fecha: 17 de junio de 2026.
> Tier afectado: 0 (kernel / AKI) — transversal con Tier 3 (intelligence).

---

## 0. TL;DR

| Componente IA | ¿Justifica Ring 0? | Veredicto |
| --- | --- | --- |
| **Drivers de aceleradores** (NPU/GPU, DRM, subsistema `accel`, Vulkan compute) | **SÍ** — acceso a hardware + DMA + IRQ, ruta crítica de latencia | **Kernel.** Ya presentes (ADR-0015). Permanecen. |
| **Scheduling / caché optimizados para cargas IA** (sched_ext, eBPF, tuning de timer) | **SÍ, condicional** — política de planificación en ruta crítica | **Kernel vía eBPF/sched_ext verificado**, nunca como módulo monolítico. Oportunidad futura, no implementada. |
| **Modelo + pesos + motor de inferencia** (Ollama/llama.cpp, ALIA) | **NO** — cómputo de usuario, sin requisito de latencia kernel | **Userspace** (Tier 3). Ya correcto. |
| **Entrenamiento / fine-tuning / selección de modelo** | **NO** | **Userspace** (Tier 3). Ya correcto. |
| **Bucle del agente + pre/post-procesado + RAG** | **NO** — orquestación / lógica de negocio | **Userspace** (Tier 3). Ya correcto. |
| **Broker MCP / dispatch / permisos / auditoría (AKI)** | **NO** — es un *dispatcher de IPC*, no cómputo de IA | **Userspace** (este es el cambio de ADR-0071). |

**Conclusión global**: en una IA integrada en el SO, lo único que justifica el kernel
es **el acceso al hardware acelerador y, eventualmente, la política de planificación de
baja latencia** — y esto último por la vía acotada y verificada de **eBPF/sched_ext**,
no como código monolítico. Todo lo demás —incluido el **broker que enruta las llamadas
del agente al sistema**— es orquestación y debe vivir en userspace. Meter el dispatcher
en Ring 0 no compra latencia (un context-switch es despreciable frente a "leer un
fichero" o "matar un proceso") y maximiza la superficie de ataque.

---

## 1. El criterio de la comunidad Linux

La regla histórica del kernel Linux (y la postura recurrente en LWN.net cuando alguien
propone subir lógica a Ring 0) es simple:

> **El kernel abstrae hardware y ofrece primitivas de baja latencia. La *política* y la
> *lógica de negocio* viven en userspace.**

Corolarios relevantes para una IA:

1. **Mecanismo, no política.** El kernel provee el mecanismo (scheduler, VFS, sockets);
   *qué* hacer con él es decisión de userspace. Un broker que decide "este agente puede
   matar este proceso pero no escribir este fichero" es **política pura**.
2. **Coste de un bug en Ring 0.** Un fallo en userspace mata un proceso; un fallo en un
   módulo Ring 0 que toca procesos, ficheros, registro y red **compromete todo el
   sistema**. La superficie sensible debe minimizarse, no ampliarse.
3. **eBPF / sched_ext como vía legítima.** Cuando *de verdad* hace falta lógica en el
   kernel (p. ej. una política de scheduling), Linux moderno ofrece **eBPF** y
   **sched_ext**: código verificado por el kernel, acotado, cargable y descargable sin
   recompilar. Es la forma correcta de llevar "inteligencia" al kernel **sin** llevar la
   IA ni un módulo monolítico.

---

## 2. Descomposición de la pila de IA de WinX

| Capa | Qué hace | ¿Latencia kernel? | ¿Privilegio? | Dónde va |
| --- | --- | --- | --- | --- |
| Aceleradores (NPU/GPU) | matmul, atención, DMA | **Sí** (IRQ/DMA) | Sí (hardware) | **Kernel** (drivers, ADR-0015) |
| Motor de inferencia | ejecuta el modelo | No | No | Userspace (Tier 3) |
| Selección de modelo por HW | elige pesos/backend | No | No | Userspace (Tier 3, ADR-0040) |
| Bucle del agente (ReAct) | razonamiento + tools | No | No | Userspace (Tier 3) |
| **Broker AKI** | **enruta MCP→syscalls/servicios, aplica permisos+audit** | **No** | Variable | **Userspace** (ADR-0071) |
| Política de scheduling IA | prioriza cargas de inferencia | **Sí** (ruta crítica) | Sí | **Kernel vía eBPF/sched_ext** |

El punto clave: **el broker AKI no es cómputo de IA**. No ejecuta el modelo. Es un
*dispatcher de IPC* que recibe una llamada MCP (JSON-RPC por UNIX socket), verifica
permisos, la enruta a una syscall o a un servicio, y registra la auditoría. Eso es
exactamente la "orquestación / lógica de negocio" que el criterio de §1 manda fuera del
kernel.

---

## 3. ¿Hay alguna tool del AKI que exija Ring 0?

La pregunta operativa es: de las tools del catálogo, ¿alguna **(a)** necesita un
privilegio kernel-verified no delegable de forma segura a un daemon con *capabilities*,
**o (b)** tiene un requisito duro de latencia en la ruta crítica del kernel?

La respuesta, tras la evaluación tool-por-tool del catálogo real (v1.2, 43 tools — ver
la tabla K0/K1/K2 en [ADR-0071 §Decisión.2](../decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md)),
es **no**:

- Las tools de **lectura** (`fs.*` read, `process.list/info`, `net.status/interfaces/connections`,
  `reg.read/list`, `svc.status/list`, `pkg.list/search`, `power.status`,
  `audio.volume_get`, `display.info`, `aki.ping`) son userspace puro (K0).
- Las tools **privilegiadas** se resuelven con una *capability* Linux acotada
  (`process.kill` → `CAP_KILL`) o **delegando** en un servicio que **ya** corre en
  userspace: systemd-logind (`power.*`, `svc.*`), el gestor de paquetes
  (`pkg.install/remove`), el Registry Manager (`reg.write/delete/create`). Eso es K1.
- **Ninguna** tool cae en K2 (módulo Ring 0 propio). El argumento original de ADR-0010
  ("controlar el scheduler", "montar filesystems") describía tools que **el catálogo no
  contiene**.

Caso ilustrativo: `ipc.connect` (v1.2) es un proxy JSON-RPC de un cliente UI a un
backend Tier-3 sobre un socket UNIX **userspace** (`jarwinx-shell`). Un puente
userspace↔userspace metido en Ring 0 es la definición de complejidad sin beneficio.

---

## 4. Lo que SÍ debería ir/permanecer en el kernel

1. **Drivers de aceleradores** (subsistema `accel`, DRM, amdgpu, asahi, Vulkan compute).
   Acceso a hardware con DMA/IRQ y latencia real. Ya presentes (ADR-0015).
2. **Política de scheduling/caché para cargas IA**, *si* se demuestra con benchmark que
   userspace es insuficiente — y entonces como **helper eBPF/sched_ext verificado**,
   cargable sin recompilar el kernel. No implementado; es una oportunidad, no una deuda.

## 5. Lo que NO debería ir al kernel

- Modelo + pesos + inferencia + entrenamiento + selección de modelo + bucle del agente
  + pre/post-procesado → **userspace** (ya correcto, Tier 3).
- **Broker / dispatch / permisos / auditoría del AKI** → **userspace**. Este es el
  cambio que materializa [ADR-0071](../decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md)
  con el daemon `winx-akid` (Tier 1).

---

## 6. Referencias

- [ADR-0071 — Reevaluación de AKI](../decisions/ADR-0071-aki-kernel-vs-userspace-reevaluation.md) (decisión que este informe fundamenta).
- [ADR-0010 — AKI / MCP Broker en Tier 0](../decisions/ADR-0010-aki-mcp-broker-tier0.md) (placement original, enmendado).
- [ADR-0015 — Backends de inferencia NPU/GPU](../decisions/ADR-0015-npu-gpu-inference-backends.md).
- [ADR-0016 — Aislamiento reforzado del AKI](../decisions/ADR-0016-aki-hardened-isolation.md) (reorientado a userspace).
- [01_Arquitectura_Kernel.md §4](../01_Arquitectura_Kernel.md).
- eBPF y `sched_ext` (planificador extensible de Linux); subsistema `accel` del kernel.
- LWN.net — discusiones recurrentes sobre "mechanism not policy" y qué pertenece al kernel.

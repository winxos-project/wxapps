# ADR-0071: Reevaluación de AKI — broker a daemon userspace privilegiado + Ring 0 solo para latencia real

- **Estado**: aceptado
- **Tier afectado**: 0 (AKI) — transversal con Tier 3 (intelligence)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-17
- **Enmienda**: [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md) (punto de *placement* Ring 0 del broker; el resto sigue vigente) · reorienta [ADR-0016](ADR-0016-aki-hardened-isolation.md) (seccomp/namespaces pasan a proteger el daemon userspace `winx-akid`)
- **Aprobación §8.3**: concedida (2026-06-17) — cambio de superficie congelada `kernel/aki/` (RF3, [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md)) confirmado; el contrato MCP no cambia, solo el host de ejecución
- **Documentos relacionados**: [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md), [ADR-0016](ADR-0016-aki-hardened-isolation.md), [ADR-0015](ADR-0015-npu-gpu-inference-backends.md), [ADR-0053](ADR-0053-aki-shim-userspace.md), [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md), [01_Arquitectura_Kernel.md §4](../01_Arquitectura_Kernel.md), [investigación: ¿Qué partes de una IA deberían ir dentro del kernel?](../analysis/que-partes-ia-en-kernel.md), [análisis WinX (AKI kernel vs userspace)](../analysis/ia-kernel-vs-userspace.md)

> Toca `kernel/aki/` (superficie congelada RF3, ADR-0008). Aprobación §8.3
> **concedida (2026-06-17)**. Esta decisión está **aceptada**; no cambia el catálogo
> ni el contrato MCP (nombres, args, tipos de retorno de las tools) — solo **dónde se
> ejecuta el dispatch** y qué privilegios usa cada tool.

> **Esta ADR define un *criterio*, no un censo.** La clasificación K0/K1/K2 (§
> Decisión.2) es una **regla permanente** que se aplica a *toda* tool, presente o
> futura. El recuento concreto (~30/~13/0 sobre las 43 tools del catálogo v1.2) es
> solo la fotografía de hoy; lo normativo es el procedimiento, no el número. Si el
> catálogo crece a 50, 80 o N tools, cada tool nueva se clasifica por la misma regla y se
> actúa en consecuencia (§ Decisión.2.bis).

---

## Contexto

ADR-0010 colocó el AKI como **módulo kernel cargable** (Ring 0) que expone un
broker MCP por UNIX socket. El catálogo está hoy en **v1.2 = 43 tools en 12 áreas**
(`fs`/`process`/`reg`/`svc`/`shell`/`net`/`pkg`/`audio`/`display`/`speech`/`power`/`ipc`,
más el builtin `aki.ping`): v1.0 congeló 40 tools (RF3, ADR-0008), v1.1 añadió
`process.write`/`process.resize` (ADR-0060) y v1.2 añadió `ipc.connect` (ADR-0057),
siempre de forma aditiva. La revisión del documento técnico *"¿Qué partes de una IA
deberían ir dentro del kernel?"* — alineado con la postura de la comunidad Linux/LWN —
obliga a reevaluar el *placement*. Tres hechos lo ponen en cuestión:

1. **AKI no es cómputo de IA, es un dispatcher de IPC.** No ejecuta inferencia ni
   entrenamiento (eso ya vive en userspace, Tier 3: Ollama/llama.cpp,
   `apps/jarwinx-intelligence`, ADR-0015/0040). AKI enruta llamadas MCP a syscalls/servicios
   y aplica permisos + auditoría. Es exactamente el tipo de **orquestación / lógica
   de negocio** que el análisis manda fuera del kernel.

2. **No hay argumento de latencia.** El coste de un context-switch usuario↔kernel
   es despreciable frente a cualquier operación que el agente dispare (leer un
   fichero, matar un proceso, consultar el estado de la red). Ninguna de las 43 tools
   está en una ruta crítica de latencia del kernel. El beneficio de rendimiento de
   estar en Ring 0 es ≈0.

3. **La superficie de ataque es máxima y autoinfligida.** ADR-0016 ya tiene que
   blindar el dispatch con seccomp + namespaces porque AKI es *"la superficie más
   sensible"*. Un bug en un módulo Ring 0 que toca procesos, ficheros, registro y
   red compromete todo el sistema (justo el riesgo que el análisis advierte). Y
   ADR-0053 (`aki-shim`) **ya demostró** que el catálogo completo es reimplementable
   en userspace Rust con el mismo contrato MCP.

El rechazo de la *"Alternativa D — daemon userspace"* en ADR-0010 se apoyaba en que
*"algunas tools requieren acceso kernel para ser seguras y no emulables desde
userspace"*. La evaluación tool-por-tool de esta ADR (§ Decisión.2) muestra que
**ninguna de las 43 tools del catálogo v1.2 cae en ese supuesto**: las que necesitan
privilegio se resuelven con una *capability* Linux acotada (`CAP_KILL`) o delegando en
un servicio privilegiado ya existente (systemd-logind, gestor de paquetes, Registry
Manager), no con un módulo kernel a medida.

---

## Decisión

### 1. AKI se reclasifica a **daemon userspace privilegiado** (`winx-akid`)

- El broker/dispatch/permisos/auditoría **deja de ser un módulo kernel** y pasa a un
  daemon Tier 1 (`winx-akid`), reutilizando la lógica que hoy vive en `kernel/aki/`
  (broker, dispatch de 43 `ToolId`, matriz de permisos, auditoría — todo ya en Rust)
  como base común, recompilada para `std`/userspace. Es la misma superficie que
  ADR-0053 reimplementa para el perfil host (`aki-shim`); ambos convergen (§ Decisión.5).
- Mantiene **idéntico** el contrato MCP: mismo socket `/run/winx/aki.sock`, mismo
  JSON-RPC 2.0, mismos nombres/args/tipos de las 43 tools (incluido el `ToolId`
  congelado y la firma `fn(&[u8], &mut [u8]) -> i32` del dispatch). Los clientes
  (`@winxos/aki`, JarWinX Shell, `winx-mcp-extension`) **no cambian**.
- La auditoría hash-chain BLAKE2s + `chattr +a` **se conserva** (en WinXOS nativo el
  daemon corre como servicio del sistema sobre un log en filesystem inmutable; esto
  no requiere Ring 0, solo `CAP_LINUX_IMMUTABLE` para fijar el atributo).
- El daemon corre con un conjunto **mínimo de capabilities** (no root pleno) y bajo
  el mismo aislamiento seccomp/namespaces de ADR-0016, que ahora protege un proceso
  userspace en vez de parchear un módulo Ring 0.

### 2. Clasificación de las 43 tools (catálogo v1.2) por nivel de privilegio real

Criterio: una tool solo justifica Ring 0 si **(a)** requiere privilegio
kernel-verified no delegable de forma segura a un daemon con capabilities, **o (b)**
tiene un requisito duro de latencia en la ruta crítica del kernel. Niveles:

- **K0 — Userspace, privilegios de usuario.** Sin privilegio especial.
- **K1 — Userspace + capability/servicio privilegiado.** Necesita una *capability*
  Linux acotada o delegar en un daemon privilegiado existente.
- **K2 — Requiere módulo Ring 0 propio.** Solo si nada de lo anterior basta.

Catálogo real v1.2 (fuente: [`kernel/aki/src/perms.rs`](../../kernel/aki/src/perms.rs)
y [`dispatch.rs`](../../kernel/aki/src/dispatch.rs), 43 `ToolId`):

| Categoría (n) | Tool | Nivel | Cómo se sirve en userspace |
|---|---|---|---|
| Filesystem (5) | `fs.read` / `fs.write` / `fs.stat` / `fs.list` / `fs.search` | K0 | `std::fs`/`tokio::fs` + walkdir; path-jail por permiso. `fs.write` opera bajo los permisos del usuario invocante |
| Process (7) | `process.list` / `process.info` / `process.wait` | K0 | Lectura de `/proc`; `waitpid` sobre hijos propios |
| Process | `process.kill` | K1 | `CAP_KILL` para señalar procesos ajenos; PID 1 bloqueado por hardcode |
| Process | `process.spawn` | K1 | `exec` + colocación en cgroup; sin privilegio extra si arranca como el usuario |
| Process | `process.write` / `process.resize` | K0 | Operan sobre el **PTY que el propio daemon abrió** para un hijo de la misma conexión (ownership check, ADR-0060); fd propio, sin privilegio |
| Registry (5) | `reg.read` / `reg.list` | K0 | Lectura del Registry Manager / `registry-emu` SQLite (ADR-0054) |
| Registry | `reg.write` / `reg.delete` / `reg.create` | K0/K1 | Delega en el Registry Manager (servicio NT) o `registry-emu`. El RM puede vivir en Ring 0 por la semántica NT, pero el **broker lo invoca como cliente**, no necesita vivir ahí |
| Services (4) | `svc.status` / `svc.list` | K0 | Consulta a systemd/SCM (D-Bus / API) |
| Services | `svc.start` / `svc.stop` | K1 | Delega en init/systemd (servicio userspace privilegiado) |
| Shell (2) | `shell.exec` / `shell.eval` | K1 | Allowlist del manifest; corren como el usuario en cgroup acotado |
| Network (3) | `net.status` / `net.interfaces` / `net.connections` | K0 | `/proc/net` y enumeración de interfaces — **solo lectura** |
| Packages (4) | `pkg.list` / `pkg.search` | K0 | Consulta a la BD del gestor de paquetes |
| Packages | `pkg.install` / `pkg.remove` | K1 | El gestor de paquetes **ya corre en userspace como root**; delegación |
| Audio (3) | `audio.play` / `audio.volume_get` / `audio.volume_set` | K0 | PipeWire (**userspace**) |
| Display (2) | `display.info` / `display.screenshot` | K0 | DRM-KMS / portal del compositor desde userspace |
| Speech (2) | `speech.tts` / `speech.stt` | K0 | Motor de voz userspace (Tier 3) |
| Power (4) | `power.status` | K0 | `sysfs`/UPower |
| Power | `power.shutdown` / `power.reboot` / `power.sleep` | K1 | Delega en systemd-logind / ACPI (servicio userspace) |
| IPC (1) | `ipc.connect` | K0 | Proxy JSON-RPC a un socket UNIX **userspace** de la allowlist (`jarwinx-shell`, ADR-0057): un bridge userspace↔userspace que **no tendría sentido en Ring 0** |
| Builtin (1) | `aki.ping` | K0 | Liveness; sin privilegio |

**Resultado del recuento (43 tools):**

- **K0 (userspace puro):** ~29–32 tools (las 3 escrituras de registro son K0 desde el
  broker —cliente del Registry Manager— o K1 según el perfil de despliegue).
- **K1 (userspace + capability/servicio privilegiado):** ~11–14 tools.
- **K2 (requiere módulo Ring 0 propio):** **0 tools.**

> Conclusión central: **ninguna de las 43 tools del catálogo v1.2 exige que el
> broker viva en Ring 0.** Las tools privilegiadas se resuelven con una *capability*
> Linux estrecha (`CAP_KILL`) o delegando en un servicio que **ya** corre en userspace
> (systemd-logind, gestor de paquetes, Registry Manager). Es más: las tools de red del
> catálogo real (`net.status`/`net.interfaces`/`net.connections`) son **solo lectura**
> (K0), e `ipc.connect` es un puente userspace↔userspace; el argumento original de
> ADR-0010 ("controlar scheduler, montar filesystems") no aplica: **el catálogo no
> contiene esas tools.**

### 2.bis Regla de clasificación permanente (independiente del número de tools)

La tabla anterior es una **instancia**; lo vinculante es el **procedimiento de
clasificación**, que se aplica a toda tool — las 43 de v1.2 y cualquiera que se
añada en v1.x, v2.x o más allá. **Toda tool nueva, antes de entrar al catálogo,
debe clasificarse en K0, K1 o K2** con este árbol de decisión:

```
¿La tool tiene un requisito DURO de latencia en la ruta crítica del kernel
(no lo cubre un context-switch)?
├── NO  → ¿Necesita privilegio por encima del usuario que invoca?
│         ├── NO  → K0  (userspace, privilegios de usuario)
│         └── SÍ  → ¿El privilegio se cubre con una capability Linux acotada
│                    o delegando en un servicio privilegiado existente?
│                    ├── SÍ → K1 (userspace + capability/servicio)
│                    └── NO → K2 (requiere Ring 0 — ver abajo)
└── SÍ  → K2, pero NO como parte del broker: se expone como helper
          eBPF/sched_ext verificado (§ Decisión.3), no como módulo monolítico.
```

**Acción por nivel (normativa):**

- **K0 / K1** → se implementan en `winx-akid` (userspace). K1 añade su *capability*
  o delegación al mapa documentado de privilegios. Es el caso por defecto.
- **K2** → es la **excepción**, no la regla. Una tool solo puede ser K2 si supera el
  árbol anterior *y* se justifica con datos (benchmark de latencia que demuestre que
  userspace es insuficiente). Una K2 **nunca** entra al broker: se materializa como
  helper eBPF/sched_ext acotado y verificado, con su propia revisión §8.3. Si una
  propuesta de tool "parece" K2 pero no aporta el benchmark, se trata como K1.

**Gobernanza:** el PR que añada o modifique cualquier tool MCP debe declarar su nivel
K0/K1/K2 y, si es K1, su capability/servicio. Un revisor (o un check de CI sobre el
manifiesto del catálogo) rechaza toda tool sin nivel asignado. Así el catálogo puede
crecer sin reabrir esta decisión: el criterio ya está fijado y se autoaplica.

### 3. Lo que SÍ debe ir/permanecer en el kernel (y dónde reforzar)

El kernel se reserva **solo** para latencia ultrabaja y acceso a hardware, en línea
con el análisis:

- **Drivers de aceleradores NPU/GPU** (subsistema `accel`, DRM, amdgpu, asahi,
  Vulkan compute). Ya presentes (ADR-0015). **Permanecen.**
- **Oportunidad nueva (no implementada): scheduling/caché optimizados para cargas
  IA vía eBPF / sched_ext**, y tuning del timer (250→1000 Hz). Es la vía *legítima*
  para llevar "inteligencia" al kernel sin llevar la IA. Si en el futuro una tool de
  AKI necesitara Ring 0 (p. ej. una política de scheduling), se expone como **helper
  eBPF verificado**, no como parte del broker monolítico.

### 4. Lo que NO debe ir al kernel (confirmación)

- Modelo + inferencia + entrenamiento + selección de modelo + bucle del agente +
  pre/post-procesado → **userspace** (ya correcto: Tier 3).
- **Broker/dispatch/permisos/auditoría de AKI** → **userspace** (este cambio).

### 5. Relación con `winx-runtime` / `aki-shim`

`winx-akid` (WinXOS nativo) y `aki-shim` (winx-runtime sobre OS host) convergen en
**una sola base de código** con dos perfiles de privilegio:

- Perfil **nativo**: capabilities del sistema + log inmutable (`CAP_LINUX_IMMUTABLE`).
- Perfil **host** (ADR-0053): privilegios del usuario, log best-effort.

Esto elimina la duplicación broker-kernel vs. shim-userspace y la divergencia de
comportamiento que ADR-0053 listaba como riesgo.

---

## Alternativas consideradas

### Alternativa A — Mantener AKI como módulo Ring 0 (status quo ADR-0010)
- Pros: máxima integración con WinX-NT; "boundary 0/3" explícito.
- Contras: 0 beneficio de latencia; máxima superficie de ataque en kernel; acopla el
  roadmap MCP (>50 tools) al ciclo de release del kernel y a la congelación ABI;
  obliga al blindaje de ADR-0016 como mitigación de un problema autoinfligido.
- **Descartada**: el coste (riesgo + churn) no compra ningún beneficio medible.

### Alternativa B — Daemon userspace para todo, sin tocar el kernel jamás
- Pros: máxima simplicidad y seguridad.
- Contras: cierra la puerta a optimizaciones legítimas de scheduling/caché de IA que
  el análisis sí recomienda (sched_ext/eBPF).
- **Descartada parcialmente**: se adopta el daemon userspace para el broker, pero se
  **mantiene abierta** la vía eBPF/sched_ext para latencia real (§ Decisión.3).

### Alternativa C — Híbrido: broker userspace + microcapa Ring 0 para tools privilegiadas
- Pros: parecería "lo mejor de ambos".
- Contras: la evaluación tool-por-tool muestra que **K2 = ∅**; la microcapa no
  tendría clientes. Reintroduce complejidad kernel sin justificación.
- **Descartada**: no hay ninguna tool que la requiera hoy.

---

## Consecuencias

### Positivas
- Superficie de ataque en Ring 0 drásticamente menor; un bug del broker ya no tumba
  el sistema.
- El roadmap MCP evoluciona sin tocar el kernel ni romper la congelación ABI (ADR-0008).
- Unifica `winx-akid` y `aki-shim` en una base; elimina divergencia de comportamiento.
- Coherencia plena con el análisis: la IA y su orquestación quedan en userspace; el
  kernel solo para drivers y (futuro) eBPF/sched_ext.

### Negativas / riesgos
- **Cambio en superficie congelada** (`kernel/aki/`, RF3): requiere aprobación §8.3 y
  bump documentado. Mitigación: el contrato MCP no cambia, solo el host de ejecución.
- Las tools K1 dependen de capabilities/servicios correctamente configurados; un
  servicio caído degrada la tool. Mitigación: retorno MCP estructurado `unavailable`.
- `power.shutdown`/`process.kill` ejecutados por un daemon userspace deben mantener
  la confirmación interactiva de tools destructivas (ya exigida por ADR-0010 §4).

### Acciones derivadas

- [x] Aprobar §8.3 el cambio de superficie `kernel/aki/` y enmendar el punto de
      *placement* Ring 0 de ADR-0010 (el resto de ADR-0010 sigue vigente). **Hecho
      2026-06-17**: §8.3 concedida; cabeceras de ADR-0010 y ADR-0016 enmendadas.
- [ ] Crear servicio `winx-akid` (Tier 1) reutilizando el crate `aki-shim`.
- [ ] Definir el mapa de capabilities por tool K1 (perfil nativo) y documentarlo.
- [ ] Reescribir ADR-0016 para aplicar seccomp/namespaces al daemon `winx-akid`.
- [ ] Marcar `kernel/aki/` como histórico/deprecado o reconvertir a stubs de helpers
      eBPF si se materializa la vía sched_ext.
- [ ] Actualizar [01_Arquitectura_Kernel.md §4](../01_Arquitectura_Kernel.md): AKI deja
      el bloque Ring 0; el diagrama pasa AKI a Tier 1 cliente de NT/Linux/servicios.
- [ ] PoC eBPF/sched_ext para política de scheduling de cargas IA (validar el único
      caso de uso kernel legítimo).
- [ ] Añadir campo `privilege_level` (K0/K1/K2) + `capability` al manifiesto del
      catálogo de tools, y un check de CI que rechace toda tool sin nivel asignado
      (aplica la regla § Decisión.2.bis a perpetuidad).

---

## Verificación

- El daemon `winx-akid` responde el catálogo de 43 tools (v1.2) con respuestas
  byte-idénticas a las del módulo kernel actual (test de contrato MCP).
- `lsmod | grep aki` → vacío; el sistema arranca y la IA opera con AKI en userspace.
- Auditoría: el log sigue siendo append-only con hash-chain válido bajo
  `CAP_LINUX_IMMUTABLE` (verificador offline en verde).
- Tabla de capabilities: cada tool K1 funciona con su capability declarada y falla
  con `unavailable` sin ella (test por tool).
- Tools destructivas siguen exigiendo confirmación interactiva.
- PoC sched_ext: política de scheduling IA cargable vía eBPF sin recompilar el kernel.
- **Regla de clasificación viva**: el check de CI falla si una tool del catálogo
  (cualquier versión, cualquier número) carece de `privilege_level` K0/K1/K2; una
  tool marcada K2 sin benchmark de latencia adjunto se rechaza en review.

---

## Referencias

- Documentos: [investigación: ¿Qué partes de una IA deberían ir dentro del kernel?](../analysis/que-partes-ia-en-kernel.md) (fuente, Linux/LWN + sched_ext/eBPF/accel), [análisis WinX (AKI kernel vs userspace)](../analysis/ia-kernel-vs-userspace.md), [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md)
- ADRs relacionados: ADR-0010 (placement original, enmendado), ADR-0016 (blindaje, reorientado), ADR-0015 (backends NPU/GPU), ADR-0053 (`aki-shim`, base de código), ADR-0008 (congelación ABI RF3), ADR-0054 (`registry-emu`)
- eBPF / sched_ext, subsistema `accel` del kernel Linux (drivers de acelerador)

# ADR-0010: AKI / MCP Broker en Tier 0 como módulo cargable y UNIX-socket only

- **Estado**: aceptado (placement Ring 0 **enmendado** por [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md), 2026-06-17)
- **Tier afectado**: 0 (kernel)
- **Autores**: @core-team
- **Fecha**: 2026-05-18
- **Supersede**: —
- **Enmendado por**: [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md) — el broker/dispatch deja de ser módulo Ring 0 y pasa al daemon userspace `winx-akid`. El contrato MCP (socket, JSON-RPC, catálogo de tools) y el resto de esta decisión **siguen vigentes**.
- **Documentos relacionados**: [01_Arquitectura_Kernel.md §4](../01_Arquitectura_Kernel.md), [ADR-0003](ADR-0003-privacy-by-design.md), [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md), [08_InterWinX_com.md](../08_InterWinX_com.md)

---

## Contexto

WinX integra IA en el sistema operativo (no como aplicación). Esto plantea una pregunta de diseño crítica: **¿dónde vive la superficie por la que un agente IA local puede orquestar el sistema?**

Opciones evaluadas:

- **A. Superficie REST/HTTP en userspace.** Estándar moderno pero abre puerto de red, requiere TLS y plantea problemas de autenticación con agentes locales.
- **B. D-Bus.** Resuelve IPC local, pero su modelo de seguridad para tools con efectos sistémicos (mata-procesos, escribe registro) es débil y depende de PolicyKit con superficie amplia.
- **C. Syscalls NT específicas para IA.** Acopla la IA al kernel y rompe la abstracción NT (las syscalls quedan congeladas v1.0 y no queremos atar el roadmap IA a ese contrato).
- **D. Módulo kernel independiente que expone un broker MCP (Model Context Protocol) por UNIX socket.** **Elegida**.

Adicionalmente, la regla [ADR-0003](ADR-0003-privacy-by-design.md) prohíbe abrir red por defecto; el broker no debe ser network-exposed.

## Decisión

### 1. AKI = módulo kernel cargable, independiente

- AKI (AI Kernel Interface) vive en `kernel/aki/` y se compila como **módulo kernel cargable** (no built-in).
- **El kernel arranca sin AKI.** Si el módulo no se carga, el sistema sigue operativo (sin IA integrada).
- AKI está implementado en **Rust** sobre el subsistema Rust-for-Linux. Justificación: superficie sensible que se beneficia de garantías de memoria, y separación clara del C clásico del WinX-NT subsystem.
- Cargar/descargar AKI es operación administrativa estándar (`modprobe aki` / `rmmod aki`), auditable y reversible.

### 2. Superficie MCP (Model Context Protocol)

- AKI expone un **broker MCP** al userspace. Semántica: tools, prompts, resources (Anthropic MCP).
- Catálogo v1.0: **40 tools obligatorias** (ver [01_Arquitectura_Kernel.md §4.1](../01_Arquitectura_Kernel.md)) en categorías: Process, Filesystem, Registry, Network, Services, Packages, Display, Audio, Power, Speech, Shell.

> **Catalogo AKI (nota 2026-06-18):** el catalogo VIGENTE es **v1.2 = 43 tools** (40 v1.0 RF3 + `clipboard.*` ADR-0017 + `process.write/resize` ADR-0060 + `jarwinx.aiml_match` ADR-0057). Estado de implementacion: **12 tools reales boot-verificadas / 31 ENOSYS** (NOTAS-INGENIERIA.md §9.25-9.26). Fuente canonica del catalogo: `kernel/aki/src/tools/` + `dispatch.rs`. El broker se reubica a daemon userspace `winx-akid` por [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md).
- Tools >40 (más de 50 previstas) llegan en v1.x según roadmap.
- El broker es **dispatch**, no implementación: cada tool delega en (a) syscall NT, (b) syscall Linux, o (c) servicio Tier 1+ vía IPC.

### 3. Transporte: UNIX socket only

- **Único endpoint**: `/run/winx/aki.sock` (modo `0660`, propietario `root:winx`).
- **Prohibido** exponer AKI por TCP/UDP/QUIC. Esta prohibición está **compilada en el binario**: las features de transporte de red simplemente no existen en `kernel/aki/src/ipc/`.
- La federación inter-WinX se hace en un daemon Tier 3 separado (`jarwinx-mesh`) que actúa como **cliente** del broker AKI, no como bridge transparente. Ver [08_InterWinX_com.md](../08_InterWinX_com.md).

### 4. Modelo de permisos

- **Default: deny-all.** Ninguna tool es invocable sin autorización explícita.
- Autorización **por agente + por tool**, configurable desde `WinX Settings → IA / MCP` (Tier 2).
- **Auditoría inmutable** en `/var/log/winx/aki-audit.log`:
  - Append-only (`chattr +a`).
  - Hash chain (`blake2s`).
  - Firma con clave del nodo.
- Tools "destructivas" (matar PID 1, `pkg.remove`, `power.shutdown`, etc.) requieren confirmación interactiva además de la autorización.

### 5. Cliente canónico

El cliente userspace canónico es **JarWinX Shell** (Tier 3, ver [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md)), que conecta al socket y orquesta tools en nombre del usuario. Otros clientes:

- `winx-jr` apps vía `import { Aki } from "@winxos/aki"`.
- VSCodium extension `winx-mcp-extension`.
- CLI ad-hoc (`aki-cli` para debugging).

## Alternativas consideradas

### Alternativa A — Superficie REST/HTTP en userspace
- Pros: estándar moderno; cliente en cualquier lenguaje; compatible con clientes MCP cloud.
- Contras: abre un puerto de red (viola ADR-0003); requiere TLS para seguridad básica; la autenticación de agentes locales es frágil; la superficie de ataque desde la red se amplía enormemente.
- **Descartada**: incompatible con ADR-0003 (cero red por defecto) y con la seguridad del sistema.

### Alternativa B — D-Bus system bus
- Pros: estándar Linux ampliamente usado; soporte en libsystemd; IPC local.
- Contras: PolicyKit como dependency pesada; model de seguridad para tools destructivas (matar procesos, escribir registry) débil; no hay abstracción MCP estandarizada; surface amplia para privilege escalation.
- **Descartada**: sin garantías de memoria suficientes para código de alto privilegio y modelo de permisos demasiado débil.

### Alternativa C — Syscalls NT específicas para IA
- Pros: máxima eficiencia; integración directa con el modelo NT.
- Contras: acopla el roadmap IA al contrato ABI NT (congelado en v1.0); cambios en tools IA requerirían bump de ABI syscall (impacto masivo); viola el principio de modularidad de Tier 0.
- **Descartada**: el contrato NT ABI no puede ser un vector de evolución del roadmap IA.

### Alternativa D — Daemon userspace MCP (fuera del kernel)
- Pros: sin módulo kernel; más simple de actualizar.
- Contras: un daemon userspace no puede acceder con privilegios kernel-verified a todas las tools del catálogo (e.g., controlar scheduler, montar filesystems); el boundary de seguridad es más difuso; puede ser matado por el proceso que audita.
- **Descartada**: algunas tools requieren acceso kernel para ser seguras y no emulables desde userspace con la misma garantía.

## Consecuencias

### Positivas

- Superficie IA con boundary claro (ring 0 ↔ ring 3) y modelo de permisos auditable.
- Sin riesgo de exposición de red por bug de configuración: el binario no puede abrir sockets TCP.
- Reutilizable por cualquier agente local (JarWinX, opencode, scripts) sin acoplamiento a un asistente concreto.
- Compatible con el ecosistema MCP estándar para clientes externos vía shim (ver `jarwinx-mesh`).

### Negativas / riesgos

- Algunas integraciones esperarían REST/gRPC. Mitigación: shim trivial en Tier 3.
- El catálogo de 40 tools es la **ABI funcional** del broker; cambios incompatibles requieren bump de versión MCP (semver) y aprobación humana ([.github/PROJECT-GUIDELINES.md §8.3](../../.github/PROJECT-GUIDELINES.md)).
- Carga inicial del módulo añade ~50 ms al boot cuando se usa; aceptable.

### Acciones derivadas

- [ ] Implementar las 40 tools v1.0 del catálogo (ver [01_Arquitectura_Kernel.md §4.1](../01_Arquitectura_Kernel.md)).
- [ ] Implementar `aki-audit.log` con hash chain blake2s y `chattr +a`.
- [ ] Crear `aki-cli` para debugging y test de tools.
- [ ] Verificar que `kernel/aki/src/ipc/` no contiene código de transporte TCP/UDP/QUIC.
- [ ] Tests de permisos deny-by-default en `tests/tier0/aki/`.

## Verificación

- `grep -r "TcpSocket\|UdpSocket\|QuicSocket" kernel/aki/src/` devuelve cero resultados.
- `modprobe aki && lsmod | grep aki` — módulo carga correctamente.
- `rmmod aki` — módulo descarga sin afectar al sistema base.
- `aki-cli tools.list` devuelve exactamente 40 tools en v1.0.
- Test de permisos: sin `aki-cli auth grant`, ninguna tool es ejecutable.
- Test de auditoría: `/var/log/winx/aki-audit.log` crece append-only y el hash chain es válido.
- Build para x86_64 y aarch64 sin errores (`cargo build --target x86_64-unknown-linux-gnu` y `aarch64-unknown-linux-gnu`).

## Referencias

- [01_Arquitectura_Kernel.md §4](../01_Arquitectura_Kernel.md) — diagrama AKI y catálogo de tools.
- [ADR-0003](ADR-0003-privacy
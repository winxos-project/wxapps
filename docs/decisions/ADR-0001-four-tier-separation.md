# ADR-0001: Modelo estricto de 4 tiers (regla de oro)

- **Estado**: aceptado
- **Tier afectado**: transversal (0, 1, 2, 3, 4)
- **Autores**: @core-team
- **Fecha**: 2026-05-18
- **Supersede**: —
- **Documentos relacionados**: [README.md](../../README.md), [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md), [02_Sistema_Base.md](../02_Sistema_Base.md), [03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md), [04_Aplicaciones_Addons.md](../04_Aplicaciones_Addons.md), [.github/PROJECT-GUIDELINES.md §2](../../.github/PROJECT-GUIDELINES.md)

---

## Contexto

Sistemas operativos comparables han fracasado en mantener una separación clara entre kernel, base, UI y aplicaciones, generando:

- Imposibilidad de arrancar el sistema "headless" (servidor) porque el kernel asume X/Wayland.
- Acoplamiento entre servicios IA opcionales y servicios críticos: si falla el asistente, no arranca el escritorio.
- ISOs hinchadas porque "todo está integrado" y no se puede compilar un MVP.
- Tests imposibles de aislar por nivel.

WinX necesita una regla operativa **no negociable** que evite estos antipatrones desde el día uno.

## Decisión

WinX se separa en **exactamente 4 tiers**, cada uno con un único documento técnico de referencia:

| Tier | Nombre | Contenido | Doc |
| --- | --- | --- | --- |
| **0** | KERNEL | Linux 6.x LTS + WinX-NT + HAL + AKI | [01](../01_Arquitectura_Kernel.md) |
| **1** | SISTEMA BASE | ntdll, DLLs Win32, csrss, lsass, services, winxos-init, winx-libc, cmd, pkg | [02](../02_Sistema_Base.md) |
| **2** | DESKTOP | Compositor, Open-Shell, Settings, JarWinX Files, JarWinX Console, Applets | [03](../03_Desktop_y_Servicios.md) |
| **3** | SERVICIOS | JarWinX Shell, WinX Speech, WinX-JR, Firewall GUI, Store client, JarWinX Meet, JarWinX Mesh | [03](../03_Desktop_y_Servicios.md) |
| **4** | ADDONS | `.wxpkg` instalables: VSCodium, LibreOffice, JarWinX Tweaks, etc. | [04](../04_Aplicaciones_Addons.md) |

### Reglas no negociables

1. **Dependencias unidireccionales**: un tier `N` puede depender de tiers `0..N-1`, **nunca** al revés.
2. **Cada tier inferior arranca sin los superiores**:
   - Tier 0 arranca sin AKI (AKI es módulo cargable).
   - Tier 1 arranca y es usable sin GUI (modo TTY + `winx-cmd`).
   - Tier 2 arranca sin servicios IA (Ollama/Speech/Mesh).
   - Tier 3 no bloquea boot ni desktop.
   - Tier 4 no entra en la ISO base.
3. **Un componente sube de tier solo si los tiers inferiores son funcionales sin él.**
4. **La separación nunca se rompe** ni siquiera por "conveniencia" temporal.
5. **Antes de añadir un componente**, identificar su tier. En caso de duda → ADR explícito.

### Excepción documentada

La **infraestructura externa** (WinX Store Server, WinX Update Server) no es un tier WinX: vive en repos hermanos y se gobierna por [ADR-0044](ADR-0044-store-and-update-server.md) y [07_WinXOS_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md). Los clientes locales (`winxos-pkg`, `winxos-update`, `winxos-store`) consumen las APIs como contratos congelados v1.

## Anti-patrones prohibidos

| Anti-patrón | Por qué |
| --- | --- |
| Tier 0 hace `dlopen` de algo de Tier 1+ | Rompe boot mínimo |
| Tier 1 invoca compositor Wayland | Rompe modo TTY |
| Tier 2 importa cliente Ollama | Rompe desktop sin IA |
| Tier 3 entra en `multi-user.target` por defecto | Bloquea boot si falla |
| Tier 4 preinstalado en ISO base | ISO bloat, viola opt-in |

## Alternativas consideradas

### Alternativa A — Sin separación (monolítico)
- Pros: desarrollo inicial más rápido; un solo árbol de dependencias.
- Contras: acoplamiento total; imposibilidad de build headless/servidor; tests lentos e indiferenciados; ISOs imposibles de minimizar.
- **Descartada**: incompatible con los objetivos de privacidad, multi-arquitectura y ISO mínima.

### Alternativa B — Dos tiers (kernel / userspace)
- Pros: separación básica.
- Contras: mezcla desktop, servicios IA y base en un mismo tier; un fallo en JarWinX Shell bloquearía el login; imposible ISO minimal sin GUI.
- **Descartada**: insuficiente granularidad para el modelo de calidad y release de WinX.

### Alternativa C — Cuatro tiers con dependencias bidireccionales opcionales
- Pros: mayor flexibilidad en integración entre tiers.
- Contras: las excepciones "opcionales" acaban siendo la norma; la disciplina CI de verificar dependencias se vuelve inviable.
- **Descartada**: la regla debe ser absoluta para ser aplicable en revisión de PRs y CI.

## Consecuencias

### Positivas

- ISO MVP de pocos cientos de MB posible y testeable (ver [05_ISO_v1_MVP.md](../05_ISO_v1_MVP.md)).
- Servidores headless WinX viables sin pelear contra la GUI.
- Fallos aislados: un crash en JarWinX Shell no afecta a `winxos-init`.
- CI por tier: tests más rápidos y focalizados.

### Negativas / riesgos

- Disciplina constante en revisión de PRs. El linter de CI debe verificar dependencias por tier (TODO: `tools/lint/tier-deps.py`).
- Tentación de "saltarse" la regla para features cómodas; cualquier excepción requiere ADR.

### Acciones derivadas

- [x] Implementar `tools/lint/tier-deps.py` (linter + `--selftest`; gate CI en `lint.yml`, job `tier-deps`). 2026-06-27
- [x] Añadir check de dependencias de tier en el pipeline de CI (`lint.yml` → `tier-deps`). 2026-06-27
- [ ] Añadir badge de tier a cada componente en `docs/10_Catalogo_Servicios.md`.

## Verificación

- CI: herramienta `tools/lint/tier-deps.py` (pendiente v0.1) verifica que ningún módulo de Tier N importa artefactos de Tier N+1+.
- Test de boot headless: `make qemu-test ARCH=x86_64 ISO=winx-minimal` arranca a `winx-cmd` **sin** invocar ningún componente de Tier 2+.
- Test de boot sin AKI: el sistema arranca correctamente aunque `modprobe aki` falle (Tier 0 no depende de AKI).
- Test de boot sin Tier 3: `winx-desktop` arranca a escritorio sin que `jarwinx-shell`, `winx-speech` ni Ollama estén instalados.
- Auditoría de imports: cada nuevo PR incluye salida de `tier-deps.py` confirmando cero violaciones.

## Referencias

- [.github/PROJECT-GUIDELINES.md §2](../../.github/PROJECT-GUIDELINES.md) — "REGLA DE ORO" operativa para contribuidores.
- [16_Estructura_Repositorio.md](../Estructura_WinX_SRC.md) — scaffolding alineado a tiers (`kernel/`, `subsystems/`, `apps/`, `addons/`).

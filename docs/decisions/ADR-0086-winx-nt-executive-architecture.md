# ADR-0086: Arquitectura interna del ejecutivo WinX-NT (Ob/Mm/Ke/Ps/Io/Se/Ex/Cm + dispatcher + cargador PE)

- **Estado**: aceptado
- **Tier afectado**: 0 (kernel / `kernel/winx-nt/`)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-19
- **Aprobación §8.3**: concedida (2026-06-19) — el ejecutivo implementa *handlers* detrás de los números de syscall **congelados** (`syscalls.def` v1.0, RF3, [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md)) y se coordina con la HAL Ring 0 ([ADR-0002](ADR-0002-multi-architecture.md)); no se alteran IDs ni firmas del ABI, solo se fija su **arquitectura de implementación**.
- **Documentos relacionados**: [ADR-0009](ADR-0009-linux-base-and-winx-nt.md) (elección de base y declaración de WinX-NT), [ADR-0019](ADR-0019-ntdll-fork-strategy.md) (fork de `ntdll`), [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md) (congelación ABI/`syscalls.def`), [ADR-0002](ADR-0002-multi-architecture.md) (multi-arch), [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md), [ROADMAP.md](../ROADMAP.md)

> Toca superficie congelada (`syscalls.def`, RF3 [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md)) al
> poblar *handlers* tras números ya ratificados. **Aprobación §8.3 concedida (2026-06-19).**
> Esta ADR **no** modifica el contrato de syscalls (IDs, aridades, tipos de retorno): documenta
> y normaliza **cómo está construido por dentro** el ejecutivo que los atiende.

---

## Contexto

[ADR-0009](ADR-0009-linux-base-and-winx-nt.md) eligió la base del kernel y **declaró la existencia**
de un ejecutivo NT propio ("WinX-NT"); [ADR-0019](ADR-0019-ntdll-fork-strategy.md) decidió el fork de
`ntdll`; [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md) **congeló** el contrato de syscalls
(`kernel/winx-nt/syscalls.def`, 450 entradas, RF3). Pero **ninguna ADR define la arquitectura
interna del ejecutivo**: cómo se estructuran los subsistemas, el modelo de objetos, el despacho de
syscalls, la ruta de carga de imágenes PE, el modelo de interrupciones/IRQL y la disciplina de
pruebas. Era un hueco real (registrado en su momento en `ROADMAP-Faltantes.md` (consolidado en [ROADMAP.md](../ROADMAP.md)) como el
candidato a ADR de mayor madurez y urgencia).

Durante 2026-06 se implementó y verificó en host el ejecutivo completo: **8 subsistemas**
(`ke`/`ob`/`mm`/`io`/`ps`/`se`/`ex`/`config`), un **dispatcher de syscalls**, un **cargador PE32+**
(parse/map/relocate/imports/exports con forwarders) y la ruta canónica de carga vía secciones de
imagen. Hoy hay **39 de 450 syscalls** enrutadas y **13 suites de host** en verde, todo compilando
*freestanding* con `-Werror`. Esta ADR fija ese diseño como canónico antes de que crezca, para que
las ~411 syscalls restantes y la fase de ejecución en HW se construyan sobre reglas estables.

Restricciones que condicionan el diseño:

1. **Clean-room / licencias.** WinX-NT es reimplementación limpia; no se copia código de ReactOS ni
   de Windows. Se admite ReactOS/Wine **solo como referencia de comportamiento** documentado.
2. **ABI congelado (RF3).** Los números y firmas de `syscalls.def` son inmutables hasta NT v2.0
   ([ADR-0008](ADR-0008-abi-freeze-v1-rf3.md)); el ejecutivo debe atenderlos sin redefinirlos.
3. **Multi-arch obligatorio** ([ADR-0002](ADR-0002-multi-architecture.md)): la lógica del ejecutivo
   es *arch-agnóstica*; lo dependiente de arquitectura vive en `kernel/hal/`.
4. **Verificabilidad temprana sin HW.** Gran parte del ejecutivo (modelo de objetos, asignador VA,
   cargador PE, registro, tokens, sincronización) es lógica pura testeable en host antes de tener
   QEMU/HW.

## Decisión

Se adopta como **arquitectura canónica del ejecutivo WinX-NT** lo siguiente. Es **normativo** para
todo trabajo futuro en `kernel/winx-nt/`.

### 1. Estructura y construcción
- El ejecutivo es una **personalidad NT propia en C**, *freestanding*, en `kernel/winx-nt/`,
  compilada con `-ffreestanding -nostdlib -fno-stack-protector -fno-builtin -Wall -Wextra -Werror
  -std=gnu11 -O2 -g` a un archivo estático **`winx-nt-core.a`**.
- Se organiza en **8 subsistemas** con prefijos NT canónicos: `ke` (Kernel/sincronización),
  `ob` (Object Manager), `mm` (Memory Manager), `io` (I/O Manager), `ps` (Process/Thread),
  `se` (Security Reference Monitor), `ex` (Executive: objetos esperables, tiempo), `config` (CM,
  Registro). Los headers públicos viven en `include/winx-nt/`.
- **Orden de inicialización** (`nt_init.c`, `winx_nt_init_sequence`): **KE → OB → MM → IO → PS → SE
  → CM → EX**. Es un orden de dependencias y no debe romperse sin enmienda a esta ADR.

### 2. El Object Manager (Ob) es la piedra angular
- Todo objeto del ejecutivo (proceso, hilo, sección, fichero, evento, semáforo, mutante, token,
  clave) es un **objeto Ob**: cabecera `OBJECT_HEADER` (con `PointerCount`/`HandleCount`, tipo y
  `Body[0]`) seguida del cuerpo específico.
- **Modelo de referencias**: `PointerCount` = referencias totales; `HandleCount` = handles abiertos.
  El objeto se destruye (se invoca su `DeleteProcedure` y se libera) cuando `PointerCount` llega a 0.
- **Handles**: tabla de handles por proceso; el valor de handle es opaco (`(idx+1)<<2`). `NtClose` y
  `NtDuplicateObject` **pertenecen a Ob** (ningún otro subsistema define su propio `NtClose`).
- Los demás subsistemas registran sus **tipos** vía `ObCreateObjectType` y crean instancias vía
  `ObCreateObject`/`ObInsertObject`; nunca gestionan tablas de handles propias.

### 3. Despacho de syscalls (KiSystemService)
- Un **único punto de entrada** `winx_nt_syscall_dispatch(nr, frame)` resuelve el número de syscall
  (de `syscalls.def`) a su *handler* y lo invoca a través de **un prototipo genérico de 11 palabras**
  (la aridad máxima del catálogo, `NtCreateFile`), leyendo los argumentos del *trap frame*. El ABI C
  ignora las palabras que un *handler* más corto no lee (mecanismo clásico KiSystemService).
- Números **no implementados → `STATUS_NOT_IMPLEMENTED`** (nunca *crash*). La entrada de trampa de la
  HAL (`hal/x86_64/syscall.S`, `hal/aarch64/svc.S`) es la única que llama al dispatcher.
- El despacho **no reinterpreta** el ABI: respeta IDs/aridades de `syscalls.def` (RF3).

### 4. Ruta canónica de carga de imágenes (PE32+)
- El cargador PE (`mm/mm_image.c`) hace parse/map/relocate (DIR64) / *imports* (por nombre
  `IMAGE_IMPORT_BY_NAME` y por ordinal) / *exports* (con detección de *forwarders*), **siempre con
  *bounds-checking*** contra la imagen (entrada no confiable).
- La carga sigue la **secuencia NT**: `NtOpenFile` (Io) → `NtCreateSection(SEC_IMAGE)` (Ob+Mm+PE) →
  `NtMapViewOfSection` (Mm+PE) → *bind imports* → `DllMain` → registro en la lista `Ldr` del PEB.
  No hay rutas de carga alternativas que dupliquen map/relocate.

### 5. Interrupciones e IRQL (frontera con la HAL)
- La **lógica arch-agnóstica de despacho de interrupciones** vive en `ke` (`KeConnectInterrupt` /
  `KiInterruptDispatch` / `winx_ke_dispatch_irq`), no en la HAL (regla 2 de `hal/README`). El modelo
  **IRQL** (PASSIVE/APC/DISPATCH/DIRQL/HIGH; `KeRaiseIrql`/`KeLowerIrql`/`KeGetCurrentIrql`) es
  software y vive en `ke`.
- La HAL posee los **controladores** (APIC/GIC) y, en una IRQ, su `winx_hal_irq_handler` llama a
  `winx_ke_dispatch_irq(vector)`. Paridad x86_64/aarch64 obligatoria ([ADR-0002](ADR-0002-multi-architecture.md)).

### 6. Disciplina de pruebas
- Todo subsistema **debe** compilar *freestanding*-limpio (`-Werror`) **y** tener una **suite de host**
  en `kernel/winx-nt/tests/` (compilada con `cc` del host, enlazando los `.c` del subsistema, sin
  headers de libc — `extern int printf(...)` y `(void*)0` para evitar el conflicto de `NULL` con
  `ntdef.h`). Las suites se ejecutan con `make -C kernel/winx-nt/tests`. **Una syscall nueva no se
  considera completa sin su prueba de host** (salvo que requiera HW/QEMU, en cuyo caso se documenta).

## Alternativas consideradas

### Alternativa A — Forkear `ntoskrnl` de ReactOS
- Pros: arranca con mucha más superficie ya escrita.
- Contras: GPL con genealogía compleja; arquitectura monolítica difícil de auditar; *bug-for-bug* con
  Windows NT5; aarch64 inexistente upstream; no testeable en host de forma incremental.
- Descartada porque: contradice la postura clean-room y multi-arch; el coste de auditar/portar supera
  al de una reimplementación limpia y verificable pieza a pieza.

### Alternativa B — Sin ejecutivo in-kernel; solo personalidad tipo Wine en userspace
- Pros: cero código Ring 0 nuevo; reutiliza Linux directamente.
- Contras: contradice [ADR-0009](ADR-0009-linux-base-and-winx-nt.md)/[ADR-0019](ADR-0019-ntdll-fork-strategy.md)
  (existe un WinX-NT y un `ntdll` propios); imposibilita el contrato `syscalls.def` nativo y la
  semántica NT real (objetos, secciones, tokens) que otros componentes ya asumen.
- Descartada porque: ya hay decisiones aceptadas que presuponen el ejecutivo nativo.

### Alternativa C — *Shim* fino sobre syscalls Linux (traducir Nt* → Linux directamente)
- Pros: menos código; aprovecha el scheduler/VM de Linux.
- Contras: la semántica NT (modelo de objetos/handles, secciones de imagen, IRQL, tokens, registro)
  no mapea 1:1 a Linux; se filtran abstracciones Linux a la ABI congelada; difícil mantener el
  contrato RF3 estable.
- Descartada porque: rompería la limpieza del ABI y ataría WinX-NT a detalles de Linux.

## Consecuencias

### Positivas
- Diseño **canónico y estable** para poblar las ~411 syscalls restantes con reglas claras.
- **Verificable desde ya**: 13 suites de host en verde sin necesidad de HW; cada pieza es
  *self-contained* y componible (el orden Ob→Io→Section→Ps se validó incrementalmente).
- **Clean-room y multi-arch** por construcción; fronteras nítidas con la HAL.
- Ob como piedra angular evita duplicar tablas de handles y unifica el ciclo de vida de objetos.

### Negativas / riesgos
- **Superficie enorme**: 39/450 syscalls implementadas; el resto (transacciones/KTM, ALPC, WNF,
  enclaves, *profiling*, etc.) es trabajo plurianual. Esta ADR fija el *cómo*, no promete el *cuándo*.
- **Aún no ejecuta en HW**: no hay scheduler ni SMP; `DllMain`/TLS estático reales y la ejecución
  *gs-relative* del TEB requieren memoria ejecutable + QEMU/HW (fase de ejecución/HW).
- **Coste de mantenimiento** de una personalidad NT propia; mitigado por la disciplina de pruebas.

### Acciones derivadas

- [ ] Mantener la regla "syscall nueva ⇒ prueba de host" en revisión de PRs.
- [ ] Fase de ejecución/HW: arrancar `winx-nt-core.a` + HAL en QEMU; implementar el scheduler (Ke),
      `DllMain`/TLS estático con TEB *gs-relative*.
- [ ] HAL Ring 0 real (LAPIC/GIC MMIO, paginación, calibración de timer) — **§8.3 autorizado
      (2026-06-19)**; verificación en QEMU.
- [ ] ADRs hermanos para los otros candidatos del Apéndice A: **csrss** (subsistema de entorno
      Win32) y **audio** (`winx-audio` + puente PipeWire).
- [ ] Al subir el número de syscalls implementadas, actualizar el recuento (no normativo) aquí.

## Verificación

- **CI / build**: `winx-nt-core.a` compila *freestanding* con `-Werror`; `make -C kernel/winx-nt/tests`
  ejecuta las **13 suites** (`pe_image`, `mm_vad`, `ldr`, `ob`, `io`, `section`, `ps`, `ke`,
  `ke_irq`, `ex`, `se`, `config`, `dispatch`) y **deben** pasar.
- **`freeze-guard`** ([ADR-0008](ADR-0008-abi-freeze-v1-rf3.md)) sigue protegiendo `syscalls.def`:
  esta ADR no cambia IDs/firmas; cualquier cambio del ABI requiere ADR sucesor + §8.3.
- **Auditoría de fronteras**: lógica arch-agnóstica solo en `kernel/winx-nt/`; lo arch-specific solo
  en `kernel/hal/` (regla 2 de `hal/README`, paridad ADR-0002).

## Referencias

- Documentos: [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md), [ROADMAP.md](../ROADMAP.md)
- ADRs relacionados: [ADR-0009](ADR-0009-linux-base-and-winx-nt.md), [ADR-0019](ADR-0019-ntdll-fork-strategy.md), [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md), [ADR-0002](ADR-0002-multi-architecture.md), [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md)
- Código: `kernel/winx-nt/` (subsistemas, `syscall_dispatch.c`, `tests/`), `kernel/hal/`

# ADR-0087: csrss — subsistema de entorno Win32 (consolas + servidor de ventanas + LPC)

- **Estado**: aceptado
- **Tier afectado**: 1 (sistema base / `subsystems/csrss/`)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-19
- **Documentos relacionados**: [ADR-0086](ADR-0086-winx-nt-executive-architecture.md) (ejecutivo WinX-NT), [ADR-0019](ADR-0019-ntdll-fork-strategy.md) (fork de `ntdll`; "csrss LPC pendiente"), [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md) (ABI freeze; `NtUser*` son userspace puro, fuera de `syscalls.def`), [ADR-0002](ADR-0002-multi-architecture.md) (multi-arch), [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md)

> No toca superficie congelada (`syscalls.def`): csrss es un **proceso de userspace**.
> Define la arquitectura del *Client/Server Runtime Subsystem* de WinX.

---

## Contexto

[ADR-0019](ADR-0019-ntdll-fork-strategy.md) menciona el "csrss LPC" como pendiente, y
[ADR-0008](ADR-0008-abi-freeze-v1-rf3.md) decidió que las `NtUser*`/`NtGdi*` **no** están en
`syscalls.def` (son userspace puro). Pero **no hay ADR** que defina cómo es el subsistema de entorno
Win32 de WinX: quién arbitra consolas, ventanas y los servicios que NT delega al "client/server
runtime", ni el transporte que usan los clientes Win32.

En Windows, `csrss.exe` es un proceso de usuario que mantiene **estado server-side** del subsistema
Win32 (consolas, window stations, parte de la gestión de procesos del subsistema) y se comunica con
`ntdll`/clientes vía **LPC**. WinX necesita un equivalente porque las apps Win32 (vía el `ntdll`
forkeado, ADR-0019) esperan ese arbitraje.

Estado actual (`subsystems/csrss/`, C++ clean-room, MIT): ya existen el **subsistema de consola**
(alloc/free/read/write + tabla de handles NT-style), el **transporte LPC** sobre socket Unix
(`/run/winx/csrss.sock`, protocolo framed: Ping/AllocConsole/WriteConsole/ReadConsole/GetCursorPos/
FreeConsole) y, desde 2026-06-19, un **servidor de ventanas mínimo (winsrv)**:
CreateWindow/DestroyWindow, ciclo WM_CREATE/WM_DESTROY, Post/GetMessage, validación de padre, con
test. Falta el backend GDI/display real. Esta ADR fija la arquitectura antes de crecer.

## Decisión

Se adopta `subsystems/csrss/` como el **subsistema de entorno Win32 de WinX**, con estas reglas
normativas:

### 1. Ubicación y modelo de proceso
- csrss es un **proceso de userspace (Tier 1)**, lanzado por `winxos-init` como PID > 1, **antes**
  del primer shell. **No** hay código Win32-server en el kernel (no hay `win32k.sys` in-kernel).
- Es **clean-room en C++** (MIT). Se admite `wine/server/` y `reactos/subsystems/win/` **solo como
  referencia de comportamiento** documentada; cualquier import con licencia copyleft se aísla en
  subdirectorios marcados.

### 2. Estado server-side propiedad de csrss
- csrss **posee** los objetos reales del subsistema: consolas, **ventanas** (winsrv) y sus colas de
  mensajes. Los clientes Win32 solo tienen **handles opacos** (HWND, handles de consola) que csrss
  traduce a punteros server-side mediante su **tabla de handles** (semántica de handles NT, 0 =
  inválido), sin copiar código de Wine/ReactOS.
- El ciclo de vida de ventanas sigue la semántica Win32: `DestroyWindow` postea `WM_DESTROY` y la
  ventana se elimina al recogerse ese mensaje; `CreateWindow` postea `WM_CREATE`.

### 3. Transporte: LPC sobre socket Unix
- El canal cliente↔csrss es un **socket Unix** (`/run/winx/csrss.sock`) con un protocolo **framed**
  (cabecera de tamaño fijo: opcode + handle + longitud, seguida del payload). Es el "LPC" de WinX
  para el subsistema Win32 — no se reutiliza D-Bus aquí (D-Bus se reserva para portales XDG).
- El servidor es de **un hilo con bucle de `poll`**; tolera `SIGPIPE` de clientes y limpia el
  estado del cliente al desconectar.

### 4. Relación con `NtUser*`/`ntdll`
- Las `NtUser*` que `ntdll` (ADR-0019) expone a las apps **se resuelven contra csrss por LPC**, no
  como syscalls del ejecutivo (coherente con [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md): `NtUser*`
  son userspace puro y **no** entran en `syscalls.def`/RF3).
- La gestión de procesos/objetos del *kernel* (EPROCESS/handles) sigue siendo del ejecutivo
  ([ADR-0086](ADR-0086-winx-nt-executive-architecture.md)); csrss solo arbitra lo **Win32**.

### 5. Multi-arch y pruebas
- Sin ASM; compila idéntico en x86_64 y aarch64 ([ADR-0002](ADR-0002-multi-architecture.md)).
- El núcleo (consola, handle table, winsrv) es **lógica pura sin backend de display**, con suites de
  host (`test_console`, `test_lpc`, `test_winsrv`) vía CMake/CTest. **Toda capacidad nueva del core
  lleva su test.**

## Alternativas consideradas

### Alternativa A — `win32k` in-kernel (como Windows clásico)
- Pros: menos *round-trips* cliente↔servidor; cercano al diseño NT histórico.
- Contras: `win32k.sys` es históricamente la mayor fuente de CVEs de escalada de privilegios; mete
  GDI/ventanas en Ring 0; choca con el principio WinX de mínima superficie en kernel.
- Descartada porque: la seguridad y la limpieza del kernel pesan más que el *round-trip*.

### Alternativa B — Delegar todo en Wine (`wineserver`)
- Pros: enorme cobertura Win32 ya escrita.
- Contras: ata WinX a la arquitectura de Wine; no es WinX-nativo; mezcla licencias; `wineserver` no
  encaja con el ejecutivo/`ntdll` propios (ADR-0019/0086).
- Descartada porque: WinX quiere un subsistema propio y auditable, con Wine solo como referencia.

### Alternativa C — Sin csrss; cada app gestiona sus consolas/ventanas
- Pros: cero proceso servidor.
- Contras: no hay arbitraje central (window station, foco, asignación de consolas), imposible
  implementar semántica Win32 correcta entre procesos.
- Descartada porque: el modelo Win32 **requiere** un árbitro server-side.

## Consecuencias

### Positivas
- Subsistema Win32 **auditable, clean-room y multi-arch**, fuera del kernel.
- Núcleo testeable en host sin display; base lista para añadir GDI/compositor.
- Frontera nítida: kernel (ejecutivo) ⟂ Win32 (csrss) ⟂ portales (D-Bus, XDG).

### Negativas / riesgos
- Cobertura Win32 enorme aún por delante (GDI real, window stations, foco, hit-testing, consola
  completa); esta ADR fija el *cómo*, no el *cuándo*.
- *Round-trips* LPC por operación; mitigable con *batching* si aparece un cuello de botella.

### Acciones derivadas
- [ ] Backend GDI/display de winsrv (pintado, hit-testing) sobre el compositor WinX.
- [ ] Conectar las `NtUser*` de `ntdll` al transporte LPC (cliente).
- [ ] Window station + modelo de foco/Z-order.

## Verificación

- CMake/CTest: `test_console`, `test_lpc`, `test_winsrv` **deben** pasar; el binario `csrss` enlaza.
- Auditoría de licencias: cualquier código derivado de Wine/ReactOS aislado y marcado; el resto MIT.
- Sin símbolos Win32-server en el kernel (csrss es userspace).

## Referencias

- Documentos: [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md)
- ADRs relacionados: [ADR-0086](ADR-0086-winx-nt-executive-architecture.md), [ADR-0019](ADR-0019-ntdll-fork-strategy.md), [ADR-0008](ADR-0008-abi-freeze-v1-rf3.md), [ADR-0002](ADR-0002-multi-architecture.md)
- Código: `subsystems/csrss/` (`src/`, `include/csrss/`, `tests/`)

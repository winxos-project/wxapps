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

---

## Addendum 2026-07-18 — dónde vive de verdad la tabla de ventanas

**Estado del ADR: sigue *aceptado*.** §2 (propiedad server-side) se cumple; §3 (el
transporte binario propio sobre `/run/winx/csrss.sock`) queda **superado**. Decisión
del owner tras medir el árbol.

### Lo que se encontró

El ADR no estaba "violado por una alternativa que funcionaba": **no estaba
implementado, y su competidor tampoco**. Los tres ítems abiertos de este documento
seguían sin marcar, y al medir:

| | Path A — csrss/LPC (lo que manda §4) | Path B — compositor/JSON-RPC (lo que hace el código) |
|---|---|---|
| Cliente en `ntdll` | **0 LOC** — no existe cliente LPC | ~610 LOC reales y cableados |
| Opcodes de ventana en el protocolo | **0** (`lpc.hpp` tiene 6, todos de consola) | 5 métodos JSON-RPC |
| Modelo de ventana en servidor | ~60 LOC **correctos** en `winsrv.cpp` | ~15 de 62 reales |
| ¿Cableado de punta a punta? | **No** — `WindowServer` no se construye en ningún binario | Sí, pero contra manejadores huecos |

`csrss/src/main.cpp` solo instancia `ConsoleManager`; `WindowServer` únicamente lo
referencia su propio test. Era una biblioteca *test-only*.

Y los manejadores del compositor estaban vacíos de una forma que importa:

* **`wm.send`** era un `TODO` que registraba y devolvía 0 → **toda llamada a
  `SendMessage` del sistema devolvía 0 en silencio**;
* **`wm.post`** encolaba en el buffer del **emisor** ignorando el `hwnd` → postear a
  la ventana de otro proceso te lo entregaba a ti mismo;
* **`window.create`** era `g_hwnd++` sin guardar objeto alguno → el servidor no
  conocía ninguna ventana;
* `struct ipc_client` no tenía campo de propiedad de HWND: la entrega entre procesos
  no estaba "sin implementar", era **inexpresable** sin cambiar el esquema.

### Decisión

Portar el modelo de `winsrv.cpp` (75 LOC, ya correcto) al lado del compositor, donde
el transporte ya estaba cableado, en vez de escribir desde cero un cliente LPC en
`ntdll` y 6 opcodes nuevos.

* **Se conserva §2**: existe un árbitro con **propiedad server-side** de los objetos
  ventana y de sus colas; los clientes solo manejan HWNDs opacos. Está en
  `apps/winxos-compositor/src/ipc/winx_window_server.{c,h}`.
* **Se supera §3**: el transporte es JSON-RPC sobre `/run/winx/compositor.sock`, no
  un protocolo binario propio sobre `/run/winx/csrss.sock`. Es la única cláusula que
  el código ya había invalidado de hecho, y rehacerla costaba ~800 LOC sin ganancia
  funcional.
* **csrss conserva la consola.** Su servicio systemd, su transporte LPC y sus
  opcodes de consola siguen igual. Lo que se retira es la *expectativa* de que
  además arbitre ventanas.

### Coste aceptado explícitamente

La frontera de confianza se estrecha: el arbitraje Win32 pasa a vivir **dentro del
compositor**, que ya sostiene todas las superficies Wayland, los dispositivos de
entrada y el bloqueo de sesión. Esto contradice la nota de §Positivas *"frontera
nítida: kernel ⟂ Win32 (csrss) ⟂ portales"*. Se asume a sabiendas: el compositor ya
era el único proceso con estado de ventana real, y mantener dos árbitros habría
significado dos fuentes de verdad para el foco y el Z-order.

### Verificación

* `make window-server-test` — **31 comprobaciones**, validadas por mutación. La que
  más importa es la de regresión del fallo original: al reintroducir el `wm.post`
  que ignora el `hwnd`, la suite falla con *"el mensaje llegó al EMISOR"*.
* `make compositor-ipc-check` — **compila de verdad** `compositor_ipc.c` y
  `winx_window_server.c` contra wlroots **0.20.1** con `-Wall -Wextra`, y hace un
  enlace parcial que comprueba que no queda ningún `winx_wnd_*` sin resolver.

  Hizo falta un script aparte porque el `CMakeLists` del compositor exige
  `wlroots-0.20` instalado y Ubuntu 24.04 trae 0.17.1: el `pkg_check_modules` fallaba
  antes de compilar una línea. Se compila contra el wlroots **vendorizado** en
  `repos/wlroots` (0.20.1, la versión exacta). Su enlace completo falla en el paso de
  validación de shaders GLES2 —herramienta del renderer, ajena a este cambio— pero
  las cabeceras de protocolo sí se generan, que es lo único que bloqueaba la
  compilación.

### Lo que sigue abierto

* **`SendMessage` sigue siendo asíncrono.** Ahora el mensaje **se entrega** (antes
  no), pero Win32 exige que devuelva lo que retorne el `WndProc`. Eso necesita un id
  de correlación en el protocolo para que el cliente conteste.
* **`wm.recv` ignora `timeout_ms`.** Bloquear congelaría el bucle de eventos del
  compositor, que es de un solo hilo. Hace falta un timer de `wl_event_loop`.
* **Ítem abierto 3 (window station, foco, Z-order) sigue sin empezar.**
* `subsystems/winxos-compositor/` está **deprecado** (su propio `DEPRECATED.md` pide
  `git rm`); el compositor vivo es `apps/winxos-compositor/`. No confundirlos al
  buscar estos manejadores.


# Auditoría de verificación — 2026-07-18

Barrido de verificación de los pendientes de `ROADMAP-Faltantes.md` y `docs/ROADMAP.md`
**contra el código real**, no contra las etiquetas. Motivación: los barridos previos
(2026-07-02) ya encontraron que las etiquetas ❌ solían estar *stale*. Esta vez el
desfase va en **las dos direcciones**, y dos gates de CI resultaron no medir nada.

> Regla que confirma este barrido: **ninguna etiqueta de roadmap es evidencia**. Antes
> de implementar o de dar algo por hecho, verificar en el árbol.

---

## 1. Tier 0 (AKI) — el roadmap contaba al revés

`docs/ROADMAP.md` §1 y §4 decían **«31 tools ENOSYS»** pendientes sobre un catálogo
congelado de 43. La cifra real de tools **sin backend** era **12**. El 31 es
exactamente el número de tools que **sí** estaban implementadas: la cifra estaba
invertida.

En sentido contrario, `subsystems/winx-akid/catalog.toml` declaraba `impl = "real"`
para las 43, incluidas las 12 que no existían.

### 1.1 Por qué el gate no lo detectó (gate circular)

`subsystems/winx-akid/tools/check-catalog.py` calculaba su titular así:

```python
real = sum(1 for s in tools.values() if s.get("impl") == "real")
```

Es decir: leía el campo `impl` **del propio fichero que estaba validando** y lo
contrastaba con `kernel/aki/src/broker.rs`. Dos problemas:

1. **Tautología.** El manifiesto se validaba consigo mismo. «43 real / 0 enosys» no
   era una medición, era el fichero repitiendo lo que él mismo afirmaba.
2. **Crate equivocado.** `winx-akid/Cargo.toml` **no depende de `winx-aki`** (solo
   `serde` + `serde_json`). `kernel/aki/src/tools/*` es código muerto respecto al
   daemon que se despliega, y sus backends `extern "C" aki_*` existen únicamente como
   shims `#[cfg(test)]`, así que ese crate no podría enlazar en un binario real.

El `README.md` de `winx-akid` (líneas 13-23) afirma que el daemon reutiliza las 43
implementaciones de `kernel/aki` como `rlib`. **Es falso.** Conviene decidir si
`kernel/aki/` se retira del todo.

### 1.2 Corregido

* Implementadas las **12 tools** que faltaban:
  * delegadas por subproceso — `pkg.{install,remove,search,list}`,
    `audio.{play,volume_get,volume_set}`, `display.{info,screenshot}`;
  * PTY (ADR-0060) — `process.{wait,write,resize}`, sobre una **tabla de sesiones**
    nueva (`src/pty.rs`) con `posix_openpt`/`TIOCSWINSZ`/`TIOCSCTTY`.
* `process.spawn` **retenía nada** del hijo: soltaba el `Child`, lo que dejaba zombis
  y hacía `waitpid` imposible — por eso `process.wait` no tenía backend posible. Ahora
  registra en la tabla.
* `catalog()` (lo que ve `aki.listTools()`) anunciaba 30 entradas y había derivado:
  omitía `net.interfaces` y `speech.*` (que **sí** funcionaban) y publicaba los alias
  viejos `reg.get`/`reg.set` en vez de los canónicos. Los agentes descubrían los
  nombres equivocados. Corregido.
* Gate reescrito: ahora parsea el **dispatch real** del daemon (`is_core`) en vez del
  campo `impl`. Verificado en negativo — contra el `core.rs` del commit anterior
  reporta correctamente 17 tools sin backend.
* Prueba nueva `frozen_catalog_is_fully_covered_by_dispatch` que lee `catalog.toml` y
  comprueba cada id contra el dispatch, para que el desfase no pueda repetirse.

Estado: **43/43 con backend**, suite `winx-akid` en **71 tests en verde**.

## 2. Bug crítico: `/dev/urandom` agotaba la RAM de la máquina

`subsystems/winx-akid/src/memory.rs` generaba salt y nonce así:

```rust
if let Ok(b) = std::fs::read("/dev/urandom") {
```

`/dev/urandom` es un **flujo infinito** y no reporta tamaño, así que `fs::read` lee
hasta un EOF que nunca llega: el buffer crece hasta agotar la memoria del sistema.

No es un fallo de test. `seal_envelope` pasa por ahí en **cada `memory.write`**, así
que el daemon moría al guardar el primer recuerdo (ADR-0077). Durante esta sesión el
síntoma fue la VM de WSL cayéndose entera (`Wsl/Service/E_UNEXPECTED`) cada vez que se
lanzaba la suite completa — motivo por el que la suite **nunca se había podido
ejecutar entera**.

Corregido con `File::open` + `read_exact` de exactamente `n` bytes.

## 3. B-E (218 `NtUser*`) — mucho peor que la etiqueta, ya no

El roadmap decía «stubs generados; falta validar link limpio; ~6 imports Wine-spec».
La realidad al empezar:

| Afirmación del roadmap | Realidad medida |
|---|---|
| `subsystems-pe-check` PASA 8/8 | **Cierto pero vacío**: `WINX_STRICT_LINK` existía solo en `user32`; las otras 7 DLLs llevaban `-Wl,/FORCE:UNRESOLVED` fijo, sin opción para quitarlo. 7 de 8 objetivos no podían fallar. |
| «~6 imports Wine-spec» | **77 símbolos** sin resolver en user32. 75 son `NtUser*` que el user32 de Wine llama y que `include/ntuser.h` nunca declaró: compilaban por `-Wno-implicit-function-declaration` y enlazaban por `/FORCE:UNRESOLVED`. |
| — | `ntdll.def` exportaba `wine_dbgstr_rect` y `wine_dbgstr_w`, **no definidos en ninguna fuente**: ntdll tampoco podía enlazar en estricto. |

### 3.1 Hecho

* Módulo compartido `subsystems/cmake/WinxStrictLink.cmake`; **las 8 DLLs** aceptan
  ahora `-DWINX_STRICT_LINK=ON` de verdad.
* `wine_dbgstr_rect` / `wine_dbgstr_point` añadidos como inline no-op en
  `include/wine/debug.h`. Hacían falta porque `TRACE()` expande a una llamada real a
  `__wine_dbg_noop`, así que **los argumentos se siguen evaluando** y cada
  `TRACE("%s", wine_dbgstr_rect(&r))` emite una llamada.
* Los **75 prototipos** que faltaban, tomados literalmente de
  `repos/wine/include/ntuser.h` (upstream) en vez de escritos a mano: 42 son syscalls
  (llevan stub generado) y **33 son envoltorios `static inline`** sobre
  `NtUserCallHwndParam` — no son syscalls y **no deben llevar stub**. Portados también
  los 5 enums de códigos de dispatch (76 constantes) y los structs de parámetros.
* Tabla de stubs regenerada: **245** (antes 203), exactamente +42.
* Resultado medido: **0 símbolos sin resolver en user32** y **0 errores de
  compilación**, donde antes había 77 y varios.

### 3.2 Estado medido de las 8 DLLs con `WINX_STRICT_LINK=ON`

Con la opción ya disponible en las ocho y `--error-limit=0` (el límite por defecto de
lld trunca a 20 y **da una cifra falsamente baja**):

| DLL | Símbolos sin resolver | Composición dominante |
|---|---|---|
| `winx-ntdll` | **0** ✅ | — |
| `uxtheme` | **0** ✅ | — |
| `ole32` | 14 | internals de marshalling (`OLE32_*`, `MonikerMarshal_Create`) |
| `advapi32` | 24 | 17 `Rtl*`, 3 `Nt*` |
| `user32` | 24 | 10 `Rtl*`, 3 `Ldr*` |
| `msvcrt` | 40 | RTTI/excepciones de C++ (`*_vtable`, `*_rtti`) |
| `kernel32` | 59 | 33 `Rtl*`, 12 `Nt*`, 7 `Internal_*` |
| `gdi32` | **149** | **143 `NtGdi*`** |

**El titular real de F2 no es «faltan ~6 imports»: es que `gdi32` no tiene backend.**
Los 143 `NtGdi*` son la superficie de modo kernel de GDI completa (blitting, paths,
regiones, fuentes, DIBs) — no existe ninguna. Y ~65 `Rtl*` repartidos entre kernel32,
advapi32, user32 y msvcrt tampoco están implementados en ntdll.

Esto contradice el **94 %** que el roadmap asigna a F2. Dos de ocho DLLs enlazan
limpio; el trabajo restante de Tier 1 es de subsistemas enteros, no de retoques.

### 3.3 Lo que sí se cerró en esta sesión

* `winx-ntdll` pasó de no poder enlazar a **0 sin resolver**.
* `user32` bajó de **77 → 24**.
* Las 6 `NtUser*` con implementación real (`ntuser_impl.c`) estaban compiladas pero
  **solo se exportaba una** (`NtUserDestroyWindow`): user32 no podía importar las otras
  cinco. Añadidas al `.def`.
* `ws2_32` enlazado en ntdll: `win32_session.c` abre un AF_UNIX y `winx_socket()`
  reenvía a `socket()`/`connect()` a secas, que mingw resuelve contra ws2_32 — pese a
  que `winx_socket.h` afirma que los provee winx-libc. **Queda como TODO**: en el
  runtime WinX real deben venir de winx-libc.

### 3.4 Una conclusión intermedia que la medición desmintió

Conviene dejarlo escrito porque es la trampa que hace que estas cifras se malinterpreten:

* **Primera lectura (equivocada):** `ld.lld` reportaba 32 símbolos sin definir e incluía
  `NtUserRegisterClassExWOW`, `NtUserUnregisterClass` y `NtUserGetClassInfoEx`, que
  **sí** están implementadas en `winx-nt/ntuser_class.c`. La conclusión fue que ese
  fichero no entraba en el build.
* **Realidad:** el fichero entra (está en `WINX_NTDLL_SOURCES` y su `.obj` se genera).
  Lo que pasaba es que **lld corta a 20 errores por defecto** y emitía
  `too many errors emitted, stopping now`; la lista de 32 estaba **truncada** y mezclaba
  causas. Con `--error-limit=0` el número real era **11**, y el cruce contra `nm` de los
  objetos dio **cero** símbolos en la categoría «definido en un objeto pero indefinido
  al enlazar».

**Regla práctica: al contar símbolos sin resolver, `--error-limit=0` siempre.** Sin él
la cifra es arbitrariamente baja y las conclusiones que se saquen, ruido. Por eso
`toolchain/scripts/strict-link-report.sh` lo pasa siempre.

Los 11 reales se resolvieron así: 7 eran `NtUser*` convertidos en envoltorios `static
inline` (fuera del `.def`, no son funciones de esta DLL), 3 son `Rtl*` **genuinamente
sin implementar** (se dejan comentados en el `.def`, con nota: son superficie ABI que
hay que escribir, no exports que sobren) y 1 era `socket`/`connect` (resuelto enlazando
`ws2_32`, con TODO para winx-libc).

> ⚠️ También se intentó podar el `.def` automáticamente detectando definiciones por
> regex. La heurística **falló**: marcó 108 exports como indefinidos incluyendo todo el
> núcleo (`NtClose`, `NtCreateFile`, `RtlAllocateHeap`...) que **sí** está definido en
> `syscall.c`. Se revirtió entero. Para esto la fuente de verdad es la salida del
> linker cruzada con `nm`, nunca un regex sobre las fuentes.

### 3.5 Fork de diseño sin resolver: ¿por dónde salen las `NtUser*`?

Hay **dos diseños vivos y contradictorios**, y esto sí es decisión de arquitectura:

* **ADR-0087 §4** dice que las `NtUser*` se resuelven **contra csrss por LPC**. Su
  propia lista de pendientes, línea 108, tiene sin marcar:
  `- [ ] Conectar las NtUser* de ntdll al transporte LPC (cliente)`.
* **El código hace otra cosa**: `winx-nt/win32_session.c:17` habla **JSON-RPC 2.0 con
  winxos-compositor** por `/run/winx/compositor.sock` (`window.create`, `wm.send`...).
* El `Opcode` de csrss (`csrss/include/csrss/lpc.hpp:40-47`) solo tiene opcodes de
  consola — `Ping, AllocConsole, FreeConsole, WriteConsole, ReadConsole, GetCursorPos`.
  **No existe ningún opcode de ventana**, así que `winsrv.cpp` es inalcanzable por el
  socket y hoy es código muerto respecto a las DLLs (solo lo usa su propio test).

Hasta que no se decida cuál de los dos es el bueno, «implementación real de `NtUser*`
vía winsrv» no puede cerrarse. **No se ha elegido por cuenta propia.**

---

## 4. Correcciones aplicadas a los roadmaps

* `docs/ROADMAP.md` §1 y §4: «31 tools ENOSYS» → **0** (eran 12, ya implementadas).
* `docs/ROADMAP.md` §2 B-E: reescrito con el estado medido.

## 5. Bloqueantes que siguen sin poder cerrarse desde el código

Sin cambios y por diseño: **B-C** (VPS de producción: hace falta el servidor, DNS de
los 4 subdominios y TLS), **B-D** (ceremonia de firma: 4 llaves reales + **2 custodios
humanos**, §8.3 — es un control de seguridad deliberadamente no automatizable) y
**B-F** (24 h de stress + arranque físico en ≥3 x86_64 y ≥3 aarch64: hace falta
hardware). Ninguno es trabajo de código pendiente.

## 6. Camino crítico F2 — `NtGdi*` cerrado, `Rtl*` deliberadamente NO

**gdi32: 149 → 0.** Generadas 118 `NtGdi*` (`tools/gdi32/gen-ntgdi-stubs.py`, firmas
tomadas de `repos/wine/include/ntgdi.h`) más la cabecera `subsystems/include/ntgdi.h`.
Total del árbol: **310 → 161**, y **3/8** DLLs enlazan limpio.

> ⚠️ **Un stub enlaza, no dibuja.** Ninguna operación GDI (blit, path, región, fuente,
> DIB) hace nada todavía. La implementación real va enrutada al compositor por
> `gdi32/winx-nt/render.c`. Esto desbloquea el build de Tier 1, no lo termina.

### 6.1 Por qué las 58 `Rtl*` NO se han stubeado

Quedan 58 `Rtl*` sin implementar entre kernel32/advapi32/user32/msvcrt. **No se les ha
puesto stub a propósito**, y la distinción importa:

* Un `NtGdiBitBlt` stub **no pinta**: el fallo es visible de inmediato y no engaña.
* Un `RtlEnterCriticalSection` stub **devuelve éxito sin tomar el lock**: el fallo es
  invisible y produce corrupción bajo concurrencia. Igual con
  `RtlLeaveCriticalSection`, `RtlInitializeCriticalSection`, `RtlDeleteCriticalSection`.
* La familia de descriptores de seguridad y ACLs (`RtlCreateSecurityDescriptor`,
  `RtlAddAccessAllowedAceEx`, `RtlGetAce`, `RtlMakeSelfRelativeSD`...) es peor todavía:
  un stub que responde «concedido» es un fallo de seguridad silencioso.

Hay que **implementarlas de verdad** (portando de `repos/wine/dlls/ntdll/`), no
rellenarlas. Grupos por dificultad:

| Grupo | Ejemplos | Nota |
|---|---|---|
| Mecánicas | `RtlUpperChar`, `RtlUshortByteSwap`, `RtlCharToInteger`, `RtlUniform` | directas, portables tal cual |
| Cadenas / conversión | `RtlMultiByteToUnicodeN`, `RtlUnicodeToOemN`, `RtlCreateUnicodeString` | dependen de las tablas NLS |
| Bitmaps | `RtlInitializeBitMap`, `RtlSetBits`, `RtlAreBitsSet` | autocontenidas |
| **Sincronización** | `Rtl*CriticalSection`, `RtlRegisterWait` | **decisión de diseño**: ¿sobre futex o sobre el scheduler de WinX-NT? |
| **Seguridad** | ACLs + descriptores | debe cuadrar con el modelo de `lsass` y con ADR-0091 |
| Rutas / loader | `RtlDosPathNameToNtPathName_U`, `RtlImageNtHeader` | atadas al espacio de nombres virtual (ADR-0011) |

Las dos filas en negrita no son trabajo mecánico: hay que decidir sobre qué primitiva se
apoyan antes de escribir una sola línea.

## 7. Port de la superficie RTL — implementada, no stubeada

Las 58 `Rtl*` de §6.1 ya están **implementadas de verdad** en
`subsystems/winx-ntdll/winx-nt/rtl.c` (72 funciones). Total del árbol:
**161 → 98**. `advapi32` 24 → 7, `kernel32` 59 → 26, `user32` 24 → 16.

### 7.1 Un stub que era peor que no existir

`syscall.c` ya "definía" varias `Rtl*` con la macro `NT_STUB`, que devuelve
`STATUS_NOT_IMPLEMENTED` (0xC0000002). Para las que devuelven `NTSTATUS` es honesto.
Para **`RtlAllocateHeap`, que devuelve `PVOID`, significaba devolver `0xC0000002`
como puntero NO NULO**: el llamante comprobaba `if (p)`, lo daba por bueno y
escribía en una dirección basura. Diez entradas así se han retirado y sustituido
por implementaciones reales.

### 7.2 Decisiones tomadas

| Área | Decisión | Motivo |
|---|---|---|
| Heap | `malloc`/`free` + cabecera de 16 B | permite que `RtlSizeHeap` sea correcto; WinX no tiene heap por proceso todavía |
| Secciones críticas | recursivas, `__atomic` + cesión de CPU | **correcto** (exclusión y recursión reales); no ata la decisión futex vs scheduler WinX-NT |
| ACLs / descriptores | implementadas | son manipulación de estructuras, **no deciden accesos**; la política sigue en `lsass` |
| NLS | Latin-1 | correcto para ASCII/Latin-1 (rutas, nombres de clase); tabla NLS real marcada como TODO |

Lo que **no** se ha fingido: `RtlSetIoCompletionCallback` y `RtlRegisterWait`
devuelven `STATUS_NOT_IMPLEMENTED` porque necesitan puertos de E/S y thread pool de
WinX-NT; `RtlFindActivationContextSectionString` devuelve `SXS_KEY_NOT_FOUND`, que
es la respuesta correcta sin SxS y hace que el llamante caiga a la resolución normal.

### 7.3 Pruebas: 95 comprobaciones sobre el PE real

`make rtl-test` compila `subsystems/winx-ntdll/tests/rtl_test.c` y lo ejecuta **con
Wine contra el `ntdll.dll` PE construido**, cargándolo por `LoadLibrary` y
resolviendo cada símbolo con `GetProcAddress`. No se enlaza contra él a propósito:
bajo Wine, enlazar contra "ntdll" resolvería contra el ntdll **de Wine** y la suite
pasaría sin ejecutar una línea de nuestro código. Por eso el DLL se copia como
`ntdll_winx.dll`.

**La suite está validada por mutación**, no solo "en verde":

| Mutación introducida | Detectada |
|---|---|
| `RtlUshortByteSwap` devuelve su argumento | sí — 1 fallo |
| `RtlEnterCriticalSection` no cuenta la recursión | sí — 4 fallos |
| `RtlAddAccessAllowedAceEx` sin comprobar desbordamiento | sí — 1 fallo |

### 7.4 Trampa de build que producía verdes falsos

La primera ronda de mutación **no se detectó**, y la causa no era la prueba: al
editar el árbol desde Windows, `cmake` bajo WSL no siempre ve el cambio de mtime a
través de drvfs y da el objetivo por actualizado. La suite estaba probando el DLL
**anterior**. `run-rtl-tests.sh` ahora hace `touch` de las fuentes y reconstruye
siempre antes de probar.

> **Un verde sobre un binario obsoleto es peor que no tener pruebas.** Cualquier
> resultado de build de esta sesión anterior a este arreglo hay que reconfirmarlo.

## 8. Tooling de ISO — tres invocaciones distintas de mkosi, dos rotas

### 8.1 Corrección a lo dicho el 2026-07-18

En el commit `25a10af2` se afirmó que *«los .conf se escribieron para "mkosi 27", que
no existe upstream (el último tag es v26)»*. **Es incompleto y llevaba a la conclusión
equivocada.** Cierto que no hay tag `v27` en systemd/mkosi, pero **el repo vendoriza un
checkout de `mkosi 27~devel` en `repos/mkosi/`**, y es exactamente el que los `.conf`
esperan. No se había mirado ahí.

La consecuencia práctica: `pipx install mkosi@v26` era un rodeo innecesario. El
toolchain correcto ya estaba en el árbol.

### 8.2 El problema de fondo: dos invocaciones que no se hablaban

Había **dos** formas de lanzar `mkosi build`, distintas entre sí:

| | Invocación | Estado |
|---|---|---|
| `Makefile` (`run_mkosi`) | `mkosi --config <perfil>.conf …` | **Rota** — ningún mkosi >= 20 acepta `--config`; moría con *"invalid Verb value"* antes de compilar nada |
| `toolchain/scripts/build-iso-wsl.sh` | copia el perfil a `mkosi.conf` en un staging temporal y ejecuta mkosi ahí, con el mkosi vendorizado | **Correcta** — es la forma que espera mkosi v20+ |

El arreglo del 2026-07-18 hizo funcionar la del Makefile (`--directory` + `--include`),
pero dejaba **dos invocaciones que mantener en sync**, que es justo lo que había
causado la deriva. Ahora `run_mkosi` **delega en `build-iso-wsl.sh`**: una sola fuente
de verdad, 26 líneas duplicadas menos.

### 8.3 `sudo` incondicional bloqueaba todo contexto no interactivo

`build-iso-wsl.sh` hacía `sudo -E env … mkosi … build` sin condición, y
`make-uat-iso.sh` usaba `sudo mount -o loop` para extraer la ESP. En esta máquina
`sudo` pide contraseña, así que **cualquier ejecución no interactiva se quedaba
colgada o fallaba en silencio** — CI, `wsl.exe` desde el host, o un agente.

Dos arreglos, ninguno relaja la seguridad:

* **build-iso-wsl.sh**: usa `sudo` solo si está disponible **sin contraseña**
  (`sudo -n`); si no, construye **sin privilegios**. mkosi >= 25 construye en
  espacios de nombres de usuario y no necesita root — verificado en esta máquina.
* **make-uat-iso.sh**: la ESP es FAT, así que se lee con **`mtools`** (`mcopy`), que
  no necesita root. El montaje por loop queda como respaldo. Antes, sin sudo, el
  `if` fallaba en silencio y la ISO salía **sin `/EFI` ni `/loader`** en el ISO9660:
  seguía arrancando por UEFI desde la partición ESP anexada, pero Rufus en modo ISO
  no encontraba el cargador. Ahora, si ninguna vía funciona, **avisa** en vez de
  callar.

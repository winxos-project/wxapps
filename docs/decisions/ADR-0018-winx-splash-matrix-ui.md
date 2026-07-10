# ADR-0018: `winx-splash` — pantalla "Matrix" en userspace temprano

- **Estado**: aceptado
- **Tier afectado**: 1 (Sistema base) — interacción con Tier 0 vía `/dev/fb0` / `/dev/tty`
- **Autores**: @core-team
- **Fecha**: 2026-05-20
- **Anexo 2026-06-18**: se **rechaza Plymouth** como splash. `winx-splash` (userspace propio, `--backend fb`, con spinner) es la solución canónica; Plymouth se retiró del arranque (NOTAS-INGENIERIA.md §9.19) por dependencias y complejidad innecesaria (ponytail/YAGNI) y para mantener control total del framebuffer hasta que el compositor toma el relevo.

---

## Contexto

Durante los experimentos previos en `archivo/WinX/loader/` se construyó un EFI
application propio (`winxldr.efi`) que mostraba una animación tipo "Matrix
rain" verde sobre `EFI_SIMPLE_TEXT_OUTPUT_PROTOCOL` antes de cargar el kernel
NT. Las ISOs `winx-mvp.iso`, `winx-poc.iso` y `winx-uefi.iso` arrancaban con
esa pantalla. Esa identidad visual debe preservarse en WinX v1.0, pero el
loader UEFI propio ya no es viable: el stack actual es **GRUB2 → vmlinuz
Linux 6.12.90 + WinX-NT shim**, y el loader antiguo está acoplado a un
handoff NT (`ntoskrnl.exe` + `hal.dll`) que no aplica al kernel Linux.

Tres caminos se evaluaron (ver discusión en sesión 2026-05-20):

- **A**: tema estático GRUB con fondo PNG verde.
- **B**: módulo GRUB en C que reproduce el rain con `grub_video_*`.
- **C**: programa userspace (`winx-splash`) en Rust que pinta el rain sobre
  framebuffer Linux desde el initramfs y/o `winxos-init`.

A bloquea la animación en GRUB (sin movimiento). B implica mantener un
módulo C dentro del árbol GRUB (LGPL, deuda upstream, recompilar GRUB para
cada cambio de paleta). C reutiliza la lógica del [console.c](../../archivo/WinX/loader/src/ui/console.c)
original modernizada, encaja como componente Tier 1 nativo, sirve también
durante shutdown y se beneficia del framebuffer Linux (60 fps fáciles).

---

## Decisión

Se adopta la **opción C**: implementar `winx-splash` como componente Tier 1
en Rust, ejecutado por `winxos-init` antes (y opcionalmente durante) la carga
de servicios. La animación Matrix rain del loader EFI antiguo se porta
fielmente a framebuffer Linux.

GRUB queda con un tema **mínimo verde monoespaciado** (decisión separada,
ver Fase 6) sólo para mantener identidad cromática durante los pocos
segundos previos a que el kernel monte `/dev/fb0`.

### Ubicación

```
subsystems/winx-splash/
├── Cargo.toml
├── README.md
└── src/
    ├── main.rs        ← entrypoint, parsing CLI, lifecycle
    ├── fb.rs          ← framebuffer mmap + double buffer
    ├── rain.rs        ← PRNG + paleta + 3 niveles brillo
    ├── banner.rs      ← banner ASCII "WinX" + estado boot
    └── ipc.rs         ← socket Unix /run/winx/splash.sock (control)
```

### Contrato funcional

| Aspecto | Especificación |
|---|---|
| Binario | `/winx/system32/winx-splash` (alias `/usr/lib/winx/winx-splash`). |
| Lanzamiento | `winxos-init` lo lanza tras montar `/dev` y antes de iniciar servicios Tier 3. |
| Backend gráfico | `/dev/fb0` (KMS dumb buffer) por defecto; fallback a `/dev/tty1` modo texto con la misma lógica que el loader EFI. |
| Resolución | Detecta automáticamente; soporta `1024x768` mínimo. |
| Paleta | Idéntica al [console.c](../../archivo/WinX/loader/src/ui/console.c#L120) original: 40 glifos, 3 niveles (WHITE cabeza, LIGHTGREEN cuerpo, GREEN cola). |
| Refresh | 30 fps por defecto, configurable. |
| Banner | "WinX" ASCII centrado + línea de estado en última fila. |
| Control IPC | Socket Unix `/run/winx/splash.sock`. Verbos: `status:<text>`, `progress:<0-100>`, `quit`. |
| Salida limpia | Al recibir `quit` o `SIGTERM`, restaura `/dev/tty1` y libera framebuffer en < 200 ms. |
| Memoria | < 8 MiB RSS. |
| Telemetría | Cero (`ADR-0003`). |

### Multi-arquitectura

Build para `x86_64-winx-linux-gnu` y `aarch64-winx-linux-gnu` desde el día
uno. No usa intrinsics arquitectura-específicos (`__rdtsc` del loader EFI
se sustituye por `getrandom(2)` + `Instant::now()` para sembrar el PRNG).

### Privacidad

- No abre sockets de red.
- No persiste estado.
- No lee `/proc/cpuinfo` ni `/sys/class/dmi/`.
- Auditable estáticamente desde `privacy-audit.yml`.

---

## Alternativas consideradas

### Alternativa A — Tema GRUB estático

- Pros: 30 minutos de trabajo, sin dependencias nuevas.
- Contras: sin animación; sólo identidad cromática.
- Descartada como **única** solución; se conserva como complemento previo.

### Alternativa B — Módulo GRUB `winx_matrix.mod`

- Pros: rain animado ya en pantalla GRUB, identidad fuerte desde primer
  segundo.
- Contras: mantener un módulo en C dentro de `grub-core/` (LGPL, otra deuda
  upstream además de la del kernel), recompilar GRUB con cada cambio de
  paleta, no reutilizable en shutdown/login, framebuffer GRUB es más
  limitado que el de Linux.
- Descartada por coste de mantenimiento alto y baja reutilización. Puede
  reconsiderarse post-v1.0 si el branding GRUB se considera insuficiente.

### Alternativa D — Reusar `winxldr.efi` (chainload desde GRUB)

- Pros: reutiliza código ya probado.
- Contras: el handoff del loader esperaba `ntoskrnl.exe`+`hal.dll`; adaptarlo
  al EFI stub de Linux equivale a reescribir el handoff. Se mantienen dos
  bootloaders (GRUB + winxldr) sin ganancia clara.
- Descartada.

### Alternativa E — Plymouth con tema "matrix" de comunidad

- Pros: integración estándar Linux, ya empaquetado en distros.
- Contras: Plymouth es un componente adicional (~3 MB), aporta una capa
  de scripting genérica que no necesitamos, y los temas comunitarios
  "matrix" no replican la paleta exacta del loader EFI. Acopla a un
  upstream más.
- Descartada en favor de un componente WinX-nativo, minimal y auditable.

---

## Consecuencias

### Positivas

- Identidad visual WinX preservada end-to-end (BIOS/UEFI → GRUB verde →
  splash Matrix → desktop).
- Componente Tier 1 propio, sin dependencias upstream nuevas.
- Reutilizable en shutdown, login locker y eventos de actualización del
  sistema.
- Auditable, multi-arch, alineado con la política de privacidad.

### Negativas / riesgos

- Requiere acceso a `/dev/fb0` (KMS) o `/dev/tty`. En hardware donde el
  framebuffer no esté listo a tiempo se cae al modo texto.
- Necesita coordinarse con `winxos-init` (orden de arranque) y con
  `winx-getty`/login para no chocar con el VT.

### Acciones derivadas

- [ ] Scaffolding `subsystems/winx-splash/` (Cargo.toml + README + stubs).
- [ ] Implementación `fb.rs` (mmap framebuffer + double buffer).
- [ ] Implementación `rain.rs` (puerto fiel de [console.c](../../archivo/WinX/loader/src/ui/console.c)).
- [ ] Implementación `ipc.rs` (socket Unix de control).
- [ ] Integración en `winxos-init` (Fase 5).
- [ ] Tema GRUB mínimo verde (Fase 6) — complemento de la opción A.
- [ ] Test QEMU con `-vga std` que verifica que `winx-splash` arranca y
      pinta al menos 5 frames sin panic (Fase 5).

---

## Verificación

- CI: build `cargo build --target x86_64-unknown-linux-gnu` y `aarch64-unknown-linux-gnu`.
- CI: clippy `--deny warnings`.
- CI: `privacy-audit.yml` confirma cero llamadas de red.
- Acceptance: ISO Fase 6 arranca en QEMU q35 con `-vga std` y el serial log
  registra `winx-splash: framebuffer 1024x768@32 ready` y `winx-splash: 5
  frames painted` antes del prompt de login.

---

## Referencias

- Loader EFI antiguo: [archivo/WinX/loader/src/ui/console.c](../../archivo/WinX/loader/src/ui/console.c)
- ADR-0001 (four-tier separation): [ADR-0001](ADR-0001-four-tier-separation.md)
- ADR-0003 (privacy-by-design): [ADR-0003](ADR-0003-privacy-by-design.md)
- ADR-0004 (license + OSI only): [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md)
- ADR-0011 (filesystem layout): [ADR-0011](ADR-0011-filesystem-virtual-namespace.md)
- 02_Sistema_Base.md: [02_Sistema_Base.md](../02_Sistema_Base.md)

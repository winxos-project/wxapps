# COMPAT-WIN32 — Compatibilidad de aplicaciones Win32 (§9.5, gate v1.0 #3/#12)

> Lista verificada de aplicaciones Win32 sobre WinX (Wine 11 + ntdll WinX).
> Criterio PASS: instala, arranca, operación básica sin crash en 10 min de uso.
> Entorno de referencia: WinX 1.0-rc7+, x86_64, perfil desktop.

## Apps obligatorias gate v1.0 (criterio #3)

| App              | Versión probada | Estado | Fecha | Notas |
| ---------------- | --------------- | ------ | ----- | ----- |
| LibreOffice      | —               | ⬜ pendiente | — | repackaged .wxpkg disponible |
| VSCodium         | —               | ⬜ pendiente | — | .wxpkg firmado en out/addons |
| 7-Zip            | —               | ⬜ pendiente | — | |
| Notepad++        | —               | ⬜ pendiente | — | |
| Firefox ESR      | —               | ⬜ pendiente | — | repackage-firefox.sh listo |
| Thunderbird      | —               | ⬜ pendiente | — | stub addon creado |

## Binarios WinX nativos (PE compilados por el proyecto)

| Binario   | Estado | Notas |
| --------- | ------ | ----- |
| cmd.exe   | 🟡 | PE 445 KB compila y carga; stack overflow bajo wine9 — pendiente re-test con ntdll WinX (B4 pe-build) |

## Verificación masiva WineHQ-DB (criterio #12: > 3000 apps)

Pendiente de automatización: harness `tests/compat/` que ejecute la lista
AppDB rating platinum/gold contra Wine 11 WinX en QEMU y registre resultados
aquí. Estado: ⬜ sin empezar.

## Procedimiento de registro

1. Instalar la app (Store si hay `.wxpkg`; instalador Win32 si no).
2. Smoke 10 min: abrir, crear/abrir documento, guardar, cerrar.
3. Registrar fila con versión + fecha + estado (✅ PASS / ❌ FAIL+issue / 🟡 parcial).
4. FAIL → abrir issue con label `win32-compat` + adjuntar `WINEDEBUG=+seh` log.

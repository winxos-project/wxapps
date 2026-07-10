# WinX — Checklist de tests en hardware real

> Cierre Fase 6 reserva la validación final a un operador humano. Este
> documento describe **qué probar, cómo grabar, qué evidencias capturar**
> y dónde reportar el resultado.

Pre-requisitos en el host humano:

- ISOs descargadas desde `out/` (o desde el mirror oficial cuando exista):
  - `winx-minimal_0.1.0_x86_64.iso` + `.sha256` + `.minisig`
  - `winx-minimal_0.1.0_aarch64.iso` + `.sha256` + `.minisig`
- Llave pública minisign: `toolchain/reproducible-build/release-key.pub`.
- USB ≥ 4 GB (no tarjeta SD para x86_64).
- Acceso UEFI del dispositivo.

---

## 1. Verificación criptográfica

```bash
sha256sum -c winx-minimal_0.1.0_x86_64.iso.sha256
minisign -Vm winx-minimal_0.1.0_x86_64.iso -p release-key.pub
```

Repetir con la ISO aarch64. Si alguna verificación falla **no continuar**:
recoger la ISO desde un mirror distinto y reintentar.

---

## 2. Grabación a USB

### Linux / WSL2

```bash
sudo dd if=winx-minimal_0.1.0_x86_64.iso of=/dev/sdX bs=4M status=progress conv=fsync
sync
```

### Windows 11

Rufus 4.x → seleccionar ISO → modo **DD Image** → escribir.

---

## 3. Matriz de dispositivos objetivo (v1.0)

| ID  | Arquitectura | Modelo recomendado            | Variante crítica         |
| --- | ------------ | ----------------------------- | ------------------------ |
| H1  | x86_64       | Intel NUC 13 / cualquier UEFI | iGPU Intel               |
| H2  | x86_64       | ThinkPad T14 / X1             | NVMe + WiFi + suspend    |
| H3  | aarch64      | Raspberry Pi 5 (8 GB)         | UEFI vía edk2-rpi5       |
| H4  | aarch64      | Lenovo ThinkPad X13s (best-effort) | Snapdragon 8cx Gen 3 |

Cada release pre-RC requiere ✅ en al menos H1+H3. T14/X13s son blockers
solo en Fase 11 (paridad ARM).

---

## 4. Smoke-test en hardware

Por cada dispositivo:

1. **POST + boot**: arrancar desde USB. Anotar tiempo desde POST hasta
   `winx-splash` visible. Objetivo < 15 s.
2. **Cmdline**: una vez en la TTY de emergencia (`Ctrl+Alt+F2`), correr
   `cat /proc/cmdline` y confirmar la presencia de `winx.telemetry=off`.
3. **Red OFF**: confirmar con `ip a` que ninguna interfaz tiene IP
   asignada por defecto (firewall deny-all es la política Tier 0).
4. **Persistencia OFF**: confirmar `mount | grep overlay` ≡ vacío
   (ISO live, no escribe disco).
5. **shutdown limpio**: `winxos-init --shutdown` debe apagar sin kernel
   panic. Anotar tiempo.

Captura para cada dispositivo:

- Foto del POST (UEFI selecciona USB).
- Foto del splash Matrix.
- Foto de la TTY mostrando `/proc/cmdline`.
- Texto del `dmesg | tail -50` (vía `script` si no hay red).

---

## 5. Plantilla de reporte

Crear `tests/hardware-reports/H<N>-<fecha>.md`:

```markdown
# Reporte hardware H<N> — YYYY-MM-DD

- Dispositivo: <modelo>
- Firmware: <versión UEFI>
- ISO: winx-minimal_0.1.0_<arch>.iso (sha256 ...)
- Operador: <nombre>

| Paso              | Resultado | Tiempo | Notas |
| ----------------- | --------- | ------ | ----- |
| POST → splash     | ✅/❌      | XX s   |       |
| cmdline telemetry | ✅/❌      |        |       |
| red OFF           | ✅/❌      |        |       |
| persistencia OFF  | ✅/❌      |        |       |
| shutdown limpio   | ✅/❌      | XX s   |       |

Evidencias: ![](evidencias/H<N>-splash.jpg) ...
```

Subir el reporte por PR contra `main` con label `hardware-report`.

---

## 6. Escalación de fallos

- **Kernel panic / no POST**: abrir issue `hardware-blocker` con foto + ID
  del dispositivo + commit hash de la ISO.
- **Telemetría detectada**: bug **crítico de seguridad** — NO abrir issue
  público, ver [SECURITY.md](../SECURITY.md).
- **Splash no aparece pero TTY sí**: bug `tier1/winx-splash`, prioridad
  alta pero no blocker de Fase 6.

---

**Última actualización**: 21 de mayo de 2026

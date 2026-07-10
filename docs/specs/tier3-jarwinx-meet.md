# Spec — Tier 3: JarWinX Meet (videoconferencia P2P)

> **Estado**: borrador v0.1
> **Tier**: 3
> **Owner**: maintainers JarWinX
> **ADR**: [../decisions/ADR-0034-jarwinx-meet.md](../decisions/ADR-0034-jarwinx-meet.md).

---

## 1. Identidad

- Nombre: `jarwinx-meet` (kebab) · `JarWinX Meet` (UI) · `jarwinx_meet` (código).
- Lenguaje: Rust (daemon `jarwinx-meetd`) + TypeScript (React 18 + MUI v6, strict) sobre `winx-jr` + WebView WPE para la UI. Ver [ADR-0028](../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md).
- Base: propio sobre **GStreamer** + **libdatachannel** (WebRTC).
- Licencia: MIT.
- Posición: daemon Tier 3 + app UI. Opcional.

## 2. Responsabilidades

- Videoconferencia P2P (WebRTC) sin servidor central propio.
- Llamadas 1:1 audio+video; multi-party hasta 6 vía SFU opcional (no obligatorio, autohostable).
- Compartir pantalla (xdg portal).
- Chat texto durante llamada.
- Cifrado E2EE obligatorio (DTLS-SRTP estándar).
- **No**: telefonía PSTN; no integración con cuentas cloud.

## 3. Interfaces

| Interfaz | ABI |
|---|---|
| D-Bus `org.jarwinx.Meet` (start/join/end call) | estable v1 |
| CLI `jarwinx-meet join <room-url>` | estable v1 |
| URL scheme `jarwinx-meet://<room>` | estable v1 |
| Signaling: WebSocket a servidor signaling configurable | estable v1 (protocolo) |

## 4. Dependencias

- Runtime: `winx-jr` + WPE WebKit, GStreamer, libdatachannel, `winxos-compositor`.
- Build: `winx-devkit-userspace` + `bun` (winx-jr) + cargo + cmake.

## 5. Configuración

- `~/.config/jarwinx/meet.toml`: signaling server URL (default: ninguno, usuario debe configurar), cámara/mic defaults.
- Sin servidor por defecto — el usuario elige (autohostado, federación, etc.).

## 6. Privacidad y seguridad

- **E2EE obligatorio** (DTLS-SRTP).
- Sin servidor central propio JarWinX.
- Sin telemetría.
- STUN/TURN configurables por usuario (default ninguno → solo LAN).
- Cámara/mic indicators visibles en `winx-panel` cuando activos.

## 7. Empaquetado

- `.wxpkg`: `jarwinx-meet` (UI) + `jarwinx-meetd` (daemon).
- Multi-arch.
- Reproducible.

## 8. Tests

- Smoke: 1:1 call entre dos QEMU vía red virtual.
- Compartir pantalla funcional.
- Cifrado validado (no audio/video en claro en pcap).

## 9. Métricas

| Métrica | v1.0 |
|---|---|
| Latencia E2E LAN 1080p | <100 ms |
| CPU 1080p 30fps encode | <40% 1 core |
| RAM resident en call | <250 MB |

## 10. Gaps

- LM.1: Implementación SFU autohostada — v1.x.
- LM.2: Cliente Android/iOS — fuera de scope WinX (otro repo).
- LM.3: Backend signaling de referencia documentado — v0.5.

## 11. Referencias

- [../decisions/ADR-0034-jarwinx-meet.md](../decisions/ADR-0034-jarwinx-meet.md).
- [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) §3.

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)

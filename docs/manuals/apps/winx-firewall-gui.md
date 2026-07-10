# winx-firewall-gui — Guía de uso

> **Tier**: 3 (servicio)
> **App**: `winx-firewall-gui` (`.wxapp` React + MUI sobre `winx-jr`; backend nftables vía SDK)
> **Spec**: [tier3-winx-firewall-gui.md](../../specs/tier3-winx-firewall-gui.md) · **ADR**: [ADR-0039](../../decisions/ADR-0039-firewall-gui-react-mui.md)
> **Última actualización**: 2026-06-24 (rc12)

---

## 1. Qué es

La **GUI del firewall** de WinX OS. WinX aplica **deny-all egress** por defecto
([ADR-0003](../../decisions/ADR-0003-privacy-by-design.md)); esta app permite ver y gestionar las
excepciones de forma transparente. Migrada de Qt6 a React/MUI ([ADR-0039](../../decisions/ADR-0039-firewall-gui-react-mui.md)).

## 2. Uso

- **Ver reglas**: tráfico permitido/bloqueado, por app y por destino.
- **Crear excepción**: autoriza explícitamente un destino (p. ej. el servidor IMAP de `winx-mail`).
  Cada excepción queda registrada y es revocable.
- **Perfiles**: doméstico / público / bloqueo total.

## 3. Notas

- El motor es **nftables**; la GUI nunca abre red por su cuenta, solo edita reglas vía el SDK/AKI.
- Coherente con la transparencia de capacidades: lo que una app puede contactar es visible aquí.

## 4. Privacidad

- Sin telemetría. El estado por defecto es **negar todo**; cada apertura es decisión explícita del usuario.

## 5. Referencias
- [tier3-winx-firewall-gui.md](../../specs/tier3-winx-firewall-gui.md) · [ADR-0039](../../decisions/ADR-0039-firewall-gui-react-mui.md) · [15_Cumplimiento_Normativo.md](../../15_Cumplimiento_Normativo.md).

# JarWinX Server — Guía de uso

> **Tier**: 3 (servicio opcional)
> **Daemon**: `jarwinx-serverd` (Rust + Axum)
> **Puerto por defecto**: 8899 (HTTPS)
> **ADR**: [ADR-0037](../../decisions/ADR-0037-jarwinx-server-remote-browser-access.md)

---

## 1. ¿Qué es JarWinX Server?

JarWinX Server permite acceder al escritorio WinX y sus aplicaciones **desde un navegador web**, sin instalar software adicional. Casos de uso:

- Acceso remoto al escritorio desde otro dispositivo de la red.
- Usar aplicaciones WinX desde un tablet o smartphone.
- Administrar un servidor WinX headless.
- Compartir sesión con otro usuario (colaboración).

---

## 2. Activar JarWinX Server

### Desde WinX Settings (recomendado)

1. WinX Settings → Servicios → JarWinX Server.
2. Activar el interruptor **"Habilitar JarWinX Server"**.
3. Configurar autenticación (ver §5).
4. El servicio queda disponible en `https://<IP-local>:8899`.

### Desde la terminal

```bash
# Habilitar e iniciar
svc enable jarwinx-server
svc start jarwinx-server

# Verificar estado
svc status jarwinx-server

# Ver URL de acceso
jarwinx-server url
# → https://192.168.1.42:8899
```

---

## 3. Acceder desde el navegador

1. Abrir cualquier navegador moderno (Firefox, Chrome, Edge, Safari).
2. Navegar a `https://<IP>:8899`.
3. Aceptar el certificado autofirmado (o instalar el cert raíz de WinX en el navegador).
4. Autenticarse con usuario/contraseña del sistema.

El escritorio WinX se renderiza en el navegador con soporte completo de mouse y teclado.

---

## 4. Aplicaciones compatibles en modo web

Las apps `.wxapp` construidas con `--target web` funcionan directamente en el navegador sin modificación:

| App | Modo web | Notas |
| --- | --- | --- |
| JarWinX Shell | ✅ | Totalmente funcional |
| JarWinX Files | ✅ | Sin drag & drop a escritorio local |
| JarWinX Meet | ✅ | WebRTC funciona en navegador |
| WinX Settings | ✅ | Limitado a configuraciones remotas |
| WinX Task Manager | ✅ | Solo lectura en modo remoto básico |
| Apps Win32 nativas | ⚠️ | Via VNC/RDP embebido en JarWinX Server |

---

## 5. Autenticación y seguridad

JarWinX Server usa autenticación **PAM** (Pluggable Authentication Modules) de WinX para verificar credenciales de usuario del sistema.

### Opciones de autenticación

```toml
# /etc/jarwinx-server/config.toml

[auth]
method    = "pam"          # pam | none (solo localhost)
require_2fa = false        # true = requiere segundo factor (TOTP)
session_timeout_min = 30   # Inactividad → cierre de sesión

[tls]
cert = "/etc/jarwinx-server/cert.pem"
key  = "/etc/jarwinx-server/key.pem"
# Si no existen, se generan autofirmados en el primer arranque

[network]
port       = 8899
bind       = "0.0.0.0"   # "127.0.0.1" para solo localhost
max_clients = 5
```

### Generar certificado propio (opcional)

```bash
# Crear CA y certificado para la LAN
jarwinx-server gen-cert --cn "WinX-PC" --san "192.168.1.42,localhost"
# Genera: /etc/jarwinx-server/cert.pem y key.pem

# Exportar CA para instalar en navegadores cliente
jarwinx-server export-ca --output ~/winx-ca.crt
```

### Exposición a Internet

> **Advertencia**: por defecto JarWinX Server solo escucha en la LAN. Para exposición a Internet:
> - Usar un reverse proxy con TLS (nginx, Caddy) delante de JarWinX Server.
> - Habilitar `require_2fa = true`.
> - Considerar restricción por IP (`allowed_ips`).

---

## 6. Límites y consideraciones

| Aspecto | Valor v1.0 |
| --- | --- |
| Sesiones simultáneas | Máximo 5 |
| Protocolo streaming | WebSockets + AV1/H.264 |
| Latencia LAN típica | <20 ms |
| Latencia WAN (100Mbps) | ~50–150 ms |
| Resolución máxima | 1920×1080 (configurable) |

---

## 7. Comandos de gestión

```bash
jarwinx-server status        # Estado del servicio
jarwinx-server url           # Mostrar URL de acceso
jarwinx-server sessions      # Listar sesiones activas
jarwinx-server kick USER     # Terminar sesión de un usuario
jarwinx-server restart       # Reiniciar el servidor
jarwinx-server gen-cert ...  # Generar certificado TLS
```

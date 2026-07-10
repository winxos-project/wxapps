# 06 — Entitlements: permisos MCP y firewall

> Modelo de **mínimo privilegio** de WinX. Tu app declara explícitamente qué tools MCP y qué recursos necesita; el usuario los ve al instalar y el sistema los aplica en runtime.

---

## Por qué importan

A diferencia de apps Win32 clásicas (que tienen acceso total al sistema con el SID del usuario), las `.wxapp` corren en un sandbox con:

- **Whitelist MCP**: solo las tools declaradas en `[entitlements].mcp_tools` son aceptadas por el AKI broker.
- **Whitelist FS**: solo paths declarados en `[entitlements.fs]` son accesibles.
- **Whitelist red**: solo URLs declaradas en `[entitlements.net]` pasan el firewall WinX.
- **Cgroup Linux**: límites de CPU/RAM configurables.

Esto significa que aunque tu app sea vulnerada, **el daño está acotado a sus entitlements**.

---

## Pantalla de instalación

Cuando un usuario instala tu `.wxapp` desde el Store, ve:

```
┌────────────────────────────────────────────────┐
│  Instalar Mi App 1.0.0                         │
├────────────────────────────────────────────────┤
│  Esta aplicación pide los siguientes permisos: │
│                                                │
│  📂 Leer archivos en:                          │
│      ~/Documents, ~/Desktop                    │
│  ✏️ Escribir archivos en:                       │
│      ~/.config/mi-app, ~/Documents/mi-app      │
│  🔔 Enviar notificaciones                       │
│  🌐 Acceder a internet:                         │
│      api.mi-servicio.com                       │
│                                                │
│   [Cancelar]              [Instalar]           │
└────────────────────────────────────────────────┘
```

Cuanta más permisión pidas → más fricción para el usuario. Pide solo lo que necesites.

---

## Cómo declarar permisos

### Permiso para una tool MCP

```toml
[entitlements]
mcp_tools = [
  "fs.read_file",         # leer archivos
  "fs.write_file",        # escribir archivos
  "notifications.send",   # mostrar notificaciones
  "ai.chat",              # llamar IA local (sube tier_required a 3)
]
```

### Permiso de filesystem

```toml
[entitlements.fs]
read_paths  = ["~/Documents", "~/Desktop"]
write_paths = ["~/.config/mi-app"]
# Variables soportadas: ~ (home), $WINX_APPDATA, $WINX_TEMP
# Wildcards: "~/Documents/**" (recursivo)
```

### Permiso de red

```toml
[entitlements.net]
egress_urls = [
  "https://api.mi-servicio.com/*",
  "https://updates.mi-app.com/manifest.json",
]
# Sin este bloque → sin acceso a internet.
# El firewall WinX bloquea TODO lo no whitelisted (deny-all default).
```

### Permiso de hardware

```toml
[entitlements.hardware]
camera     = false   # default false
microphone = true    # apps de voz lo necesitan
location   = false   # WinX no expone geolocalización en v1.0
```

---

## Verificación en runtime

Tu app puede comprobar si tiene un permiso antes de invocar:

```ts
import { useAKI } from "@winx/aki";

const aki = useAKI();

if (await aki.isToolAvailable("ai.chat")) {
  // El sistema lo tiene Y tu manifest lo declara
  const r = await aki.call("ai.chat", { ... });
} else {
  // Fallback: el equipo no tiene JarWinX Shell o no declaraste el permiso
  showMessage("La IA local no está disponible en este equipo");
}
```

---

## Errores típicos en runtime

| Error | Causa | Solución |
| --- | --- | --- |
| `AKIError("PERMISSION_DENIED")` | la tool no está en `mcp_tools` | añadir al manifest |
| `AKIError("PATH_NOT_ALLOWED")` | path fuera de `[entitlements.fs]` | añadir el path o usar uno permitido |
| `AKIError("NET_BLOCKED")` | URL no en `[entitlements.net]` | añadir al manifest |
| `AKIError("TIER_REQUIRED")` | la tool requiere tier > el declarado | subir `tier_required` o comprobar disponibilidad |
| `AKIError("TOOL_UNAVAILABLE")` | servicio Tier 3 no instalado en el equipo | implementar fallback en la app |

---

## Pedir permisos extra en runtime (raro)

WinX permite escalar privilegios on-demand para tools sensibles (p. ej., `process.kill` contra otro proceso). Esto requiere consentimiento del usuario en una notificación:

```ts
const granted = await aki.requestPermission("process.kill", {
  reason: "Cerrar el navegador colgado",
});
if (granted) {
  await aki.call("process.kill", { pid: 1234 });
}
```

Usar con moderación: el usuario verá un prompt nativo del sistema.

---

## Más

- Modelo de seguridad completo → [docs/08_InterWinX_com.md §6](../../docs/08_InterWinX_com.md)
- Firewall WinX → [docs/03_Desktop_y_Servicios.md §12](../../docs/03_Desktop_y_Servicios.md)
- Auditoría de privacidad → [.github/PROJECT-GUIDELINES.md §5](../../.github/PROJECT-GUIDELINES.md)

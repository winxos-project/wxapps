# 01 — Arquitectura: dónde encaja tu `.wxapp` en WinX

> Resumen de 1 página. Para la arquitectura completa de WinX ver [docs/01_Arquitectura_Kernel.md](../../docs/01_Arquitectura_Kernel.md) y para el runtime [docs/03_Desktop_y_Servicios.md §11](../../docs/03_Desktop_y_Servicios.md).

---

## Visión de capas

```
┌──────────────────────────────────────────────────────────────┐
│  Tu app .wxapp (TypeScript + React 18 + MUI v6)              │  ← lo que tú escribes
│  ┌────────────────────────────────────────────────────────┐  │
│  │  @winx/desktop  @winx/aki  @winx/ui  @winx/icons       │  │  ← SDK (esta carpeta)
│  │  @winx/registry @winx/speech @winx/web-bridge          │  │
│  └────────────────────────────────────────────────────────┘  │
└───────────────────────────────┬──────────────────────────────┘
                                │  IPC (UNIX socket) + FFI
                                ▼
┌──────────────────────────────────────────────────────────────┐
│  winx-jr (fork Bun) — runtime nativo TS/JS                   │  Tier 3
│  JavaScriptCore (LGPL 2.1, dyn-link)                         │
└───────────────────────────────┬──────────────────────────────┘
                                │  syscalls NT + MCP via AKI
                                ▼
┌──────────────────────────────────────────────────────────────┐
│  WinX-NT subsystem (PM/MM/IO/OB/RM/SRM) + AKI broker (MCP)   │  Tier 0
│  Linux 6.12 LTS (drivers, scheduler, networking)             │
└──────────────────────────────────────────────────────────────┘
```

---

## Dos modos de ejecución

| Modo | Build | Distribución | Caso de uso |
| --- | --- | --- | --- |
| **Nativo** | `bun build --compile --target=winx-{x86_64,aarch64}` | binario `.wxapp` auto-contenido | escritorio local |
| **Web (JarWinX Server)** | `bun build --target browser --outdir dist/web/` | bundle estático servido por `jarwinx-serverd` | acceso remoto desde navegador |

Una misma app soporta **ambos modos** si importa `@winx/web-bridge` y usa `@winx/aki` (que detecta el entorno automáticamente).

Ver: [docs/09_JarWinX_Server.md](../../docs/09_JarWinX_Server.md).

---

## Sandbox y permisos

Cada `.wxapp` corre en su **propio proceso NT** con:

- **Token NT** con SID del usuario que lanzó la app.
- **Cgroup Linux** que limita CPU/RAM/IO.
- **Whitelist nftables** según `[entitlements].net` del manifest.
- **Filtro MCP** en el AKI broker: solo las tools declaradas en `mcp_tools` son aceptadas.

Si tu app intenta `aki.call("X.Y", ...)` sin declarar `"X.Y"` en el manifest → `AKIError("PERMISSION_DENIED")` en runtime.

Ver: [docs/08_InterWinX_com.md](../../docs/08_InterWinX_com.md) §6 (modelo de permisos).

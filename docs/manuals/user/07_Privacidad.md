# Privacidad en WinX

> WinX se diseñó desde cero con la privacidad como principio no negociable. Esta página explica cómo funciona y qué controles tienes disponibles.

---

## 1. Lo que WinX **nunca** hace

| Lo que WinX NUNCA hace | Detalle |
| --- | --- |
| ❌ Enviar telemetría | No hay contador de usuarios, ni métricas de uso |
| ❌ Recopilar datos de hardware | No se transmite HWID, número de serie, MAC, IMEI |
| ❌ Enviar errores a un servidor | No hay crash reporting remoto |
| ❌ IA en la nube | Toda inferencia IA es 100% local (winx-models —runtime llama.cpp con API compatible Ollama en :11434—, whisper.cpp, espeak-ng/Piper) |
| ❌ Cuentas obligatorias | No se necesita cuenta para usar WinX |
| ❌ Activar telemetría en el futuro | La opción no existe — está eliminada del código, no solo desactivada |

---

## 2. Firewall: deny-all por defecto

WinX incluye un firewall configurado en **"denegar todo"** por defecto.

Solo se permiten conexiones de red que tú inicias explícitamente:

| Tipo de conexión | Estado por defecto |
| --- | --- |
| Todo el tráfico saliente | ❌ Bloqueado |
| DNS (resolución de nombres) | ✅ Solo via Unbound local (en el propio equipo) |
| Actualizaciones de WinX | ✅ Solo cuando tú las pides (`winxos-update install`) |
| WinX Store | ✅ Solo cuando abres el Store |
| Tus aplicaciones | Configurado por ti (ver §3) |
| JarWinX IA | ❌ 100% local, sin conexión a Internet |

### Ver y gestionar las reglas del firewall

```bash
# Ver reglas activas
winx-firewall list

# Permitir una app
winx-firewall allow firefox

# Bloquear una app
winx-firewall deny nombre-app

# Abrir interfaz gráfica del firewall
winx-firewall gui
```

---

## 3. Permisos de aplicaciones

Controla qué puede hacer cada app en WinX Settings → Privacidad:

### Micrófono y cámara

Solo las apps a las que hayas dado permiso explícitamente pueden usar el micrófono o la cámara.

- WinX Settings → Privacidad → Micrófono → activa/desactiva por app.
- Cuando una app accede al micrófono, aparece un indicador en la barra de tareas (🎙️).

### Archivos

Las apps `.wxapp` tienen acceso limitado al sistema de archivos por defecto:

| Acceso | Por defecto |
| --- | --- |
| Carpeta de la app | ✅ Siempre |
| Carpetas del usuario (Documentos, Imágenes...) | 🔔 Pregunta la primera vez |
| Archivos del sistema | ❌ Bloqueado |

---

## 4. IA y privacidad: AKI

El AKI (AI Kernel Interface) es el puente entre el asistente JarWinX y el sistema. Cada acción que realiza JarWinX queda registrada en el **registro de auditoría**.

### Ver el registro de auditoría

WinX Settings → IA y MCP → Registro de auditoría:

```
[2025-08-15 10:32:14] jarwinx-shell  fs.list      ~/Documents/*.pdf
[2025-08-15 10:32:15] jarwinx-shell  fs.read      ~/Documents/informe.pdf
[2025-08-15 10:33:01] jarwinx-shell  process.list (todos los procesos)
```

El registro es de solo lectura (no se puede borrar) para garantizar trazabilidad.

### Restringir permisos de JarWinX

WinX Settings → IA y MCP → AKI Permisos por agente:

Puedes cambiar cualquier permiso de JarWinX a:
- **Permitir** — ejecuta sin preguntar.
- **Preguntar** — te pide confirmación cada vez.
- **Denegar** — JarWinX no puede hacer esa acción.

### Autoaprendizaje 100% local

Si activas el autoaprendizaje de JarWinX (opt-in, desactivado por defecto), los borradores de nuevo conocimiento se generan **enteramente en tu equipo** con el LLM local (winx-models) — ningún dato sale a Internet, y nada se aplica sin tu aprobación explícita.

---

## 5. Historial local

WinX guarda historial de actividad **solo en tu equipo** para mejorar tu experiencia:

| Historial | Dónde se guarda | Cómo borrarlo |
| --- | --- | --- |
| Archivos recientes | `~/.local/share/winx/recent` | Settings → Privacidad → Borrar historial |
| Búsquedas | `~/.local/share/winx/search-history` | Settings → Privacidad → Borrar historial |
| Conversaciones JarWinX | `~/.local/share/jarwinx-shell/history.db` | `jarwinx-shell history clear` |

---

## 6. DNS privado

Por defecto, WinX resuelve los nombres de dominio via **Unbound** local (puerto 853, DNS-over-HTTPS). Esto evita que tu proveedor de Internet vea a qué webs te conectas.

Para cambiar el servidor DNS upstream (el que consulta Unbound):

WinX Settings → Red → DNS:
- **Automático (predeterminado)**: usa el DNS de tu router (DHCP).
- **Cloudflare**: `1.1.1.1` (DoH).
- **Quad9**: `9.9.9.9` (DoH, con filtro de malware).
- **Personalizado**: introduce la IP de tu elección.

---

## 7. Actualizaciones verificadas

Todas las actualizaciones y paquetes `.wxpkg` están firmados con **minisign** (Ed25519). WinX verifica la firma antes de instalar cualquier cosa. Si la firma no es válida, la instalación se cancela automáticamente.

No es posible instalar software sin firma desde el Store. Sí es posible instalar paquetes locales sin firma, pero WinX muestra una advertencia clara.

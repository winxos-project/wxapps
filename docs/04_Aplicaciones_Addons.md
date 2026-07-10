# 04 — Tier 4: Aplicaciones Addons

> **Tier 4** son aplicaciones opcionales distribuidas vía WinX Store (`.wxpkg`). **No** forman parte de la ISO base. El usuario las instala según necesidad. Cada addon declara su arquitectura, integración MCP y tier mínimo requerido.

---

## 1. Catálogo oficial v1.0

| App                   | Categoría      | Licencia       | x86-64 | aarch64 | Tier requerido |
| --------------------- | -------------- | -------------- | ------ | ------- | -------------- |
| **VSCodium**          | Desarrollo     | MIT            | ✅      | ✅       | 2              |
| **LibreOffice**       | Productividad  | MPL 2.0 / LGPL | ✅      | ✅       | 2              |
| **MarkText**          | Productividad  | MIT            | ✅      | ✅       | 2              |
| **JarWinX Tweaks**    | Utilidades     | MIT            | ✅      | ⚠️ FEX  | 2              |
| **OpenCode Agents**   | IA             | MIT            | ✅      | ✅       | 3              |
| **Wireshark**         | Red            | GPL 2.0        | ✅      | ✅       | 2              |
| **Zabbix Agent**      | Monitorización | GPL 2.0        | ✅      | ✅       | 1              |
| **Firefox ESR**       | Navegador      | MPL 2.0        | ✅      | ✅       | 2              |
| **GIMP**              | Gráficos       | GPL 3.0        | ✅      | ✅       | 2              |
| **Inkscape**          | Gráficos       | GPL 3.0        | ✅      | ✅       | 2              |
| **Krita**             | Gráficos       | GPL 3.0        | ✅      | ✅       | 2              |
| **OBS Studio**        | Multimedia     | GPL 2.0        | ✅      | ✅       | 2              |
| **VLC**               | Multimedia     | GPL 2.0 / LGPL | ✅      | ✅       | 2              |
| **Thunderbird**       | Productividad  | MPL 2.0        | ✅      | ✅       | 2              |
| **KeePassXC**         | Seguridad      | GPL 2.0+       | ✅      | ✅       | 2              |
| **Syncthing**         | Red            | MPL 2.0        | ✅      | ✅       | 1              |
| **PowerShell Core 7** | Desarrollo     | MIT            | ✅      | ✅       | 1              |
| **Git**               | Desarrollo     | GPL 2.0        | ✅      | ✅       | 1              |
| **OpenSSH**           | Red            | BSD            | ✅      | ✅       | 1              |
| ~~**n8n**~~           | Automatización | ⚠️ fair-code   | —      | —       | —              |

Leyenda: ✅ nativo · ⚠️ FEX emulación x86-64 sobre ARM64 · 🔲 no soportado · ~~tachado~~ evaluado/rechazado para Store oficial (ver §2.7)

---

## 2. Detalle por addon clave

### 2.1 VSCodium

Editor Electron sin telemetría Microsoft. Extensión oficial `winx-mcp` para invocar tools AKI desde el editor. Compilación nativa Wayland.

### 2.2 LibreOffice

Suite ofimática completa. Empaquetado desde `git-bundles.libreoffice.org`. Compilado contra `winx-libc` (glibc). Integra tool MCP `docs.write_document` para que JarWinX Shell genere documentos.

### 2.3 JarWinX Tweaks

Fork de Microsoft PowerToys (MIT), redistribuido bajo la marca **JarWinX Tweaks** (sin uso de marcas registradas de terceros en el branding propio). Módulos verificados:

- FancyZones (window snapping avanzado).
- PowerRename.
- Launcher ("Run").
- Image Resizer.
- KeyBoard Manager.
- Color Picker.

En ARM64 se ejecuta vía FEX-Emu hasta port nativo (post-v1.0).

### 2.4 OpenCode Agents

Agentes autónomos multi-step que orquestan tools MCP. Requiere JarWinX Shell (Tier 3).

### 2.5 Firefox ESR

Navegador del usuario (el SO base **no** trae navegador). Firefox ESR ofrece estabilidad y soporte multi-arquitectura completo. Compilado sin DRM Widevine por defecto (opt-in).

> **Nota**: Ladybird Browser estaba previsto como navegador del Sistema en versiones tempranas del diseño. Movido a Tier 4 + diferido a v1.x+ por inmadurez actual del proyecto (pre-alpha, sin HTML5 completo).

### 2.6 Herramientas de red

Wireshark y Zabbix Agent disponibles para administradores. Zabbix corre en Tier 1 (CLI/daemon); Wireshark requiere Tier 2 (GUI GTK).

> **Nmap** queda **excluido** del catálogo oficial WinX Store: su licencia NPSL **no es OSI-approved** y viola la política de dependencias del proyecto (ADR-0008, `.github/PROJECT-GUIDELINES.md §6.3`). Los administradores que lo necesiten pueden instalarlo manualmente desde upstream, fuera del Store.

---

### 2.7 n8n — Evaluación y propuesta JarWinX Flow

#### 2.7.1 Análisis de n8n

[n8n](https://github.com/n8n-io/n8n) es una plataforma de automatización de flujos de trabajo que combina editor visual no-code con capacidad de código JavaScript/Python. 189k estrellas en GitHub, más de 631 releases.

| Aspecto       | Valor                                         |
| ------------- | --------------------------------------------- |
| Licencia      | **Sustainable Use License** (fair-code)       |
| Tech stack    | TypeScript 91% + Vue 7% — backend Node.js     |
| Deployment    | Self-hosted (`npx n8n` / Docker), puerto 5678 |
| UI            | Web app accesible desde navegador             |
| AI            | LangChain nativo, workflows de agentes IA     |
| MCP           | ✅ soporte nativo (topic oficial en GitHub)    |
| Integraciones | 400+ conectores                               |
| Arquitectura  | x86-64 + aarch64 (imagen Docker oficial)      |

#### 2.7.2 Decisión de licencia — NO admitido en Store oficial

> **n8n NO puede entrar en el catálogo oficial WinX Store.**
> 
> La Sustainable Use License es una licencia «fair-code» **no aprobada por OSI** que incluye restricciones de uso comercial. Viola la política §3.1.1 de este documento y `PROJECT-GUIDELINES.md §6.3`.

n8n puede distribuirse mediante **repos de terceros no oficiales** (`winxos-pkg repo add <url> <key>`) bajo responsabilidad exclusiva del usuario. WinX no lo audita ni lo respalda.

**Modo de uso no oficial (referencia):**

```bash
# Instalar n8n via WinX-JR (Node.js runtime)
npx n8n
# Acceder desde Firefox ESR en http://localhost:5678
```

#### 2.7.3 Propuesta: JarWinX Flow — automatización No-Code nativa WinX

En lugar de empaquetar n8n, WinX desarrolla **JarWinX Flow**: motor de automatización visual No-Code con integración nativa MCP/AKI y licencia MIT. Inspirado conceptualmente en n8n, **no es un fork**.

| Aspecto               | Valor                                       |
| --------------------- | ------------------------------------------- |
| Nombre de componente  | `jarwinx-flow`                              |
| Tier                  | **3** — servicio opcional, no bloquea boot  |
| Licencia              | MIT (código WinX original)                  |
| Backend daemon        | `jarwinx-flowd` — Rust, edition 2021        |
| Frontend              | `.wxapp` TypeScript + React + MUI (WinX-JR) |
| Persistencia          | SQLite local (sin nube, sin telemetría)     |
| Formato de flujo      | `.lflow` (JSON firmado con minisign)        |
| Tier mínimo requerido | 3 (requiere WinX-JR y JarWinX Shell)        |

**Arquitectura:**

```
┌─────────────────────────────────┐
│   JarWinX Flow UI  (.wxapp)       │  TypeScript + React + MUI
│   Editor visual de flujos       │  ejecutado en WinX-JR
└──────────────┬──────────────────┘
               │ WebSocket / REST (localhost)
┌──────────────▼──────────────────┐
│   jarwinx-flowd  (Rust daemon)    │  Tier 3
│   Motor de ejecución de flujos  │
└──────────────┬──────────────────┘
               │ UNIX socket /run/winx/aki.sock
┌──────────────▼──────────────────┐
│   AKI / MCP Broker  (Tier 0)    │  Ring 0 → Userspace
└─────────────────────────────────┘
         │          │         │
   winx-models  winx-speech  JarWinX Files  …
```

**Nodos propuestos v1.0:**

| Nodo           | Tipo    | Función                                                 |
| -------------- | ------- | ------------------------------------------------------- |
| `JarWinX AI`   | Acción  | Inferencia texto/código vía winx-models                 |
| `MCP Tool`     | Acción  | Invocar cualquier tool AKI registrada                   |
| `FileSystem`   | Acción  | Leer/escribir ficheros locales                          |
| `HTTP Request` | Acción  | Llamadas HTTP (whitelisted por Privacy Firewall)        |
| `Schedule`     | Trigger | Activar flujo por cron expression                       |
| `Manual`       | Trigger | Activar flujo manualmente                               |
| `If / Switch`  | Lógica  | Condicionales y ramificación                            |
| `Code (JS)`    | Acción  | Código JavaScript en sandbox WinX-JR                    |
| `Speech Input` | Trigger | Activar flujo por comando de voz (requiere winx-speech) |
| `Notification` | Acción  | Mostrar notificación de escritorio NT                   |

**Ventajas frente a n8n en el contexto WinX:**

- Sin dependencia de Node.js en el host (runtime es WinX-JR, ya incluido en Tier 3).
- Integración directa con MCP tools del AKI sin plugins externos.
- 100% offline — cero llamadas de red salientes por defecto.
- Workflows firmados (`.lflow`) verificables y reproducibles.
- Privacidad total: todos los datos permanecen en el dispositivo.
- Importación de workflows n8n (formato JSON) planificada para v1.x.

**Restricciones de diseño (reglas de tier):**

- `jarwinx-flowd` NO bloquea el arranque del sistema (Tier 3).
- Los nodos `HTTP Request` respetan la whitelist del Privacy Firewall.
- Nodos que accedan a hardware (mic, cámara) requieren permiso explícito en `WinX Settings → IA / MCP`.
- El sandbox de nodo `Code (JS)` usa la API de aislamiento de WinX-JR, sin acceso directo al sistema.

**Estado:** propuesta — pendiente de ADR. Asignar issue con label `tier3/jarwinx-flow` + `design-discussion`.

---

## 3. Política del Store

### 3.1 Inclusión

Para entrar en el repositorio oficial WinX Store, un addon debe cumplir:

1. Licencia **OSI-approved**.
2. Compilable reproducible desde fuentes públicas.
3. Sin telemetría (o telemetría deshabilitable y deshabilitada por defecto).
4. Mantenido activamente (al menos un release en los últimos 12 meses).
5. Soporte de **al menos** x86-64. ARM64 fuertemente recomendado.

### 3.2 Repositorios terceros

Los usuarios pueden añadir repos no oficiales:

```
winxos-pkg repo add <url> <signing-key.pub>
```

WinX no audita ni respalda paquetes de repos terceros. El firewall WinX Privacy Firewall puede bloquear repos por dominio.

### 3.3 Apps Win32 vía Wine

Apps Windows nativas se distribuyen como `.wxpkg` que envuelven el instalador Win32 + script de configuración Wine. Categorías:

| App Win32              | Estado v1.0  | Notas                          |
| ---------------------- | ------------ | ------------------------------ |
| Notepad++              | ✅ funcional  | Wine maduro                    |
| 7-Zip                  | ✅ funcional  | Wine maduro                    |
| Firefox Windows        | ✅ funcional  | (preferir Firefox ESR nativo)  |
| Steam                  | ⚠️ parcial   | DXVK requerido                 |
| Discord                | ⚠️ parcial   | sin captura voz Win32          |
| **MS Office 2019**     | 🔲 post-v1.0 | requiere COM/DCOM completo     |
| **Visual Studio 2022** | 🔲 post-v1.0 | requiere .NET 8 + MSVC runtime |
| **Adobe Photoshop**    | 🔲 post-v1.0 | requiere DX12 + COM avanzado   |
| **AutoCAD**            | 🔲 post-v2.0 | requiere DX12 + drivers HASP   |

---

## 4. Apps `.wxapp` (WinX-JR)

Apps escritas en JavaScript/TypeScript ejecutadas por WinX JS Runtime (Tier 3).

| App `.wxapp` ejemplo v1.0  | Función                                     |
| -------------------------- | ------------------------------------------- |
| `winx-settings-extensions` | Plugins comunitarios para WinX Settings     |
| `winx-notes`               | Notas markdown sincronizables vía Syncthing |
| `winx-clipboard-manager`   | Historial de portapapeles                   |
| `winx-quick-launcher`      | Launcher tipo Spotlight (Win+Space)         |

El SDK `winx-app-framework` está documentado en [03_Desktop_y_Servicios.md §11.2](03_Desktop_y_Servicios.md).

---

## 5. Roadmap addons

| Versión | Hito addons                                                                                                                                                                        |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| v1.0    | 20 addons del catálogo oficial estables en x86-64 + aarch64; backend Store Server operativo (ver [07_WinX_StoreAndUpdate.md](07_WinX_StoreAndUpdate.md)); cliente CLI `winxos-pkg` |
| v1.1    | +20 addons (productividad + creatividad); **JarWinX Flow v0.1** (Tier 3 daemon + editor .wxapp básico: triggers Manual/Schedule + nodos AI/MCP/FileSystem)                         |
| v1.2    | WinX Store GUI React+MUI sobre winx-jr completa + ratings + reviews + screenshots; JarWinX Flow v0.5: nodos HTTP + Code(JS) + Speech Input; importación básica de workflows n8n    |
| v1.5    | Soporte addons Win32 complejos (Office, VS Code Win32, Photoshop); JarWinX Flow v1.0 estable: nodos completos, `.lflow` firmados, marketplace de flujos en WinX Store              |
| v2.0    | Marketplace de apps `.wxapp` comerciales con licencias                                                                                                                             |

---

**Anterior**: [03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md) · **Siguiente**: [05_ISO_v1_MVP.md](05_ISO_v1_MVP.md)

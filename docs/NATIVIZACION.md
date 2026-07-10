# NATIVIZACION.md — Plan de nativización del catálogo (apps propias sobre winx-jr / Rust)

> **Propósito**: analizar qué aplicaciones del catálogo (hoy propuestas como
> empaquetado `.wxpkg` de upstream) conviene **recrear o convertir** a la pila
> nativa WinXOS — `.wxapp` (React 18 + MUI v6 + TS sobre `winx-jr`, ADR-0035/0028)
> y/o núcleo en **Rust** — para integrarse mejor con AKI, Glass Design System
> (ADR-0033) y la política de privacidad/licencias (ADR-0003/0004).
> 
> **Fuentes**: `apps/WinXOS - Catálogo Apps.md` · `docs/04_Aplicaciones_Addons.md` ·
> `docs/INNOVATIONS.md` · `docs/MEJORAS.md` (Apéndice de-fork) · `docs/decisions/`.
> 
> **Patrón de referencia ya probado**: `winx-firewall-gui` = `.wxapp` React+MUI
> sobre un sidecar que habla con nftables (ADR-0039). Toda app "GUI sobre CLI/lib"
> sigue este molde.
> 
> **Estado**: propuesta viva. **Fecha**: 18 de junio de 2026.

---

## 1. Principio rector y criterio de decisión

**Construir propio mientras sea viable.** La frontera de viabilidad no es la app,
es el **componente**:

- ✅ **Reescribir SIEMPRE que sea razonable**: la GUI, la orquestación, la lógica
  de presentación, la configuración, la integración con el sistema. Aquí ganamos
  Glass DS, AKI/MCP, privacidad y eliminación de copyleft.
- ⛔ **NUNCA reescribir el motor**: motores de navegador, render ofimático,
  motores creativos raster/vector/3D, códecs multimedia, primitivas
  criptográficas y protocolos de sincronización/VPN. Reimplementarlos es inviable
  y/o un riesgo de seguridad. Se **envuelven**, no se reescriben (ver §6).

### Cuatro veredictos

| Veredicto                     | Significado                                                        | Patrón técnico                                                  |
| ----------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------- |
| 🟢 **Nativo `.wxapp`**        | UI-céntrica o lógica web-friendly                                  | React+MUI+Glass sobre winx-jr                                   |
| 🦀 **Nativo Rust + `.wxapp`** | Sistema/seguridad/rendimiento                                      | Daemon/lib Rust + UI `.wxapp` (patrón firewall-gui)             |
| 🔵 **Híbrido / integrar**     | Motor inviable de reescribir, pero el valor está en la integración | Mantener upstream + tools MCP + tema + panel companion `.wxapp` |
| ⚪ **Mantener upstream**       | Reescritura inviable y bajo valor de integración                   | Empaquetar `.wxpkg` limpio                                      |

### Tres palancas que justifican nativizar

1. **Integración AKI/MCP**: una app nativa expone sus capacidades como tools
   (`vault.get`, `vpn.up`, `sync.status`), de modo que JarWinX Shell pueda
   conducirla. Esto es imposible con el binario upstream → diferenciador real.
2. **Eliminación de copyleft del Store oficial**: reescribir como MIT-nativo las
   apps GPL/AGPL reduce la superficie copyleft (KeePassXC, WireGuard GUI, agente
   Zabbix, GParted, Wireshark-lite). Alineado con ADR-0004.
3. **Eliminar Electron**: muchas "apps de escritorio" ya son web (Electron).
   Portarlas a `winx-jr` + WebView (`wry`, ADR-0052) elimina ~150 MB de runtime
   duplicado por app y reutiliza un runtime compartido.

---

## 2. Patrones técnicos habilitadores (solución transversal)

Antes que apps sueltas, proponemos **4 piezas reutilizables** que abaratan toda
nativización posterior:

### P1 — Plantilla "GUI nativa + sidecar"

Formalizar el molde `winx-firewall-gui` como scaffold del SDK: `.wxapp`
(React+MUI+Glass) + **sidecar Rust** que envuelve un CLI/lib del sistema y se
expone vía socket local o como **tool MCP del AKI**. Cubre el 70 % de los
candidatos (VPN, sync, git, contenedores, discos, shares…).

### P2 — Patrón "embeber motor web"

Para apps Electron, reutilizar sus componentes web maduros dentro de winx-jr:
**Monaco** (editor de código), **CodeMirror**, **xterm.js** (terminal), **pdf.js**
(visor PDF), **Web Audio**. Se descarta Electron; se conserva el componente.

### P3 — Biblioteca `@winxos/ui` (Glass components)

Set compartido de componentes MUI tematizados con Glass DS (ADR-0033) + hooks de
AKI (`useAkiTool`, `usePermission`). Cada app nueva parte del 60 % hecho.

### P4 — "MCP-first" como requisito de diseño

Toda app nativa **debe** publicar sus acciones como tools AKI declaradas en el
manifest `.wxapp`. Es el contrato que convierte el catálogo en un sistema
operado por IA, no en una colección de binarios.

---

## 3. Análisis app por app

Leyenda esfuerzo: XS/S/M/L/XL · valor: ★–★★★.

### 3.1 Productividad y ofimática

| App upstream   | Lic.        | Veredicto          | Propuesta nativa                                                                                                                | Motor que se conserva   | Esf. | Valor |
| -------------- | ----------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ---- | ----- |
| LibreOffice    | MPL/LGPL    | 🔵 Híbrido         | Mantener + tool MCP `docs.write_document`; visor ligero nativo `winx-docview` (md/txt/csv/pdf vía pdf.js)                       | render ODF/OOXML de LO  | M    | ★★    |
| Thunderbird    | MPL         | ⚪→🟢 (largo plazo) | `winx-mail` (IMAP/SMTP en Rust + UI `.wxapp`; resumen IA opcional)                                                              | — (protocolos estándar) | XL   | ★★    |
| MarkText       | MIT         | 🟢 **Ya cubierto** | **`winx-notes`** ya da Markdown + pestañas + full-text. Retirar MarkText del catálogo o dejar como alt.                         | —                       | —    | ★★    |
| Obsidian       | propietario | 🟢 Nativo          | Modo "base de conocimiento" en `winx-notes` (grafo + backlinks)                                                                 | —                       | M    | ★★    |
| JarWinX Tweaks | MIT (fork)  | 🟢 Port nativo     | Portar módulos a `.wxapp`: Color Picker / Image Resizer / PowerRename = React triviales; **FancyZones = sidecar al compositor** | —                       | M    | ★★    |
| Firefox ESR    | MPL         | ⚪ Mantener         | **No** reescribir navegador (Ladybird diferido). Empaquetar + tema.                                                             | motor Gecko             | —    | ★★★   |

### 3.2 Desarrollo

| App upstream    | Lic.              | Veredicto         | Propuesta nativa                                                                                                                                                                                  | Motor que se conserva | Esf. | Valor |
| --------------- | ----------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ---- | ----- |
| VSCodium        | MIT (Electron)    | 🟢 Nativo (P2)    | **`winx-code`**: editor `.wxapp` embebiendo **Monaco**, sin Electron, integrado con JarWinX Shell (Coder/Debugger) y AKI = la idea "WinX AI Dev". Mantener VSCodium para usuarios de extensiones. | Monaco                | L    | ★★★   |
| Postman         | propietario       | 🟢 Nativo         | **`winx-api`**: cliente HTTP/REST `.wxapp` (reemplaza propietario por OSI). Sinergia con nodo HTTP de JarWinX Flow.                                                                               | —                     | M    | ★★★   |
| Podman Desktop  | Apache (Electron) | 🟢 Nativo (P1/P2) | **`winx-containers`**: UI `.wxapp` sobre la API/CLI de podman (sidecar Rust).                                                                                                                     | runtime podman        | M    | ★★    |
| Git             | GPL               | 🦀 Nativo + CLI   | **`winx-git`**: GUI `.wxapp` sobre `git2-rs` (libgit2); CLI git se mantiene.                                                                                                                      | libgit2               | M    | ★★    |
| OpenCode Agents | MIT               | 🟢 **Ya en plan** | Converger con `jarwinx-shell` + `intelligence` (MEJORAS §C).                                                                                                                                      | —                     | —    | ★★★   |
| PowerShell 7    | MIT               | ⚪ Mantener        | Es un runtime de lenguaje, no GUI. Empaquetar.                                                                                                                                                    | pwsh                  | —    | ★     |
| OpenSSH         | BSD               | ⚪ Mantener        | Protocolo/herramienta base.                                                                                                                                                                       | OpenSSH               | —    | ★     |

### 3.3 Gráficos y multimedia

| App upstream                        | Lic.     | Veredicto  | Propuesta nativa                                                                                                                                      | Motor que se conserva | Esf. | Valor |
| ----------------------------------- | -------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ---- | ----- |
| GIMP / Krita / Inkscape / Darktable | GPL      | 🔵 Híbrido | Mantener. Edición básica ya cubierta por **`winx-paint`** (Canvas/WebGL). Exponer tool MCP `image.edit` (script-fu/batch) para IA.                    | motores creativos     | —    | ★★★   |
| Blender / Kdenlive                  | GPL      | ⚪ Mantener | Reescritura inviable. Empaquetar + tema.                                                                                                              | —                     | —    | ★★★   |
| OBS Studio                          | GPL      | 🔵 Híbrido | Mantener; opcional panel de control `.wxapp` vía obs-websocket.                                                                                       | motor captura         | L    | ★★    |
| VLC                                 | GPL/LGPL | 🔵 Híbrido | **`winx-media`**: reproductor ligero `.wxapp` (UI Glass) sobre libVLC/GStreamer (sidecar Rust) para formatos comunes; VLC para potencia/códecs raros. | libVLC/códecs         | M    | ★★    |
| Audacity                            | GPL      | ⚪ Mantener | Grabadora ligera con Web Audio opcional; baja prioridad.                                                                                              | —                     | S    | ★     |

### 3.4 Red y seguridad

| App upstream    | Lic.         | Veredicto     | Propuesta nativa                                                                                                                                                                             | Motor que se conserva    | Esf. | Valor |
| --------------- | ------------ | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ---- | ----- |
| KeePassXC       | GPL          | 🦀 **Nativo** | **`winx-vault`**: núcleo Rust (formato KDBX vía crate `keepass`, Argon2, AES/ChaCha20) + UI `.wxapp` + sinergia con `winx-clipboard-manager` y tools AKI `vault.*`. **Quita GPL del Store.** | formato KDBX (abierto)   | M    | ★★★   |
| WireGuard (GUI) | GPL          | 🦀 **Nativo** | **`winx-vpn`**: UI `.wxapp` + sidecar Rust (`wg`/netlink o `boringtun`). Integra con `winx-net`/firewall. **Quita GPL; quick win.**                                                          | kernel WireGuard         | S    | ★★★   |
| Syncthing       | MPL (OSI)    | 🟢 UI nativa  | **`winx-sync`**: reskin `.wxapp` sobre la **REST API** de Syncthing. **No** reescribir el core de sync (Go, probado, sensible).                                                              | core Syncthing           | M    | ★★    |
| Zabbix Agent    | AGPL ⚠️      | 🦀 Nativo     | **`winx-metrics`**: agente Rust que publica métricas vía AKI + dashboard `.wxapp` (sinergia `winx-taskmgr`). **Quita AGPL.**                                                                 | —                        | M    | ★★    |
| Wireshark       | GPL          | 🔵 Híbrido    | Mantener motor. Visor ligero `winx-netmon` (Rust `pcap` + UI) para inspección básica.                                                                                                        | motor de disección       | L    | ★     |
| VeraCrypt       | Apache/multi | 🔵 Híbrido    | Nativo `winx-crypt` sobre **LUKS/cryptsetup** (alineado con verified boot, ADR-0024) como cifrado *nativo*; VeraCrypt para contenedores cross-platform. **No** reimplementar cripto a mano.  | LUKS / primitivas cripto | M    | ★★    |

### 3.5 Servidores, self-host e IA

> Regla: **el servidor se mantiene upstream; el cliente/GUI se nativiza.**

| App upstream              | Lic.           | Veredicto             | Propuesta nativa                                                                                                 | Esf. | Valor |
| ------------------------- | -------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------- | ---- | ----- |
| Nextcloud                 | AGPL           | 🟢 Cliente nativo     | `winx-cloud`: cliente de sync `.wxapp` sobre WebDAV (sidecar Rust). Servidor: upstream.                          | M    | ★★    |
| Jellyfin                  | GPL            | 🟢 Cliente nativo     | Cliente reproductor `.wxapp` sobre API Jellyfin (reusa `winx-media`). Servidor: upstream.                        | M    | ★     |
| Grafana + Prometheus      | AGPL/Apache    | 🟢 Dashboards nativos | Dashboards locales en `winx-taskmgr` / "WinX AI Dashboard". Grafana para avanzado.                               | M    | ★★    |
| WireGuard / Samba         | GPL            | 🦀 GUI nativa         | `winx-vpn` (arriba) y `winx-shares` (config Samba + control smbd).                                               | S/M  | ★★    |
| llama.cpp (winx-models)   | MIT            | ⚪ Base Tier 3         | Runtime real **winx-models** (llama.cpp + shim API compat Ollama :11434). Empaquetar con Vulkan (ADR-0015).      | —    | ★★★   |
| anything-llm / open-webui | MIT            | 🟢 Nativo             | RAG + chat como **feature de `jarwinx-shell`/`intelligence`** + UI `.wxapp`, en vez de empaquetar dos frontends. | L    | ★★★   |
| screenpipe                | MIT (**Rust**) | 🦀 Nativo             | `winx-recall`: fork/integración del core Rust + **UI de consentimiento** explícita (privacidad).                 | M    | ★★    |
| cognee / mem0 / letta     | Apache         | 🟢 Referencia         | Diseño de memoria persistente nativa (propuesta ADR-0077, SQLite cifrado).                                       | —    | ★★    |
| PentestGPT                | MIT            | 🟢 Nativo             | Modo "Security" de `jarwinx-shell` (uso responsable).                                                            | M    | ★     |

### 3.6 Utilidades del sistema (ya en catálogo como nativas)

| App upstream | Veredicto      | Nativa equivalente                                                        |
| ------------ | -------------- | ------------------------------------------------------------------------- |
| Rclone (GUI) | 🟢 Nativo (P1) | `winx-cloud-sync`: UI `.wxapp` sobre rclone CLI (sidecar).                |
| Etcher       | 🟢 Nativo (P1) | `winx-usb-writer`: escritura de ISO `.wxapp` + sidecar Rust (dd/`fdisk`). |
| GParted      | 🦀 Nativo      | **`winx-disk-manager`** (ya propuesto, ADR-0014) sobre libparted/Rust.    |

---

## 4. Catálogo de nuevas apps nativas propuestas

Nombres siguiendo convención `winx-*` (sistema) / `jarwinx-*` (IA/colaboración):

| App nativa        | Sustituye/Convierte       | Stack                     | Tools AKI publicadas           | ADR/spec      |
| ----------------- | ------------------------- | ------------------------- | ------------------------------ | ------------- |
| `winx-vault`      | KeePassXC                 | Rust (KDBX) + `.wxapp`    | `vault.list/get/put`           | nuevo         |
| `winx-vpn`        | WireGuard GUI             | Rust (netlink) + `.wxapp` | `vpn.up/down/status`           | usa winx-net  |
| `winx-api`        | Postman                   | `.wxapp`                  | `http.request` (sinergia Flow) | usa ADR-0036  |
| `winx-code`       | VSCodium (ligero)         | `.wxapp` + Monaco         | `editor.*`, Shell Coder        | "WinX AI Dev" |
| `winx-git`        | GUI Git                   | Rust (git2) + `.wxapp`    | `git.*`                        | nuevo         |
| `winx-containers` | Podman Desktop            | Rust + `.wxapp`           | `container.*`                  | nuevo         |
| `winx-sync`       | Syncthing UI              | `.wxapp` (REST)           | `sync.status`                  | mantiene core |
| `winx-cloud`      | Nextcloud client          | Rust (WebDAV) + `.wxapp`  | `cloud.sync`                   | nuevo         |
| `winx-media`      | VLC/Jellyfin (ligero)     | Rust (libVLC) + `.wxapp`  | `media.play`                   | nuevo         |
| `winx-metrics`    | Zabbix Agent              | Rust + `.wxapp`           | `metrics.*`                    | quita AGPL    |
| `winx-shares`     | Samba config              | Rust + `.wxapp`           | `shares.*`                     | nuevo         |
| `winx-crypt`      | VeraCrypt (nativo)        | Rust (LUKS) + `.wxapp`    | `crypt.*`                      | ADR-0024      |
| `winx-docview`    | Visor ofimático ligero    | `.wxapp` (pdf.js)         | `doc.preview`                  | nuevo         |
| `winx-mail`       | Thunderbird (largo plazo) | Rust + `.wxapp`           | `mail.*`                       | nuevo         |
| `winx-recall`     | screenpipe                | Rust + `.wxapp` (consent) | `recall.*`                     | privacidad    |

---

## 5. Priorización (quick wins → largo plazo)

### 🔴 v1.1 — Quick wins (S/M, GUI sobre CLI/lib, quitan GPL/propietario)

1. **`winx-vpn`** (WireGuard GUI → Rust+React) — S, quita GPL.
2. **`winx-api`** (Postman → React) — M, quita propietario, sinergia Flow.
3. **`winx-vault`** (KeePassXC → Rust+React) — M, quita GPL, feature de privacidad core.
4. **`winx-sync`** (Syncthing UI nativa) — M.
5. **`winx-git`** (git2-rs + React) — M.
6. Completar P1–P4 (plantilla sidecar, `@winxos/ui`, MCP-first) — habilitan el resto.
7. Nativizar `Rclone`/`Etcher`/`GParted` → `winx-cloud-sync` / `winx-usb-writer` / `winx-disk-manager`.

### 🟡 v1.x — Medio plazo

8. **`winx-code`** (Monaco, sin Electron) + integración Shell Coder/Debugger — implementado como **WinX Crea** (`org.winxos.crea`, app `winx-crea`).
9. **`winx-containers`**, **`winx-media`**, **`winx-shares`**, **`winx-metrics`** (quita AGPL).
10. RAG/chat nativo en `jarwinx-shell` (sustituye anything-llm + open-webui).
11. Port nativo de **JarWinX Tweaks** (Color Picker / Image Resizer / PowerRename; FancyZones vía compositor).
12. `winx-crypt` (LUKS), `winx-cloud` (Nextcloud client), `winx-docview`.

### 🟢 v2.0 — Largo plazo / gran esfuerzo

13. **`winx-mail`** (clase Thunderbird).
14. `winx-recall` (screenpipe, con decisión de privacidad).
15. `winx-netmon` (Wireshark-lite).

---

## 6. Guardarraíles — qué NO reescribir (mantener upstream)

Reescribir cualquiera de estos motores es inviable y/o un riesgo de seguridad.
Se **empaquetan** y, donde aporte, se integran vía MCP/tema:

- **Motor de navegador** → Firefox ESR (Gecko). No hay browser propio en v1.x.
- **Render ofimático** → LibreOffice (ODF/OOXML).
- **Motores creativos** → GIMP, Krita, Inkscape, Blender, Kdenlive, Darktable.
- **Códecs / captura** → VLC/libVLC, OBS, motor de disección de Wireshark.
- **Primitivas criptográficas** → usar crates auditadas (RustCrypto), nunca cripto a mano.
- **Protocolos de sync/VPN** → conservar core de Syncthing y del kernel WireGuard.
- **Runtime de inferencia** → winx-models (llama.cpp) / whisper.cpp / Piper.
- **Servidores self-host** → Nextcloud, Jellyfin, Grafana/Prometheus, Samba (nativizar el *cliente*, no el servidor).

> Regla de oro: **reescribimos la experiencia, no el motor.** Cada nativización
> debe (1) ganar integración AKI/MCP, (2) ganar Glass DS, y/o (3) quitar copyleft
> o telemetría del Store. Si no cumple ninguna, se mantiene upstream.

---

**Última actualización**: 18 de junio de 2026 · **Versión**: 1.0

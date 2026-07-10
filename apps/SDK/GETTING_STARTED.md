# Getting Started — Tu primera `.wxapp` en 15 minutos

> Esta guía te lleva de cero a una app de escritorio WinX **corriendo en modo dev** y **compilada a binario `.wxapp`**. Si vienes de React.js, lo único nuevo serán los entrypoints y la llamada `aki.call(...)`.
>
> Para la referencia completa (≈1500 líneas) ver: [docs/manuals/developer/wxapp_Developer_Guide.md](../docs/manuals/developer/wxapp_Developer_Guide.md).

---

## 1. Prerrequisitos

| Herramienta | Versión | Cómo obtenerla |
| --- | --- | --- |
| **Windows 11** | 23H2+ | host de desarrollo oficial |
| **WSL2 Ubuntu 24.04 LTS** | — | `wsl --install -d Ubuntu-24.04` desde PowerShell 7 |
| **PowerShell 7+** | 7.4+ | `winget install Microsoft.PowerShell` |
| **WinX-JR** (fork Bun) | ≥ 1.1 | dentro de WSL2: `curl -fsSL https://get.winxos.eu/jr \| bash` |
| **VSCodium** | 1.89+ | recomendado, con extensión `winx.winx-mcp` |

> Mientras `https://get.winxos.eu/jr` no esté disponible (fase pre-release), instala Bun upstream: `curl -fsSL https://bun.sh/install | bash`. La compatibilidad de API con winx-jr es 100% para el SDK.

Verifica:

```bash
bun --version    # debe imprimir ≥ 1.1
```

---

## 2. Clonar y preparar

```bash
git clone https://github.com/winx-project/winx.git
cd winx/SDK
bun install      # instala dev deps + stubs @winx/*
```

---

## 3. Crear tu app desde plantilla

```bash
# Copia la plantilla base
cp -r templates/desktop-app ../wxapps/mi-primera-app
cd ../wxapps/mi-primera-app

# Renombra el package
# 1) edita package.json: "name": "@winxapps/mi-primera-app"
# 2) edita manifest.winx.toml: id="com.tuempresa.mi-primera-app", name="Mi Primera App"

bun install
```

Estructura que has obtenido:

```
mi-primera-app/
├── package.json            ← deps + scripts dev/build/test
├── manifest.winx.toml      ← id, entitlements, build targets
├── tsconfig.json           ← strict + path aliases @winx/*
├── biome.json              ← linter/formatter
├── src/
│   ├── main.tsx            ← entrypoint nativo (.wxapp)
│   ├── web.tsx             ← entrypoint web (JarWinX Server)
│   ├── App.tsx             ← componente raíz React
│   └── components/
└── assets/
    └── icon.png            ← 256×256 mínimo (Store exige 512×512)
```

---

## 4. Desarrollar (hot reload)

```bash
bun run dev
# → http://localhost:3000 (con AKI mockeado para desarrollo offline)
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador. Edita `src/App.tsx` y verás el cambio al instante.

El modo `--aki-mock` simula las 42 tools MCP en memoria. Para probar contra un WinX real (QEMU/equipo físico) usa:

```bash
bun run dev --aki-target=ws://192.168.1.50:5151
```

---

## 5. Compilar a `.wxapp` nativo

```bash
bun run build:native
# Genera:
#   dist/mi-primera-app-x86_64.wxapp
#   dist/mi-primera-app-aarch64.wxapp
```

**Ambos targets son obligatorios** antes de un PR (regla CI WinX — ver [PROJECT-GUIDELINES.md §4](../.github/PROJECT-GUIDELINES.md)).

---

## 6. Probar en QEMU (opcional)

```powershell
# Desde PowerShell 7 (host Windows), requiere ISO WinX construida
make qemu-test ARCH=x86_64 APP=mi-primera-app
```

---

## 7. Empaquetar y firmar

```bash
# Generar par minisign (una sola vez por desarrollador)
minisign -G -p ~/.config/winx/dev.pub -s ~/.config/winx/dev.key

# Empaquetar y firmar
bun run package
# Produce: packages/mi-primera-app-0.1.0.wxpkg (+ .minisig)
```

---

## 8. Publicar (cuando el Store esté online, v1.0+)

```bash
winxos-pkg store login
winxos-pkg store publish packages/mi-primera-app-0.1.0.wxpkg --channel beta
```

Workflow completo de publicación: [docs/07_WinX_StoreAndUpdate.md](../docs/07_WinX_StoreAndUpdate.md).

---

## 9. ¿Qué leer ahora?

| Si quieres… | Lee |
| --- | --- |
| Entender la arquitectura completa | [docs/01-architecture.md](docs/01-architecture.md) |
| Ver todas las APIs disponibles | [docs/02-sdk-reference.md](docs/02-sdk-reference.md) + [packages/@winx/aki/src/tools.d.ts](packages/@winx/aki/src/tools.d.ts) |
| Hacer una UI bonita y coherente | [docs/03-design-language.md](docs/03-design-language.md) |
| Usar iconos del sistema | [docs/04-icons.md](docs/04-icons.md) |
| Migrar desde una app React.js existente | [wxapp_Developer_Guide.md §6](../docs/manuals/developer/wxapp_Developer_Guide.md) |
| Añadir IA local a tu app | [wxapp_Developer_Guide.md §9](../docs/manuals/developer/wxapp_Developer_Guide.md) + [examples/ai-summarizer](examples/ai-summarizer/) |
| Hacer una app dual nativa+web | [docs/09_JarWinX_Server.md](../docs/09_JarWinX_Server.md) |

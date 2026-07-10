# desktop-app — Plantilla canónica `.wxapp`

Plantilla base para una app de escritorio WinX con React 18 + MUI v6 + winx-jr.

## Estructura

```
desktop-app/
├── package.json
├── manifest.winx.toml
├── tsconfig.json
├── biome.json
├── README.md
├── src/
│   ├── main.tsx          ← entrypoint nativo (.wxapp)
│   ├── web.tsx           ← entrypoint web (JarWinX Server, opcional)
│   ├── App.tsx           ← componente raíz
│   └── components/
│       └── AppShell.tsx
├── assets/
│   └── icon.png.txt      ← placeholder; reemplaza por icon.png 512×512
└── tests/
    └── App.test.tsx
```

## Uso

```bash
cp -r SDK/templates/desktop-app /tmp/mi-app
cd /tmp/mi-app
# edita package.json (name), manifest.winx.toml (id, name, author)
bun install
bun run dev          # http://localhost:3000
bun run build:native # genera dist/*.wxapp x86_64 + aarch64
```

## Qué incluye

- ✅ React 18 + MUI v6 + Emotion configurado.
- ✅ TypeScript `strict`.
- ✅ Biome (linter/formatter) con preset `@winx/biome-config`.
- ✅ `WinXThemeProvider` + tema sincronizado con el sistema.
- ✅ Ejemplo `<FaIcon />` y `aki.call(...)`.
- ✅ Test unit funcionando con `AKIMock`.
- ✅ Scripts `dev`, `build:native:x86_64`, `build:native:arm64`, `build:web`, `test`, `lint`, `typecheck`, `package`.
- ✅ `manifest.winx.toml` con ambos targets y entitlements mínimos.

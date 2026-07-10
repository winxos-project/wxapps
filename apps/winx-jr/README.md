# winx-jr — WinX JavaScript Runtime (Tier 3)

> Fork de [Bun](https://bun.sh) adaptado para WinX OS. Aporta un runtime
> JavaScript/TypeScript de alto rendimiento con bindings nativos al sistema
> operativo WinX a través del SDK `@winx/*`.

## ¿Qué es winx-jr?

`winx-jr` = Bun + parches WinX:

| Parche                       | Efecto                                                              |
| ---------------------------- | ------------------------------------------------------------------- |
| `0001-winx-nt-ffi.patch`     | FFI nativo a APIs NT (ntdll.dll, kernel32.dll) desde JS             |
| `0002-winx-targets.patch`    | Añade targets `winx-x86_64` / `winx-aarch64` a la toolchain Zig    |
| `0003-jsc-dynamic-link.patch` | JavaScriptCore enlazado dinámico (LGPL compliance, ADR §6.4)       |

## Estructura

```
winx-jr/
├── upstream/          — submódulo oven-sh/bun
├── patches/           — parches WinX (git am)
├── winx-bindings/     — paquetes @winx/* (TypeScript + Zig)
│   ├── desktop/       — @winx/desktop  (ventanas, compositor)
│   ├── registry/      — @winx/registry (registro NT)
│   ├── aki/           — @winx/aki      (cliente MCP kernel)
│   ├── speech/        — @winx/speech   (STT/TTS bridge)
│   ├── pkg/           — @winx/pkg      (gestor de paquetes)
│   └── web-bridge/    — @winx/web-bridge (Tier3↔browser dual-mode)
├── sdk/               — winx-app-framework (bun create winx-app)
│   ├── templates/
│   ├── cli/
│   └── docs/
└── tests/
```

## Build

```bash
# Requiere: Zig 0.13, clang 18, cmake 3.25+, rustup (Bun deps)
# Ver Bun build docs: https://bun.sh/docs/project/contributing
cd upstream
git am ../patches/*.patch
bun setup
make release
```

## Toolchain

Bun utiliza su propio toolchain (`llvm-mingw` + Zig 0.13 + cargo).
Ver `toolchain/scripts/build-winx-jr.sh` (pendiente de crear).

## Licencias

- Bun core: MIT
- JavaScriptCore: LGPL 2.1 — enlazado **dinámicamente** (`libJavaScriptCore.so`)
- Zig stdlib: MIT
- `@winx/*` bindings: MIT (código WinX original)

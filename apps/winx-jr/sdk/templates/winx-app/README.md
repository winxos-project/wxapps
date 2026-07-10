# winx-app template

Template for a WinX native application using winx-jr.

## Scaffolding

```bash
# Creates a new winx-app in the current directory
bun create winx-app my-app
cd my-app
bun install
bun run dev
```

## Structure

```
my-app/
├── src/
│   └── main.ts          — entry point
├── package.json
├── tsconfig.json
└── manifest.toml        — winxos-pkg manifest (for .wxpkg packaging)
```

## manifest.toml

```toml
[package]
name    = "my-app"
version = "1.0.0"
license = "MIT"
tier    = 4

[runtime]
engine  = "winx-jr"
entry   = "src/main.ts"

[permissions]
aki     = []             # list of AKI tools required
```

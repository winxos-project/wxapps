# 16 - Estructura del Repositorio (WinX)

Este documento define la estructura objetivo del repositorio y la separacion por tipo de componente.

## 1. Vista general

```text
winx/
├── kernel/                    # Tier 0
├── subsystems/                # Tier 1
├── apps/                      # Tier 2 (solo .wxapp GUI/hibridas)
├── services/                  # Tier 3 (daemons/servicios de sistema)
├── packages/                  # Paquetes de workspace no-app
├── packages-repo/             # (propuesto) repo local de artefactos .wxpkg
├── addons/                    # Tier 4 (manifests y scripts de terceros)
├── toolchain/                 # build, cross-compile, release
├── tests/                     # pruebas multi-componente
├── docs/                      # documentacion tecnica
├── .github/                   # CI/CD y automatizacion
├── README.md
└── LICENSE
```

## 2. Reglas de separacion

1. `apps/` contiene exclusivamente aplicaciones `.wxapp` con UX principal.
2. `services/` contiene daemons, runtimes y componentes sin UX principal.
3. `packages/` contiene contenido reusable no-app (sdk, bridges, runtimes, catalogos, plantillas).
4. `packages-repo/` se reserva para artefactos empaquetados `.wxpkg` y metadatos de distribucion.
5. Ninguna carpeta en `apps/` puede existir sin `wxapp.toml`.

## 3. Estructura de apps/

```text
apps/
├── README.md
├── winx-terminal/
├── winx-api/
├── winx-sync/
├── winx-vault/
├── winx-vpn/
├── winx-package-gui/
├── winx-disk-manager/
├── winx-backup/
├── winx-font-manager/
├── winx-startup-manager/
├── winx-calendar/
├── winx-weather/
├── winx-color-picker/
├── winx-ai-dashboard/
├── winx-security-audit/
├── winx-mesh-dashboard/
├── winx-wine-manager/
└── ...
```

Contrato minimo por app:

- `wxapp.toml`
- `package.json`
- `README.md`
- `src/main.tsx`

## 4. Estructura de services/

```text
services/
├── jarwinx-flowd/
├── jarwinx-meetd/
├── jarwinx-meshd/
├── jarwinx-serverd/
├── jarwinx-shelld/
├── jarwinx-web-shell/
├── winx-jr/
├── winxos-compositor/
├── winx-speech/
├── winx-speechd/
├── winx-syncd/
├── winx-voice-bridge/
└── xdg-desktop-portal-winx/
```

Nota: estos componentes fueron movidos desde `apps/` en la reorganizacion de 2026-07-02.

## 5. Estructura de packages/

```text
packages/
├── jarwinx-aiml/
├── jarwinx-flow/
├── jarwinx-meet/
├── jarwinx-mesh/
├── jarwinx-server/
├── jarwinx-shell/
├── sdk/
├── winx-akid/
├── winx-code/
├── winx-runtime/
├── winx-tts/
└── winx-ui-gallery/
```

Uso de `packages/`:

- librerias internas
- sdk y herramientas compartidas
- catalogos o contenido no ejecutable como app
- proyectos de soporte que no son `.wxapp`

## 6. Estructura propuesta para packages-repo/

```text
packages-repo/
├── README.md
├── index.toml
├── pool/
│   ├── x86_64/
│   └── aarch64/
├── keys/
│   └── *.pub
└── metadata/
```

Este directorio es independiente de `packages/` y sirve para distribucion binaria.

## 7. Convenciones de migracion

1. Si un componente pierde UX principal y se convierte en daemon, mover a `services/`.
2. Si un componente no es `.wxapp`, mover a `packages/`.
3. Si solo almacena artefactos `.wxpkg`, ubicar en `packages-repo/`.
4. Actualizar documentacion y scripts CI despues de cada migracion estructural.

## 8. Checklist de gobernanza

- [ ] Ninguna carpeta no-app dentro de `apps/`
- [ ] Todas las apps con `wxapp.toml`
- [ ] Servicios fuera de `apps/`
- [ ] `packages/` sin artefactos binarios de release
- [ ] `packages-repo/` dedicado a distribucion de `.wxpkg`

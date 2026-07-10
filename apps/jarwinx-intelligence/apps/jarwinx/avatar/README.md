# JarWinX Avatar

> Avatar flotante de sistema para WinX OS — asistente visual siempre visible que refleja el estado operativo del agente Intelligence mediante una nube dinámica de partículas.

---

## Descripción

**JarWinX Avatar** es una aplicación de sistema ligada al agente **Intelligence** de WinX OS. Se inspira en los asistentes de escritorio clásicos (Clippy, etc.) pero adopta un lenguaje visual moderno: una **nube densa de puntos circulares** en movimiento continuo cuyo color comunica el estado de la IA en tiempo real.

El avatar reside **siempre por delante** de cualquier ventana (modo nativo: `alwaysOnTop: true`, sin decoración, fondo transparente) y puede arrastrarse libremente por la pantalla. Un clic derecho abre un menú contextual con acceso rápido a las aplicaciones JarWinX relacionadas.

---

## Estados y paleta de colores

Los estados son el contrato canónico `AgentPresenceState` definido en
`@winx/web-bridge`, compartido con el servicio Intelligence:

| Estado                            | Color dominante      | Cuándo ocurre                                               |
| --------------------------------- | -------------------- | ----------------------------------------------------------- |
| **Inactivo** (`idle`)             | ⚪ Blanco / plata     | IA en espera, sin tarea activa                              |
| **Observando** (`perceiving`)     | 🟦 Cian / turquesa   | Vigilando el sistema en segundo plano (bucle de percepción) |
| **Pensando** (`thinking`)         | 🔴 Rojo (≥60%)       | Razonando / planificando (ReAct, subagentes)                |
| **Trabajando** (`working`)        | 🟧 Ámbar / naranja   | Ejecutando trabajo autónomo (acciones C0–C1)                |
| **Comunicando** (`communicating`) | 🟢 Verde (≥60%)      | Generando respuesta, transmitiendo texto                    |
| **Corrigiendo** (`correcting`)    | 🔵 Azul (≥60%)       | Refinando, autocorrigiéndose, evaluando herramientas        |
| **Preguntando** (`asking`)        | 🟣 Violeta / magenta | Necesita atención: pregunta al humano por voz               |
| **En pausa** (`paused`)           | ⬛ Gris atenuado      | Servicio pausado por el humano (kill-switch)                |

Las partículas no cambian de color de forma abrupta: se interpola suavemente (`lerp`) entre el color actual y el objetivo a ≈60 fps, lo que da un aspecto orgánico a las transiciones.

Los estados `asking` y `paused` son **persistentes**: no vuelven a `idle` por
timeout, sino que requieren una transición explícita del agente o una acción del
humano.

---

## Arquitectura visual

```
FloatingAvatar
├── AvatarCloud          ← <canvas> con bucle requestAnimationFrame
│   └── 90 Particle[]   ← movimiento orbital + browniano
├── ContextMenu          ← MUI Menu, se abre con clic derecho
└── useDrag              ← arrastre libre por la pantalla
```

### Movimiento de partículas

Cada partícula combina dos tipos de movimiento:

1. **Orbital**: cada partícula tiene un radio orbital y una velocidad angular propia. Orbita alrededor del centroide de la nube.
2. **Browniano**: una oscilación senoidal con fase aleatoria superpuesta al movimiento orbital, que da el aspecto de "nube viva".

Adicionalmente, cada partícula emite un **halo de resplandor** semitransparente (radio × 3) que contribuye al aspecto de nube densa.

---

## Integración con Intelligence

El avatar se suscribe al bus **InterWinX** para recibir eventos de presencia del
agente. El payload es `AgentPresenceEvent` (contrato compartido en
`@winx/web-bridge`), publicado en el canal `PRESENCE_CHANNEL`:

```
org.winx.intelligence:state.changed
  → AgentPresenceEvent {
      state: AgentPresenceState,    // idle|perceiving|thinking|working|communicating|correcting|asking|paused
      message?: string,             // texto para tooltip/burbuja
      detail?: string,
      control?: "C0" | "C1" | "C2" | "C3",
      initiatedBy?: "user" | "autonomous",
      voice?: VoicePrompt,          // presente solo cuando state === "asking"
      timestamp: number,
    }
```

Tras `IDLE_TIMEOUT_MS` (8 s) sin recibir eventos, vuelve automáticamente a estado
`idle`, **salvo** en los estados persistentes `asking` y `paused`.

### Interacción por voz

Cuando el agente entra en estado `asking` con un `voice` payload, el avatar:

1. Muestra la pregunta en la burbuja de estado.
2. La pronuncia por **TTS** mediante `@winx/speech` (no-op si el motor de voz
   no está instalado).
3. Puede escuchar la respuesta del humano por **STT** (requiere
   `microphone = true`, declarado en `wxapp.toml`).

Así el agente se comporta de forma comunicativa y "consciente": pregunta antes
de actuar cuando tiene dudas o necesita elevar su nivel de control.

### Modo servicio (presencia viva)

El avatar declara `[app.service]` en su `wxapp.toml` (`background = true`,
`autostart = "on_login"`) para estar siempre presente como overlay del
escritorio. No tiene autonomía propia (`max_autonomous_control = "C0"`,
`autonomous_aki = []`): solo refleja la presencia del servicio Intelligence y
media la voz.

---

## Menú contextual (clic derecho)

| Ítem                   | App lanzada                 |
| ---------------------- | --------------------------- |
| Abrir Intelligence     | `org.winx.intelligence`     |
| Abrir JarWinX Shell    | `org.winx.jarwinx.shell`    |
| Todas las apps JarWinX | `org.winx.jarwinx.launcher` |
| Ajustes del sistema    | `org.winx.settings`         |
| Acerca del Avatar      | —                           |
| Cerrar avatar          | —                           |

En modo web (JarWinX Server), las apps se abren en una nueva pestaña del shell.
En modo nativo, se publican eventos de lanzamiento en el bus InterWinX.

---

## Estructura del proyecto

```
apps/jarwinx/avatar/
├── wxapp.toml              # Manifest de la app (permisos, metadatos)
├── manifest.toml           # Metadata del paquete .wxpkg
├── package.json
├── tsconfig.json
├── biome.json
├── vite.config.ts
├── index.html              # Entry HTML para modo web
├── icons/
│   ├── 16.png
│   ├── 32.png
│   ├── 48.png
│   └── 256.png
└── src/
    ├── main.tsx            # Entry point nativo (WinX OS JR)
    ├── main.web.tsx        # Entry point web (browser / JarWinX Server)
    ├── App.tsx             # Raíz React + ThemeProvider
    ├── theme.ts            # Tema MUI oscuro con soporte de tokens WinX
    ├── types/
    │   └── index.ts        # AvatarState, Particle, ContextMenuItem…
    ├── components/
    │   ├── AvatarCloud.tsx     # Nube de partículas (canvas)
    │   ├── ContextMenu.tsx     # Menú de clic derecho (MUI Menu)
    │   └── FloatingAvatar.tsx  # Composición final + drag
    ├── hooks/
    │   ├── useAvatarState.ts   # Suscripción a InterWinX / mock
    │   ├── useParticleCloud.ts # Bucle de animación canvas
    │   └── useDrag.ts          # Arrastre libre por pantalla
    └── __tests__/
        └── avatar.test.ts
```

---

## Desarrollo local

```bash
# Instalar dependencias (desde el directorio de la app)
bun install

# Modo web con mock de estados (ciclo automático de colores)
WINX_DEV_MOCK=1 bun run dev:web
# → http://localhost:3001

# Modo nativo (requiere WinX OS JR)
bun run dev

# Tests
bun test

# Build completo
bun run build:all
```

En modo mock (`WINX_DEV_MOCK=1`), el avatar cicla automáticamente por los cuatro estados cada 3,5 segundos para facilitar el desarrollo visual sin necesidad de Intelligence en ejecución.

---

## Permisos declarados

| Permiso         | Valor                    | Motivo                                             |
| --------------- | ------------------------ | -------------------------------------------------- |
| `filesystem`    | `[]`                     | Sin acceso al FS                                   |
| `network`       | `[]`                     | Sin red (no necesaria)                             |
| `aki`           | `["notifications.send"]` | Notificaciones ocasionales de sistema              |
| `notifications` | `true`                   | Alertas de estado crítico                          |
| `interwinx`     | `true`                   | **Requerido** para recibir eventos de Intelligence |
| `microphone`    | `false`                  | No necesario                                       |
| `camera`        | `false`                  | No necesario                                       |

---

## Modo web (JarWinX Server)

El avatar puede desplegarse como **overlay global** en el JarWinX Web Shell. El bundle web (`dist/`) se inyecta en el `<body>` del shell creando un contenedor `fixed` con `z-index: 9999`, invisible para el flujo del documento pero completamente interactivo.

Para habilitar el avatar en JarWinX Server añadir a `jarwinx-server.toml`:

```toml
[[apps.exposed]]
id      = "org.winx.jarwinx.avatar"
name    = "JarWinX Avatar"
enabled = true
```

---

## Stack tecnológico

- **React 18** + **Material UI v6**
- **Canvas API** (2D) para la nube de partículas — sin dependencias adicionales
- **requestAnimationFrame** para el bucle de animación a ≈60 fps
- **@winx/web-bridge** para detección de runtime y tema del sistema
- **@winx/desktop** para la ventana nativa transparente y `alwaysOnTop`
- **InterWinX bus** para recibir eventos de estado del agente Intelligence

---

## Licencia

MIT — Copyright (c) 2026 WinX Project Contributors

# ROADMAP — JarWinX Avatar

> Hoja de ruta del avatar flotante de sistema WinX OS.
> Formato: Milestone → Tarea → Estado.

---

## M0 — Fundación (estado: ✅ completado)

| # | Tarea | Estado |
|---|---|---|
| M0.1 | Estructura de proyecto (`wxapp.toml`, `manifest.toml`, `package.json`, `tsconfig.json`) | ✅ |
| M0.2 | Tipos base: `AvatarState`, `Particle`, `ContextMenuItem` | ✅ |
| M0.3 | Hook `useParticleCloud` — bucle canvas con movimiento orbital + browniano | ✅ |
| M0.4 | Paletas de color por estado (idle/thinking/communicating/correcting) | ✅ |
| M0.5 | Interpolación suave de color entre estados (`lerpColor`) | ✅ |
| M0.6 | Componente `AvatarCloud` (`<canvas>` con halo de resplandor) | ✅ |
| M0.7 | Hook `useDrag` — arrastre libre por pantalla con clamp | ✅ |
| M0.8 | Hook `useAvatarState` — suscripción InterWinX + modo mock | ✅ |
| M0.9 | Componente `ContextMenu` — menú clic derecho con accesos JarWinX | ✅ |
| M0.10 | Componente `FloatingAvatar` — composición completa + chip de estado | ✅ |
| M0.11 | Entry point nativo (`main.tsx`) — ventana transparente, sin decoración, `alwaysOnTop` | ✅ |
| M0.12 | Entry point web (`main.web.tsx`) — overlay `fixed` z-index 9999 | ✅ |
| M0.13 | Tema MUI oscuro con soporte de tokens `WinXThemeTokens` | ✅ |
| M0.14 | Tests unitarios de paleta, lerp, manifest y propiedades de partículas | ✅ |
| M0.15 | README completo con arquitectura, estados y guía de desarrollo | ✅ |

---

## M1 — Integración real con Intelligence (estado: 🔄 planificado)

Objetivo: conectar el avatar al agente Intelligence de forma bidireccional en tiempo real.

| # | Tarea | Prioridad |
|---|---|---|
| M1.1 | Habilitar `interwinx = true` en `wxapp.toml` de Intelligence | Alta |
| M1.2 | Publicar evento `state.changed` desde `ReActLoop.ts` (thinking, communicating, correcting, idle) | Alta |
| M1.3 | Validar recepción de eventos InterWinX en `useAvatarState` en entorno nativo real | Alta |
| M1.4 | Test de integración: Intelligence publica → Avatar cambia de color | Alta |
| M1.5 | Publicar `message` descriptivo en el evento (ej. "Generando respuesta…") | Media |
| M1.6 | Timeout configurable de retorno a idle (actualmente 8 s, hacer ajustable en settings) | Baja |

---

## M2 — UX y accesibilidad (estado: 🔄 planificado)

Objetivo: pulir la experiencia visual e interactiva del avatar.

| # | Tarea | Prioridad |
|---|---|---|
| M2.1 | Animación de "latido" (pulso de escala) cuando el estado cambia | Media |
| M2.2 | Posición persistente entre sesiones (guardar/restaurar coordenadas via AKI fs) | Media |
| M2.3 | Gesto de doble clic para abrir Intelligence directamente | Alta |
| M2.4 | Modo minimizado: contraer la nube a un punto único (~20 px) con restauración por hover | Baja |
| M2.5 | Opacidad ajustable (semi-transparente cuando el cursor no está encima) | Media |
| M2.6 | Soporte de teclado: `Space` para toggle minimizado, `Enter` para abrir Intelligence | Alta |
| M2.7 | Test axe WCAG 2.1 AA: todos los estados tienen `aria-label` descriptivo | Alta |
| M2.8 | Animación de partículas específica para cada estado (velocidad angular diferente) | Media |
| M2.9 | Efecto de "explosión" de partículas al recibir un nuevo mensaje | Baja |

---

## M3 — Extensibilidad y configuración (estado: 🔄 planificado)

Objetivo: permitir personalización del avatar por parte del usuario.

| # | Tarea | Prioridad |
|---|---|---|
| M3.1 | Panel de ajustes del avatar accesible desde el menú contextual | Media |
| M3.2 | Configuración de número de partículas (rendimiento: 40/90/150) | Media |
| M3.3 | Configuración de tamaño del avatar (pequeño 80 px / normal 120 px / grande 160 px) | Media |
| M3.4 | Paletas de color personalizables por estado | Baja |
| M3.5 | Opción de ocultar el avatar completamente (persistente) | Alta |
| M3.6 | API pública para que otras apps WinX cambien el estado del avatar | Media |
| M3.7 | Soporte de temas claros del sistema (fondo semitransparente blanco) | Media |
| M3.8 | Exportar eventos del avatar al bus InterWinX (ej. `avatar.clicked`, `avatar.menu.opened`) | Baja |

---

## M4 — Modos alternativos de visualización (estado: 💡 ideas)

Objetivo: nuevas formas de representar el avatar además de la nube de partículas.

| # | Tarea | Prioridad |
|---|---|---|
| M4.1 | Modo "anillo" — partículas en anillo exterior con núcleo sólido | Baja |
| M4.2 | Modo "texto" — indicador minimalista con solo texto e icono de estado | Media |
| M4.3 | Modo "barra lateral" — franja vertical retráctil anclada al borde de la pantalla | Baja |
| M4.4 | Modo "dock" — integración con el dock de JarWinX para mostrar estado en el icono | Media |
| M4.5 | WebGL renderer alternativo para partículas (mejora rendimiento en pantallas 4K) | Baja |

---

## M5 — Empaquetado y distribución (estado: 🔄 planificado)

| # | Tarea | Prioridad |
|---|---|---|
| M5.1 | Crear iconos reales (16/32/48/256 px) siguiendo las guías de diseño WinX | Alta |
| M5.2 | `winx-pkg build` — generar `.wxpkg` para x86_64 | Alta |
| M5.3 | `winx-pkg build` — generar `.wxpkg` para aarch64 | Alta |
| M5.4 | Generar SBOM (`sbom.spdx.json`) | Alta |
| M5.5 | Smoke test nativo: arranca en WinX OS JR modo headless | Alta |
| M5.6 | Smoke test web: bundle se sirve sin errores JS desde JarWinX Server | Alta |
| M5.7 | Documentar proceso de activación del avatar en JarWinX Server (`jarwinx-server.toml`) | Media |
| M5.8 | Publicar en WinX Store (tier 4 — community) | Baja |

---

## Dependencias entre milestones

```
M0 (✅) → M1 → M2 → M3
              ↘ M5
         M4 (independiente)
```

- **M1** requiere coordinación con el equipo de `apps/wxapps/intelligence` para habilitar la publicación de eventos InterWinX.
- **M2** y **M3** son independientes entre sí y pueden desarrollarse en paralelo.
- **M5** puede iniciarse en paralelo con M1 (los iconos y el packaging no dependen de la integración).
- **M4** es completamente opcional y no bloquea ningún otro milestone.

---

## Criterios de aceptación globales

- [ ] `bun run type-check` sin errores TypeScript.
- [ ] `bun run lint` sin advertencias (Biome).
- [ ] `bun test` al 100%.
- [ ] Tests axe WCAG 2.1 AA sin violaciones.
- [ ] `bun run build:web` genera bundle <200 KB (gzip).
- [ ] El avatar no consume más del 2% de CPU en estado idle (medido con `perf`).
- [ ] Funciona en Firefox ≥120 y Chrome/Chromium ≥120.
- [ ] Sin telemetría, sin red, sin `console.log` en producción.

---

**Última actualización**: 28 de mayo de 2026
**Versión del documento**: 0.1

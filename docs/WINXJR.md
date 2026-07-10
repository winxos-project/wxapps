# WINXJR

## 1. Visión general

WinX OS JR es el runtime JavaScript/TypeScript del sistema operativo WinX OS. Está diseñado para ejecutar aplicaciones `.wxapp` nativas que usan React + Material UI sobre un motor construido a partir de un fork de Bun, con JavaScriptCore como engine JS.

El objetivo de WinX OS JR es ofrecer un runtime integrado que permita:

- Ejecutar apps nativas `.wxapp` con acceso controlado al sistema mediante MCP.
- Empaquetar apps como binarios auto-contenidos.
- Mantener un modelo de permisos declarativo en `wxapp.toml`.
- Soportar UI moderna con React 18 y MUI v6.
- Servir apps de forma remota a través de JarWinX Server cuando sea necesario.

## 2. Arquitectura actual

### 2.1 Componentes principales

- `WinX OS JR` es un fork de Bun.
- El engine JavaScript es **JavaScriptCore** (WebKit) enlazado dinámicamente.
- El runtime incluye bindings nativos WinX OS (`@winxos/desktop`, `@winxos/aki`, `@winxos/pkg`, `@winxos/speech`, `@winxos/web-bridge`).
- La librería `libJavaScriptCore.so` se distribuye como `.wxpkg` separado (`webkit-jsc`) para cumplir LGPL 2.1.
- El repositorio del runtime contiene:
  - `upstream/` con el submódulo de `oven-sh/bun`.
  - `patches/` para los objetivos `winxos-x86_64` / `winxos-aarch64` y el enlace dinámico a JSC.
  - `winxos-bindings/` con las APIs del sistema para apps.
  - `sdk/` con plantillas y herramientas para crear apps.

### 2.2 Formato de app `.wxapp`

Las apps se compilan como un binario único:

```
miapp.wxapp
├── runtime Bun embebido
├── JavaScriptCore
├── código JS/TS + assets
└── manifest WinX OS (entitlements, MCP tools requeridos)
```

Este formato facilita:

- Distribución uniforme por arquitectura.
- Ejecución directa en WinX OS JR.
- Firma del paquete y verificación de integridad.

### 2.3 Modelo de permisos y sandboxing

- Cada app declara permisos en `wxapp.toml`.
- El runtime aplica sandboxing propio, no Flatpak.
- El acceso al sistema se hace mediante herramientas MCP (`AKI`).
- Solo las herramientas declaradas y autorizadas por el usuario están disponibles.
- El runtime ejecuta apps como procesos aislados con límites de recursos.

### 2.4 Stack UI recomendado

- React 18
- Material UI v6 (`@mui/material`)
- `@emotion/react`, `@emotion/styled`

El stack UI oficial permite a las apps usar un design system coherente con WinX OS y facilita la compatibilidad entre apps.

### 2.5 Build targets

- `bun build --compile --target=winxos-x86_64` → binario `.wxapp`
- `bun build --compile --target=winxos-aarch64` → binario `.wxapp`
- `bun build --target browser --outdir dist/` → web build para JarWinX Server

Esto permite:

- apps nativas y apps web servidas desde el mismo código base.
- pruebas multi-arquitectura.

## 3. Comunicación entre aplicaciones y servicios

### 3.1 MCP y AKI

La comunicación principal entre apps y el sistema se hace mediante MCP.

- `@winxos/aki` invoca herramientas como `fs.read_file`, `pkg.install`, `clipboard.write`, `notifications.send`.
- El runtime y JarWinX Server validan permisos por herramienta.
- Cada llamada queda registrada y puede auditase.

### 3.2 `@winxos/web-bridge`

- En modo nativo, permite acceso directo al AKI.
- En modo web (JarWinX Server), traduce llamadas a WebSocket hacia el daemon del servidor.
- Permite que las apps web servidas remotamente usen el mismo API que las apps nativas.

### 3.3 JarWinX Server y acceso remoto

- `jarwinx-serverd` es un daemon opcional que sirve apps web desde `dist/`.
- Expone una interfaz de navegador segura con TLS 1.3 y autenticación PAM + JWT.
- Ofrece un **AKI Bridge WebSocket** con whitelist de tools.
- Permite ejecutar apps en un navegador remoto sin instalar nada en el cliente.

### 3.4 Inter-app y bus de eventos

La comunicación directa entre apps no es implícita en la arquitectura actual; existe una capa de servicios que facilita la interacción:

- APIs de sistema (`@winxos/aki`) permiten compartir recursos comunes.
- En el futuro, se puede extender con buses de eventos o canales `InterWinXOS` si se necesita comunicación app-a-app explícita.
- La compartición de clipboard y notificaciones se hace a través de servicios del sistema.

## 4. Pros de la arquitectura actual

- `+` Aplicaciones JavaScript/TypeScript nativas sin necesidad de Node.js externo.
- `+` React + MUI estandariza la UX y reduce el coste de desarrollo.
- `+` Permisos declarativos en `wxapp.toml` ofrecen control granular.
- `+` Una única base de runtime para apps nativas y web remotas.
- `+` Sandboxing propio y uso de MCP minimizan la exposición del sistema.
- `+` La arquitectura ya considera multi-arquitectura y build reproducible.
- `+` JarWinX Server permite servir apps a navegadores sin perder el modelo de permisos.
- `+` La separación entre runtime y engine JS cumple LGPL con enlace dinámico a JavaScriptCore.

## 5. Contras de la arquitectura actual

- `-` El fork de Bun + JSC aumenta la complejidad de mantenimiento.
- `-` No es un browser completo: el runtime no provee un DOM/renderer web tradicional para todas las apps.
- `-` Cada app compila por arquitectura, lo que añade coste de build.
- `-` La comunicación app-a-app está mediada por servicios y no es un canal directo universal.
- `-` El tamaño del runtime y de las dependencias nativas puede ser mayor que una app web ligera.
- `-` La lógica de servidor remoto (JarWinX Server) se mantiene como componente adicional, no integrada en cada app.

## 5.1 Mitigaciones propuestas

### 5.1.1 Reducir la complejidad del fork Bun + JSC

- Mantener los parches en un conjunto pequeño y bien documentado: solo los cambios necesarios para los objetivos `winxos-x86_64` / `winxos-aarch64`, el enlace dinámico a JSC y las bindings WinX OS.
- Automatizar la sincronización con upstream Bun mediante pruebas de compatibilidad seleccionadas y un pipeline de merge regular.
- Externalizar el motor JSC en un paquete separado (`webkit-jsc`) y usar una interfaz de runtime estable que permita cambiar el engine si alguna versión de Bun/JSC deja de ser mantenible.
- Invertir en tests de integración para los bindings `@winxos/*` de modo que los cambios en Bun no rompan la capa de sistema.

### 5.1.2 Mejorar el soporte de UI sin ser un browser completo

- Ofrecer un conjunto de APIs UI de alto nivel en `@winxos/desktop` que cubran los patrones comunes de React/MUI, de modo que las apps no dependan de un DOM tradicional salvo en modos web.
- Expandir el runtime con un renderer ligero para los casos en que la app necesite HTML/CSS básicos, manteniendo el foco en componentes React en lugar de en un navegador completo.
- Añadir una capa de compatibilidad DOM limitada para librerías que no requieran un browser completo, lo que reduce la necesidad de rewrites sin incorporar un motor de renderizado entero.

### 5.1.3 Mitigar el coste de build multi-arquitectura

- Usar un workflow de build compartido donde la configuración y las dependencias se gestionen en un solo `bun.lock` y workspace común.
- Implementar cachés de compilación y artefactos cruzados que permitan reutilizar los resultados entre x86_64 y aarch64 siempre que la lógica JS/TS sea idéntica.
- Mantener `dist/` web build como un artefacto común independiente de la arquitectura para que solo la capa nativa necesite recompilarse.
- Priorizar builds diferenciales en CI: compilar solo la app y las arquitecturas que realmente hayan cambiado.

### 5.1.4 Ampliar la comunicación inter-app sin perder el modelo de servicio

- Definir un canal de eventos o bus de mensajes en MCP que actúe como un “pub/sub” seguro entre apps.
- Ofrecer APIs explícitas de `app.publishEvent`, `app.subscribeEvent` y `app.requestCapabilities` en `@winxos/aki`.
- Mantener la lógica de control de acceso en el runtime/sistema para que la comunicación siga siendo autorizable y auditable.
- Documentar patrones de integración app-a-app basados en servicios compartidos, con ejemplos de transferencia de clipboard, notificaciones y eventos de documentos.

### 5.1.5 Reducir el tamaño del runtime para apps ligeras

- Modularizar WinX OS JR para que las apps puedan cargar solo las bindings necesarias: por ejemplo, `@winxos/desktop` solo para apps con UI, `@winxos/speech` solo para apps de voz.
- Mantener recursos comunes en caché del sistema en lugar de duplicarlos en cada `.wxapp`.
- Optimizar la generación de binarios para excluir assets no utilizados y aprovechar tree shaking de Bun.
- Evaluar un modo “runtime mínimo” para apps sin UI enriquecida, donde solo se inyectan las APIs estrictamente requeridas.

### 5.1.6 Integrar mejor JarWinX Server con el runtime

- Hacer de JarWinX Server una extensión natural del runtime: compartir las mismas APIs `@winxos/web-bridge` y reutilizar los mismos metadatos de `wxapp.toml`.
- Definir un contrato claro de “modo remoto” en el runtime para que las apps no necesiten lógica especial adicional.
- Sincronizar la configuración de permisos entre el runtime local y JarWinX Server, de modo que los mismos entitlements se apliquen en ambos contextos.
- Exponer hooks de lifecycle en el runtime que permitan al servidor remoto iniciar, pausar y cerrar apps de forma más integrada.

## 6. Resumen

WinX OS JR es una arquitectura centrada en un runtime JS nativo con integraciones específicas al sistema operativo. Está bien orientada a apps React/MUI y al control de permisos, pero su complejidad es mayor que la de un simple servidor web embebido.

La propuesta actual prioriza:

- compatibilidad nativa con el sistema,
- integridad del paquete `.wxapp`,
- modelo de permisos controlado,
- acceso remoto seguro a través de JarWinX Server.

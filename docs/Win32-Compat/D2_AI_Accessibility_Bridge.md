# D2 — Puente de Accesibilidad para Control por IA

**Fase de diferenciación · NÚCLEO DEL PROYECTO** · Habilitada por hito **M3**
Dependencias: AKI (`winx-akid`), clasificación K0/K1/K2, JarWinX Shell, capas 3–5 (COM, user32, UI Automation).

> Esta es la killer feature de WinXOS. Si solo se construye una fase diferenciadora, es esta. Todo lo demás (D1, D3, D4) refuerza la historia; D2 *es* la historia.

---

## 1. La idea en una frase

Una app Win32 antigua no tiene API ni integración con IA. Pero si WinXOS **media** su ventana, su árbol de accesibilidad y su E/S, entonces **JarWinX puede operar esa app legacy a través de AKI sin que la app tenga ninguna integración**.

Ejemplo objetivo: *"JarWinX, extrae la tabla de este programa de contabilidad de 2005 y pásala a una hoja."* La app no sabe nada de IA; WinXOS la pilota por debajo.

Ni Windows hace esto a nivel de SO con apps Win32 arbitrarias. Hay automatización (UI Automation, Power Automate), pero no un **broker de capacidades a nivel de sistema con clasificación de confianza** que exponga cualquier app como herramienta para un asistente integrado.

## 2. Por qué es posible

Windows ya tiene la infraestructura de accesibilidad que nos hace falta — y WinXOS, al mediar la personalidad Win32, está en posición de interceptarla:

- **MSAA (IAccessible)** — el modelo viejo, presente en casi todas las apps Win32.
- **UI Automation (UIA)** — el modelo moderno, árbol de elementos con patrones de control (Invoke, Value, Grid, Table, Toggle, Selection…).
- **Window messages** — `WM_GETTEXT`, `WM_COMMAND`, mensajes de controles estándar, enumeración de `HWND`.

Estos tres canales permiten **leer** la estructura de una app y **accionar** sus controles sin su cooperación. WinXOS implementa el lado servidor de UIA/MSAA dentro de su subsistema Win32, así que tiene acceso privilegiado al árbol que la app expone.

## 3. Arquitectura

```
JarWinX (plan/code/debug)
      │  intención en lenguaje natural
      ▼
AKI (winx-akid)  ──► clasificación K0/K1/K2 + política de capacidades
      │  tool call: app.control.* / uia.*
      ▼
winxos-uia-bridge  ──► traduce a UIA/MSAA/window messages
      │
      ▼
app Win32 (sin modificar)
```

### 3.1 Capacidades AKI nuevas (grupo propuesto `uia.*` / `app.control.*`)

Lectura (menor confianza):
- `uia.tree.snapshot` — árbol de elementos de una ventana (roles, nombres, valores, bounding boxes).
- `uia.element.read` — valor/estado de un elemento concreto.
- `uia.table.extract` — extrae un control Grid/Table como datos estructurados (el caso "contabilidad 2005").
- `uia.window.list` — enumera ventanas/apps activas y su estado.

Acción (mayor confianza):
- `app.control.invoke` — acciona un control (botón, menú).
- `app.control.set_value` — escribe en un campo.
- `app.control.select` — selección en listas/combos.
- `app.window.manage` — focus, mover, cerrar.

### 3.2 Clasificación K0/K1/K2

D2 es el caso de uso que **justifica** la clasificación de confianza de AKI:

- **K0 (lectura, bajo riesgo):** `uia.tree.snapshot`, `uia.element.read`, `uia.table.extract`. Leer no muta estado. Permisible con fricción mínima.
- **K1 (acción acotada, riesgo medio):** `app.control.invoke`, `app.control.set_value` sobre una app en foreground con confirmación visible. Pilotar una app ajena es intrínsecamente más sensible.
- **K2 (acción privilegiada / encadenada):** secuencias autónomas multi-paso, control de apps en background, o acciones que cruzan el límite de una app. Requiere política explícita y, posiblemente, confirmación del usuario por acción.

> Principio: **leer la UI de otra app ≠ pilotarla**. La clasificación K* es lo que hace esto seguro y es exactamente la razón por la que AKI existe. D2 sin K0/K1/K2 sería un riesgo de seguridad; con ellos, es una capacidad gobernada.

## 4. Componentes a registrar (catálogo)

Antes de desarrollo, registrar en `10_Catalogo_Servicios.md` (vía patch, no reescritura):

- `winxos-uia-bridge` — servicio que implementa el lado servidor UIA/MSAA y lo expone a AKI.
- `@winxos/uia-adapter` — adaptador AKI ↔ UIA con el mapeo de patrones de control.
- Declarar las 8+ herramientas `uia.*` / `app.control.*` con su clasificación K* en el registro de herramientas AKI.

## 5. Flujo de ejemplo (extracción de tabla)

1. Usuario: *"Extrae la tabla de gastos de este programa."*
2. JarWinX (plan mode) descompone: identificar ventana activa → localizar control Table → extraer → formatear.
3. AKI valida: `uia.window.list` (K0) + `uia.table.extract` (K0). Sin acción mutante → sin fricción extra.
4. `winxos-uia-bridge` localiza el `HWND`, navega el árbol UIA, encuentra el patrón `GridPattern`/`TablePattern`, itera filas/columnas.
5. Devuelve datos estructurados → JarWinX los entrega (p. ej. a `@winxos/ui` o a una hoja).

La app de 2005 nunca supo que participó.

## 6. Criterios de aceptación

- [ ] `uia.tree.snapshot` devuelve un árbol navegable de una app MFC/Win32 estándar.
- [ ] `uia.table.extract` extrae correctamente una rejilla de datos de una app real no cooperante.
- [ ] `app.control.invoke` acciona un botón en una app legacy y el estado cambia.
- [ ] Toda acción mutante (K1+) pasa por la política AKI y queda registrada/auditable.
- [ ] JarWinX completa un flujo end-to-end ("extrae esta tabla") sobre una app que no conoce.

## 7. Riesgos

- **Apps que no exponen UIA/MSAA bien:** apps con dibujo totalmente custom (canvas propio, sin árbol de accesibilidad) son opacas. Fallback: OCR + coordenadas (frágil). Documentar el límite: D2 brilla con apps que respetan accesibilidad estándar, que son la mayoría de las productivas.
- **Seguridad:** un asistente que puede pilotar cualquier app es un vector serio. La clasificación K* y la auditabilidad **no son opcionales** aquí — son la condición de existencia de la feature. Cruza con D4 (sandboxing): la app pilotada debe seguir confinada.
- **Estabilidad:** accionar controles puede llevar apps legacy a estados no previstos. Preferir patrones UIA documentados sobre inyección de mensajes crudos.

## 8. Por qué esto gana

Ningún OS de consumo expone *apps arbitrarias de terceros* como herramientas gobernadas para un asistente integrado a nivel de sistema. Es la intersección exacta de las dos cosas que WinXOS hace y nadie más combina: **personalidad Win32 propia** (control del subsistema) + **IA ciudadana de primera clase** (AKI/JarWinX). D2 es donde esas dos apuestas se multiplican en lugar de sumarse.

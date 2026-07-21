# M2 — "Una ventana real"

**Hito de substrato · Capa 4 (ventanas + GDI)** · Habilita: **D1 (Glass Theming)**
Dependencias: M1 cerrado, compositor Wayland (Tier 2), user32, gdi32.

> **Primer triunfo visible del proyecto en Win32.** M1 demuestra la fontanería; M2 produce algo que se *ve*. Es el primer momento en que la apuesta Win32 se vuelve tangible — y donde arranca la primera fase diferenciadora.

---

## 1. Objetivo

Una aplicación GUI Win32 clase *notepad* (ventana, menús, controles estándar, dibujo de texto) abre, dibuja y responde a entrada — **con chrome Glass**, no con el marco de Windows.

Prueba de superación: una app GUI Win32 real muestra una ventana funcional decorada por el compositor, con menús y controles operativos vía ratón y teclado.

## 2. Qué hay que tener

### 2.1 user32 — sistema de ventanas (capa 4)
- Creación de ventanas (`CreateWindowEx`), clases de ventana, registro.
- Bucle de mensajes: `GetMessage`/`DispatchMessage`/`DefWindowProc`.
- Mensajes de entrada: teclado (`WM_KEY*`, `WM_CHAR`), ratón (`WM_*BUTTON*`, `WM_MOUSEMOVE`), foco, activación.
- Controles estándar comunes: botones, edits, listboxes, menús, barras de scroll.
- Mapeo del modelo de ventanas Win32 al compositor Wayland (cada `HWND` top-level → superficie del compositor).

### 2.2 gdi32 — dibujo (capa 4)
- Device contexts (DC), `BeginPaint`/`EndPaint`, invalidación (`WM_PAINT`).
- Primitivas: texto (`TextOut`/`DrawText`), líneas, rectángulos, bitmaps, BitBlt.
- Fuentes, selección de objetos GDI (pens, brushes), paletas.
- Mapeo del raster GDI a un buffer que el compositor compone.

### 2.3 Puente al compositor
- Traducción `HWND` ↔ superficie Wayland.
- Eventos de entrada del compositor → cola de mensajes Win32.
- Server-side decoration: el compositor dibuja el chrome (esto es el gancho de D1).

## 3. Punto de bifurcación: aquí empieza D1

M2 entrega la ventana *funcional*. **D1 entrega la ventana funcional + Glass.** La separación importa:

- M2 (substrato): la ventana existe, dibuja, responde. Se permite que se vea "estilo Wine" en este punto.
- D1 (diferenciación): se monta encima — chrome Glass, HiDPI, dark mode. Ver `D1_Glass_Theming.md`.

Recomendación: cerrar M2 con decoración Glass *básica* (server-side decoration ya conectada) para que el primer triunfo visible ya tenga la identidad WinXOS, y dejar el pulido fino (HiDPI avanzado, dark mode forzado) a la fase D1.

## 4. Criterios de aceptación

- [ ] Una app GUI Win32 real abre una ventana operativa.
- [ ] Menús, botones y campos de texto responden a ratón y teclado.
- [ ] `WM_PAINT` y la invalidación funcionan (la ventana se redibuja correctamente al taparse/destaparse).
- [ ] La ventana tiene chrome Glass (al menos básico), no el marco de Windows.
- [ ] Redimensionado, mover, minimizar/maximizar funcionan vía el compositor.
- [ ] Validado en hardware real.

## 5. Riesgos

- **gdi32 es enorme.** No implementar todo: cubrir el subconjunto que las apps clase notepad/MFC usan. Importar de Wine agresivamente; el dibujo GDI no es donde está la diferenciación.
- **Impedance mismatch ventanas Win32 ↔ Wayland.** El modelo Win32 (ventanas hijas, owner windows, popups, mensajes síncronos entre ventanas) no mapea 1:1 a Wayland. Es trabajo delicado; es la parte difícil real de M2.
- **Tentación de pulir D1 dentro de M2.** Mantener la línea: M2 = funcional, D1 = bonito. Mezclarlos alarga el hito y retrasa el primer triunfo visible.

## 6. Por qué este hito importa estratégicamente

M2 convierte el proyecto de "demo de kernel" a "esto corre programas de Windows con aspecto propio". Es el primer artefacto demostrable de la tesis y el desbloqueo de la primera pieza diferenciadora. A partir de aquí, cada app que funcione es evidencia de la propuesta.

→ Siguiente: **M3 ("Apps de productividad reales")**, el hito donde nacen D2, D3 y D4 — el corazón competitivo del proyecto.

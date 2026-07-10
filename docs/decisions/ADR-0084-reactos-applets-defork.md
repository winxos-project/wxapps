# ADR-0084: Applets de usuario nativos `.wxapp` (de-fork de ReactOS)

- **Estado**: aceptado
- **Tier afectado**: 2 (applets de escritorio)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-18
- **Documentos relacionados**: [ADR-0078](ADR-0078-catalog-nativization-strategy.md), [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md), [ADR-0033](ADR-0033-glass-design-system.md), [ADR-0054](ADR-0054-registry-emulation-sqlite.md), [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md), [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md), [MEJORAS.md Apéndice B](../../archivo/docs/MEJORAS.md), [spec tier2-winx-applets](../specs/tier2-winx-applets.md)

> Aplica la estrategia de nativización ([ADR-0078](ADR-0078-catalog-nativization-strategy.md))
> al **código in-tree forkado de ReactOS**, no solo a addons upstream.

---

## Contexto

Los applets de usuario (`notepad`, `calc`, `mspaint`, `regedit`, `wordpad`, `taskmgr`)
se forkaron de ReactOS (GPL-2.0) en C/C++. A diferencia del **subsistema NT**
(fork clean-room, aceptable y necesario por la semántica NT), los applets de usuario
**no necesitan ser forks GPL**: son apps de UI que encajan en la pila oficial
`.wxapp` (React 18 + MUI v6 + TS sobre `winx-jr`, ADR-0028) con Glass DS (ADR-0033),
igual que `jarwinx-files` y `winxos-settings`. La auditoría (MEJORAS Apéndice B)
identificó esto como el de-fork de **máximo retorno y mínimo riesgo**.

`winx-notes` (sustituye `notepad`) y `winx-taskmgr` (React+MUI) **ya están hechos**;
falta formalizar y completar el resto.

## Decisión

Los applets de usuario se reescriben como `.wxapp` nativos (propios, MIT),
**manteniendo los nombres legacy como alias** de invocación para compatibilidad:

| Applet legacy | Nativo `.wxapp` | Estado | Notas |
|---|---|---|---|
| `notepad.exe` | `winx-notes` | ✅ hecho | Markdown, pestañas, full-text (Tantivy). |
| `taskmgr` | `winx-taskmgr` | ✅ hecho | React+MUI + pestaña IA (Ollama/VRAM/NPU). |
| `calc.exe` | `winx-calc` | 🔵 de-fork | Estándar / científica / programador / conversiones. |
| `mspaint.exe` | `winx-paint` | 🔵 de-fork | Mapa de bits sobre Canvas/WebGL en winx-jr. |
| `regedit.exe` | `winx-regedit` | 🔵 de-fork | Editor del registro + asistente IA AKI; backend ADR-0054. |
| `wordpad.exe` | **absorbido en `winx-notes`** | 🔵 de-fork | RTF/DOCX dentro de `winx-notes`. |
| `winx-charmap` / `winx-snipping` | (ya propios) | ✅ mantener | Añadir OCR vía AKI. |

Reglas:

1. **Alias de compatibilidad**: `notepad.exe fichero.txt`, `calc.exe`, etc. resuelven
   al `.wxapp` nativo (registro de alias en el shell / asociaciones).
2. **El subsistema NT no se toca** (fork clean-room sigue siendo correcto).
3. **Fuera de alcance** (de-fork de Tier 1, en MEJORAS Apéndice C, no aquí):
   `winx-cmd` (reescritura Rust) y `csrss` (completar winsrv/LPC).
4. Todo applet nativo cumple **MCP-first** (ADR-0078 §3.P4) donde aplique
   (p. ej. `winx-regedit` expone/consume tools de registro vía AKI).

## Alternativas consideradas

### Alternativa A — Mantener los applets como forks de ReactOS (status quo)
- Pros: ya existen.
- Contras: GPL en espacio de usuario, stack C/C++ ajeno a la pila oficial, sin Glass
  ni AKI, doble mantenimiento. **Descartada** (aporta las 3 palancas de ADR-0078 §4).

### Alternativa B — Reescribir en C++ nativo (sin `.wxapp`)
- Pros: rendimiento bajo nivel.
- Contras: contradice ADR-0028 (toolkit oficial React+MUI) y fragmenta el stack.
- **Descartada**: los applets son UI-céntricos; encajan en `.wxapp`.

## Consecuencias

### Positivas
- Elimina GPL de los applets de usuario; unifica la pila (React+MUI+Glass+AKI).
- Coherencia con `jarwinx-files`/`winxos-settings`; reutiliza `@winxos/ui` (ADR-0078 §3.P3).

### Negativas / riesgos
- Esfuerzo de reescritura (calc/paint/regedit) → priorizado P2 (MEJORAS Apéndice B).
- Paridad funcional con los applets legacy → roadmap incremental por spec.
- Mapa de alias legacy debe cubrir invocación por CLI y asociaciones de archivo.

### Acciones derivadas
- [ ] Crear specs por applet (agrupadas en [tier2-winx-applets.md](../specs/tier2-winx-applets.md)).
- [ ] `winx-calc`, `winx-paint`, `winx-regedit` como `.wxapp`.
- [ ] Absorber RTF/DOCX (`wordpad`) en `winx-notes`.
- [ ] Registro de alias legacy (`notepad.exe`, `calc.exe`, …).
- [ ] OCR vía AKI en `winx-snipping`.
- [ ] Registrar en [10_Catalogo_Servicios.md §11.9](../10_Catalogo_Servicios.md).

## Verificación

- `notepad.exe ./a.txt` y `calc.exe` lanzan el `.wxapp` nativo (alias).
- Los applets nativos son `.wxapp` (manifest + bundle), no binarios C/C++.
- `grep` de fuentes de applets de usuario → cero código GPL de ReactOS.
- `winx-notes` abre y guarda RTF/DOCX (caso wordpad).

## Referencias

- Documentos: [MEJORAS.md Apéndice B/C](../../archivo/docs/MEJORAS.md), [NATIVIZACION.md](../NATIVIZACION.md)
- ADRs: ADR-0078 (estrategia), ADR-0028 (toolkit), ADR-0033 (Glass), ADR-0054 (registro), ADR-0007 (alias/naming), ADR-0004 (licencias)

# notes

App de notas tipo "Sticky Notes" minimalista. Persiste notas en disco y recuerda la última nota abierta vía `registry`.

## Qué demuestra

- `fs.read_file` / `fs.write_file` / `fs.list_dir` / `fs.delete_file`.
- `registry.get_value` / `registry.set_value` para preferencias de usuario.
- `notifications.send` cuando se guarda.
- Layout `NavigationView` (sidebar con lista de notas) + área de edición.
- `CommandBar` con botones "Nuevo", "Guardar", "Eliminar".
- Estado optimista de UI (autosave con debounce 500 ms).
- Detección de tema oscuro/claro del sistema.
- Tests unit con `AKIMock` (mock de filesystem + registry).

## Qué NO demuestra

- Sincronización entre dispositivos (fuera de scope, WinX es local-first).
- Editor enriquecido (usa solo `<TextField multiline>`).

## Estructura

```
notes/
├── package.json
├── manifest.winx.toml
├── tsconfig.json
├── biome.json
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── components/
│   │   ├── NoteList.tsx
│   │   ├── NoteEditor.tsx
│   │   └── EmptyState.tsx
│   ├── hooks/
│   │   ├── useNotes.ts
│   │   └── useDebounce.ts
│   └── lib/
│       └── notes-storage.ts
└── tests/
    ├── useNotes.test.ts
    └── notes-storage.test.ts
```

## Patrón clave — capa de storage aislada

`src/lib/notes-storage.ts` aísla todas las llamadas AKI detrás de una interfaz tipada. Esto hace que **los componentes React no llamen directamente a `aki.call`**, lo cual:

- Facilita testing (puedes mockear `notes-storage` en vez de AKI completa).
- Centraliza errores y reintentos.
- Hace explícito qué `mcp_tools` necesita tu app (todo está en un sitio).

```ts
// src/lib/notes-storage.ts (extracto)
import { useAKI } from "@winx/aki";

export interface Note {
  id: string;
  title: string;
  body: string;
  updatedAt: string;
}

export function createNotesStorage(aki: ReturnType<typeof useAKI>) {
  const dir = "~/.local/share/winx-notes";

  return {
    async list(): Promise<Note[]> {
      await aki.call("fs.create_dir", { path: dir, recursive: true });
      const entries = await aki.call("fs.list_dir", { path: dir });
      return Promise.all(
        entries
          .filter((e) => e.name.endsWith(".json"))
          .map(async (e) => {
            const raw = await aki.call("fs.read_file", { path: `${dir}/${e.name}` });
            return JSON.parse(raw.content) as Note;
          }),
      );
    },
    async save(note: Note): Promise<void> {
      await aki.call("fs.write_file", {
        path: `${dir}/${note.id}.json`,
        content: JSON.stringify(note, null, 2),
      });
    },
    async remove(id: string): Promise<void> {
      await aki.call("fs.delete_file", { path: `${dir}/${id}.json` });
    },
  };
}
```

## `manifest.winx.toml`

```toml
[app]
id            = "org.winx.examples.notes"
name          = "WinX Notes"
version       = "0.1.0"
tier_required = 2

[build]
entrypoint = "src/main.tsx"
targets    = ["winx-x86_64", "winx-aarch64"]

[entitlements]
mcp_tools = [
  "fs.create_dir",
  "fs.list_dir",
  "fs.read_file",
  "fs.write_file",
  "fs.delete_file",
  "registry.get_value",
  "registry.set_value",
  "notifications.send",
]

[entitlements.fs]
read_paths  = ["~/.local/share/winx-notes"]
write_paths = ["~/.local/share/winx-notes"]

[entitlements.registry]
read_keys  = ["HKCU\\Software\\WinX\\Notes\\*"]
write_keys = ["HKCU\\Software\\WinX\\Notes\\*"]
```

---

> **TODO**: el código fuente completo se commitea cuando los stubs de `@winx/aki` y `@winx/desktop` estén listos. Este README es la especificación verificable.

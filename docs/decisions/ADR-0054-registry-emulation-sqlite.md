# ADR-0054: Registry emulation — SQLite con interfaz `@winxos/registry` idéntica

- **Estado**: aceptado (2026-06-11, aprobación 8.3)
- **Tier afectado**: transversal (winx-runtime)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-07
- **Documentos relacionados**: [ADR-0051](ADR-0051-winx-runtime-multiplatform.md), [ADR-0053](ADR-0053-aki-shim-userspace.md), [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md)

---

## Contexto

Las apps `.wxapp` pueden usar `@winxos/registry` para almacenar configuración persistente en el Registro NT de WinXOS — una jerarquía de claves y valores tipados (REG_SZ, REG_DWORD, REG_BINARY, REG_MULTI_SZ) bajo `HKCU\Software\<app-id>\` por convención.

El Registro NT de WinXOS es una estructura del subsistema Tier 1 que no existe en los OS host de `winx-runtime`. Necesitamos una implementación alternativa que:

1. Exponga **exactamente la misma interfaz TypeScript** `@winxos/registry`.
2. Persista los datos de forma local y segura en el OS host.
3. Sea **portátil** entre plataformas (un archivo de base de datos, no el registro de Windows).
4. Permita **importar y exportar** configuración entre WinXOS real y winx-runtime (migración de configuración de apps).

**Nota**: en Windows, el Registry nativo del OS host (HKCU) podría usarse como almacenamiento. Esta opción se evalúa pero se descarta por portabilidad y aislamiento (ver Alternativas).

---

## Decisión

### 1. Almacenamiento: SQLite vía `rusqlite`

La emulación del Registro NT usa **SQLite** como motor de almacenamiento, gestionado por el crate `rusqlite` (MIT):

- **Ubicación**: `~/.local/share/winx-runtime/registry.db` (Linux/macOS) / `%APPDATA%\winx-runtime\registry.db` (Windows)
- Una única base de datos SQLite para todas las apps del runtime (aislamiento por `app_id` en el schema).
- WAL mode activado para lecturas concurrentes sin bloqueo.

### 2. Schema de la base de datos

```sql
CREATE TABLE registry_keys (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    app_id      TEXT NOT NULL,          -- com.tuempresa.mi-app
    hive        TEXT NOT NULL DEFAULT 'HKCU',
    key_path    TEXT NOT NULL,          -- Software\MiApp\Settings
    created_at  INTEGER NOT NULL,       -- Unix timestamp
    UNIQUE(app_id, hive, key_path)
);

CREATE TABLE registry_values (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    key_id      INTEGER NOT NULL REFERENCES registry_keys(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,          -- nombre del valor (vacío = valor predeterminado)
    type        TEXT NOT NULL,          -- REG_SZ | REG_DWORD | REG_BINARY | REG_MULTI_SZ | REG_QWORD
    data        BLOB NOT NULL,          -- datos serializados según type
    updated_at  INTEGER NOT NULL,
    UNIQUE(key_id, name)
);

CREATE INDEX idx_registry_lookup ON registry_values(key_id, name);
CREATE INDEX idx_registry_app    ON registry_keys(app_id, key_path);
```

### 3. Serialización de tipos NT

| Tipo NT | Serialización en SQLite BLOB |
|---------|------------------------------|
| `REG_SZ` | UTF-16LE (igual que Windows nativo) |
| `REG_EXPAND_SZ` | UTF-16LE; variables `%VAR%` expandidas en lectura |
| `REG_DWORD` | 4 bytes little-endian |
| `REG_QWORD` | 8 bytes little-endian |
| `REG_BINARY` | bytes raw |
| `REG_MULTI_SZ` | strings UTF-16LE separados por `\0\0`, terminado en `\0\0\0\0` |

Esta serialización garantiza que un export del runtime puede importarse en WinXOS real y viceversa.

### 4. API TypeScript — `@winxos/registry` sin cambios

El paquete `@winxos/registry` detecta el entorno (WinXOS vs. runtime) y usa el transporte correcto, de forma transparente para la app:

```typescript
// apps/.wxapp — mismo código en WinXOS y en winx-runtime
import { Registry } from "@winxos/registry";

const reg = new Registry("HKCU\\Software\\MiApp");
await reg.set("theme", "dark", "REG_SZ");
const theme = await reg.get("theme"); // → "dark"
await reg.delete("theme");
const keys = await reg.listKeys();
```

Internamente:
- **En WinXOS**: `@winxos/registry` llama a `aki.registry.set/get/...` → AKI kernel → Registro NT real.
- **En winx-runtime**: `@winxos/registry` llama a `aki.registry.set/get/...` → `aki-shim` → `registry-emu` → SQLite.

### 5. Import/Export de configuración

Formato de export: JSON estructurado compatible con el export del AKI tool `registry.export`:

```json
{
  "format": "winx-registry-export-v1",
  "exported_at": "2026-06-07T14:00:00Z",
  "source": "winx-runtime",
  "app_id": "com.tuempresa.mi-app",
  "keys": [
    {
      "path": "HKCU\\Software\\MiApp\\Settings",
      "values": [
        { "name": "theme", "type": "REG_SZ", "data": "dark" },
        { "name": "fontSize", "type": "REG_DWORD", "data": 14 }
      ]
    }
  ]
}
```

```bash
# Exportar configuración de una app en winx-runtime
winx-runtime registry export com.tuempresa.mi-app --out config.wreg

# Importar en WinXOS (usando aki tool registry.import)
aki registry.import --file config.wreg
```

### 6. Aislamiento y privacidad

- Cada `app_id` solo puede leer y escribir sus propias claves. El `aki-shim` rechaza operaciones cross-app.
- La base de datos es un archivo del usuario — solo accesible por él en el OS host.
- Sin cifrado en Fase 1 (datos de configuración de apps, no credenciales). En Fase 2: opción de cifrado con clave derivada de la contraseña del usuario (usando `age` encryption, MIT).
- El usuario puede borrar `registry.db` en cualquier momento para resetear toda la configuración de las apps del runtime.

---

## Alternativas consideradas

### Alternativa A — Registro nativo de Windows en Windows host
- Pros: acceso nativo sin SQLite; herramientas nativas de Windows para inspección.
- Contras: solo Windows; no portable a Linux/macOS; mezcla datos de apps WinXOS con el registro del OS host (riesgo de colisión de nombres); no portable entre equipos.
- **Descartada**: rompe la portabilidad y el aislamiento.

### Alternativa B — Archivos TOML/JSON por app
- Pros: simple; legible por humanos.
- Contras: no soporta los tipos NT (REG_BINARY, REG_MULTI_SZ) de forma natural; sin transacciones atómicas; no escala a muchas apps.
- **Descartada**: insuficiente para el contrato de `@winxos/registry`.

### Alternativa C — `redb` (base de datos Rust key-value, MIT)
- Pros: Rust nativo, sin dependencia C; muy ligero.
- Contras: no tiene SQL; queries complejas (listKeys, exportar) son más difíciles; menos ecosistema de herramientas de inspección.
- **Descartada**: SQLite tiene mejor soporte para las queries necesarias y es más inspeccionable por el desarrollador.

### Alternativa D — `sled` (base de datos Rust embebida)
- Pros: async nativa.
- Contras: formato propietario; la API no es SQL; estado de mantenimiento incierto (pausado upstream en 2023).
- **Descartada**: riesgo de mantenimiento.

---

## Consecuencias

### Positivas
- Una sola base de datos SQLite portable entre plataformas; inspectable con herramientas estándar (`sqlite3`, DB Browser).
- Migración de configuración entre winx-runtime y WinXOS real con un comando.
- El código TypeScript de apps no cambia — misma interfaz `@winxos/registry`.
- SQLite tiene más de 20 años de historial; sin riesgo de abandono.

### Negativas / riesgos
- `rusqlite` enlaza libsqlite3 dinámicamente en Linux (disponible en cualquier distro) y estáticamente en Windows/macOS (aumenta el binario ~1 MB).
- Si la base de datos se corrompe (apagado abrupto), SQLite WAL la recupera en el 99.9% de casos; documentar procedimiento de reset para el 0.1%.
- Sin cifrado en Fase 1: datos de configuración visibles en texto en el archivo SQLite. Aceptado para apps de configuración no sensible.

### Acciones derivadas

- [ ] Crear crate `registry-emu` en workspace con schema SQL y operaciones CRUD
- [ ] Actualizar `@winxos/registry` con detección de entorno (WinXOS vs. runtime)
- [ ] Implementar CLI `winx-runtime registry export/import`
- [ ] Test de round-trip: write en winx-runtime → export → import en WinXOS → verificar valores
- [ ] Documentar procedimiento de reset en caso de corrupción

---

## Verificación

- Test unitario: write `REG_DWORD` → read → valor correcto en los 3 OS.
- Test de aislamiento: app `com.a` no puede leer claves de `com.b` → error.
- Test de round-trip: export JSON → import → valores idénticos.
- Tamaño: `registry.db` vacío < 32 KB; con 100 claves < 500 KB.
- Test de concurrencia: 10 escrituras simultáneas de la misma app → sin corrupción (WAL).

---

## Referencias

- [`rusqlite` crate](https://github.com/rusqlite/rusqlite) (MIT)
- [SQLite WAL mode](https://www.sqlite.org/wal.html)
- [ADR-0053: aki-shim](ADR-0053-aki-shim-userspace.md)
- [ADR-0051: winx-runtime](ADR-0051-winx-runtime-multiplatform.md)

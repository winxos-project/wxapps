# Export/Import Scripts — Guía de Patrones de Exclusión

**Fecha**: 2026-07-01  
**Última actualización**: 2026-07-01  
**Estado**: ✅ Lock files ahora excluidos en todos los scripts

---

## Patrones de Exclusión Actuales

### `export-apps.ps1` / `export-apps.sh`

Excluye automáticamente del directorio `apps/`:

| Categoría | Patrones |
|---|---|
| **Directorios compilados** | `node_modules`, `dist`, `out` |
| **Compilados de app** | `*.wxpkg` |
| **VCS** | `.git` |
| **Logs y temporales** | `*.log`, `*.tmp` |
| **Caches** | `.cache` |
| **Plataforma** | `.DS_Store`, `Thumbs.db` |
| **IDE** | `.vscode`, `.idea` |
| **Editor** | `*.swp` |
| **Lock files** ✨ | `bun.lock`, `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml` |

**Resultado**: Reduce ~5-10 GB → ~200 MB (95-98% compresión)  
**Formato**: `.zip` estándar (compatible Windows + Unix)

---

### `export-repo.ps1` / `export-repo.sh`

Excluye automáticamente del repositorio completo:

| Categoría | Patrones |
|---|---|
| **Directorios compilados** | `node_modules`, `dist`, `out`, `target`, `build`, `.venv`, `venv`, `__pycache__` |
| **Binarios compilados** | `*.o`, `*.a`, `*.so`, `*.exe`, `*.dll`, `*.lib`, `*.pyc` |
| **Caches y compilación** | `.cache`, `.pytest_cache`, `.cargo` |
| **Logs y temporales** | `*.log`, `*.tmp` |
| **Plataforma** | `.DS_Store`, `Thumbs.db` |
| **Editor** | `*.swp`, `*.swo`, `*~` |
| **IDE** | `.vscode`, `.idea`, `*.code-workspace` |
| **Git** | `.git-rebase`, `.gitignore`, (`.git` se excluye por defecto) |
| **Lock files** ✨ | `bun.lock`, `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml` |
| **Otros** | `*.zip`, `*.tar.gz`, `.env`, `.env.local` |

**Resultado**: Reduce ~1-5 GB → ~500 MB (95-98% compresión)  
**Formato**: `.zip` estándar (compatible Windows + Unix)

---

## ¿Por qué excluir Lock Files?

Los archivos lock se pueden **regenerar automáticamente** tras la importación:

### `bun.lock`
```bash
cd apps/miapp
bun install
# ✅ bun.lock regenerado automáticamente
```

### `package-lock.json`
```bash
cd apps/miapp
npm install  # o: yarn install
# ✅ package-lock.json regenerado
```

### `yarn.lock` / `pnpm-lock.yaml`
```bash
cd apps/miapp
yarn install  # o: pnpm install
# ✅ yarn.lock o pnpm-lock.yaml regenerados
```

**Ventajas de excluirlos**:
1. ✅ Archivos reducen significativamente (cada lock file: 1-50 MB)
2. ✅ Se pueden regenerar en segundos en el destino
3. ✅ Garantiza que las dependencias coincidan con `package.json`
4. ✅ Evita conflictos de compatibilidad entre arquitecturas (x86_64 vs aarch64)

---

## Flujo de Trabajo: Export → Transfer → Import

### Paso 1: Exportar (Windows/Linux)

```powershell
# PowerShell 5.1+
cd C:\Dell\Datos\prgs\winx\toolchain\scripts
.\export-apps.ps1
# → apps-export-20260701-143022.zip (~200 MB)

.\export-repo.ps1
# → winxos-repo-export-20260701-143022.zip (~510 MB)
```

```bash
# Bash (Linux/macOS)
cd /path/to/winx/toolchain/scripts
bash export-apps.sh
# → apps-export-20260701-143022.zip (~200 MB)

bash export-repo.sh
# → winxos-repo-export-20260701-143022.zip (~510 MB)
```

### Paso 2: Transferir

```bash
# USB, red, etc.
scp apps-export-*.zip usuario@destino:/tmp/
# o: cp a USB → física → copia en destino
```

### Paso 3: Importar

```powershell
# PowerShell 5.1+
.\import-apps.ps1 -SourcePath C:\tmp\apps-export-*.zip -RestoreNodeModules
# → Extrae + ejecuta bun install en cada app
# → Genera bun.lock automáticamente ✅

.\import-repo.ps1 -SourcePath C:\tmp\winxos-repo-export-*.zip
# → Extrae repositorio completo
# → Opcionalmente restaura dependencias con -RestoreDependencies
```

```bash
# Bash
bash import-apps.sh -s /tmp/apps-export-*.zip -r
# → Extrae + ejecuta bun install en cada app
# → Genera bun.lock automáticamente ✅

bash import-repo.sh -s /tmp/winxos-repo-export-*.zip
# → Extrae repositorio completo
# → Opcionalmente restaura dependencias con --restore-dependencies
```

---

### Cambios Recientes (2026-07-01)

✨ **Todos los scripts ahora usan ZIP estándar**:

**PowerShell + Bash**:
- `export-apps.ps1` / `export-apps.sh` → generan `.zip` (no `.tar.gz`)
- `export-repo.ps1` / `export-repo.sh` → generan `.zip` (no `.tar.gz`)
- `import-apps.ps1` / `import-apps.sh` → aceptan `.zip` y `.tar.gz`
- `import-repo.ps1` / `import-repo.sh` → aceptan `.zip` y `.tar.gz`

**Razones del cambio a ZIP**:
- ✅ Formato estándar universal (Windows + Linux + macOS)
- ✅ No requiere 7-Zip para descomprimir (soporte nativo en Windows)
- ✅ Compatible con `unzip` estándar en Unix
- ✅ Mejor compatibilidad cross-platform

✨ **Nuevos patrones excluidos** (2026-07-01):
- `bun.lock` — Archivo lock de Bun
- `package-lock.json` — Archivo lock de npm
- `yarn.lock` — Archivo lock de Yarn
- `pnpm-lock.yaml` — Archivo lock de pnpm

**Por qué**: Estos archivos se pueden regenerar con `bun install` tras la importación, reduciendo significativamente el tamaño del empaquetado sin perder funcionalidad.

---

## Estimaciones de Tamaño

### Apps Export (antes vs después)

| Escenario | Antes (con lock) | Después (sin lock) | Reducción |
|---|---|---|---|
| 5 apps típicas | ~230 MB | ~200 MB | -13% |
| 10 apps complejas | ~450 MB | ~380 MB | -15% |
| 20 apps grandes | ~900 MB | ~750 MB | -17% |

### Repo Export (antes vs después)

| Escenario | Antes (con lock) | Después (sin lock) | Reducción |
|---|---|---|---|
| Repo típico | ~550 MB | ~510 MB | -7% |
| Repo completo | ~1.2 GB | ~1.1 GB | -8% |

---

## Validación Post-Import

Después de importar, verifica que todo funciona:

```powershell
# Verificar que bun.lock se regeneró
cd C:\path\to\imported\apps\miapp
ls bun.lock
# → OK: archivo regenerado con timestamp reciente

# Verificar que las dependencias están correctas
bun install --check
# → OK: todas las dependencias instaladas correctamente
```

```bash
# Verificar que bun.lock se regeneró
cd /path/to/imported/apps/miapp
ls -lah bun.lock
# → OK: archivo regenerado con timestamp reciente

# Verificar que las dependencias están correctas
bun install --check
# → OK: todas las dependencias instaladas correctamente
```

---

## Notas de Compatibilidad

✅ **Todos los scripts**:
- PowerShell 5.1+
- Bash (Linux/macOS/WSL2)
- Compatible con x86_64 y aarch64

✅ **Lock files regenerables en**:
- Bun >=1.0.0
- Node.js + npm >=16
- Yarn >=3.0
- pnpm >=7.0

---

## Referencias

- [archive/AUDIT-PowerShell-51-Compatibility.md](archive/AUDIT-PowerShell-51-Compatibility.md) — Auditoría de compatibilidad PS 5.1 (histórico)
- [archive/FIXES-PS51-Path-Resolution.md](archive/FIXES-PS51-Path-Resolution.md) — Detalle de fixes de resolución de rutas (histórico)
- [toolchain/scripts/export-apps.ps1](../toolchain/scripts/export-apps.ps1) — Script de exportación (PowerShell)
- [toolchain/scripts/export-repo.ps1](../toolchain/scripts/export-repo.ps1) — Script de exportación repositorio (PowerShell)
- [toolchain/scripts/export-apps.sh](../toolchain/scripts/export-apps.sh) — Script de exportación (Bash)
- [toolchain/scripts/export-repo.sh](../toolchain/scripts/export-repo.sh) — Script de exportación repositorio (Bash)

---

**Conclusión**: Los scripts ahora generan archivos ZIP estándar (compatible con Windows, Linux y macOS) y excluyen automáticamente lock files regenerables, resultando en archivos más pequeños sin perder funcionalidad. Los lock files se regeneran automáticamente con `bun install` en el destino.

# Instalar y gestionar aplicaciones

> WinX tiene dos formas de instalar aplicaciones: el **WinX Store** (interfaz gráfica) y el comando **`winxos-pkg`** (terminal).

---

## 1. WinX Store

La forma más sencilla de instalar apps.

### Abrir el WinX Store

- Menú Inicio → WinX Store.
- Desde terminal: `winxos-store`.

### Buscar e instalar una app

1. Escribe el nombre en la barra de búsqueda.
2. Haz click en la app.
3. Lee la descripción, screenshots y valoraciones.
4. Clic en **"Instalar"**.
5. Confirma si el sistema lo solicita.

### Actualizar apps

WinX Store → "Actualizaciones" → "Actualizar todo" o selecciona apps individuales.

### Desinstalar desde el Store

WinX Store → "Biblioteca" → clic derecho en la app → "Desinstalar".

---

## 2. `winxos-pkg` — Gestor de paquetes por terminal

Para usuarios que prefieren la terminal. Más rápido y scriptable.

### Comandos básicos

```bash
# Buscar una aplicación
winxos-pkg search firefox

# Instalar
winxos-pkg install firefox

# Desinstalar
winxos-pkg remove firefox

# Listar apps instaladas
winxos-pkg list

# Ver información de un paquete
winxos-pkg info vscodium

# Actualizar todas las apps
winxos-pkg upgrade

# Actualizar solo una app
winxos-pkg upgrade firefox
```

### Instalar un archivo .wxpkg local

Si tienes un paquete `.wxpkg` descargado directamente:

```bash
winxos-pkg install /home/usuario/Downloads/mi-app-1.0.0-x86_64.wxpkg
```

---

## 3. Tipos de aplicaciones en WinX

| Tipo | Descripción | Cómo se instalan |
| --- | --- | --- |
| `.wxapp` | App nativa WinX (TypeScript + WinX-JR) | Store / winxos-pkg |
| `.wxpkg` | Paquete binario clásico | Store / winxos-pkg |
| Apps Win32 | Aplicaciones Windows nativas | Store / winxos-pkg (empaquetadas) |

---

## 4. Apps recomendadas para empezar

| App | Categoría | Cómo instalar |
| --- | --- | --- |
| VSCodium | Editor de código | `winxos-pkg install vscodium` |
| LibreOffice | Ofimática | `winxos-pkg install libreoffice` |
| Firefox ESR | Navegador | `winxos-pkg install firefox-esr` |
| GIMP | Edición de imágenes | `winxos-pkg install gimp` |
| VLC | Reproductor multimedia | `winxos-pkg install vlc` |
| KeePassXC | Gestor de contraseñas | `winxos-pkg install keepassxc` |
| Syncthing | Sincronización de archivos | `winxos-pkg install syncthing` |

---

## 5. Actualizar el sistema operativo

WinX actualiza el sistema operativo por separado de las apps:

```bash
# Verificar si hay actualizaciones del sistema
winxos-update check

# Descargar e instalar actualizaciones
winxos-update install

# Ver historial de actualizaciones
winxos-update history
```

O desde WinX Settings → Sistema → Actualizaciones de WinX.

Las actualizaciones se descargan de `update.winxos.eu` y se verifican con firma digital antes de instalarse. No hay actualizaciones automáticas sin tu confirmación.

---

## 6. Solucionar problemas de instalación

| Problema | Solución |
| --- | --- |
| "Paquete no encontrado" | Verifica el nombre con `winxos-pkg search nombre` |
| "Firma inválida" | El paquete puede estar corrupto, no instalar |
| "Dependencia no satisfecha" | Instala primero la dependencia indicada |
| "Espacio insuficiente" | Libera espacio en `C:\` (WinX Settings → Almacenamiento) |
| App no aparece en el Store | Busca en la pestaña "Todos" o por categoría |

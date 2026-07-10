# WinX Settings — Guía del usuario

> **Relacionado**: [apps/winxos-settings.md](../apps/winx-settings.md) (referencia técnica completa)
> **Atajo**: `Win+I`

---

## 1. Abrir Configuración

- `Win+I` — Atajo directo.
- Menú Inicio → WinX Settings (ícono ⚙️).
- Panel de notificaciones → "Todos los ajustes".

---

## 2. Apariencia

Cambia el aspecto visual de WinX.

### Cambiar tema

WinX Settings → Apariencia → Temas:

| Tema | Descripción |
| --- | --- |
| WinX Dark | Fondo oscuro, acento azul (por defecto) |
| WinX Light | Fondo claro, acento azul |
| WinX Graphite | Gris neutro |

Puedes descargar temas adicionales desde el WinX Store.

### Color de acento

El color de acento afecta a botones, barras de desplazamiento activas, selecciones y elementos de la UI. Selecciona uno de los colores predefinidos o introduce un color hexadecimal personalizado.

### Fondo de escritorio

- **Imagen**: elige una foto desde JarWinX Files.
- **Color sólido**: elige un color.
- **Presentación**: selecciona una carpeta de imágenes + intervalo.

### Transparencia y efectos

- **Transparencia de ventanas**: habilitar/deshabilitar el efecto de cristal en barras de título y taskbar.
- **Animaciones**: velocidad (rápido / normal / lento) o desactivar (recomendado en equipos lentos).

---

## 3. Pantalla

### Resolución y escala

WinX Settings → Pantalla:

1. Selecciona el monitor en el diagrama.
2. Ajusta **Resolución** al valor recomendado para tu pantalla.
3. Ajusta **Escala** si el texto se ve muy pequeño o muy grande:
   - 100% → texto estándar.
   - 125% / 150% → texto más grande (pantallas HiDPI).
   - 200% → pantallas 4K.

### Multi-monitor

Si tienes varios monitores, aparecerán como rectángulos numerados. Arrastra los rectángulos para reflejar cómo están físicamente en tu mesa.

- **Monitor principal**: selecciona el que quieres como principal.
- **Extender / Duplicar**: decide si los monitores muestran cosas distintas o lo mismo.

---

## 4. Red

### Conexión Ethernet

Si conectas un cable de red, WinX lo detecta automáticamente. WinX Settings → Red muestra el estado y la dirección IP asignada.

### Wi-Fi

WinX Settings → Red → Wi-Fi:
1. Activa el interruptor Wi-Fi.
2. Selecciona tu red en la lista.
3. Introduce la contraseña.

Para redes ocultas: "Agregar red manualmente" → introduce el nombre (SSID) y contraseña.

### Configuración avanzada (IP estática)

Clic en la red activa → "Propiedades":
- Asignación de IP: Automática (DHCP) / Manual.
- DNS: Automático / Manual (ej: `1.1.1.1` para Cloudflare).

---

## 5. Privacidad

> WinX **no envía ningún dato** a ningún servidor. Esta sección gestiona permisos locales.

### Permisos de aplicaciones

Cada app puede solicitar acceso a:

| Permiso | Descripción |
| --- | --- |
| Micrófono | Para grabar audio |
| Cámara | Para capturar vídeo |
| Contactos | Para acceder al directorio de usuarios |
| Archivos | Algunas apps solicitan acceso a carpetas específicas |

Haz click en "Micrófono" (por ejemplo) → verás la lista de apps con permiso y podrás revocarlos.

### Historial de actividad

Controla qué actividades guarda WinX localmente (archivos recientes, búsquedas). Todo se guarda solo en tu equipo.

- "Borrar historial de actividad" → elimina los archivos recientes y búsquedas guardadas.

---

## 6. Sistema

### Información del sistema

WinX Settings → Sistema → Información:
- Nombre del equipo.
- Versión de WinX.
- CPU, RAM instalada, almacenamiento.
- Arquitectura (x86-64 / aarch64).

### Cambiar nombre del equipo

WinX Settings → Sistema → Información → "Renombrar equipo" → Reinicio necesario.

---

## 7. Fecha y hora

WinX Settings → Fecha y hora:

| Ajuste | Descripción |
| --- | --- |
| Zona horaria | Selecciona tu zona horaria. El **reloj del panel** se muestra en la zona configurada. |
| Idioma / locale | Idioma del sistema y formato regional. El reloj del panel aparece en español. |
| Formato 24 horas | Muestra la hora en formato 24h en lugar de AM/PM. |

Tras configurar zona horaria e idioma, el reloj del panel se muestra correctamente en español y en tu zona local.

---

## 8. JarWinX / IA

WinX Settings → JarWinX:

| Ajuste | Descripción |
| --- | --- |
| **Autoaprendizaje** | Permite que JarWinX redacte, en reposo, borradores de nuevo conocimiento a partir de lo que no supo contestar. **Desactivado por defecto (opt-in).** |

> ⚠️ **Aprobación humana obligatoria**: aunque actives el autoaprendizaje, **nada se aplica automáticamente**. Cada borrador debe ser revisado y aprobado por ti en la vista **LearningReview** de JarWinX Intelligence. Todo el proceso es 100% local.

---

## 9. Energía

WinX Settings → Energía:

| Ajuste | Descripción |
| --- | --- |
| Plan de energía | Equilibrado / Alto rendimiento / Ahorro de energía |
| Apagar pantalla | Tiempo de inactividad antes de apagar la pantalla |
| Suspender equipo | Tiempo de inactividad antes de suspender |
| Botón de encendido | Suspender / Apagar / No hacer nada |

En portátiles: los ajustes se aplican de forma diferente con batería y con cargador.

---

## 10. Usuarios

WinX Settings → Usuarios:

### Cambiar contraseña

1. Selecciona tu usuario.
2. "Cambiar contraseña".
3. Introduce contraseña actual → nueva contraseña → confirmar.

### Añadir usuario

Requiere permisos de administrador:
1. Usuarios → "Añadir usuario".
2. Nombre de usuario + contraseña.
3. Tipo: Estándar / Administrador.

# Primeros pasos en WinX OS

## El escritorio

WinX usa un escritorio propio (Glass Design System): panel superior con
menús de la app activa, dock de aplicaciones y el **Orb de JarWinX** (la
esfera de la bandeja). Las apps del sistema incluyen: archivos
(jarwinx-files), configuración (winxos-settings), terminal, editor de texto,
calculadora, paint y editor de registro.

- `Super + A` — mostrar/ocultar JarWinX
- Clic derecho en el Orb — abrir JarWinX, pausar o esconder el asistente

## JarWinX — el asistente IA local

JarWinX ejecuta los modelos EN TU MÁQUINA (runtime local `winx-models`):
nada de lo que escribas o digas sale de tu equipo. El modelo se elige
automáticamente según tu hardware (CPU/GPU/NPU y RAM); puedes cambiarlo en
Configuración → IA.

Los modelos Qwen2.5 (0.5B / 1.5B, Apache-2.0) vienen **horneados en la ISO**:
se copian a disco durante la instalación, así que no hay descarga inicial y el
chat de Intelligence responde con un **LLM real** (no solo coincidencia AIML).
Gestiona los modelos con la CLI `winx-models`:

```bash
winx-models list             # modelos disponibles en el equipo
winx-models pull qwen2.5:1.5b # descarga un modelo adicional
winx-models default qwen2.5:1.5b # fija el modelo por defecto
```

Estado rc11: el chat de texto funciona; el modo de voz ("Hola JarWinX") está
en pruebas y puede requerir activarlo manualmente.

## Instalar aplicaciones

```bash
winxos-pkg search firefox     # busca en el Store (y en el índice local sin red)
winxos-pkg install firefox-winx
winxos-pkg list               # instaladas
winxos-pkg remove <nombre>
```

Todos los paquetes van firmados (minisign) y con hash SHA-256 verificado al
descargar. El Store de producción (`store.winxos.eu`) entra en servicio con
la v1.0 final; en los RC se usa un servidor local o mock.

## Aplicaciones Windows (Win32)

WinX ejecuta aplicaciones Windows mediante su subsistema Win32 (Wine 11 +
componentes nativos WinX). En rc11 esta capa está en integración: la lista de
apps verificadas vive en `docs/COMPAT-WIN32.md` y crecerá durante los RC.

## Actualizaciones

```bash
winxos-update check    # ¿hay nueva versión? (canales: lts / stable / beta)
winxos-update apply    # instala en la partición B y arranca en ella
winxos-update rollback # vuelve a la versión anterior
```

Si el sistema no consigue arrancar tras actualizar, vuelve solo a la
versión anterior (contador de pánico + subvolúmenes A/B).

## ¿Problemas?

- Logs del sistema: `journalctl -b`
- Sin gráficos en VM: usa el perfil VirtualBox por defecto (detección
  automática); en otras VMs prueba `noapic` como parámetro del kernel
- Reporta fallos con la plantilla de `SECURITY.md` si son de seguridad

# M1 — "Arranca un .exe"

**Hito de substrato · Capas 1–3** · Primer hito secuencial · Habilita: nada aún (base de todo)
Dependencias: WinX-NT executive, NTSYNC (kernel ≥6.10, ya en 6.18), importación Wine 11.

---

## 1. Objetivo

Un ejecutable Win32 **de consola** corre hasta el final y produce salida correcta. Sin GUI, sin gráficos — solo demostrar que la cadena `PE loader → ntdll → kernel32 → syscalls NT → executive` funciona de extremo a extremo.

Prueba de superación: un `.exe` real (no un hola-mundo trivial recompilado, sino un binario Win32 existente que use stdio, archivos y heap) ejecuta correctamente bajo WinXOS.

## 2. Qué hay que tener

### 2.1 Cargador PE/COFF (capa 2)
- Parseo de cabeceras PE, secciones, mapeo en memoria con permisos correctos.
- Resolución de imports (IAT), relocations.
- TLS callbacks, soporte básico de `__declspec(thread)`.
- Manejo del entry point y de la CRT startup.
- **MANIFEST-ONLY aplicado aquí:** ntdll/kernel32 declarados en manifest; M1 exige que el subconjunto *usado por consola* esté realmente **implementado**, no solo declarado.

### 2.2 Semántica NT mínima (capa 1)
- Object manager básico: handles, tabla de objetos por proceso.
- TEB/PEB construidos correctamente (muchas apps los leen directamente).
- **NTSYNC** para primitivas de sincronización (eventos, mutexes, semáforos) con rendimiento nativo — ya mainline en 6.18.
- Gestión de memoria virtual NT (`NtAllocateVirtualMemory` y familia).

### 2.3 DLLs de subsistema — subconjunto de consola (capa 3)
- **ntdll:** la base; syscalls NT, RTL functions (heap, strings, listas).
- **kernel32/kernelbase:** procesos, hilos, archivos (`CreateFile`/`ReadFile`/`WriteFile`), consola (`WriteConsole`), heap, env vars, time.
- Importar de Wine 11 todo lo posible; implementar/portar solo lo que el executive cambie.

## 3. Relación con el conteo de syscalls

Los 39/450 syscalls actuales se evalúan aquí por **utilidad, no por número**. M1 no requiere los 450 — requiere el subconjunto que una app de consola toca (estimado ~60–90 syscalls NT bien implementados: memoria, archivos, procesos/hilos, sincronización, info de sistema). Priorizar por frecuencia de uso real, no por orden de catálogo.

## 4. Criterios de aceptación

- [ ] Un `.exe` de consola Win32 existente arranca, ejecuta y termina con código de salida correcto.
- [ ] stdin/stdout/stderr funcionan (redirección incluida).
- [ ] E/S de archivos: crear, leer, escribir, borrar con semántica correcta (incluida case-insensitivity de rutas).
- [ ] Heap y memoria virtual estables bajo carga (sin leaks ni corrupción en ejecución prolongada).
- [ ] Sincronización vía NTSYNC verificada (multihilo correcto).
- [ ] **Validado en hardware real**, no solo QEMU, antes de cerrar el hito.

## 5. Riesgos

- **La trampa manifest ↔ implementación.** M1 es el primer punto donde "declarado en catálogo" choca con "¿realmente corre?". Es el test de realidad del enfoque MANIFEST-ONLY. Vigilar cada DLL: ¿está implementada la superficie que esta app toca, o solo declarada?
- **Divergencia con Wine por el executive propio.** Donde WinX-NT cambia semántica respecto a la traducción de Wine, el código importado puede no encajar. Mapear esas divergencias explícitamente.
- **Estabilidad > cobertura.** Mejor 70 syscalls sólidos que 200 frágiles. Un crash intermitente en M1 envenena todo lo de arriba.

## 6. Estado estimado y siguiente paso

Probablemente cerca, dada la importación de Wine 11 en curso. Siguiente acción concreta: definir el binario de consola "canónico" de prueba (uno real, no sintético) y listar exactamente qué syscalls/DLL-exports toca, para medir M1 contra un objetivo cerrado en vez de contra "450 syscalls".

→ Una vez verde M1, el siguiente es **M2 ("Una ventana real")**, que desbloquea la primera fase diferenciadora (D1).

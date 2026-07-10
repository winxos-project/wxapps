# D4 — Sandboxing por Capacidades de apps Win32

**Fase de diferenciación · Capas 1–6 (transversal)** · Habilitada por hito **M3**
Dependencias: WinX-NT executive, modelo de capacidades AKI (K0/K1/K2), namespaces/seccomp del kernel Linux 6.18.

---

## 1. Problema

Las apps Win32 son notoriamente sobre-privilegiadas. El modelo de seguridad de Windows clásico (tokens, ACLs, UAC) es débil en la práctica: una app de escritorio típica corre con acceso amplio al sistema de archivos del usuario, registro, red y otros procesos. Malware y apps abandonware heredan ese poder.

WinXOS, al mediar el subsistema Win32 *y* correr sobre un kernel Linux moderno, puede confinar cada app Win32 **mejor de lo que Windows lo hace** — sin que la app lo note.

## 2. Objetivo

Que cada app Win32 corra bajo un **perfil de capacidades por defecto deny**, donde solo se concede lo que necesita:

- Acceso a FS limitado a su propio sandbox + rutas concedidas explícitamente.
- Red según política (deny por defecto, allow-list por app).
- Sin acceso a otros procesos ni al estado global del sistema salvo concesión.
- Las acciones que la app intenta vía syscalls NT se filtran contra su perfil.

El modelo de capacidades reutiliza la misma clasificación **K0/K1/K2** que gobierna AKI — coherencia conceptual en todo el SO: tanto las herramientas de IA como las apps legacy se rigen por el mismo lenguaje de confianza.

## 3. Arquitectura

```
app Win32  ──syscall NT──►  WinX-NT executive
                                  │  consulta perfil de capacidades de la app
                                  ▼
                         ¿concedido por política?  ── no ──►  deny + audit
                                  │ sí
                                  ▼
                         syscall Linux (en namespace confinado)
```

### 3.1 Doble confinamiento

D4 opera en dos niveles que se refuerzan:

1. **Nivel NT (semántico):** el WinX-NT executive filtra syscalls NT contra el perfil — p. ej. denegar `NtOpenProcess` sobre procesos ajenos, restringir `NtCreateFile` a rutas permitidas. Esto confina con semántica que la app entiende.
2. **Nivel Linux (mecánico):** debajo, cada app Win32 corre en namespaces (mount, net, pid, user) + seccomp-bpf. Aunque algo evada el filtro NT, el kernel lo contiene. Defensa en profundidad.

### 3.2 Perfiles de capacidades

Cada app tiene un perfil declarativo (análogo al manifest de capacidad de un `.wxapp`, extendido para apps Win32 importadas):

- **Generado por defecto:** deny-all + un set mínimo común (leer sus propios binarios, su sandbox).
- **Refinado por uso:** modo aprendizaje opcional que observa qué pide la app y propone un perfil ajustado (con revisión del usuario).
- **Concedido explícitamente:** rutas, red, dispositivos que el usuario autoriza, mapeados a K1/K2 según sensibilidad.

### 3.3 Cruce con D2 (crítico)

Cuando JarWinX pilota una app vía D2, la app pilotada **sigue confinada por D4**. El control por IA NO eleva privilegios de la app: JarWinX puede accionar sus botones, pero la app no gana acceso que su perfil no le da. Esto cierra el vector obvio ("usa la IA para que la app haga lo que no puede"). La capacidad del *agente* (K*) y la capacidad de la *app* (perfil D4) son ortogonales y ambas deben permitir la acción.

## 4. Componentes a registrar (catálogo)

- `winxos-capability-broker` — evaluador de perfiles de capacidades para apps Win32 (puede ser parte del executive o servicio adjunto).
- `winxos-win32-sandbox` — orquestador de namespaces/seccomp por app Win32.
- `@winxos/capability-profile` — esquema declarativo de perfiles (extensión del modelo `.wxapp`).

## 5. Criterios de aceptación

- [ ] Una app Win32 lanzada sin concesiones no puede leer fuera de su sandbox ni abrir red.
- [ ] Conceder una ruta específica permite solo esa ruta; el resto sigue denegado.
- [ ] Un intento de la app de abrir otro proceso es denegado y auditado a nivel NT.
- [ ] Aunque se evada el filtro NT, el namespace/seccomp del kernel contiene la app.
- [ ] Una app pilotada por JarWinX (D2) no excede su perfil de capacidades.

## 6. Riesgos

- **Apps que rompen al ser confinadas:** muchas apps legacy asumen acceso amplio y fallan de formas opacas cuando se les niega. Necesario buen diagnóstico ("la app pidió X, fue denegada") y el modo aprendizaje para construir perfiles viables.
- **Equilibrio usabilidad/seguridad:** demasiada fricción de permisos = experiencia tipo "UAC infinito". El modelo K0/K1/K2 debe calibrarse para que lo común (K0) sea silencioso y solo lo sensible pida confirmación.
- **Complejidad de implementación:** el doble confinamiento NT+Linux es potente pero costoso. Priorizar el nivel Linux (namespaces/seccomp) primero — da el 80% de la contención con tecnología madura del kernel — y refinar el filtro NT después.

## 7. Por qué esto suma a la tesis

D4 completa la frase del proyecto: las apps de Windows de siempre, en WinXOS, son **más seguras** (D3 + D4), **más bonitas** (D1) y **operables por IA** (D2) de lo que nunca fueron en Windows. D4 es la pata de "más seguras" en lo que respecta a *comportamiento*; D3 lo es en lo que respecta a *datos*.

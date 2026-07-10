# D3 — Crypto / ZPM Transparente para apps Win32

**Fase de diferenciación · Capa 5 (FS/almacenamiento)** · Habilitada por hito **M3**
Dependencias: ADR-0091 (LEP v1.0), `winxos-crypto-provider`, ZPM, `/etc/winxos/crypto-policy.json`.
**Bloqueante:** review de seguridad ADR-0091 §8.3.

---

## 1. Problema

Las apps Win32 legacy fueron escritas en una era sin amenazas modernas: escriben datos en claro a `C:\`, guardan secretos en archivos planos, no conocen cifrado en reposo. No se pueden recompilar ni parchear una a una.

Pero en WinXOS, la app Win32 no habla con un disco real — habla con un **sistema de archivos virtualizado** que el subsistema Win32 media. Eso es exactamente el punto de inserción para imponer cifrado **sin que la app lo sepa**.

## 2. Objetivo

Que cualquier app Win32 obtenga **cifrado en reposo de grado moderno gratis**, gobernado por la Layered Encryption Policy (LEP) de ADR-0091:

- La app cree que escribe plaintext a `C:\Users\...\datos.db`.
- WinXOS, vía `WinXCryptoProvider`, cifra de forma transparente según la política de `/etc/winxos/crypto-policy.json`.
- En **Zero-Plaintext Mode (ZPM)**, ningún byte de esa app toca almacenamiento persistente sin cifrar.

Resultado: apps legacy con seguridad post-cuántica y crypto-agility que sus autores nunca implementaron.

## 3. Arquitectura

```
app Win32  ──escribe "plaintext"──►  capa FS del subsistema Win32 (drive C:)
                                          │
                                          ▼
                                 WinXCryptoProvider (crypto-agility)
                                          │  algoritmo según crypto-policy.json
                                          ▼
                                 almacenamiento real (cifrado)
```

### 3.1 Punto de inserción

El mapeo de letras de unidad (capa 5) ya traduce `C:\` a un backing store real de Linux. D3 inserta `WinXCryptoProvider` en ese punto de traducción:

- **Cifrado a nivel de archivo:** cada archivo escrito por la app se cifra con una clave derivada según política. Permite granularidad y borrado criptográfico por archivo.
- **Cifrado a nivel de volumen:** el drive `C:\` entero respaldado por un volumen VeraCrypt (`vault.volume.*`). Más simple, menos granular.

La política decide cuál aplica por ruta/app. La elección NO la hace la app.

### 3.2 Integración con LEP / crypto-policy.json

`crypto-policy.json` es el registro de algoritmos (ADR-0091). D3 lo consulta para:

- Algoritmo simétrico en reposo (resistente a Grover's por tamaño de clave).
- KDF y gestión de claves.
- Cuándo exigir ZPM (apps/rutas marcadas como sensibles).

Crypto-agility significa que migrar de algoritmo no toca la app: se cambia la política y el provider re-cifra.

### 3.3 ZPM aplicado a Win32

En ZPM, el subsistema Win32 **rechaza** cualquier ruta de escritura que evada el provider (p. ej. memoria mapeada a archivo sin cifrar, archivos temporales). Esto requiere auditar las rutas de E/S del subsistema, no solo el FS principal — las apps legacy fugan datos por `%TEMP%`, swap y memory-mapped files.

## 4. Componentes a registrar (catálogo)

Reutiliza los ya registrados en ADR-0091 (`winxos-crypto-provider`, VeraCrypt, `@winxos/signal-protocol`, `@winxos/simplex-adapter`). Nuevos para D3:

- `winxos-win32-fs-crypto` — interposición de cifrado en la capa FS del subsistema Win32.
- Declarar el binding de las herramientas `crypto.*` / `vault.volume.*` existentes al contexto de drives Win32.

## 5. Criterios de aceptación

- [ ] Una app Win32 escribe un archivo a `C:\`; en disco real el contenido está cifrado.
- [ ] La misma app lee su archivo y obtiene plaintext correcto (round-trip transparente).
- [ ] En ZPM, un intento de escritura que evade el provider es bloqueado y auditado.
- [ ] Cambiar el algoritmo en `crypto-policy.json` no requiere tocar la app.
- [ ] Cobertura de fugas: `%TEMP%`, memory-mapped files y swap del proceso Win32 también protegidos.

## 6. Riesgos

- **Bloqueado por §8.3.** D3 no debe declararse listo hasta que el review de seguridad de ADR-0091 apruebe. No saltarse esto.
- **Rendimiento:** cifrado por archivo en el camino caliente de E/S puede penalizar apps que hacen mucho I/O pequeño. Medir; considerar cifrado de volumen para esos casos.
- **Compatibilidad de apps que asumen plaintext en disco:** algunas apps validan checksums o comparten archivos con herramientas externas esperando plaintext. Documentar el modelo de exposición (¿el archivo cifrado es visible/compartible fuera de WinXOS?).
- **Gestión de claves:** el punto débil de todo cifrado transparente. Quién custodia las claves, cómo sobreviven a reinstalación, recuperación. Remitir a LEP.

## 7. Relación con otras fases

D3 + D4 forman el par de seguridad: D3 protege los **datos** de la app legacy; D4 confina lo que la app **puede hacer**. Juntas convierten apps sobre-privilegiadas e inseguras de los 2000 en ciudadanos razonablemente seguros de un SO moderno — sin tocar su código.

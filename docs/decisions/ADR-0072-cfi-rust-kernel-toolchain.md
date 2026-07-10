# ADR-0072: CFI ⊥ Rust-for-Linux y toolchain del kernel AKI

- **Estado**: aceptado (2026-06-18, aprobación §8.3 concedida — afecta endurecimiento de memoria)
- **Tier afectado**: 0
- **Autores**: @maintainers-kernel
- **Fecha**: 2026-06-18

## Contexto

Para ejecutar el broker AKI dentro del kernel (Rust-for-Linux, ADR-0010) se necesita
`CONFIG_RUST=y`. En el kernel 6.18 con **rustc 1.85**, `init/Kconfig` declara
`config RUST … depends on !CFI || HAVE_CFI_ICALL_NORMALIZE_INTEGERS_RUSTC`: rustc 1.85 **no**
ofrece `-Zsanitizer-cfi-normalize-integers`, por lo que habilitar `CONFIG_RUST` hace que
`olddefconfig` **descarte `CONFIG_CFI_CLANG`**. Esto crea una tensión directa con
[ADR-0025](ADR-0025-memory-hardening-cfi-mte.md) y la política de hardening (CFI obligatorio).
Además el árbol fija toolchain: **rustc 1.85** (1.79 rechazado por `-Zpatchable-function-entry`),
**bindgen-cli 0.69.4** (0.66 de Debian panica `InteriorNul`), `rust-src` del toolchain exacto.

## Decisión

1. Se reconoce y documenta que **kCFI y Rust-in-kernel son mutuamente excluyentes** con la
   toolchain actual (rustc 1.85). No es un bug del build: es una restricción upstream.
2. La resolución preferida es **mover el broker AKI a userspace** ([ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md)),
   lo que permite **recuperar `CONFIG_CFI_CLANG=y`** en el kernel.
3. Mientras exista código Rust in-tree, el fallback **sin kCFI** es aceptable de forma
   acotada (ADR-0025 lo contempla); `CALL_PADDING` sí se mantiene (rustc 1.85 lo soporta).
4. **Toolchain del kernel AKI congelada**: rustc 1.85, bindgen-cli 0.69.4, rust-src 1.85.
   Recuperar CFI+Rust simultáneo requiere un rustc con normalización de enteros CFI.

## Alternativas consideradas

### Alternativa A — Mantener AKI in-kernel sin CFI
- Pros: latencia mínima, primitivas kernel-verified.
- Contras: viola ADR-0025 (CFI obligatorio); superficie de ataque mayor en Ring 0.
- Descartada como estado final: se prefiere 0071 (userspace).

### Alternativa B — Subir rustc a una versión con CFI-normalize
- Pros: recupera CFI+Rust juntos.
- Contras: aún no disponible/validado para el árbol 6.18; riesgo de regresiones.
- Aplazada: reabrir cuando exista toolchain validada.

## Consecuencias

### Positivas
- Decisión de seguridad explícita y trazable; deja de vivir solo en NOTAS-INGENIERIA.md §9.24/9.25.

### Negativas / riesgos
- Ventana sin kCFI si se ejecuta Rust in-kernel antes de completar 0071.

### Acciones derivadas
- [x] Aprobación §8.3 concedida (2026-06-18).
- [ ] Completar la migración del broker a userspace (ADR-0071) → re-habilitar `CONFIG_CFI_CLANG=y`.
- [ ] Vigilar disponibilidad de rustc con `-Zsanitizer-cfi-normalize-integers`.

## Verificación

- `scripts/config --state CFI_CLANG` y `make rustavailable` documentados en la build.
- CI: gate que falle si se publica kernel de release con Rust in-kernel **y** CFI desactivado
  sin excepción aprobada.

## Referencias

- ADRs relacionados: ADR-0010, ADR-0025, ADR-0052, ADR-0071
- NOTAS-INGENIERIA.md §9.24, §9.25

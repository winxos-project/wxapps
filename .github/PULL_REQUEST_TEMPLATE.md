<!-- WinX Pull Request -->

## Resumen

<!-- 1-3 frases: qué cambia y por qué -->

## Tier afectado

- [ ] Tier 0 — kernel / WinX-NT / AKI / HAL
- [ ] Tier 1 — sistema base (ntdll, csrss, init, libc, pkg…)
- [ ] Tier 2 — desktop
- [ ] Tier 3 — servicios (JarWinX…)
- [ ] Tier 4 — addons
- [ ] Infra externa (Store / Update server)
- [ ] Documentación / toolchain / CI

## Fase del [ROADMAP](../ROADMAP.md)

- Fase: _<número>_

## Multi-arquitectura

- [ ] Build verificado en **x86_64**
- [ ] Build verificado en **aarch64**
- [ ] No aplica (cambio puramente documental / build script host)

## Privacidad

- [ ] Sin nuevos endpoints de red salientes
- [ ] Sin telemetría / analytics / crash reporting
- [ ] Sin acceso a HWID / MAC / serial hardware
- [ ] Si alguno marcado arriba es FALSO → añadir justificación + ADR

## Licencia

- [ ] Headers SPDX correctos en archivos nuevos
- [ ] Dependencias nuevas (si las hay) son OSI-approved y registradas en [06_Fuentes_OSS.md](../docs/06_Fuentes_OSS.md)

## Tests

- [ ] Tests añadidos / modificados
- [ ] CI verde

## Referencias

- Issue: #
- ADR: `docs/decisions/ADR-XXXX-…md`

## Checklist agente IA (si aplica)

- [ ] He leído `.github/PROJECT-GUIDELINES.md`
- [ ] He leído el doc de tier afectado (`0N_*.md`)
- [ ] Cambios mínimos (no refactor fuera de scope)
- [ ] No he tocado archivos de la lista §8.3 de PROJECT-GUIDELINES sin aprobación humana
- [ ] He actualizado [PROGRESS.md](../PROGRESS.md) si aplica

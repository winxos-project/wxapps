# winx-mail


## Estado (2026-07)

✅ **Cliente JMAP implementado (funcional).** Capa JMAP en TypeScript (RFC 8620/8621):
descubrimiento de sesión, sobre `using`/`methodCalls`/`methodResponses` con
back-references, correo (`mail.ts`), cifrado (`crypto.ts`) y transporte inyectable
(`transport.ts`). La red es **opt-in** (ADR-0003): el transporte pasa por el broker
de privacidad del host. UI `.wxapp` con carpetas, lista, y saneo de HTML con imágenes
remotas bloqueadas por defecto (`sanitizeHtml.ts`). Tests en `tests/`.

**Pendiente**: envío/SMTP y persistencia local. Ver ADR-0068 (Tier 4 opt-in).

## Estructura
`wxapp.toml` · `manifest.toml` · `index.html` · `src/main.tsx` (entry) ·
`src/App.tsx` (UI) · `src/model.ts` · `src/sanitizeHtml.ts` ·
`src/jmap/{client,crypto,mail,transport}.ts` · `tests/{jmap,mail}.test.ts` · `icons/`.

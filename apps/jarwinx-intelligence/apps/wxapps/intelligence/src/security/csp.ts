// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * CSP hardening (M7.6) — Content-Security-Policy estricta para producción.
 *
 * En desarrollo (Vite HMR) la política se relaja para permitir el dev server. En
 * producción servida por JarWinX Server, la CSP la aplica el servidor vía headers;
 * esta función produce la cadena canónica (deny-all + allowlist mínima) — ADR-0003.
 */

export interface CspOptions {
  /** Modo desarrollo: relaja connect-src/style-src para HMR. */
  dev?: boolean;
  /** Orígenes extra permitidos en connect-src (p.ej. el JarWinX Server local). */
  connectSrc?: string[];
}

/** Construye la cadena Content-Security-Policy. */
export function buildCsp(opts: CspOptions = {}): string {
  const self = "'self'";
  const directives: Record<string, string[]> = {
    "default-src": [self],
    "script-src": [self],
    // MUI/emotion inyectan estilos en runtime → 'unsafe-inline' en style-src es
    // necesario incluso en producción; se compensa con script-src estricto.
    "style-src": [self, "'unsafe-inline'"],
    "img-src": [self, "data:"],
    "font-src": [self, "data:"],
    "connect-src": [self, ...(opts.connectSrc ?? [])],
    "object-src": ["'none'"],
    "base-uri": [self],
    "frame-ancestors": ["'none'"],
    "form-action": [self],
  };

  if (opts.dev) {
    directives["connect-src"]?.push("ws:", "http://localhost:*");
    directives["script-src"]?.push("'unsafe-inline'", "'unsafe-eval'");
  }

  return Object.entries(directives)
    .map(([k, v]) => `${k} ${v.join(" ")}`)
    .join("; ");
}

/** Cabeceras de seguridad recomendadas (además de CSP). */
export function securityHeaders(opts: CspOptions = {}): Record<string, string> {
  return {
    "Content-Security-Policy": buildCsp(opts),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "geolocation=(), microphone=(self), camera=()",
  };
}

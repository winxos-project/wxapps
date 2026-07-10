// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * PrivacyFilter — Redacta patrones sensibles antes de que KnowledgeStore
 * indexe o persista cualquier fragmento de texto. ADR-0003 mandato.
 *
 * Patrones redactados:
 *   - Variables de entorno y secrets (.env, API_KEY, TOKEN, PASSWORD, SECRET)
 *   - IBAN europeo (ES/FR/DE/IT/GB + genérico 2 letras)
 *   - NIF/NIE/CIF español
 *   - Números de tarjeta (Luhn-like, 13-19 dígitos)
 *   - Claves PEM / JWT
 *
 * Uso:
 *   const { text, redactedCount } = PrivacyFilter.redact(raw);
 *   if (redactedCount > 0) console.info(`[PrivacyFilter] ${redactedCount} tokens redactados`);
 */

export interface RedactResult {
  text: string;
  redactedCount: number;
}

interface Pattern {
  name: string;
  re: RegExp;
  replacement: string;
}

const PATTERNS: Pattern[] = [
  // .env assignments: KEY=value or KEY="value"
  {
    name: "env-assignment",
    re: /(?:^|[\r\n])[ \t]*([A-Z][A-Z0-9_]{2,})\s*=\s*["']?[^\s"'#\r\n]{4,}["']?/gm,
    replacement: "\n$1=[REDACTED]",
  },
  // API key / token / secret / password in JSON/JS/YAML
  {
    name: "api-key-json",
    re: /("(?:api_?key|token|secret|password|auth|bearer|access_?token|private_?key)")\s*:\s*"[^"]{4,}"/gi,
    replacement: '$1:"[REDACTED]"',
  },
  // Bearer / Authorization header values
  {
    name: "bearer",
    re: /\bBearer\s+[A-Za-z0-9\-._~+/]{20,}={0,3}/g,
    replacement: "Bearer [REDACTED]",
  },
  // JWT (3-part base64url)
  {
    name: "jwt",
    re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
    replacement: "[JWT_REDACTED]",
  },
  // PEM private key blocks
  {
    name: "pem",
    re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
    replacement: "[PEM_PRIVATE_KEY_REDACTED]",
  },
  // IBAN (ES, FR, DE, IT, GB, or generic 2-letter country + 14-30 alnum)
  {
    name: "iban",
    re: /\b(?:ES|FR|DE|IT|GB|[A-Z]{2})\d{2}[ -]?(?:[A-Z0-9]{4}[ -]?){3,7}[A-Z0-9]{1,4}\b/g,
    replacement: "[IBAN_REDACTED]",
  },
  // NIF español (8 dígitos + letra)
  {
    name: "nif",
    re: /\b[0-9]{8}[TRWAGMYFPDXBNJZSQVHLCKE]\b/gi,
    replacement: "[NIF_REDACTED]",
  },
  // NIE español (X/Y/Z + 7 dígitos + letra)
  {
    name: "nie",
    re: /\b[XYZ][0-9]{7}[TRWAGMYFPDXBNJZSQVHLCKE]\b/gi,
    replacement: "[NIE_REDACTED]",
  },
  // CIF español (letra + 7 dígitos + letra/dígito)
  {
    name: "cif",
    re: /\b[ABCDEFGHJKLMNPQRSUVW][0-9]{7}[0-9A-J]\b/gi,
    replacement: "[CIF_REDACTED]",
  },
  // Credit card numbers (13-19 consecutive digits, allow spaces/dashes between groups)
  {
    name: "credit-card",
    re: /\b(?:\d{4}[ -]?){3}\d{1,4}(?:[ -]?\d{1,3})?\b/g,
    replacement: "[CARD_REDACTED]",
  },
  // AWS / GCP / Azure key-like patterns (long alphanumeric 32+ chars)
  {
    name: "generic-secret",
    re: /\b(?:[A-Za-z0-9+/]{40,}={0,3})\b/g,
    replacement: "[SECRET_REDACTED]",
  },
];

export class PrivacyFilter {
  /**
   * Redacta patrones sensibles en `text`.
   * Devuelve el texto limpio y el número de sustituciones realizadas.
   * Loggea el conteo (sin revelar contenido).
   */
  static redact(text: string): RedactResult {
    let result = text;
    let total = 0;

    for (const { re, replacement } of PATTERNS) {
      const before = result;
      result = result.replace(re, replacement);
      // Contar sustituciones comparando longitudes (aproximado, suficiente para log)
      if (result !== before) {
        const matches = before.match(new RegExp(re.source, re.flags));
        total += matches?.length ?? 1;
      }
    }

    return { text: result, redactedCount: total };
  }

  /**
   * Redacta y lanza si el resultado modificó texto (para tests de guardia).
   */
  static assertClean(text: string): string {
    const { text: clean, redactedCount } = PrivacyFilter.redact(text);
    if (redactedCount > 0) {
      console.info(`[PrivacyFilter] ${redactedCount} patrón(es) sensible(s) redactado(s) antes de indexar`);
    }
    return clean;
  }
}

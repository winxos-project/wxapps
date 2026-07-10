// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `pathValidator` — validador anti path-traversal para tools L2/L3 (M3.10).
 *
 * Las tools L2/L3 que aceptan rutas de fichero en sus argumentos deben
 * validarlas antes de invocar el backend AKI, para evitar que un LLM alucinado
 * o un prompt injection puedan leer/escribir fuera del directorio permitido.
 *
 * Módulo puro: sin IO, testeable directamente.
 */

// ── Resultado de validación ───────────────────────────────────────────────────

export interface PathValidationResult {
  ok: boolean;
  /** Ruta normalizada si `ok === true`. */
  normalized?: string;
  /** Razón del fallo si `ok === false`. */
  reason?: string;
}

// ── Opciones ──────────────────────────────────────────────────────────────────

export interface PathValidatorOptions {
  /**
   * Lista de directorios raíz permitidos.
   * Las rutas de los argumentos deben estar bajo uno de estos prefijos.
   * Ejemplo: ["~/Documents/intelligence", "~/Downloads"]
   */
  allowedRoots: string[];
  /**
   * Si `true`, se bloquean componentes con puntos dobles (`..`) incluso antes
   * de la normalización. Default: `true`.
   */
  denyDotDot?: boolean;
  /**
   * Si `true`, se bloquean rutas absolutas que empiecen por `/` o `C:\`.
   * Default: `false` (las rutas absolutas se permiten si están bajo allowedRoots).
   */
  denyAbsolute?: boolean;
}

// ── Constantes ────────────────────────────────────────────────────────────────

/** Segmentos de path maliciosos conocidos. */
const DANGEROUS_SEGMENTS = [
  "..",
  "~root",
  "/etc",
  "/proc",
  "/sys",
  "/dev",
  "C:\\Windows",
  "C:\\System32",
];

/** Caracteres nulos o de control que nunca deben aparecer en una ruta. */
const NULL_CHAR_RE = /[\x00-\x1f\x7f]/;

// ── Normalización básica sin Node.js path ─────────────────────────────────────

/**
 * Normaliza una ruta eliminando segmentos redundantes (`.`, `..`) y separadores
 * dobles. Compatible con rutas POSIX y Windows (se unifican a `/`).
 *
 * IMPORTANTE: Esta función es una normalización _básica_ — no resuelve
 * symlinks. Para producción con paths del SO se usa `fs.realpath` via AKI
 * después de validar.
 */
export function normalizePath(rawPath: string): string {
  // Unificar separadores
  let p = rawPath.replace(/\\/g, "/").trim();
  // Expandir ~ si es el prefijo
  if (p.startsWith("~/")) {
    p = `$HOME/${p.slice(2)}`;
  }
  // Eliminar segmentos `.` y resolver `..`
  const parts = p.split("/");
  const resolved: string[] = [];
  for (const part of parts) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  const isAbsolute = rawPath.startsWith("/") || rawPath.match(/^[A-Za-z]:\//);
  return (isAbsolute ? "/" : "") + resolved.join("/");
}

// ── Validador principal ───────────────────────────────────────────────────────

/**
 * Valida una ruta de argumento de tool antes de pasarla al backend AKI.
 *
 * @param rawPath Ruta recibida del LLM o del usuario.
 * @param opts Opciones de la política de validación.
 */
export function validatePath(
  rawPath: string,
  opts: PathValidatorOptions
): PathValidationResult {
  const denyDotDot = opts.denyDotDot ?? true;

  // 1. Rechazar strings vacíos
  if (!rawPath || rawPath.trim() === "") {
    return { ok: false, reason: "La ruta está vacía." };
  }

  // 2. Rechazar caracteres de control / null bytes
  if (NULL_CHAR_RE.test(rawPath)) {
    return { ok: false, reason: "La ruta contiene caracteres de control." };
  }

  // 3. Rechazo rápido de `..` antes de normalizar
  if (denyDotDot && (rawPath.includes("../") || rawPath.includes("..\\") || rawPath.endsWith(".."))) {
    return { ok: false, reason: 'La ruta contiene segmentos ".." (path traversal).' };
  }

  // 4. Rechazar segmentos peligrosos conocidos
  for (const dangerous of DANGEROUS_SEGMENTS) {
    if (rawPath.toLowerCase().includes(dangerous.toLowerCase())) {
      return {
        ok: false,
        reason: `La ruta contiene un segmento bloqueado: "${dangerous}".`,
      };
    }
  }

  // 5. Rechazar rutas absolutas si así se configura
  if (opts.denyAbsolute) {
    if (rawPath.startsWith("/") || /^[A-Za-z]:[/\\]/.test(rawPath)) {
      return { ok: false, reason: "Las rutas absolutas no están permitidas." };
    }
  }

  // 6. Normalizar y comprobar que está bajo un allowedRoot
  const normalized = normalizePath(rawPath);
  const underAllowed = opts.allowedRoots.some((root) => {
    const normalizedRoot = normalizePath(root);
    return normalized.startsWith(normalizedRoot);
  });

  if (!underAllowed) {
    return {
      ok: false,
      reason: `La ruta "${normalized}" está fuera de los directorios permitidos.`,
    };
  }

  return { ok: true, normalized };
}

/**
 * Valida todos los argumentos de tipo string de una invocación de tool que
 * podrían representar rutas. Útil como validación bulk de un `Record<string,unknown>`.
 *
 * @param args Argumentos de la tool.
 * @param pathArgKeys Claves que contienen rutas (ej: ["path", "sourcePath"]).
 * @param opts Opciones del validador.
 */
export function validateToolArgs(
  args: Record<string, unknown>,
  pathArgKeys: string[],
  opts: PathValidatorOptions
): PathValidationResult {
  for (const key of pathArgKeys) {
    const raw = args[key];
    if (typeof raw !== "string") continue;
    const result = validatePath(raw, opts);
    if (!result.ok) {
      return {
        ok: false,
        reason: `Argumento "${key}": ${result.reason ?? "ruta inválida"}`,
      };
    }
  }
  return { ok: true };
}

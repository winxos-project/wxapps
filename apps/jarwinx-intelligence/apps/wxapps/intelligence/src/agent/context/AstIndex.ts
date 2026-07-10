// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * AstIndex (M4.2) — índice de símbolos de código.
 *
 * El parser AST se **inyecta** (`AstParser`): en producción, `web-tree-sitter`
 * (WASM) con grammars TS/JS/Python/Rust/Java/C/C++/Go; por defecto, un
 * `RegexAstParser` puro que cubre los lenguajes habituales sin WASM y mantiene la
 * lógica testeable. Expone `definitions(path)`, `references(symbol)` y
 * `outline(path)` (M4.6) para alimentar las tools `ast.*` (M4.7).
 */

export type SymbolKind =
  | "function"
  | "class"
  | "method"
  | "variable"
  | "interface"
  | "type"
  | "struct"
  | "enum"
  | "other";

export interface AstSymbol {
  name: string;
  kind: SymbolKind;
  /** Línea (1-based) donde se declara. */
  line: number;
}

export interface AstReference {
  path: string;
  line: number;
}

/** Parser AST inyectable. */
export interface AstParser {
  /** Lenguajes soportados (claves de `langForPath`). */
  languages(): string[];
  /** Extrae las definiciones de símbolos de un fichero. */
  parse(code: string, lang: string): AstSymbol[];
}

// ── Detección de lenguaje por extensión (M4.5) ───────────────────────────────────

const EXT_LANG: Record<string, string> = {
  ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript",
  py: "python", rs: "rust", java: "java", c: "c", h: "c", cpp: "cpp", cc: "cpp",
  hpp: "cpp", go: "go", md: "markdown", json: "json", toml: "toml",
};

export function langForPath(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return EXT_LANG[ext] ?? "text";
}

// ── RegexAstParser (default, sin WASM) ───────────────────────────────────────────

const PATTERNS: Array<{ kind: SymbolKind; re: RegExp; langs?: string[] }> = [
  { kind: "function", re: /(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/ },
  { kind: "function", re: /(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(/ },
  { kind: "class", re: /(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/ },
  { kind: "interface", re: /(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)/ },
  { kind: "type", re: /(?:export\s+)?type\s+([A-Za-z_$][\w$]*)\s*=/ },
  { kind: "function", re: /def\s+([A-Za-z_][\w]*)\s*\(/, langs: ["python"] },
  { kind: "class", re: /class\s+([A-Za-z_][\w]*)/, langs: ["python"] },
  { kind: "function", re: /(?:pub\s+)?fn\s+([A-Za-z_][\w]*)/, langs: ["rust"] },
  { kind: "struct", re: /(?:pub\s+)?struct\s+([A-Za-z_][\w]*)/, langs: ["rust"] },
  { kind: "enum", re: /(?:pub\s+)?enum\s+([A-Za-z_][\w]*)/, langs: ["rust"] },
];

export class RegexAstParser implements AstParser {
  languages(): string[] {
    return ["typescript", "javascript", "python", "rust", "java", "c", "cpp", "go"];
  }
  parse(code: string, lang: string): AstSymbol[] {
    const symbols: AstSymbol[] = [];
    const lines = code.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? "";
      for (const p of PATTERNS) {
        if (p.langs && !p.langs.includes(lang)) continue;
        const m = line.match(p.re);
        if (m && m[1]) {
          symbols.push({ name: m[1], kind: p.kind, line: i + 1 });
          break; // un símbolo por línea
        }
      }
    }
    return symbols;
  }
}

// ── AstIndex ─────────────────────────────────────────────────────────────────────

interface IndexedFile {
  lang: string;
  code: string;
  symbols: AstSymbol[];
}

export class AstIndex {
  private readonly files = new Map<string, IndexedFile>();
  private readonly parser: AstParser;

  constructor(parser: AstParser = new RegexAstParser()) {
    this.parser = parser;
  }

  /** Indexa (o reindexa) un fichero. */
  index(path: string, code: string, lang = langForPath(path)): AstSymbol[] {
    const symbols = this.parser.parse(code, lang);
    this.files.set(path, { lang, code, symbols });
    return symbols;
  }

  /** Elimina un fichero del índice. */
  remove(path: string): void {
    this.files.delete(path);
  }

  get size(): number {
    return this.files.size;
  }

  /** Definiciones de símbolos de un fichero (M4.6). */
  definitions(path: string): AstSymbol[] {
    return this.files.get(path)?.symbols.map((s) => ({ ...s })) ?? [];
  }

  /** Esquema/outline ordenado de un fichero (M4.6). */
  outline(path: string): AstSymbol[] {
    return this.definitions(path).sort((a, b) => a.line - b.line);
  }

  /**
   * Referencias a un símbolo por nombre en todos los ficheros indexados (M4.6).
   * Búsqueda por límite de palabra; incluye la propia definición.
   */
  references(symbol: string): AstReference[] {
    const refs: AstReference[] = [];
    const re = new RegExp(`\\b${escapeRegExp(symbol)}\\b`);
    for (const [path, file] of this.files) {
      const lines = file.code.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (re.test(lines[i] ?? "")) refs.push({ path, line: i + 1 });
      }
    }
    return refs;
  }

  /** Lista de ficheros indexados. */
  indexedPaths(): string[] {
    return [...this.files.keys()];
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ── MockAstParser (tests) ────────────────────────────────────────────────────────

export class MockAstParser implements AstParser {
  constructor(private readonly canned: AstSymbol[] = []) {}
  languages(): string[] {
    return ["typescript"];
  }
  parse(): AstSymbol[] {
    return this.canned.map((s) => ({ ...s }));
  }
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * AuditLog — Registro append-only con hash-chain BLAKE2s.
 * Implementa el mandato de ADR-0005 §4 y ADR-0050 para el componente userspace.
 *
 * Cada entrada JSON ocupa una línea:
 *   { ts, chatId, tool, trustLevel, argsHash, resultHash, prevHash, entryHash }
 *
 * La cadena de hashes previene la alteración retroactiva sin detección.
 * La función `audit:verify` (script Bun) valida la cadena completa.
 *
 * **Serialización (M1.8 fix, 2026-06-13)**: `append()` puede invocarse de forma
 * concurrente y fire-and-forget desde `Runtime` (`void auditLog.append(...)`).
 * Como el cómputo de hashes es asíncrono (varios `await`), dos appends paralelos
 * podrían leer el mismo `prevHash` antes de que el primero lo actualice, rompiendo
 * la cadena. Para evitarlo, todos los appends se encolan en una cadena de promesas
 * (`appendLock`): cada uno se ejecuta de forma atómica respecto a `prevHash`.
 *
 * Persistencia:
 *   - Nativo: ~/.local/share/intelligence/audit.log (vía AKI fs.write append)
 *   - Mock/test: buffer en memoria
 *
 * Reconciliación con kernel (§6.8):
 *   El kernel AKI escribe /var/log/winxos/aki-audit.log (chattr+a).
 *   `reconcile()` cruza ambos logs y detecta discrepancias de trustLevel/argsHash.
 */

export interface AuditEntry {
  ts: string;
  chatId: string;
  tool: string;
  trustLevel: "L0" | "L1" | "L2" | "L3";
  argsHash: string;
  resultHash: string;
  prevHash: string;
  entryHash: string;
}

export interface RawAuditEntry {
  chatId: string;
  tool: string;
  trustLevel: "L0" | "L1" | "L2" | "L3";
  args: Record<string, unknown>;
  result: unknown;
}

// ── Kernel log types (§6.8) ───────────────────────────────────────────────────

/**
 * Entry emitted by the WinX kernel AKI module to /var/log/winxos/aki-audit.log.
 *
 * Kernel format (one JSON per line, written by kernel/aki/audit.rs):
 *   { "ts":"<ISO>","tool":"<name>","chatId":"<id>","trust":"L0-L3",
 *     "argsHash":"<hex>","status":"ok"|"denied"|"error","pid":<n> }
 */
export interface KernelAuditEntry {
  ts: string;
  tool: string;
  chatId: string;
  trust: "L0" | "L1" | "L2" | "L3";
  argsHash: string;
  status: "ok" | "denied" | "error";
  pid: number;
}

export interface ReconcileMatch {
  kernel: KernelAuditEntry;
  userspace: AuditEntry;
  /** true if argsHash and trustLevel agree. */
  consistent: boolean;
  discrepancy?: string;
}

export interface ReconcileReport {
  /** Kernel entries with a matching userspace entry (chatId+tool+argsHash). */
  matched: ReconcileMatch[];
  /** Kernel entries with no counterpart in the userspace log. */
  kernelOnly: KernelAuditEntry[];
  /** Userspace entries with no counterpart in the kernel log. */
  userspaceOnly: AuditEntry[];
  /** true iff every matched entry is consistent (no trust/argsHash mismatch). */
  consistent: boolean;
  /** Number of kernel-denied entries (should be 0 in normal operation). */
  deniedCount: number;
}

// ── Hash helpers ──────────────────────────────────────────────────────────────

async function blake2sHex(data: string): Promise<string> {
  try {
    // Dependencia OPCIONAL: si @noble/hashes está instalado se usa BLAKE2s (ADR-0005);
    // si no, el catch cae a SHA-256 (crypto.subtle). El specifier va por variable
    // para no exigir el módulo en tiempo de compilación (no se empaqueta en base).
    const nobleBlake2s = "@noble/hashes/blake2s";
    // biome-ignore lint/suspicious/noExplicitAny: dynamic import for optional dep
    const { blake2s } = (await import(nobleBlake2s)) as any;
    const enc = new TextEncoder();
    const hash = blake2s(enc.encode(data));
    return Array.from(hash as Uint8Array).map(b => b.toString(16).padStart(2, "0")).join("");
  } catch {
    const enc = new TextEncoder();
    const buf = await globalThis.crypto.subtle.digest("SHA-256", enc.encode(data));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
}

function stableJson(obj: unknown): string {
  return JSON.stringify(obj, Object.keys(obj as object).sort());
}

// ── AuditLog ──────────────────────────────────────────────────────────────────

const AUDIT_LOG_PATH = "~/.local/share/intelligence/audit.log";
const KERNEL_AUDIT_LOG = "/var/log/winxos/aki-audit.log";

type AkiBridge = { invoke: (id: string, args: unknown) => Promise<unknown> };

function getAkiBridge(): AkiBridge | undefined {
  return (globalThis as { __akiBridge?: AkiBridge }).__akiBridge;
}

export class AuditLog {
  private prevHash = "0".repeat(64);
  private buffer: string[] = [];
  /**
   * Cadena de promesas que serializa los appends. Cada `append()` encola su
   * trabajo tras el anterior, garantizando que la lectura/escritura de
   * `prevHash` sea atómica frente a invocaciones concurrentes.
   */
  private appendLock: Promise<unknown> = Promise.resolve();

  /** Registra una invocación de tool justo después de obtener el resultado. */
  async append(raw: RawAuditEntry): Promise<AuditEntry> {
    // Encadenar sincrónicamente preserva el orden de llamada incluso con
    // invocaciones fire-and-forget (`void append(...)`).
    const run = this.appendLock.then(() => this.appendLocked(raw));
    // El catch evita que un fallo rompa la cadena para futuros appends.
    this.appendLock = run.catch(() => undefined);
    return run;
  }

  private async appendLocked(raw: RawAuditEntry): Promise<AuditEntry> {
    const ts = new Date().toISOString();
    const argsHash = await blake2sHex(stableJson(raw.args));
    const resultHash = await blake2sHex(stableJson(raw.result));

    const partial = `${ts}|${raw.chatId}|${raw.tool}|${raw.trustLevel}|${argsHash}|${resultHash}|${this.prevHash}`;
    const entryHash = await blake2sHex(partial);

    const entry: AuditEntry = {
      ts,
      chatId: raw.chatId,
      tool: raw.tool,
      trustLevel: raw.trustLevel,
      argsHash,
      resultHash,
      prevHash: this.prevHash,
      entryHash,
    };

    this.prevHash = entryHash;
    const line = JSON.stringify(entry);
    this.buffer.push(line);

    this.persistLine(line).catch(err =>
      console.warn("[AuditLog] persist failed (non-fatal):", err)
    );

    return entry;
  }

  /**
   * Espera a que todos los appends encolados terminen. Útil en tests y antes
   * de `verify()` cuando los appends se lanzaron fire-and-forget.
   */
  async flush(): Promise<void> {
    await this.appendLock;
  }

  /** Vuelca el buffer en memoria (útil en tests). */
  getBuffer(): AuditEntry[] {
    return this.buffer.map(l => JSON.parse(l) as AuditEntry);
  }

  /** Verifica la cadena de hashes completa. */
  async verify(): Promise<{ valid: boolean; brokenAt?: number }> {
    // Garantizar que no quedan appends en vuelo antes de validar.
    await this.flush();
    let prev = "0".repeat(64);
    for (let i = 0; i < this.buffer.length; i++) {
      const line = this.buffer[i];
      if (line === undefined) continue;
      const entry = JSON.parse(line) as AuditEntry;
      if (entry.prevHash !== prev) return { valid: false, brokenAt: i };
      const partial = `${entry.ts}|${entry.chatId}|${entry.tool}|${entry.trustLevel}|${entry.argsHash}|${entry.resultHash}|${entry.prevHash}`;
      const expected = await blake2sHex(partial);
      if (entry.entryHash !== expected) return { valid: false, brokenAt: i };
      prev = entry.entryHash;
    }
    return { valid: true };
  }

  /**
   * Reconcile userspace audit entries with the kernel log (§6.8).
   *
   * Cross-references each kernel entry (chatId + tool + argsHash) with the
   * in-memory userspace buffer.  Reports mismatches in trustLevel or argsHash,
   * kernel-only entries, and userspace-only entries.
   *
   * @param kernelLogPath  Path to kernel audit log. Default: /var/log/winxos/aki-audit.log
   */
  async reconcile(kernelLogPath = KERNEL_AUDIT_LOG): Promise<ReconcileReport> {
    const kernelEntries = await this.readKernelLog(kernelLogPath);
    const userspaceEntries = this.getBuffer();

    const matched: ReconcileMatch[] = [];
    const kernelOnly: KernelAuditEntry[] = [];
    const matchedUserspaceKeys = new Set<string>();

    for (const ke of kernelEntries) {
      const ue = userspaceEntries.find(
        u => u.chatId === ke.chatId &&
             u.tool   === ke.tool   &&
             u.argsHash === ke.argsHash
      );

      if (!ue) {
        kernelOnly.push(ke);
        continue;
      }

      const usKey = `${ue.chatId}:${ue.tool}:${ue.argsHash}`;
      matchedUserspaceKeys.add(usKey);

      const trustMatch = (ke.trust as string) === (ue.trustLevel as string);
      const match: ReconcileMatch = {
        kernel: ke,
        userspace: ue,
        consistent: trustMatch,
      };
      if (!trustMatch) {
        match.discrepancy =
          `trustLevel mismatch: kernel=${ke.trust} userspace=${ue.trustLevel}`;
      }
      matched.push(match);
    }

    const userspaceOnly = userspaceEntries.filter(ue => {
      const key = `${ue.chatId}:${ue.tool}:${ue.argsHash}`;
      return !matchedUserspaceKeys.has(key);
    });

    return {
      matched,
      kernelOnly,
      userspaceOnly,
      consistent: matched.every(m => m.consistent),
      deniedCount: kernelEntries.filter(k => k.status === "denied").length,
    };
  }

  private async readKernelLog(path: string): Promise<KernelAuditEntry[]> {
    const entries: KernelAuditEntry[] = [];
    try {
      let content: string | null = null;
      const bridge = getAkiBridge();
      if (bridge) {
        const res = await bridge.invoke("fs.read", { path }) as { content?: string };
        content = res?.content ?? null;
      } else {
        const fs = await import("node:fs/promises");
        content = await fs.readFile(path, "utf-8");
      }
      if (!content) return entries;
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          entries.push(JSON.parse(trimmed) as KernelAuditEntry);
        } catch {
          // Skip malformed kernel log lines (partial writes on crash are expected)
        }
      }
    } catch {
      // Kernel log absent or unreadable — non-fatal
    }
    return entries;
  }

  private async persistLine(line: string): Promise<void> {
    const bridge = getAkiBridge();
    if (bridge) {
      await bridge.invoke("fs.write", {
        path: AUDIT_LOG_PATH,
        content: line + "\n",
        append: true,
      });
    }
  }
}

/** Singleton para uso en toda la app. */
export const auditLog = new AuditLog();

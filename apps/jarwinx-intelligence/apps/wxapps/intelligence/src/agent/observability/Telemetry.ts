// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Telemetry (M7.1) — instrumentación técnica local.
 *
 * `withSpan(name, fn)` mide la duración de una operación y registra un span en un
 * buffer circular en memoria. Sin telemetría externa por defecto (ADR-0003): la
 * exportación OTLP es **opt-in** mediante un `SpanExporter` inyectado.
 *
 * El reloj se inyecta (`now`) para tests deterministas.
 */

export interface Span {
  name: string;
  startMs: number;
  durationMs: number;
  ok: boolean;
  error?: string;
  attributes?: Record<string, string | number | boolean>;
}

/** Exportador opcional (p.ej. OTLP HTTP). Inyectado — nunca activo por defecto. */
export interface SpanExporter {
  export(span: Span): void;
}

export interface TelemetryOptions {
  now?: () => number;
  /** Tamaño del buffer circular de spans. Default 256. */
  bufferSize?: number;
  exporter?: SpanExporter;
}

export class Telemetry {
  private readonly now: () => number;
  private readonly bufferSize: number;
  private readonly exporter?: SpanExporter;
  private readonly spans: Span[] = [];

  constructor(opts: TelemetryOptions = {}) {
    this.now = opts.now ?? (() => Date.now());
    this.bufferSize = Math.max(1, opts.bufferSize ?? 256);
    this.exporter = opts.exporter;
  }

  /** Ejecuta `fn` midiendo su duración y registrando un span. */
  async withSpan<T>(
    name: string,
    fn: () => Promise<T>,
    attributes?: Record<string, string | number | boolean>,
  ): Promise<T> {
    const startMs = this.now();
    try {
      const result = await fn();
      this.record({ name, startMs, durationMs: this.now() - startMs, ok: true, attributes });
      return result;
    } catch (err) {
      this.record({
        name,
        startMs,
        durationMs: this.now() - startMs,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        attributes,
      });
      throw err;
    }
  }

  /** Versión síncrona de `withSpan`. */
  withSpanSync<T>(
    name: string,
    fn: () => T,
    attributes?: Record<string, string | number | boolean>,
  ): T {
    const startMs = this.now();
    try {
      const result = fn();
      this.record({ name, startMs, durationMs: this.now() - startMs, ok: true, attributes });
      return result;
    } catch (err) {
      this.record({
        name,
        startMs,
        durationMs: this.now() - startMs,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        attributes,
      });
      throw err;
    }
  }

  private record(span: Span): void {
    this.spans.push(span);
    if (this.spans.length > this.bufferSize) this.spans.shift();
    this.exporter?.export(span);
  }

  /** Devuelve una copia de los spans en el buffer. */
  getSpans(): Span[] {
    return this.spans.map((s) => ({ ...s }));
  }

  /** Resumen agregado por nombre de span (para `/__metrics`). */
  summary(): Array<{ name: string; count: number; totalMs: number; avgMs: number; errorRate: number }> {
    const byName = new Map<string, { count: number; totalMs: number; errors: number }>();
    for (const s of this.spans) {
      const cur = byName.get(s.name) ?? { count: 0, totalMs: 0, errors: 0 };
      cur.count += 1;
      cur.totalMs += s.durationMs;
      if (!s.ok) cur.errors += 1;
      byName.set(s.name, cur);
    }
    return Array.from(byName.entries()).map(([name, v]) => ({
      name,
      count: v.count,
      totalMs: v.totalMs,
      avgMs: v.count > 0 ? v.totalMs / v.count : 0,
      errorRate: v.count > 0 ? v.errors / v.count : 0,
    }));
  }

  clear(): void {
    this.spans.length = 0;
  }
}

/** Telemetría singleton (apagada por defecto: sin exporter). */
export const telemetry = new Telemetry();

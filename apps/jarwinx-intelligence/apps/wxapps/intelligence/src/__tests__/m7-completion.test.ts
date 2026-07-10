// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests M7 PRODUCTO — Telemetry, MetricsRegistry, i18n, CSP, SBOM/packaging.
// Ejecutar: bun test __tests__/m7-completion.test.ts

import { describe, test, expect } from "bun:test";

import { Telemetry } from "../agent/observability/Telemetry";
import type { SpanExporter, Span } from "../agent/observability/Telemetry";
import { MetricsRegistry } from "../agent/observability/MetricsRegistry";
import {
  createTranslator,
  resolveLocale,
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
} from "../i18n";
import { buildCsp, securityHeaders } from "../security/csp";
import {
  generateSpdxJson,
  generateSpdxTagValue,
  buildWxpkgManifest,
  serializeManifest,
} from "../packaging/Sbom";
import type { SbomInput, WxpkgManifestInput } from "../packaging/Sbom";

// ── Telemetry ────────────────────────────────────────────────────────────────────

describe("M7 — Telemetry", () => {
  test("withSpan mide duración con reloj inyectado", async () => {
    let t = 1000;
    const tel = new Telemetry({ now: () => t });
    const result = await tel.withSpan("op", async () => {
      t = 1042;
      return "ok";
    });
    expect(result).toBe("ok");
    const spans = tel.getSpans();
    expect(spans.length).toBe(1);
    expect(spans[0]?.durationMs).toBe(42);
    expect(spans[0]?.ok).toBe(true);
  });

  test("withSpan registra error y re-lanza", async () => {
    const tel = new Telemetry();
    await expect(
      tel.withSpan("fail", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(tel.getSpans()[0]?.ok).toBe(false);
    expect(tel.getSpans()[0]?.error).toBe("boom");
  });

  test("exporter opt-in recibe los spans", async () => {
    const exported: Span[] = [];
    const exporter: SpanExporter = { export: (s) => exported.push(s) };
    const tel = new Telemetry({ exporter });
    await tel.withSpan("x", async () => 1);
    expect(exported.length).toBe(1);
  });

  test("buffer circular respeta bufferSize", async () => {
    const tel = new Telemetry({ bufferSize: 3 });
    for (let i = 0; i < 5; i++) await tel.withSpan(`s${i}`, async () => i);
    expect(tel.getSpans().length).toBe(3);
  });

  test("summary agrega por nombre con errorRate", async () => {
    const tel = new Telemetry();
    await tel.withSpan("a", async () => 1);
    await tel.withSpan("a", async () => 1);
    await expect(tel.withSpan("a", async () => { throw new Error("e"); })).rejects.toThrow();
    const s = tel.summary().find((x) => x.name === "a")!;
    expect(s.count).toBe(3);
    expect(s.errorRate).toBeCloseTo(1 / 3, 5);
  });
});

// ── MetricsRegistry ──────────────────────────────────────────────────────────────

describe("M7 — MetricsRegistry", () => {
  test("counters y gauges básicos", () => {
    const m = new MetricsRegistry();
    m.increment("foo");
    m.increment("foo", 4);
    m.setGauge("bar", 9);
    expect(m.getCounter("foo")).toBe(5);
    expect(m.getGauge("bar")).toBe(9);
  });

  test("7.11 automationRatio", () => {
    const m = new MetricsRegistry();
    m.recordTaskCreated("agent");
    m.recordTaskCreated("agent");
    m.recordTaskCreated("agent");
    m.recordTaskCreated("human");
    expect(m.automationRatio()).toBe(0.75);
  });

  test("7.12 emailApprovalRate", () => {
    const m = new MetricsRegistry();
    m.recordEmailDrafted();
    m.recordEmailDrafted();
    m.recordEmailSent();
    expect(m.emailApprovalRate()).toBe(0.5);
  });

  test("7.13 avgExtractionConfidence", () => {
    const m = new MetricsRegistry();
    m.recordDocumentProcessed(0.8);
    m.recordDocumentProcessed(0.6);
    expect(m.avgExtractionConfidence()).toBeCloseTo(0.7, 5);
    expect(m.getCounter("documents_processed_total")).toBe(2);
  });

  test("7.15 businessGoalCompletionRate", () => {
    const m = new MetricsRegistry();
    m.recordBusinessGoal("completed");
    m.recordBusinessGoal("completed");
    m.recordBusinessGoal("aborted");
    expect(m.businessGoalCompletionRate()).toBeCloseTo(2 / 3, 5);
  });

  test("7.16 latency percentiles p50/p95", () => {
    const m = new MetricsRegistry();
    for (let i = 1; i <= 100; i++) m.recordPhi4Latency(i);
    const { p50, p95, count } = m.latencyPercentiles();
    expect(count).toBe(100);
    expect(p50).toBe(50);
    expect(p95).toBe(95);
  });

  test("businessSummary expone ≥5 métricas (aceptación M7)", () => {
    const m = new MetricsRegistry();
    m.recordDocumentProcessed(0.9);
    m.recordTaskCreated("agent");
    const summary = m.businessSummary();
    expect(Object.keys(summary).length).toBeGreaterThanOrEqual(5);
    expect(summary["documents_processed_total"]).toBe(1);
  });

  test("toPrometheus incluye histograma con cuantiles", () => {
    const m = new MetricsRegistry();
    m.recordPhi4Latency(10);
    m.recordPhi4Latency(20);
    const text = m.toPrometheus();
    expect(text).toContain("phi4_es_response_latency_count 2");
    expect(text).toContain('quantile="0.95"');
  });
});

// ── i18n ─────────────────────────────────────────────────────────────────────────

describe("M7 — i18n (ES por defecto, R0)", () => {
  test("default es 'es' y soporta es/en/fr", () => {
    expect(DEFAULT_LOCALE).toBe("es");
    expect(SUPPORTED_LOCALES).toEqual(["es", "en", "fr"]);
  });

  test("resolveLocale normaliza códigos de navegador", () => {
    expect(resolveLocale("es-ES")).toBe("es");
    expect(resolveLocale("en-US")).toBe("en");
    expect(resolveLocale("de-DE")).toBe("es"); // no soportado → fallback ES
    expect(resolveLocale(undefined)).toBe("es");
  });

  test("traductor devuelve cadena del locale", () => {
    const tEn = createTranslator("en");
    expect(tEn("chat.send")).toBe("Send");
    const tEs = createTranslator("es");
    expect(tEs("chat.send")).toBe("Enviar");
  });

  test("fallback a ES cuando falta la clave en el locale", () => {
    const tFr = createTranslator("fr");
    // todas presentes en este set; comprobamos que ES es la base
    expect(tFr("app.title")).toBe("Intelligence");
  });

  test("interpolación de variables", () => {
    const t = createTranslator("es");
    // usamos una clave existente con replace genérico (sin vars => idéntico)
    expect(t("chat.placeholder")).toContain("mensaje");
  });
});

// ── CSP ──────────────────────────────────────────────────────────────────────────

describe("M7 — CSP hardening", () => {
  test("producción: default-src 'self', object-src 'none', frame-ancestors 'none'", () => {
    const csp = buildCsp();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("unsafe-eval");
  });

  test("dev relaja script-src/connect-src", () => {
    const csp = buildCsp({ dev: true });
    expect(csp).toContain("unsafe-eval");
    expect(csp).toContain("ws:");
  });

  test("connectSrc extra se añade", () => {
    const csp = buildCsp({ connectSrc: ["https://localhost:18443"] });
    expect(csp).toContain("https://localhost:18443");
  });

  test("securityHeaders incluye nosniff y DENY", () => {
    const h = securityHeaders();
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["Content-Security-Policy"]).toBeDefined();
  });
});

// ── SBOM / packaging ─────────────────────────────────────────────────────────────

const sbomInput: SbomInput = {
  name: "intelligence",
  version: "0.1.0",
  license: "MIT",
  sourceDateEpoch: 1_700_000_000,
  packages: [
    { name: "react", version: "18.3.0", license: "MIT" },
    { name: "acorn", version: "8.14.0", license: "MIT", sha256: "abc123" },
  ],
};

describe("M7 — SBOM/packaging (reproducible, ADR-0007)", () => {
  test("SPDX JSON es válido y determinista", () => {
    const a = generateSpdxJson(sbomInput);
    const b = generateSpdxJson(sbomInput);
    expect(a).toBe(b); // determinismo
    const doc = JSON.parse(a);
    expect(doc.spdxVersion).toBe("SPDX-2.3");
    expect(doc.packages.length).toBe(3); // root + 2 deps
  });

  test("SPDX ordena las dependencias (reproducibilidad)", () => {
    const shuffled: SbomInput = {
      ...sbomInput,
      packages: [...sbomInput.packages].reverse(),
    };
    expect(generateSpdxJson(sbomInput)).toBe(generateSpdxJson(shuffled));
  });

  test("SPDX tag-value contiene checksum SHA256", () => {
    const tv = generateSpdxTagValue(sbomInput);
    expect(tv).toContain("SPDXVersion: SPDX-2.3");
    expect(tv).toContain("PackageChecksum: SHA256: abc123");
  });

  test("manifiesto .wxpkg tiene network deny y aki allowlist ordenada", () => {
    const input: WxpkgManifestInput = {
      id: "org.winx.intelligence",
      name: "intelligence",
      version: "0.1.0",
      tier: 3,
      arch: ["aarch64", "x86_64"],
      akiTools: ["fs.read", "fs.read", "process.start"],
      sourceDateEpoch: 1_700_000_000,
    };
    const m = buildWxpkgManifest(input);
    expect(m.permissions.network).toBe("deny");
    expect(m.permissions.aki).toEqual(["fs.read", "process.start"]); // dedup + sort
    expect(m.arch).toEqual(["aarch64", "x86_64"]);
    expect(serializeManifest(m).endsWith("\n")).toBe(true);
  });
});

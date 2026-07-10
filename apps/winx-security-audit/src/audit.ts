// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { Finding } from "./sidecar.ts";

/** Status-bar summary: findings by severity. */
export function summarize(findings: Finding[]): string {
  if (findings.length === 0) return "Sin hallazgos · sistema conforme";
  const high = findings.filter((f) => f.severity === "alta").length;
  const med = findings.filter((f) => f.severity === "media").length;
  const low = findings.filter((f) => f.severity === "baja").length;
  return `${findings.length} hallazgo(s) · ${high} alta · ${med} media · ${low} baja`;
}

/** Short ALIA-style remediation hint for a finding. */
export function recommendationFor(finding: Finding): string {
  const title = finding.title.toLowerCase();
  if (title.includes("deny-all")) return "Validar que la política deny-all cargue antes de la red";
  if (title.includes("sbom")) return "Generar y adjuntar SBOM al artefacto de release";
  if (title.includes("notice")) return "Actualizar NOTICE.md y atribuciones antes del siguiente corte";

  switch (finding.severity) {
    case "alta":
      return "Corregir antes del siguiente build y re-auditar con prioridad";
    case "media":
      return "Planificar remediación y verificar en la próxima iteración";
    case "baja":
      return "Documentar el hallazgo y cerrarlo en el ciclo de mantenimiento";
  }
}

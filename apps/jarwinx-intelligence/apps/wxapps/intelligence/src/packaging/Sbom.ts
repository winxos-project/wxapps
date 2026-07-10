// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Packaging + SBOM (M7.7) — empaquetado `.wxpkg` reproducible con SBOM SPDX.
 *
 * Genera un SBOM en formato SPDX 2.3 (tag-value y JSON) y el manifiesto del
 * paquete `.wxpkg`. Funciones puras y deterministas (ADR-0007): el timestamp se
 * inyecta (`SOURCE_DATE_EPOCH`) y las listas se ordenan, de modo que la misma
 * entrada produce siempre el mismo byte-stream.
 */

export interface SbomPackage {
  name: string;
  version: string;
  /** Licencia SPDX (p.ej. "MIT", "Apache-2.0"). */
  license: string;
  /** Hash SHA-256 hex del artefacto (si se conoce). */
  sha256?: string;
  /** Tipo de relación con el root (default "DEPENDS_ON"). */
  supplier?: string;
}

export interface SbomInput {
  name: string;
  version: string;
  license: string;
  /** Epoch (segundos) reproducible. */
  sourceDateEpoch: number;
  namespace?: string;
  packages: SbomPackage[];
}

function spdxId(name: string): string {
  return "SPDXRef-Package-" + name.replace(/[^A-Za-z0-9.-]/g, "-");
}

function isoFromEpoch(epoch: number): string {
  return new Date(epoch * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Genera el documento SPDX 2.3 en JSON (determinista). */
export function generateSpdxJson(input: SbomInput): string {
  const created = isoFromEpoch(input.sourceDateEpoch);
  const rootId = spdxId(input.name);
  const sorted = [...input.packages].sort((a, b) =>
    `${a.name}@${a.version}`.localeCompare(`${b.name}@${b.version}`),
  );

  const doc = {
    spdxVersion: "SPDX-2.3",
    dataLicense: "CC0-1.0",
    SPDXID: "SPDXRef-DOCUMENT",
    name: `${input.name}-${input.version}`,
    documentNamespace:
      input.namespace ?? `https://winxos.org/spdx/${input.name}-${input.version}`,
    creationInfo: {
      created,
      creators: ["Tool: winx-pkg", "Organization: WinX OS Project"],
    },
    packages: [
      {
        name: input.name,
        SPDXID: rootId,
        versionInfo: input.version,
        downloadLocation: "NOASSERTION",
        licenseConcluded: input.license,
        licenseDeclared: input.license,
        filesAnalyzed: false,
      },
      ...sorted.map((p) => ({
        name: p.name,
        SPDXID: spdxId(`${p.name}-${p.version}`),
        versionInfo: p.version,
        downloadLocation: "NOASSERTION",
        licenseConcluded: p.license,
        licenseDeclared: p.license,
        supplier: p.supplier ?? "NOASSERTION",
        filesAnalyzed: false,
        ...(p.sha256
          ? { checksums: [{ algorithm: "SHA256", checksumValue: p.sha256 }] }
          : {}),
      })),
    ],
    relationships: [
      { spdxElementId: "SPDXRef-DOCUMENT", relatedSpdxElement: rootId, relationshipType: "DESCRIBES" },
      ...sorted.map((p) => ({
        spdxElementId: rootId,
        relatedSpdxElement: spdxId(`${p.name}-${p.version}`),
        relationshipType: "DEPENDS_ON",
      })),
    ],
  };

  return JSON.stringify(doc, null, 2);
}

/** Genera el SBOM SPDX en formato tag-value (determinista). */
export function generateSpdxTagValue(input: SbomInput): string {
  const created = isoFromEpoch(input.sourceDateEpoch);
  const sorted = [...input.packages].sort((a, b) =>
    `${a.name}@${a.version}`.localeCompare(`${b.name}@${b.version}`),
  );
  const lines: string[] = [
    "SPDXVersion: SPDX-2.3",
    "DataLicense: CC0-1.0",
    "SPDXID: SPDXRef-DOCUMENT",
    `DocumentName: ${input.name}-${input.version}`,
    `Created: ${created}`,
    "Creator: Tool: winx-pkg",
    "",
    `PackageName: ${input.name}`,
    `SPDXID: ${spdxId(input.name)}`,
    `PackageVersion: ${input.version}`,
    `PackageLicenseDeclared: ${input.license}`,
    "",
  ];
  for (const p of sorted) {
    lines.push(`PackageName: ${p.name}`);
    lines.push(`SPDXID: ${spdxId(`${p.name}-${p.version}`)}`);
    lines.push(`PackageVersion: ${p.version}`);
    lines.push(`PackageLicenseDeclared: ${p.license}`);
    if (p.sha256) lines.push(`PackageChecksum: SHA256: ${p.sha256}`);
    lines.push("");
  }
  return lines.join("\n");
}

// ── Manifiesto .wxpkg ─────────────────────────────────────────────────────────

export interface WxpkgManifestInput {
  id: string;
  name: string;
  version: string;
  tier: 3 | 4;
  arch: Array<"x86_64" | "aarch64">;
  /** Tools AKI declaradas (no se pueden auto-conceder — ADR-0003). */
  akiTools: string[];
  sourceDateEpoch: number;
  /** SHA-256 del contenido del paquete. */
  contentSha256?: string;
}

export interface WxpkgManifest {
  schema: string;
  id: string;
  name: string;
  version: string;
  tier: number;
  arch: string[];
  permissions: { aki: string[]; network: "deny" | "allowlist" };
  reproducible: { sourceDateEpoch: number; sbom: string };
  contentSha256?: string;
}

/** Construye el manifiesto `.wxpkg` (determinista). */
export function buildWxpkgManifest(input: WxpkgManifestInput): WxpkgManifest {
  return {
    schema: "winx.wxpkg/v1",
    id: input.id,
    name: input.name,
    version: input.version,
    tier: input.tier,
    arch: [...input.arch].sort(),
    permissions: {
      // Allowlist inmutable: el agente no puede ampliarla en runtime.
      aki: [...new Set(input.akiTools)].sort(),
      network: "deny",
    },
    reproducible: {
      sourceDateEpoch: input.sourceDateEpoch,
      sbom: "sbom.spdx.json",
    },
    ...(input.contentSha256 ? { contentSha256: input.contentSha256 } : {}),
  };
}

/** Serializa el manifiesto de forma determinista (claves estables). */
export function serializeManifest(manifest: WxpkgManifest): string {
  return JSON.stringify(manifest, null, 2) + "\n";
}

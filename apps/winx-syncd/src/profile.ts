// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Perfil de experiencia sincronizable (ADR-0070 §EXP-10). Modelo versionado por
// campos con timestamp (para resolución last-writer-wins). El transporte cifrado
// (jarwinx-mesh, X25519+ML-KEM-768) y el cifrado en reposo son del daemon/host;
// aquí vive el esquema y sus operaciones puras y testeables.

export const PROFILE_VERSION = 1;

/** Campos sincronizables conocidos (extensible). */
export const KNOWN_FIELDS = ["dock", "wallpaper", "theme", "shortcuts", "audio", "locale"] as const;
export type ProfileField = (typeof KNOWN_FIELDS)[number];

export interface FieldValue {
  value: unknown;
  /** ms de última escritura (reloj del host que lo cambió). */
  ts: number;
}

export interface ExperienceProfile {
  version: number;
  fields: Record<string, FieldValue>;
}

export function emptyProfile(): ExperienceProfile {
  return { version: PROFILE_VERSION, fields: {} };
}

/** Devuelve un perfil nuevo con `key` actualizado (inmutable). */
export function setField(p: ExperienceProfile, key: string, value: unknown, ts: number): ExperienceProfile {
  return { ...p, fields: { ...p.fields, [key]: { value, ts } } };
}

export function getField<T>(p: ExperienceProfile, key: string): T | undefined {
  return p.fields[key]?.value as T | undefined;
}

/** Migra un perfil a la versión actual (v1: identidad; futura: transformaciones). */
export function migrate(p: ExperienceProfile): ExperienceProfile {
  if (p.version === PROFILE_VERSION) return p;
  return { ...p, version: PROFILE_VERSION };
}

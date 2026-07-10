// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Resolución de conflictos last-writer-wins por campo (ADR-0070 §EXP-10). Une
// dos perfiles tomando, para cada campo, el de mayor timestamp. Empate con
// valores distintos = conflicto: se conserva el local (`a`) de forma
// determinista y se reporta. Pura y testeable.

import { type ExperienceProfile, type FieldValue, migrate } from "./profile.ts";

export interface MergeResult {
  profile: ExperienceProfile;
  /** Claves con empate de timestamp y valores distintos (resueltas hacia `a`). */
  conflicts: string[];
}

function pick(a: FieldValue | undefined, b: FieldValue | undefined): { v: FieldValue; conflict: boolean } | null {
  if (a && !b) return { v: a, conflict: false };
  if (b && !a) return { v: b, conflict: false };
  if (!a || !b) return null;
  if (a.ts > b.ts) return { v: a, conflict: false };
  if (b.ts > a.ts) return { v: b, conflict: false };
  // empate de ts: determinista → conserva `a`; conflicto si difieren los valores.
  const conflict = JSON.stringify(a.value) !== JSON.stringify(b.value);
  return { v: a, conflict };
}

/** Une el perfil local `a` con el remoto `b` (LWW por campo). */
export function mergeProfiles(a: ExperienceProfile, b: ExperienceProfile): MergeResult {
  const A = migrate(a);
  const B = migrate(b);
  const keys = new Set([...Object.keys(A.fields), ...Object.keys(B.fields)]);
  const fields: Record<string, FieldValue> = {};
  const conflicts: string[] = [];
  for (const k of keys) {
    const r = pick(A.fields[k], B.fields[k]);
    if (!r) continue;
    fields[k] = r.v;
    if (r.conflict) conflicts.push(k);
  }
  return { profile: { version: A.version, fields }, conflicts: conflicts.sort() };
}

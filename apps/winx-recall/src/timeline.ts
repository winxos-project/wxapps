// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Pure activity-timeline helpers (testable). All data is local-only and
// opt-in; this module just filters/groups snapshots for display.

export interface Snapshot {
  id: string;
  /** ms epoch. */
  ts: number;
  app: string;
  title: string;
}

/** Case-insensitive filter over app + title. */
export function filterSnapshots(snaps: Snapshot[], query: string): Snapshot[] {
  const q = query.trim().toLowerCase();
  if (!q) return snaps;
  return snaps.filter((s) => s.app.toLowerCase().includes(q) || s.title.toLowerCase().includes(q));
}

/** Group snapshots (newest first) by hour label, preserving order. */
export function groupByHour(snaps: Snapshot[]): [string, Snapshot[]][] {
  const sorted = [...snaps].sort((a, b) => b.ts - a.ts);
  const map = new Map<string, Snapshot[]>();
  for (const s of sorted) {
    const k = new Date(s.ts).toLocaleString("es-ES", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });
    const hour = k.replace(/:\d\d/, ":00");
    (map.get(hour) ?? map.set(hour, []).get(hour)!).push(s);
  }
  return [...map.entries()];
}

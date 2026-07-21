// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Presencia del asistente para el Orbe del panel (ADR-0057). Escribe el estado
// en /run/winx/intelligence-state.json — el MISMO fichero que lee el bridge
// intelligence.getState del panel (proceso winx-jr distinto). El campo `paused`
// lo escribe el orbe (intelligence.setState); aquí se PRESERVA al publicar el
// estado y se LEE para respetar la pausa. Escritura atómica (tmp+rename) +
// merge, para no pisar el `paused` del orbe ni viceversa.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";

const STATE = process.env["WINX_INTEL_STATE"] ?? "/run/winx/intelligence-state.json";

export type OrbPresence =
  | "idle" | "perceiving" | "thinking" | "working"
  | "communicating" | "correcting" | "asking" | "paused";

interface StateFile {
  state: string;
  message?: string;
  paused: boolean;
  /** Borradores de autoaprendizaje pendientes de aprobación humana (badge topbar). */
  pendingApprovals?: number;
  ts: number;
}

function read(): StateFile {
  try {
    const r = JSON.parse(readFileSync(STATE, "utf8")) as Partial<StateFile>;
    return {
      state: typeof r.state === "string" ? r.state : "idle",
      message: typeof r.message === "string" ? r.message : undefined,
      paused: r.paused === true,
      pendingApprovals: typeof r.pendingApprovals === "number" ? r.pendingApprovals : 0,
      ts: typeof r.ts === "number" ? r.ts : 0,
    };
  } catch {
    return { state: "idle", paused: false, pendingApprovals: 0, ts: 0 };
  }
}

function write(s: StateFile): void {
  try {
    mkdirSync("/run/winx", { recursive: true });
    const tmp = `${STATE}.tmp`;
    writeFileSync(tmp, JSON.stringify(s));
    renameSync(tmp, STATE);
  } catch { /* /run/winx no disponible (dev/host) */ }
}

/** Publica el estado de presencia PRESERVANDO `paused` y `pendingApprovals`. */
export function setPresence(state: OrbPresence, message?: string): void {
  const cur = existsSync(STATE) ? read() : { state: "idle", paused: false, pendingApprovals: 0, ts: 0 };
  write({ state, message, paused: cur.paused, pendingApprovals: cur.pendingApprovals, ts: Date.now() });
}

/** Publica el nº de borradores pendientes de aprobación (badge del topbar del
 *  panel). Preserva `state`/`paused`. Lo llama el shell cuando cambian los drafts. */
export function setPendingApprovals(n: number): void {
  const cur = existsSync(STATE) ? read() : { state: "idle", paused: false, pendingApprovals: 0, ts: 0 };
  write({ state: cur.state, message: cur.message, paused: cur.paused, pendingApprovals: Math.max(0, n | 0), ts: Date.now() });
}

/** ¿El usuario ha pausado el asistente desde el orbe? */
export function isPaused(): boolean {
  return read().paused;
}

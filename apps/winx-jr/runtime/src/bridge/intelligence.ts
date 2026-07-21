// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// intelligence.* bridge — estado de presencia del asistente (Orbe, ADR-0057).
//
// El estado del daemon (jarwinx-shelld: idle/perceiving/thinking/…/paused) vive
// en un FICHERO compartido /run/winx/intelligence-state.json — el mismo patrón
// cross-proceso que el spool de notificaciones. El daemon lo ESCRIBE en cada
// transición; el panel (proceso winx-jr distinto) lo LEE por polling y anima el
// orbe. La PAUSA la escribe el orbe (setState {paused}) y el daemon la respeta.
// Antes el orbe intentaba __winxBridge.subscribe/notify (inexistentes) e
// InterwinxOS (stub sin transporte) → nunca reflejaba el estado real.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "fs";

const STATE = process.env.WINX_INTEL_STATE ?? "/run/winx/intelligence-state.json";

interface OrbState {
  state: string;   // idle | perceiving | thinking | working | communicating | correcting | asking | paused
  message?: string;
  paused: boolean;
  /** Borradores de autoaprendizaje pendientes de aprobación (badge del topbar). */
  pendingApprovals?: number;
  /** Texto que el orbe debe DECIR (TTS). Se PRESERVA en merges (una escritura
   *  posterior, p.ej. el `idle` del finally, no lo pierde); el lector deduplica
   *  con `speakTs` y habla cada payload UNA sola vez. */
  speak?: string;
  /** Marca de la ÚLTIMA petición de voz — solo cambia cuando llega un `speak`. */
  speakTs?: number;
  ts: number;
}

const DEFAULT: OrbState = { state: "idle", paused: false, pendingApprovals: 0, ts: 0 };

function read(): OrbState {
  try {
    const raw = JSON.parse(readFileSync(STATE, "utf8")) as Partial<OrbState>;
    return {
      state: typeof raw.state === "string" ? raw.state : "idle",
      message: typeof raw.message === "string" ? raw.message : undefined,
      paused: raw.paused === true,
      pendingApprovals: typeof raw.pendingApprovals === "number" ? raw.pendingApprovals : 0,
      speak: typeof raw.speak === "string" && raw.speak ? raw.speak : undefined,
      speakTs: typeof raw.speakTs === "number" ? raw.speakTs : 0,
      ts: typeof raw.ts === "number" ? raw.ts : 0,
    };
  } catch {
    return { ...DEFAULT };
  }
}

function writeAtomic(s: OrbState): void {
  try {
    mkdirSync("/run/winx", { recursive: true });
    const tmp = `${STATE}.tmp`;
    writeFileSync(tmp, JSON.stringify(s));
    renameSync(tmp, STATE);
  } catch { /* host sin /run/winx */ }
}

export async function handle(
  fn: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "getState":
      return read();
    case "setState": {
      // Merge: el orbe manda {paused}; el daemon manda {state, message}.
      const cur = existsSync(STATE) ? read() : { ...DEFAULT };
      const next: OrbState = {
        state: typeof params.state === "string" ? params.state : cur.state,
        message: typeof params.message === "string" ? params.message : cur.message,
        paused: typeof params.paused === "boolean" ? params.paused : cur.paused,
        pendingApprovals: typeof params.pendingApprovals === "number" ? params.pendingApprovals : cur.pendingApprovals,
        // speak se PRESERVA (el `idle` inmediato del finally no debe perderlo);
        // speakTs solo avanza cuando llega un speak nuevo → el lector deduplica.
        speak: typeof params.speak === "string" && params.speak ? params.speak : cur.speak,
        speakTs: typeof params.speak === "string" && params.speak ? Date.now() : (cur.speakTs ?? 0),
        ts: Date.now(),
      };
      writeAtomic(next);
      return next;
    }
    default:
      throw new Error(`intelligence.${fn} not implemented`);
  }
}

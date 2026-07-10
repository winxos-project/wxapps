// SPDX-License-Identifier: MIT
// audio.* — control de volumen del sink por defecto. Backend PipeWire (wpctl);
// fallback a PulseAudio (pactl). state/set sobre @DEFAULT_AUDIO_SINK@.

import { run, which } from "./_exec.ts";

interface AudioState {
  volume: number; // 0..100
  muted: boolean;
  sink?: string;
}

async function backend(): Promise<"wpctl" | "pactl" | null> {
  return (await which("wpctl", "pactl")) as "wpctl" | "pactl" | null;
}

async function state(): Promise<AudioState> {
  const be = await backend();
  if (be === "wpctl") {
    // "Volume: 0.65" o "Volume: 0.65 [MUTED]"
    const r = await run(["wpctl", "get-volume", "@DEFAULT_AUDIO_SINK@"]);
    const m = r.out.match(/Volume:\s*([\d.]+)/);
    const vol = m ? Math.round(parseFloat(m[1]!) * 100) : 0;
    return { volume: vol, muted: /\[MUTED\]/.test(r.out), sink: "@DEFAULT_AUDIO_SINK@" };
  }
  if (be === "pactl") {
    const v = await run(["pactl", "get-sink-volume", "@DEFAULT_SINK@"]);
    const mv = v.out.match(/(\d+)%/);
    const mu = await run(["pactl", "get-sink-mute", "@DEFAULT_SINK@"]);
    return {
      volume: mv ? Number(mv[1]) : 0,
      muted: /yes/i.test(mu.out),
      sink: "@DEFAULT_SINK@",
    };
  }
  return { volume: 0, muted: false };
}

async function set(patch: Partial<AudioState>): Promise<Record<string, never>> {
  const be = await backend();
  if (!be) return {};
  if (typeof patch.volume === "number") {
    const v = Math.max(0, Math.min(100, Math.round(patch.volume)));
    if (be === "wpctl") await run(["wpctl", "set-volume", "@DEFAULT_AUDIO_SINK@", `${v / 100}`]);
    else await run(["pactl", "set-sink-volume", "@DEFAULT_SINK@", `${v}%`]);
  }
  if (typeof patch.muted === "boolean") {
    if (be === "wpctl") await run(["wpctl", "set-mute", "@DEFAULT_AUDIO_SINK@", patch.muted ? "1" : "0"]);
    else await run(["pactl", "set-sink-mute", "@DEFAULT_SINK@", patch.muted ? "1" : "0"]);
  }
  return {};
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "state":
      return state();
    case "set":
      return set(params as Partial<AudioState>);
    default:
      throw new Error(`audio.${fn} not implemented`);
  }
}

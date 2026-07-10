// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Display / output management bridge (Weston wlr-output-management +
// fractional-scale-v1 + gammastep). Multi-monitor, scaling, rotation, night
// light and brightness (ROADMAP-UX §8).

import { call } from "./_bridge.ts";

/** Output rotation, matching wl_output transforms. */
export type Transform = "normal" | "90" | "180" | "270" | "flipped" | "flipped-90" | "flipped-180" | "flipped-270";

export interface DisplayMode {
  width: number;
  height: number;
  /** Refresh rate in Hz. */
  refresh: number;
  preferred: boolean;
}

export interface Output {
  /** Connector name, e.g. "eDP-1", "HDMI-A-1". */
  name: string;
  make?: string;
  model?: string;
  /** Stable identifier derived from EDID, used to persist per-monitor layout. */
  edid?: string;
  enabled: boolean;
  primary: boolean;
  /** Fractional scale factor (1.0 / 1.25 / 1.5 / 1.75 / 2.0). */
  scale: number;
  transform: Transform;
  position: { x: number; y: number };
  currentMode?: DisplayMode;
  modes: DisplayMode[];
}

export type MirrorPreset = "extend" | "mirror";

export interface NightLight {
  enabled: boolean;
  /** Colour temperature in Kelvin (e.g. 4500). */
  temperature: number;
}

export async function outputs(): Promise<Output[]> {
  return call<Output[]>("display.outputs").then((r) => (Array.isArray(r) ? r : []));
}

export async function setScale(name: string, scale: number): Promise<void> {
  await call("display.setScale", { name, scale });
}

export async function setMode(name: string, mode: DisplayMode): Promise<void> {
  await call("display.setMode", { name, mode });
}

export async function setTransform(name: string, transform: Transform): Promise<void> {
  await call("display.setTransform", { name, transform });
}

export async function setPrimary(name: string): Promise<void> {
  await call("display.setPrimary", { name });
}

export async function setEnabled(name: string, enabled: boolean): Promise<void> {
  await call("display.setEnabled", { name, enabled });
}

export async function setPosition(name: string, x: number, y: number): Promise<void> {
  await call("display.setPosition", { name, x, y });
}

/** Apply a layout preset across all connected outputs. */
export async function setPreset(preset: MirrorPreset): Promise<void> {
  await call("display.setPreset", { preset });
}

export async function nightLight(): Promise<NightLight> {
  return call<NightLight>("display.nightLight");
}

export async function setNightLight(patch: Partial<NightLight>): Promise<void> {
  await call("display.setNightLight", patch);
}

/** Backlight brightness 0..100 for the given output (no-op for external DDC-less monitors). */
export async function setBrightness(name: string, percent: number): Promise<void> {
  await call("display.setBrightness", { name, percent });
}

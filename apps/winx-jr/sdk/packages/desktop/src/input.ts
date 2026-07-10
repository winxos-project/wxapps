// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Input devices bridge (libinput / xkb). Keyboard layouts, touchpad, pointer
// and touchpad gestures (ROADMAP-UX §9).

import { call } from "./_bridge.ts";

export interface KeyboardLayout {
  /** xkb layout code, e.g. "es", "us". */
  layout: string;
  /** Optional xkb variant, e.g. "dvorak". */
  variant?: string;
  description: string;
}

export interface TouchpadConfig {
  tapToClick: boolean;
  naturalScroll: boolean;
  twoFingerScroll: boolean;
  disableWhileTyping: boolean;
  /** Pointer acceleration -1.0..1.0. */
  speed: number;
}

export interface PointerConfig {
  naturalScroll: boolean;
  /** Pointer acceleration -1.0..1.0. */
  speed: number;
  leftHanded: boolean;
}

/** Action bound to a multi-finger touchpad swipe. */
export type GestureAction = "none" | "workspace-left" | "workspace-right" | "overview" | "show-desktop";

export interface GestureConfig {
  threeFingerSwipe: GestureAction;
  fourFingerSwipe: GestureAction;
}

/** All xkb layouts available on the system, for the Settings picker. */
export async function availableLayouts(): Promise<KeyboardLayout[]> {
  return call<KeyboardLayout[]>("input.availableLayouts").then((r) => (Array.isArray(r) ? r : []));
}

/** Currently active layouts, in cycle order (Super+Space switches between them). */
export async function activeLayouts(): Promise<KeyboardLayout[]> {
  return call<KeyboardLayout[]>("input.activeLayouts").then((r) => (Array.isArray(r) ? r : []));
}

export async function setLayouts(layouts: KeyboardLayout[]): Promise<void> {
  await call("input.setLayouts", { layouts });
}

export async function touchpad(): Promise<TouchpadConfig> {
  return call<TouchpadConfig>("input.touchpad");
}

export async function setTouchpad(patch: Partial<TouchpadConfig>): Promise<void> {
  await call("input.setTouchpad", patch);
}

export async function pointer(): Promise<PointerConfig> {
  return call<PointerConfig>("input.pointer");
}

export async function setPointer(patch: Partial<PointerConfig>): Promise<void> {
  await call("input.setPointer", patch);
}

export async function gestures(): Promise<GestureConfig> {
  return call<GestureConfig>("input.gestures");
}

export async function setGestures(patch: Partial<GestureConfig>): Promise<void> {
  await call("input.setGestures", patch);
}

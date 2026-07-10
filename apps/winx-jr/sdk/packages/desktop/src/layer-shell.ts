// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export type Layer = "background" | "bottom" | "top" | "overlay";
export type Anchor = "top" | "bottom" | "left" | "right";

export interface LayerSurfaceOptions {
  layer: Layer;
  anchors: Anchor[];
  exclusiveZone?: number;
  marginTop?: number;
  marginBottom?: number;
  marginLeft?: number;
  marginRight?: number;
  keyboardInteractivity?: "none" | "exclusive" | "on-demand";
}

export interface LayerHandle {
  id: string;
}

export async function create(opts: LayerSurfaceOptions): Promise<LayerHandle> {
  return call<LayerHandle>("layerShell.create", opts);
}

export async function destroy(handle: LayerHandle): Promise<void> {
  await call("layerShell.destroy", handle);
}

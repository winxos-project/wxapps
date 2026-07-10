// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface Model {
  id: string;
  name: string;
  size: string;
  loaded: boolean;          // en disco (o cargado en el runtime)
  license?: string;
  params?: string;
  downloadable?: boolean;   // no está en disco → se puede descargar (winx-models pull)
  description?: string;
}

export interface Hardware {
  gpu: string;
  vram: string;
  npu: string;
}

export interface AiTools extends SidecarToolMap {
  list: { params: Record<string, never>; result: Model[] };
  pull: { params: { id: string }; result: { started: boolean; id: string } };
  hardware: { params: Record<string, never>; result: Hardware };
}

// Fallback de desarrollo (sin bridge): refleja el catálogo curado de winx-models.
const DEMO: Model[] = [
  { id: "qwen2.5:0.5b", name: "Qwen2.5 0.5B Instruct", size: "469 MB", loaded: true, license: "Apache-2.0", params: "0.5B", downloadable: false, description: "Modelo por defecto de WinX (horneado)." },
  { id: "qwen2.5:1.5b", name: "Qwen2.5 1.5B Instruct", size: "1.0 GB", loaded: false, license: "Apache-2.0", params: "1.5B", downloadable: true, description: "Más coherente; descargable." },
  { id: "smollm2:360m", name: "SmolLM2 360M Instruct", size: "369 MB", loaded: false, license: "Apache-2.0", params: "360M", downloadable: true, description: "El más diminuto." },
];

export const svc = createSidecarClient<AiTools>("ai", {
  list: () => DEMO,
  pull: ({ id }) => ({ started: false, id }),
  hardware: () => ({ gpu: "CPU (llama.cpp)", vram: "—", npu: "no" }),
});

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface UsbDevice {
  id: string;
  name: string;
  size: string;
  model: string;
}

export interface UsbTools extends SidecarToolMap {
  devices: { params: Record<string, never>; result: UsbDevice[] };
  write: { params: { device: string; iso: string }; result: { ok: boolean } };
}

const DEMO: UsbDevice[] = [
  { id: "sdb", name: "sdb", size: "32G", model: "SanDisk Ultra" },
  { id: "sdc", name: "sdc", size: "64G", model: "Kingston DataTraveler" },
];

export const svc = createSidecarClient<UsbTools>("usb", {
  devices: () => DEMO,
  write: () => ({ ok: true }),
});

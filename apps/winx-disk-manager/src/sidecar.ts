// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface DiskDevice {
  id: string;
  name: string;
  size: string;
  type: "disk" | "part" | "rom";
  mount: string;
  /** Uso del sistema de archivos montado, 0..100 (vacío si no aplica). */
  usedPct?: number;
}

/** Subvolumen Btrfs (ADR-0014). */
export interface Subvolume {
  id: number;
  path: string;
  usedGb: number;
  isDefault: boolean;
}

/** Ranura A/B del esquema de actualizaciones atómicas (ADR-0014). */
export interface ABSlot {
  slot: "A" | "B";
  subvol: string;
  version: string;
  active: boolean;   // montada como raíz ahora
  nextBoot: boolean; // se arrancará en el próximo reinicio
}

export interface DiskTools extends SidecarToolMap {
  list: { params: Record<string, never>; result: DiskDevice[] };
  subvolumes: { params: Record<string, never>; result: Subvolume[] };
  slots: { params: Record<string, never>; result: ABSlot[] };
}

const DEMO_DEVICES: DiskDevice[] = [
  { id: "nvme0n1", name: "nvme0n1", size: "512G", type: "disk", mount: "" },
  { id: "nvme0n1p1", name: " └ p1 (EFI)", size: "512M", type: "part", mount: "/boot/efi", usedPct: 12 },
  { id: "nvme0n1p2", name: " └ p2 (WinX btrfs)", size: "511G", type: "part", mount: "/", usedPct: 38 },
  { id: "sr0", name: "sr0", size: "1.4G", type: "rom", mount: "/run/live/medium" },
];

const DEMO_SUBVOLS: Subvolume[] = [
  { id: 256, path: "@", usedGb: 14.2, isDefault: true },
  { id: 257, path: "@home", usedGb: 63.7, isDefault: false },
  { id: 258, path: "@snapshots", usedGb: 8.1, isDefault: false },
  { id: 259, path: "@var-log", usedGb: 1.3, isDefault: false },
];

const DEMO_SLOTS: ABSlot[] = [
  { slot: "A", subvol: "@", version: "1.0.0-rc12", active: true, nextBoot: true },
  { slot: "B", subvol: "@_b", version: "1.0.0-rc11", active: false, nextBoot: false },
];

export const svc = createSidecarClient<DiskTools>("disk", {
  list: () => DEMO_DEVICES,
  subvolumes: () => DEMO_SUBVOLS,
  slots: () => DEMO_SLOTS,
});

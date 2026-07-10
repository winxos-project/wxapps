// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface Remote {
  id: string;
  name: string;
  type: string;
}

export interface RcloneTools extends SidecarToolMap {
  remotes: { params: Record<string, never>; result: Remote[] };
  sync: { params: { remote: string; path: string }; result: { ok: boolean } };
  status: { params: Record<string, never>; result: { ok: boolean; version: string } };
}

const DEMO: Remote[] = [
  { id: "drive", name: "drive", type: "Google Drive" },
  { id: "s3", name: "s3", type: "Amazon S3" },
  { id: "box", name: "box", type: "WebDAV" },
];

export const svc = createSidecarClient<RcloneTools>("rclone", {
  remotes: () => DEMO,
  sync: () => ({ ok: true }),
  status: () => ({ ok: true, version: "demo" }),
});

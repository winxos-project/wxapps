// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { ReactNode } from "react";

export interface SettingsModule {
  id: string;
  render: () => ReactNode;
  onActivate?: () => void;
  onDeactivate?: () => void;
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type { ReactNode } from "react";
import { Box } from "@mui/material";
import { TitleBar, StatusBar } from "@winxos/ui";

export interface AppShellProps {
  title: string;
  children: ReactNode;
}

/**
 * Wraps the application in a WinX-compliant chrome (TitleBar + content + StatusBar).
 * Keep this component thin: it should not own business state.
 */
export default function AppShell({ title, children }: AppShellProps) {
  return (
    <Box display="flex" flexDirection="column" minHeight="100vh">
      <TitleBar title={title} icon="assets/icon.png" />
      <Box component="main" flexGrow={1} sx={{ bgcolor: "background.default" }}>
        {children}
      </Box>
      <StatusBar message="Listo" />
    </Box>
  );
}

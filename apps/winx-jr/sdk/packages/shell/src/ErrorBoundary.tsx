// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Component, type ErrorInfo, type ReactNode } from "react";
import { Box, Button, Typography, Stack } from "@mui/material";

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Etiquetas ya traducidas (inyectadas por WinxApp). */
  labels: { title: string; reload: string };
}

interface ErrorBoundaryState {
  error: Error | null;
}

/** Captura errores de render del árbol de la app y muestra una pantalla de recuperación. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Log local únicamente — sin telemetría remota (política §5).
    console.error("winx-shell: unhandled render error", error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <Box
          role="alert"
          sx={{
            position: "fixed",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            p: 4,
            bgcolor: "background.default",
          }}
        >
          <Stack spacing={2} sx={{ maxWidth: 480, textAlign: "center" }}>
            <Typography variant="h6">{this.props.labels.title}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ wordBreak: "break-word" }}>
              {this.state.error.message}
            </Typography>
            <Box>
              <Button variant="contained" onClick={() => location.reload()}>
                {this.props.labels.reload}
              </Button>
            </Box>
          </Stack>
        </Box>
      );
    }
    return this.props.children;
  }
}

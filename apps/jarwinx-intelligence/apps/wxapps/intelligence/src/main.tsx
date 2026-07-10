// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { Window } from "@winx/desktop";
import React from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { useWinXTheme } from "@winx/web-bridge";
import { buildMuiTheme } from "./theme";
import { App } from "./App";

/** Raíz nativa: gestiona tema y monta la app en la ventana WinX OS JR. */
function NativeRoot(): React.ReactElement {
  const themeTokens = useWinXTheme();
  const muiTheme = buildMuiTheme(themeTokens);
  return (
    <ThemeProvider theme={muiTheme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  );
}

const win = await Window.create({
  title: "Intelligence",
  width: 1024,
  height: 700,
  minWidth: 600,
  minHeight: 400,
  icon: "icons/256.png",
});

const root = createRoot(win.container);
root.render(<NativeRoot />);

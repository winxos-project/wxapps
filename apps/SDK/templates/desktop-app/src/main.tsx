// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Native entrypoint for .wxapp binary. Bun compiles this with:
//   bun build --compile --target=winx-{x86_64,aarch64} src/main.tsx --outfile dist/app.wxapp
import { createWindow } from "@winxos/wxapp";
import { createRoot } from "react-dom/client";
import { WinXThemeProvider } from "@winxos/ui";
import { CssBaseline } from "@mui/material";
import App from "./App";

const window = await createWindow({
  title: "Desktop App Template",
  width: 960,
  height: 640,
  minWidth: 480,
  minHeight: 320,
  icon: "assets/icon.png",
  theme: "system",
});

createRoot(window.container).render(
  <WinXThemeProvider>
    <CssBaseline />
    <App />
  </WinXThemeProvider>,
);

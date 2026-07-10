// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Web entrypoint (cog/WPE vía winx-jr + dev `bun run dev`). WinxApp aporta tema,
// CssBaseline, i18n y accesibilidad; useAKI/useClipboard resuelven por el bridge.
import { createRoot } from "react-dom/client";
import { WinxApp } from "@winxos/ui";
import App from "./App";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <WinxApp initialMode="dark">
    <App />
  </WinxApp>,
);

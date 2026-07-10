// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { WinxApp } from "@winxos/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { catalog } from "./i18n.ts";

const root = document.getElementById("root");
if (!root) throw new Error("winx-firewall-gui: #root not found");

createRoot(root).render(
  <StrictMode>
    <WinxApp catalog={catalog}>
      <App />
    </WinxApp>
  </StrictMode>,
);

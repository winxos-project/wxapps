// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
// jarwinx-flow — Motor de automatización no-code v0.1 (ADR-0027)

import { WinxApp } from "@winxos/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";

const root = document.getElementById("root");
if (!root) throw new Error("jarwinx-flow: #root not found");

createRoot(root).render(
  <StrictMode>
    <WinxApp>
      <App />
    </WinxApp>
  </StrictMode>,
);

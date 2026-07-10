// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
// org.winxos.vpn — entrada .wxapp
import { WinxApp } from "@winxos/ui";
import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App.tsx";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <WinxApp defaultMode="dark">
      <App />
    </WinxApp>
  </React.StrictMode>,
);

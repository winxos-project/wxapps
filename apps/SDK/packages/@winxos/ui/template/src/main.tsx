// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// PLANTILLA .wxapp — entry point. Copia esta carpeta a apps/wxapps/<tu-app>/ y
// renombra. Lo ÚNICO imprescindible para el aspecto homogéneo es envolver la app
// en <WinxApp>: aporta tema, dark/light según el SO, Glass y CssBaseline.

import { createRoot } from "react-dom/client";
import { WinxApp } from "@winxos/ui";
import { App } from "./App";

const container = document.getElementById("root");
if (!container) throw new Error("No se encontró el elemento #root");

createRoot(container).render(
  <WinxApp>
    <App />
  </WinxApp>,
);

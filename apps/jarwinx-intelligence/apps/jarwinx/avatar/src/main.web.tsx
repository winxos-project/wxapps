// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors
//
// Entry point web — browser / JarWinX Server.
// El avatar se inyecta como un overlay fijo sobre el JarWinX Web Shell.
// No necesita crear ventana; el DOM ya está disponible.

import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

// Crear un contenedor aislado fuera del flujo del documento
const container = document.createElement("div");
container.id = "jarwinx-avatar-root";
container.style.cssText = [
  "position: fixed",
  "top: 0",
  "left: 0",
  "width: 0",
  "height: 0",
  "overflow: visible",
  "pointer-events: none",
  "z-index: 9999",
].join(";");

// Permitir interacción en los hijos (el avatar sí es clickable)
container.style.pointerEvents = "none";

document.body.appendChild(container);

const root = createRoot(container);
root.render(
  <div style={{ pointerEvents: "auto" }}>
    <App />
  </div>,
);

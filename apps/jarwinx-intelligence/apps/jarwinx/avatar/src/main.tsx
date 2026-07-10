// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors
//
// Entry point nativo — WinX OS JR.
// Crea una ventana transparente, sin decoración y siempre por encima
// del resto de ventanas. Monta el árbol React del avatar.

import { Window } from "@winx/desktop";
import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

const win = await Window.create({
  title: "JarWinX Avatar",
  width: 160,
  height: 160,
  minWidth: 100,
  minHeight: 100,
  icon: "icons/256.png",
  // Ventana sin decoración (sin barra de título)
  decorations: false,
  // Siempre por encima de otras ventanas
  alwaysOnTop: true,
  // Fondo transparente para que solo se vean las partículas
  transparent: true,
  // No aparece en la barra de tareas
  skipTaskbar: true,
  // Posición inicial: esquina inferior derecha
  x: -180,
  y: -180,
});

const root = createRoot(win.container);
root.render(<App />);

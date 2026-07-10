// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors
//
// Configuración de Vite para servir la app Intelligence como SPA web
// independiente de WinX OS JR / WinX OS. Pensada para desarrollo y para
// despliegues alternativos (servidor estático) sin JarWinX Server.
//
// El bundle nativo .wxapp sigue generándose con `bun build` (ver package.json).

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Modo desarrollo por defecto: mocks de AKI / sesión / tema sin red.
const DEV_MOCK = process.env["WINX_DEV_MOCK"] ?? "1";
const JARWINX_SERVER_URL = process.env["JARWINX_SERVER_URL"] ?? "";
const JARWINX_MODELS_URL = process.env["JARWINX_MODELS_URL"] ?? "";
const JARWINX_MODEL_ID = process.env["JARWINX_MODEL_ID"] ?? "";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@winx/aki": path.resolve(__dirname, "../../../sdk/packages/@winx/aki/src/index.ts"),
      "@winx/desktop": path.resolve(__dirname, "../../../sdk/packages/@winx/desktop/src/index.ts"),
      "@winx/web-bridge": path.resolve(__dirname, "../../../sdk/packages/@winx/web-bridge/src/index.ts"),
    },
  },
  // Sustitución estática para que el código que consulta process.env funcione
  // en el navegador sin necesidad de polyfills runtime.
  define: {
    "process.env": JSON.stringify({
      WINX_DEV_MOCK: DEV_MOCK,
      JARWINX_SERVER_URL,
      JARWINX_MODELS_URL,
      JARWINX_MODEL_ID,
      NODE_ENV: process.env["NODE_ENV"] ?? "development",
    }),
    process: JSON.stringify({
      env: {
        WINX_DEV_MOCK: DEV_MOCK,
        JARWINX_SERVER_URL,
        JARWINX_MODELS_URL,
        JARWINX_MODEL_ID,
        NODE_ENV: process.env["NODE_ENV"] ?? "development",
      },
    }),
  },
  server: {
    port: 5173,
    strictPort: false,
    open: false,
  },
  build: {
    outDir: "dist",
    sourcemap: true,
    target: "es2022",
    rollupOptions: {
      // Deps OPCIONALES inter-app que NO viven en este workspace. Se importan
      // de forma perezosa (import dinámico envuelto en try/catch) y, en el
      // bundle web, deben quedar como externas: en runtime el navegador no las
      // resuelve y el código se degrada limpiamente (sin presencia / sin acorn).
      external: ["@winxos/interwinxos", "acorn"],
    },
  },
});

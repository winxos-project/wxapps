// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const DEV_MOCK = process.env["WINX_DEV_MOCK"] ?? "1";
const JARWINX_SERVER_URL = process.env["JARWINX_SERVER_URL"] ?? "";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@winx/desktop": path.resolve(__dirname, "../../../sdk/packages/@winx/desktop/src/index.ts"),
      "@winx/web-bridge": path.resolve(__dirname, "../../../sdk/packages/@winx/web-bridge/src/index.ts"),
    },
  },
  define: {
    "process.env": JSON.stringify({
      WINX_DEV_MOCK: DEV_MOCK,
      JARWINX_SERVER_URL,
      NODE_ENV: process.env["NODE_ENV"] ?? "development",
    }),
    process: JSON.stringify({
      env: {
        WINX_DEV_MOCK: DEV_MOCK,
        JARWINX_SERVER_URL,
        NODE_ENV: process.env["NODE_ENV"] ?? "development",
      },
    }),
  },
  build: {
    outDir: "dist",
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ["react", "react-dom"],
          mui: ["@mui/material", "@mui/icons-material"],
        },
      },
    },
  },
  server: {
    port: 3001,
    open: false,
  },
});

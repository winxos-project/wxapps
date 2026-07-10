import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// winx-security-audit — app .wxapp sobre Vite + @winxos/ui (ADR-0090). build → dist/index.html.
export default defineConfig({
  plugins: [react()],
  server: { port: 5347 },
});

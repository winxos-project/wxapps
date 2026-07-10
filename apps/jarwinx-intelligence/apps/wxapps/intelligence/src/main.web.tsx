// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider, CssBaseline, Box, CircularProgress } from "@mui/material";
import { useWinXTheme, useSession } from "@winx/web-bridge";
import { buildMuiTheme } from "./theme";
import { App } from "./App";
import { LoginView } from "./components/LoginView";

/**
 * Raíz web: gestiona autenticación (JarWinX Server) y tema antes de montar la app.
 *
 * Flujo:
 * 1. Verifica sesión → `GET /api/auth/session` (o mock inmediato en dev).
 * 2. Si no autenticado → muestra `LoginView`.
 * 3. Si autenticado → monta `<App onLogout>` con tema WinX sincronizado.
 */
function WebRoot(): React.ReactElement {
  const themeTokens = useWinXTheme();
  const muiTheme = buildMuiTheme(themeTokens);
  const { session, loading, logout } = useSession();
  // loginKey fuerza re-mount de useSession tras login exitoso
  const [loginKey, setLoginKey] = useState(0);

  return (
    <ThemeProvider theme={muiTheme}>
      <CssBaseline />
      {loading ? (
        // Pantalla de carga durante la verificación de sesión
        <Box
          role="status"
          aria-label="Verificando sesión"
          aria-live="polite"
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: "100vh",
          }}
        >
          <CircularProgress aria-label="Cargando…" />
        </Box>
      ) : session.authenticated ? (
        <App key={loginKey} onLogout={logout} />
      ) : (
        <LoginView
          onLogin={() => {
            setLoginKey((k) => k + 1);
            // Provocar re-check de sesión forzando remount del hook
            window.location.reload();
          }}
        />
      )}
    </ThemeProvider>
  );
}

const container = document.getElementById("root");
if (!container) throw new Error("No existe el elemento #root en el DOM");
const root = createRoot(container);
root.render(<WebRoot />);

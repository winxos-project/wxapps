// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import React, { useState } from "react";
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
} from "@mui/material";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";

interface LoginViewProps {
  onLogin: () => void;
}

function isMockMode(): boolean {
  if (typeof process === "undefined") return false;
  const env = process.env as Record<string, string | undefined>;
  return env["WINX_DEV_MOCK"] === "1" || env["NODE_ENV"] === "development";
}

function getJarWinXBase(): string {
  const url =
    typeof process !== "undefined"
      ? (process.env as Record<string, string | undefined>)["JARWINX_SERVER_URL"] ?? ""
      : "";
  return url || "https://localhost:18443";
}

/**
 * Pantalla de inicio de sesión para el modo web (JarWinX Server).
 *
 * En modo nativo o mock, el login se simula sin llamada real a la red.
 * Las credenciales NUNCA se envían salvo a `POST /api/auth/login`
 * en el mismo origen de JarWinX Server.
 */
export function LoginView({ onLogin }: LoginViewProps): React.ReactElement {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isDev = isMockMode();

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const user = username.trim();
    if (!user || !password) return;
    setLoading(true);
    setError(null);

    if (isDev) {
      // Mock: simular latencia sin llamada de red real
      await new Promise<void>((r) => setTimeout(r, 400));
      setLoading(false);
      onLogin();
      return;
    }

    const base = getJarWinXBase();
    try {
      const res = await fetch(`${base}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username: user, password }),
      });
      if (res.ok) {
        onLogin();
      } else if (res.status === 401) {
        setError("Usuario o contraseña incorrectos.");
      } else if (res.status === 429) {
        setError("Demasiados intentos. Espera un momento antes de volver a intentarlo.");
      } else {
        setError(`Error del servidor (${res.status}). Inténtalo de nuevo.`);
      }
    } catch {
      setError(
        "No se puede conectar con JarWinX Server. Verifica que esté activo en el equipo."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      id="main-content"
      role="main"
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
        bgcolor: "background.default",
        p: 2,
      }}
    >
      <Paper
        component="form"
        onSubmit={(e: React.FormEvent) => void handleSubmit(e)}
        sx={{ p: 4, width: "100%", maxWidth: 380 }}
        aria-label="Inicio de sesión en Intelligence"
      >
        {/* Encabezado */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 3 }}>
          <SmartToyIcon color="primary" sx={{ fontSize: 40 }} />
          <Box>
            <Typography variant="h6" fontWeight={700} lineHeight={1.2}>
              Intelligence
            </Typography>
            <Typography variant="caption" color="text.secondary">
              WinX Agent — JarWinX Server
            </Typography>
          </Box>
        </Box>

        {isDev && (
          <Alert severity="info" sx={{ mb: 2 }} role="note">
            <strong>Modo desarrollo</strong> — cualquier credencial es válida.
          </Alert>
        )}

        {error && (
          <Alert severity="error" role="alert" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <TextField
          label="Usuario"
          value={username}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUsername(e.target.value)}
          fullWidth
          autoComplete="username"
          autoFocus
          disabled={loading}
          required
          inputProps={{ "aria-label": "Nombre de usuario", "aria-required": "true" }}
          sx={{ mb: 2 }}
        />

        <TextField
          label="Contraseña"
          type="password"
          value={password}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
          fullWidth
          autoComplete="current-password"
          disabled={loading}
          required
          inputProps={{ "aria-label": "Contraseña", "aria-required": "true" }}
          sx={{ mb: 3 }}
        />

        <Button
          type="submit"
          variant="contained"
          fullWidth
          disabled={loading || !username.trim() || !password}
          aria-label="Iniciar sesión"
          startIcon={loading ? undefined : <LockOutlinedIcon />}
        >
          {loading ? <CircularProgress size={20} color="inherit" /> : "Iniciar sesión"}
        </Button>
      </Paper>
    </Box>
  );
}

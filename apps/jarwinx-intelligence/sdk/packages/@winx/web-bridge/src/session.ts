// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { useState, useEffect } from "react";
import { runtime } from "./runtime";

// ── Tipos públicos ─────────────────────────────────────────────────────────────

export interface SessionInfo {
  authenticated: boolean;
  username?: string;
  expiresAt?: Date;
}

export interface UseSessionResult {
  session: SessionInfo;
  loading: boolean;
  logout: () => Promise<void>;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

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

const DEV_SESSION: SessionInfo = {
  authenticated: true,
  username: "dev",
  expiresAt: new Date(Date.now() + 8 * 3600 * 1000),
};

// ── Hook ───────────────────────────────────────────────────────────────────────

/**
 * Hook React que verifica y mantiene la sesión activa con JarWinX Server.
 *
 * Comportamiento por entorno:
 * - **Nativo** (WinX OS JR): el OS gestiona la identidad — siempre autenticado.
 * - **Mock** (`WINX_DEV_MOCK=1`): devuelve usuario de desarrollo inmediatamente.
 * - **Web + JarWinX Server**: llama a `GET /api/auth/session` y suscribe a
 *   eventos `session.expired` vía WebSocket `/api/events`.
 */
export function useSession(): UseSessionResult {
  const [session, setSession] = useState<SessionInfo>({ authenticated: false });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Nativo o mock → autenticación inmediata sin llamada de red
    if (runtime === "native" || isMockMode()) {
      setSession(DEV_SESSION);
      setLoading(false);
      return;
    }

    const base = getJarWinXBase();
    let ws: WebSocket | null = null;
    let aborted = false;

    async function checkSession(): Promise<void> {
      try {
        const res = await fetch(`${base}/api/auth/session`, {
          credentials: "include",
        });
        if (aborted) return;
        if (res.ok) {
          const data = (await res.json()) as {
            username: string;
            expiresAt?: string;
          };
          setSession({
            authenticated: true,
            username: data.username,
            expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
          });
        } else {
          setSession({ authenticated: false });
        }
      } catch {
        // Servidor no disponible → sesión no autenticada
        if (!aborted) setSession({ authenticated: false });
      } finally {
        if (!aborted) setLoading(false);
      }
    }

    function subscribeSessionEvents(): void {
      const wsUrl = base.replace(/^http/, "ws") + "/api/events";
      ws = new WebSocket(wsUrl);

      ws.onmessage = (e: MessageEvent<string>) => {
        try {
          const msg = JSON.parse(e.data) as { type: string };
          if (msg.type === "session.expired") {
            setSession({ authenticated: false });
          }
        } catch {
          // ignorar mensajes malformados
        }
      };

      ws.onerror = () => {
        ws = null;
      };
    }

    void checkSession();
    subscribeSessionEvents();

    return () => {
      aborted = true;
      ws?.close();
    };
  }, []);

  const logout = async (): Promise<void> => {
    if (isMockMode() || runtime === "native") {
      setSession({ authenticated: false });
      return;
    }
    const base = getJarWinXBase();
    try {
      await fetch(`${base}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // ignorar errores de red en logout — la sesión se limpia igualmente
    }
    setSession({ authenticated: false });
  };

  return { session, loading, logout };
}

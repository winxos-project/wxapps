// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { useCallback, useEffect, useState } from "react";
import { vpn, type VpnStatus } from "./sidecar.ts";

function msg(e: unknown): string { return e instanceof Error ? e.message : String(e); }

export interface VpnState {
  status: VpnStatus | null;
  error: string | null;
  busy: boolean;
  available: boolean;
  reload: () => Promise<void>;
  up: (tunnel: string) => Promise<void>;
  down: (tunnel: string) => Promise<void>;
  importConf: (path: string) => Promise<string>;
}

/** Estado de los tuneles WireGuard via `winx-vpnd`. Degrada sin romper la UI. */
export function useVpn(): VpnState {
  const [status, setStatus] = useState<VpnStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setBusy(true);
    try { setStatus(await vpn.call("status")); setError(null); }
    catch (e) { setStatus({ tunnels: [] }); setError(msg(e)); }
    finally { setBusy(false); }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const run = useCallback(async (op: () => Promise<unknown>) => {
    setBusy(true);
    try { await op(); setError(null); await reload(); }
    catch (e) { setError(msg(e)); throw e; }
    finally { setBusy(false); }
  }, [reload]);

  return {
    status, error, busy, available: vpn.available(),
    reload,
    up: (t) => run(() => vpn.call("up", { tunnel: t })) as Promise<void>,
    down: (t) => run(() => vpn.call("down", { tunnel: t })) as Promise<void>,
    importConf: async (path) => {
      const r = await vpn.call("import", { path });
      await reload();
      return r.name;
    },
  };
}

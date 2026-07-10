// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { firewall } from "@winxos/desktop";
import { useCallback, useEffect, useState } from "react";

export interface FirewallState {
  status: firewall.FirewallStatus | null;
  error: string | null;
  busy: boolean;
  reload: () => Promise<void>;
  add: (input: firewall.AddRuleInput) => Promise<void>;
  remove: (handle: string) => Promise<void>;
  setPolicy: (policy: firewall.ChainPolicy) => Promise<void>;
}

const EMPTY: firewall.FirewallStatus = { policy: "drop", rules: [], mock: true };

/**
 * Hook de estado del firewall: lee el estado actual del backend nftables vía
 * `@winxos/desktop/firewall` y expone las operaciones cableadas. Recarga
 * automáticamente tras cada operación con éxito.
 */
export function useFirewall(): FirewallState {
  const [status, setStatus] = useState<firewall.FirewallStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setBusy(true);
    try {
      const s = await firewall.status();
      setStatus(s);
      setError(null);
    } catch (err) {
      // Sin backend (dev/CI): degradar a deny-all por defecto, no romper la UI.
      setStatus(EMPTY);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = useCallback(
    async (op: () => Promise<void>) => {
      setBusy(true);
      try {
        await op();
        setError(null);
        await reload();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [reload],
  );

  const add = useCallback(
    (input: firewall.AddRuleInput) => run(() => firewall.add(input).then(() => undefined)),
    [run],
  );
  const remove = useCallback((handle: string) => run(() => firewall.remove(handle)), [run]);
  const setPolicy = useCallback(
    (policy: firewall.ChainPolicy) => run(() => firewall.setPolicy(policy)),
    [run],
  );

  return { status, error, busy, reload, add, remove, setPolicy };
}

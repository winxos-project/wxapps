// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { useCallback, useEffect, useState } from "react";
import { vault, type VaultEntry, type VaultSecret } from "./sidecar.ts";

function msg(e: unknown): string { return e instanceof Error ? e.message : String(e); }

export function useVault() {
  const [unlocked, setUnlocked] = useState(false);
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try { setEntries((await vault.call("list")).entries); } catch (e) { setError(msg(e)); }
  }, []);

  const unlock = useCallback(async (passphrase: string) => {
    setBusy(true);
    try {
      const r = await vault.call("unlock", { passphrase });
      setUnlocked(r.ok); setError(r.ok ? null : "Passphrase incorrecta");
      if (r.ok) await refresh();
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  }, [refresh]);

  const lock = useCallback(async () => {
    await vault.call("lock"); setUnlocked(false); setEntries([]);
  }, []);

  const reveal = useCallback(async (id: string): Promise<VaultSecret> => (await vault.call("get", { id })).entry, []);

  useEffect(() => { if (unlocked) void refresh(); }, [unlocked, refresh]);
  return { unlocked, entries, error, busy, available: vault.available(), unlock, lock, reveal, refresh };
}

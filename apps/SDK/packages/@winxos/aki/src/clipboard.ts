// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Clipboard convenience hook over the AKI `clipboard.read` / `clipboard.write`
// tools (Tier 2 mandatory group — ADR-0054, §8.3). Apps SHOULD use this rather
// than the browser Clipboard API so copy/paste flows through the WinX broker
// (Wayland `wl-clipboard` backend) and is auditable.

import { useCallback } from "react";
import { useAKI } from "./index";

export interface ClipboardApi {
  /** Read the current clipboard text (empty string if unavailable). */
  read: () => Promise<string>;
  /** Write text to the clipboard. */
  write: (text: string) => Promise<void>;
}

/** React hook exposing read/write helpers bound to the AKI clipboard tools. */
export function useClipboard(): ClipboardApi {
  const aki = useAKI();
  const read = useCallback(async () => {
    try {
      return await aki.call("clipboard.read", {});
    } catch {
      return "";
    }
  }, [aki]);
  const write = useCallback(
    async (text: string) => {
      await aki.call("clipboard.write", { text });
    },
    [aki],
  );
  return { read, write };
}

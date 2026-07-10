// SPDX-License-Identifier: MIT
// Stub SDK — replaced by native implementation in WinX OS JR runtime.

export interface WinxosThemeTokens {
  colorPrimary: string;
  colorSecondary: string;
  colorScheme: "light" | "dark";
  colorBackground: string;
  colorSurface: string;
  colorText: string;
  fontFamily: string;
  borderRadius: string;
}

export interface AkiBridge {
  invoke(tool: string, args?: Record<string, unknown>): Promise<unknown>;
  stream(tool: string, args: Record<string, unknown>): AsyncIterable<unknown>;
  disconnect(): void;
}

// In native mode the runtime injects window.__WINXOS_AKI_BRIDGE__.
// In web mode (JarWinX Server) we proxy via WebSocket at /api/aki.
export async function createAkiBridge(): Promise<AkiBridge> {
  // biome-ignore lint/suspicious/noExplicitAny: runtime injection
  const native = (window as any).__WINXOS_AKI_BRIDGE__;
  if (native) return native as AkiBridge;

  let callId = 0;
  const pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  const ws = new WebSocket(`wss://${location.host}/api/aki`);

  await new Promise<void>((resolve, reject) => {
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error("AKI WebSocket connect failed"));
  });

  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data as string) as {
      id?: string;
      result?: unknown;
      error?: string;
    };
    if (msg.id) {
      const p = pending.get(msg.id);
      if (p) {
        pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error));
        else p.resolve(msg.result);
      }
    }
  });

  return {
    invoke(tool, args = {}) {
      const id = String(++callId);
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, type: "invoke", tool, args }));
      });
    },

    stream(tool, args) {
      const id = String(++callId);
      const streamId = `stream-${id}`;

      return (async function* () {
        const queue: unknown[] = [];
        let notify: (() => void) | null = null;
        let done = false;

        const handler = (ev: MessageEvent) => {
          const msg = JSON.parse(ev.data as string) as {
            streamId?: string;
            chunk?: unknown;
            done?: boolean;
          };
          if (msg.streamId !== streamId) return;
          if (msg.done) {
            done = true;
          } else if (msg.chunk !== undefined) {
            queue.push(msg.chunk);
          }
          notify?.();
        };

        ws.addEventListener("message", handler);
        ws.send(JSON.stringify({ id, type: "stream", tool, args, streamId }));

        try {
          while (!done || queue.length > 0) {
            if (queue.length > 0) {
              yield queue.shift();
            } else {
              await new Promise<void>((r) => { notify = r; });
              notify = null;
            }
          }
        } finally {
          ws.removeEventListener("message", handler);
        }
      })();
    },

    disconnect() {
      ws.close();
    },
  };
}

// Theme tokens are injected via window.__WINXOS_THEME__ by the runtime,
// or derived from the browser's prefers-color-scheme as a fallback.
export function useWinxosTheme(): WinxosThemeTokens | null {
  // biome-ignore lint/suspicious/noExplicitAny: runtime injection
  const injected = (window as any).__WINXOS_THEME__ as WinxosThemeTokens | undefined;
  if (injected) return injected;

  const dark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true;
  return {
    colorPrimary: "#7c4dff",
    colorSecondary: "#448aff",
    colorScheme: dark ? "dark" : "light",
    colorBackground: dark ? "#121212" : "#ffffff",
    colorSurface: dark ? "#1e1e1e" : "#f5f5f5",
    colorText: dark ? "#ffffff" : "#000000",
    fontFamily: '"Inter", "Roboto", sans-serif',
    borderRadius: "8px",
  };
}

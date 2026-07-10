// SPDX-License-Identifier: MIT
// Stub SDK — replaced by native IPC in WinX OS JR runtime.
//
// InterwinxOS unifica los dos patrones de IPC inter-app de WinX OS sobre un
// único transporte (WebSocket en web / inyección nativa `__WINXOS_IPC__` en JR):
//   • RPC request/response   →  call(targetAppId, method, args)
//   • Bus de eventos pub/sub →  publish(event, payload) / subscribe(channel, fn)
//
// Es el sucesor homogéneo del antiguo `@winx/interwinx` (clase `InterWinX`):
// mismo bus, scope `@winxos/*` para alinear todos los paquetes del SDK.

export interface InterwinxOSOptions {
  timeout?: number;
}

/** Handler de un canal pub/sub. Recibe el payload del evento publicado. */
export type InterwinxOSHandler = (payload: unknown) => void;

interface RpcFrame {
  id?: string;
  result?: unknown;
  error?: string;
  /** Frame de evento pub/sub: canal de entrega + payload. */
  channel?: string;
  payload?: unknown;
}

export class InterwinxOS {
  private readonly appId: string;
  private ws: WebSocket | null = null;
  private callId = 0;
  private readonly pending = new Map<
    string,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();
  /** Suscriptores pub/sub por canal. */
  private readonly subs = new Map<string, Set<InterwinxOSHandler>>();

  constructor(appId: string, _opts?: InterwinxOSOptions) {
    this.appId = appId;
  }

  private async connect(): Promise<WebSocket> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return this.ws;

    // biome-ignore lint/suspicious/noExplicitAny: runtime injection
    const native = (window as any).__WINXOS_IPC__;
    if (native) {
      this.ws = native as WebSocket;
      return this.ws;
    }

    const ws = new WebSocket(`wss://${location.host}/api/interwinxos?app=${encodeURIComponent(this.appId)}`);
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error("InterwinxOS WebSocket connect failed"));
    });

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data as string) as RpcFrame;
      // Frame de evento pub/sub → repartir a los suscriptores del canal.
      if (msg.channel) {
        const handlers = this.subs.get(msg.channel);
        if (handlers) for (const fn of handlers) fn(msg.payload);
        return;
      }
      // Frame RPC → resolver/rechazar la llamada pendiente.
      const p = msg.id ? this.pending.get(msg.id) : undefined;
      if (p && msg.id) {
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error));
        else p.resolve(msg.result);
      }
    };

    this.ws = ws;
    return ws;
  }

  /** RPC request/response a otra app (allowlist aplicada por el broker). */
  async call(
    targetAppId: string,
    method: string,
    args?: Record<string, unknown>,
  ): Promise<unknown> {
    const ws = await this.connect();
    const id = String(++this.callId);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, from: this.appId, to: targetAppId, method, args: args ?? {} }));
    });
  }

  /**
   * Publica un evento en el bus inter-app. El canal de entrega es
   * `${this.appId}:${event}` (p.ej. `org.winx.intelligence:state.changed`).
   * Best-effort: si el bus no está disponible no lanza.
   */
  async publish(event: string, payload?: unknown): Promise<void> {
    const ws = await this.connect();
    ws.send(JSON.stringify({ from: this.appId, event, channel: `${this.appId}:${event}`, payload }));
  }

  /**
   * Suscribe un handler a un canal del bus (`appId:event`). Devuelve la función
   * para cancelar la suscripción.
   */
  subscribe(channel: string, handler: InterwinxOSHandler): () => void {
    let set = this.subs.get(channel);
    if (!set) {
      set = new Set();
      this.subs.set(channel, set);
    }
    set.add(handler);
    // Asegura el transporte conectado para recibir eventos del canal.
    void this.connect().then((ws) => {
      ws.send(JSON.stringify({ from: this.appId, action: "subscribe", channel }));
    }).catch(() => undefined);
    return () => {
      const s = this.subs.get(channel);
      if (s) {
        s.delete(handler);
        if (s.size === 0) this.subs.delete(channel);
      }
    };
  }

  disconnect(): void {
    this.ws?.close();
    this.ws = null;
    this.subs.clear();
    this.pending.clear();
  }
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `AgentEventBus` — bus de eventos del runtime del agente (M2.8).
 *
 * Centraliza los eventos que el `Runtime` emite hacia las superficies de UI
 * (chat, panel de herramientas, log) y hacia el publicador de presencia. Cada
 * evento lleva un número de secuencia monótono (`seq`) y un `timestamp`, de
 * modo que un consumidor que se (re)conecta puede pedir el {@link AgentEventBus.snapshot}
 * de los últimos eventos y reanudar sin perder estado.
 *
 * Módulo puro: sin imports de valor de `@winx/*`, testeable sin `node_modules`.
 */

/** Tipos de evento que circulan por el bus. */
export type AgentEventKind =
  | "stream_delta"
  | "message_added"
  | "tool_call_started"
  | "tool_call_finished"
  | "pause_required"
  | "pause_cleared"
  | "thread_updated"
  | "error";

/** Carga útil de cada tipo de evento (antes de sellar `seq`/`timestamp`). */
export interface AgentEventPayloadMap {
  /** Fragmento de texto en streaming del LLM. */
  stream_delta: { text: string };
  /** Mensaje completo añadido al hilo. */
  message_added: { role: "user" | "assistant" | "system"; content: string };
  /** Comienza la ejecución de una herramienta. */
  tool_call_started: {
    callId: string;
    tool: string;
    args: Record<string, unknown>;
  };
  /** Termina la ejecución de una herramienta (éxito o error). */
  tool_call_finished: {
    callId: string;
    tool: string;
    ok: boolean;
    result?: unknown;
    error?: string;
  };
  /** El runtime requiere confirmación humana para continuar (kill-switch/gate). */
  pause_required: { reason: string; tool?: string };
  /** Se ha resuelto la pausa y el runtime puede continuar. */
  pause_cleared: { reason?: string };
  /** El hilo de conversación cambió (id, título, etc.). */
  thread_updated: { threadId: string; title?: string };
  /** Error no recuperable del runtime. */
  error: { message: string; detail?: string };
}

/** Evento sellado emitido por el bus, con metadatos de orden y tiempo. */
export type AgentBusEvent = {
  [K in AgentEventKind]: {
    kind: K;
    seq: number;
    timestamp: number;
    payload: AgentEventPayloadMap[K];
  };
}[AgentEventKind];

/** Entrada de un evento a publicar (sin `seq`/`timestamp`, los sella el bus). */
export type AgentEventInput = {
  [K in AgentEventKind]: { kind: K; payload: AgentEventPayloadMap[K] };
}[AgentEventKind];

/** Función suscriptora. Devuelve `void`; no debe lanzar. */
export type AgentEventListener = (event: AgentBusEvent) => void;

export interface AgentEventBusOptions {
  /** Tamaño del buffer circular para `snapshot`. Por defecto 200. */
  bufferSize?: number;
  /** Reloj inyectable para timestamps deterministas (tests). */
  now?: () => number;
}

/**
 * Bus de eventos con secuencia monótona y buffer circular para reconexión.
 */
export class AgentEventBus {
  private seqCounter = 0;
  private readonly listeners = new Set<AgentEventListener>();
  private readonly buffer: AgentBusEvent[] = [];
  private readonly bufferSize: number;
  private readonly now: () => number;

  constructor(opts: AgentEventBusOptions = {}) {
    this.bufferSize = Math.max(1, opts.bufferSize ?? 200);
    this.now = opts.now ?? (() => Date.now());
  }

  /** Número de secuencia del último evento publicado (0 si ninguno). */
  get lastSeq(): number {
    return this.seqCounter;
  }

  /**
   * Publica un evento: le asigna `seq` y `timestamp`, lo almacena en el buffer
   * y lo entrega a todos los suscriptores. Devuelve el evento sellado.
   */
  publish(input: AgentEventInput): AgentBusEvent {
    const event = {
      kind: input.kind,
      seq: ++this.seqCounter,
      timestamp: this.now(),
      payload: input.payload,
    } as AgentBusEvent;

    this.buffer.push(event);
    if (this.buffer.length > this.bufferSize) this.buffer.shift();

    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Un suscriptor defectuoso no debe romper la entrega a los demás.
      }
    }
    return event;
  }

  /**
   * Suscribe un listener. Devuelve una función para cancelar la suscripción.
   */
  subscribe(listener: AgentEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Devuelve los eventos del buffer con `seq` estrictamente mayor que `afterSeq`
   * (0 = todos los disponibles). Permite a un consumidor reanudar tras
   * reconectar sin perder eventos recientes.
   */
  snapshot(afterSeq = 0): AgentBusEvent[] {
    return this.buffer.filter((event) => event.seq > afterSeq);
  }

  /** Elimina todos los suscriptores y vacía el buffer. */
  dispose(): void {
    this.listeners.clear();
    this.buffer.length = 0;
  }
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * PresencePublisher — productor del contrato de **presencia del agente vivo**.
 *
 * Es la contraparte del consumidor que vive en el avatar
 * (`org.winx.jarwinx.avatar`): el servicio Intelligence publica
 * `AgentPresenceEvent` en el canal InterWinX `org.winx.intelligence:state.changed`
 * y el avatar lo traduce a feedback visual y, cuando procede, a voz.
 *
 * Diseño:
 * - Conexión perezosa a `@winxos/interwinxos` (import dinámico). Si el bus no está
 *   disponible (modo web/test), los eventos se descartan silenciosamente —
 *   nunca rompe la UI.
 * - Hasta que el bus conecta, los eventos se almacenan en un buffer y se
 *   vuelcan en orden al conectar.
 * - Transporte y reloj inyectables para tests deterministas y sin red.
 *
 * El tipo del evento (`AgentPresenceEvent`) es la fuente única compartida en
 * `@winx/web-bridge`; se importa solo-tipo, de modo que el publicador no
 * crea dependencia de runtime con el SDK.
 */

import type {
  ActivityOrigin,
  AgentPresenceEvent,
  AgentPresenceState,
  CLevel,
  VoicePrompt,
} from "@winx/web-bridge";

// Reexportar el contrato de presencia como superficie pública del publicador,
// para que los consumidores (y tests) no dependan directamente del SDK.
export type {
  ActivityOrigin,
  AgentPresenceEvent,
  AgentPresenceState,
  CLevel,
  VoicePrompt,
};

/**
 * App ID del servicio Intelligence (productor de presencia). El canal completo
 * que consume el avatar es `${SERVICE_APP_ID}:${PRESENCE_EVENT}`, que debe
 * coincidir con `PRESENCE_CHANNEL` de `@winx/web-bridge`
 * (`"org.winx.intelligence:state.changed"`).
 */
const SERVICE_APP_ID = "org.winx.intelligence";
/** Nombre del evento dentro del bus InterWinX del servicio. */
const PRESENCE_EVENT = "state.changed";

/** Sumidero de eventos de presencia (inyectable en tests). */
export type PresenceTransport = (event: AgentPresenceEvent) => void;

/** Datos de un cambio de presencia antes de sellar timestamp/origen. */
export interface PresenceInput {
  state: AgentPresenceState;
  message?: string;
  detail?: string;
  control?: CLevel;
  initiatedBy?: ActivityOrigin;
  /** Petición de voz; solo se conserva cuando `state === "asking"`. */
  voice?: VoicePrompt;
}

export interface PresencePublisherOptions {
  /** Transporte personalizado. Por defecto, conecta a InterWinX. */
  transport?: PresenceTransport;
  /** Reloj inyectable para timestamps deterministas (tests). */
  now?: () => number;
}

export interface PresencePublisher {
  /** Publica un cambio de estado de presencia y devuelve el evento sellado. */
  publish(input: PresenceInput): AgentPresenceEvent;
  /** Estado de presencia actual (último publicado). */
  readonly state: AgentPresenceState;
  /** Libera el bus y descarta cualquier evento en buffer. */
  dispose(): void;
}

/**
 * Crea un publicador de presencia. En ausencia de un `transport` explícito,
 * intenta conectar a `@winxos/interwinxos` de forma perezosa.
 */
export function createPresencePublisher(
  opts: PresencePublisherOptions = {}
): PresencePublisher {
  const now = opts.now ?? (() => Date.now());
  let current: AgentPresenceState = "idle";
  let disposed = false;

  // Transporte por DEFECTO = puente nativo winx-jr. El orbe del escritorio LEE
  // /run/winx/intelligence-state.json (bridge intelligence.getState); si la
  // presencia no se escribe ahí, el orbe NUNCA reacciona a Intelligence. Antes el
  // único sumidero era `@winxos/interwinxos` (bus inexistente en este workspace →
  // el import fallaba y los eventos se DESCARTABAN silenciosamente). Ahora, en
  // nativo, publicamos el estado por `intelligence.setState` (fire-and-forget);
  // InterWinX, si algún día existe, se compone encima como sumidero adicional.
  function bridgeSink(): PresenceTransport | null {
    const bridge = (globalThis as Record<string, unknown>)["__winxBridge"] as
      | { call?: (m: string, p?: unknown) => Promise<unknown> }
      | undefined;
    if (!bridge?.call) return null;
    return (event) => {
      void bridge.call!("intelligence.setState", {
        state: event.state,
        message: event.message ?? "",
      }).catch(() => {});
    };
  }

  let sink: PresenceTransport | null = opts.transport ?? bridgeSink();
  const buffer: AgentPresenceEvent[] = [];

  if (!opts.transport) {
    void (async () => {
      try {
        // Dep OPCIONAL (bus inter-app): /* @vite-ignore */ para que el bundler
        // NO la resuelva en build (no está en este workspace); en runtime se
        // carga si existe y, si no, se degrada (catch de abajo). `as string`
        // evita que tsc la resuelva estáticamente.
        const mod = await import(/* @vite-ignore */ "@winxos/interwinxos" as string);
        const InterwinxOSCtor = mod.InterwinxOS as
          | (new (id: string) => { publish: (evt: string, payload: unknown) => unknown })
          | undefined;
        if (!InterwinxOSCtor) return;
        const bus = new InterwinxOSCtor(SERVICE_APP_ID);
        if (disposed) return;
        // COMPONER sobre el sumidero actual (bridge) — no sustituirlo: el orbe
        // sigue leyendo del fichero compartido y, además, publicamos en el bus.
        const prev = sink;
        sink = (event) => {
          prev?.(event);
          void bus.publish(PRESENCE_EVENT, event);
        };
        // Volcar el buffer acumulado mientras el bus aún no estaba listo.
        for (const event of buffer.splice(0)) sink(event);
      } catch {
        // InterWinX no disponible (web/test) — la presencia se descarta.
      }
    })();
  }

  function publish(input: PresenceInput): AgentPresenceEvent {
    const event: AgentPresenceEvent = {
      state: input.state,
      message: input.message,
      detail: input.detail,
      control: input.control,
      initiatedBy: input.initiatedBy ?? "user",
      voice: input.state === "asking" ? input.voice : undefined,
      timestamp: now(),
    };
    current = input.state;

    if (disposed) return event;
    if (sink) {
      sink(event);
    } else {
      buffer.push(event);
    }
    return event;
  }

  return {
    publish,
    get state(): AgentPresenceState {
      return current;
    },
    dispose(): void {
      disposed = true;
      sink = null;
      buffer.length = 0;
    },
  };
}

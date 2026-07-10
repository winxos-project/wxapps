// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `LiveCoreLoop` — bucle autónomo de percepción del Núcleo Vivo (M2.18–M2.20).
 *
 * Implementa el loop real que mantiene el agente "vivo" en segundo plano:
 *
 * 1. **Arranque controlado** (`stopped → starting → idle`): carga el estado
 *    persistido del kill-switch antes de iniciar.
 * 2. **Ciclo de percepción** (`idle → perceiving → idle`): cada `tickIntervalMs`
 *    el loop despierta, procesa los eventos en cola del `AgentEventBus` y
 *    vuelve a `idle`.
 * 3. **Kill-switch global** (`paused`): persistido en el FsBackend. Si el JSON
 *    indica `paused=true` al arrancar, el loop inicia en `paused` sin ejecutar
 *    ninguna acción hasta que el usuario reanude.
 * 4. **Autonomía presupuestada** (`AutonomyBudget`): el presupuesto C0–C1 del
 *    `service.ts` limita qué herramientas puede invocar el loop sin elevación
 *    explícita del humano.
 *
 * Módulo puro de lógica: sin imports de valor de `@winx/*` para poder testearse
 * sin `node_modules`. Las dependencias externas (AKI, EventBus) se inyectan.
 */

import type { AgentEventBus } from "./EventBus";
import type {
  LiveCoreState,
  LiveCoreStatus,
  AutonomyBudget,
  ControlElevation,
  CLevel,
} from "./LiveCore";
import { PRESENCE_PROJECTION } from "./LiveCore";

// ── Interfaz mínima del publicador de presencia ───────────────────────────────

interface PresenceLike {
  publish(event: {
    state: string;
    message?: string;
    control: string;
    initiatedBy: "user" | "autonomous";
  }): void;
  dispose(): void;
}

// ── Interfaz de persistencia del kill-switch ─────────────────────────────────

/** Esquema JSON del fichero `~/.config/intelligence/livecore.json`. */
interface KillSwitchJson {
  paused: boolean;
  pausedAt?: string;
  pausedBy?: "user" | "autonomous";
}

interface KillSwitchFs {
  read(): Promise<KillSwitchJson | null>;
  write(data: KillSwitchJson): Promise<void>;
}

// ── Opciones ──────────────────────────────────────────────────────────────────

export interface LiveCoreLoopOptions {
  /** Bus de eventos del runtime (para percepción reactiva). */
  eventBus?: AgentEventBus;
  /** Publicador de presencia hacia el avatar. */
  publisher?: PresenceLike;
  /** Presupuesto de autonomía. */
  budget?: AutonomyBudget;
  /** Intervalo del ciclo de percepción en ms. Default: 5000. */
  tickIntervalMs?: number;
  /** Persistencia del kill-switch. Si no se proporciona, no persiste. */
  killSwitchFs?: KillSwitchFs;
  /** Reloj inyectable. */
  now?: () => number;
  /** Callback invocado en cada tick de percepción (inyectable para tests). */
  onTick?: (loop: LiveCoreLoop) => Promise<void>;
}

// ── LiveCoreLoop ──────────────────────────────────────────────────────────────

/**
 * Bucle autónomo del Núcleo Vivo.
 *
 * @example
 * ```typescript
 * const loop = new LiveCoreLoop({ eventBus, publisher, budget });
 * await loop.start();
 * // ... agente vivo ...
 * loop.pause();
 * ```
 */
export class LiveCoreLoop {
  private _state: LiveCoreState = "stopped";
  private _control: CLevel = "C0";
  private _elevation: ControlElevation | null = null;
  private _activity: string | undefined;
  private _tickTimer: ReturnType<typeof setTimeout> | null = null;
  private _tickCount = 0;

  private readonly eventBus?: AgentEventBus;
  private readonly publisher?: PresenceLike;
  private readonly budget: AutonomyBudget;
  private readonly tickIntervalMs: number;
  private readonly killSwitchFs?: KillSwitchFs;
  private readonly now: () => number;
  private readonly onTick?: (loop: LiveCoreLoop) => Promise<void>;

  /** Listeners de cambio de estado. */
  private readonly stateListeners: Array<(status: LiveCoreStatus) => void> = [];

  constructor(opts: LiveCoreLoopOptions = {}) {
    this.eventBus = opts.eventBus;
    this.publisher = opts.publisher;
    this.budget = opts.budget ?? {
      maxControl: "C1",
      maxActionsPerCycle: 8,
      maxWallClockMs: 30_000,
      maxTokensPerCycle: 8_000,
      autonomousTools: ["fs.read", "fs.list", "notifications.send"],
    };
    this.tickIntervalMs = opts.tickIntervalMs ?? 5_000;
    this.killSwitchFs = opts.killSwitchFs;
    this.now = opts.now ?? (() => Date.now());
    this.onTick = opts.onTick;
  }

  // ── Getters ──────────────────────────────────────────────────────────────────

  get state(): LiveCoreState {
    return this._state;
  }

  get tickCount(): number {
    return this._tickCount;
  }

  // ── API pública ───────────────────────────────────────────────────────────────

  /**
   * Arranca el loop.
   * - Si hay kill-switch persistido en `paused=true`, inicia en `paused`.
   * - Si ya está corriendo, es idempotente.
   */
  async start(): Promise<void> {
    if (this._state !== "stopped") return;

    this._transition("starting", "user", "Cargando estado del Núcleo Vivo");

    // Cargar kill-switch persistido
    const ks = await this._loadKillSwitch();
    if (ks?.paused) {
      this._transition("paused", ks.pausedBy ?? "user", "Servicio pausado (kill-switch)");
      return;
    }

    this._transition("idle", "user");
    this._scheduleTick();
  }

  /** Pausa el loop (kill-switch). Persiste el estado. */
  async pause(): Promise<void> {
    if (this._state === "paused") return;
    this._clearTick();
    this._transition("paused", "user", "Kill-switch activado por el usuario");
    await this._saveKillSwitch({ paused: true, pausedAt: new Date(this.now()).toISOString(), pausedBy: "user" });
  }

  /** Reanuda el loop desde `paused`. */
  async resume(): Promise<void> {
    if (this._state !== "paused") return;
    await this._saveKillSwitch({ paused: false });
    this._transition("idle", "user");
    this._scheduleTick();
  }

  /** Detiene el loop y libera recursos. */
  dispose(): void {
    this._clearTick();
    this._state = "stopped";
    this.publisher?.dispose();
  }

  /** Devuelve el snapshot observable del estado. */
  getStatus(): LiveCoreStatus {
    return {
      state: this._state,
      control: this._control,
      budget: this.budget,
      elevation: this._elevation,
      initiatedBy: "autonomous",
      activity: this._activity,
      timestamp: this.now(),
    };
  }

  /** Registra un listener de cambio de estado. Devuelve función de desuscripción. */
  onStateChange(listener: (status: LiveCoreStatus) => void): () => void {
    this.stateListeners.push(listener);
    return () => {
      const idx = this.stateListeners.indexOf(listener);
      if (idx >= 0) this.stateListeners.splice(idx, 1);
    };
  }

  // ── Ciclo de percepción ──────────────────────────────────────────────────────

  private _scheduleTick(): void {
    if (this._state === "paused" || this._state === "stopped") return;
    this._tickTimer = setTimeout(() => {
      void this._runTick();
    }, this.tickIntervalMs);
  }

  private _clearTick(): void {
    if (this._tickTimer !== null) {
      clearTimeout(this._tickTimer);
      this._tickTimer = null;
    }
  }

  private async _runTick(): Promise<void> {
    if (this._state === "paused" || this._state === "stopped") return;

    this._tickCount++;
    this._transition("perceiving", "autonomous", "Observando entorno");

    try {
      // Procesar eventos pendientes del bus si disponible
      if (this.eventBus) {
        await this._processEventBus();
      }

      // Hook inyectable para lógica custom (tests, extensiones)
      if (this.onTick) {
        await this.onTick(this);
      }
    } catch {
      // El loop de percepción no debe crashear — silenciar y continuar
    } finally {
      const stateAfterTick = this._state as string;
      if (stateAfterTick !== "paused" && stateAfterTick !== "stopped") {
        this._transition("idle", "autonomous");
        this._scheduleTick();
      }
    }
  }

  /**
   * Procesa el snapshot del EventBus: lee eventos nuevos desde el último
   * `seq` conocido y los despacha al manejador de percepción.
   */
  private async _processEventBus(): Promise<void> {
    if (!this.eventBus) return;
    const snapshot = this.eventBus.snapshot(0);
    // Umbral: solo procesar si hay eventos recientes (últimos 30 s)
    const cutoffMs = this.now() - 30_000;
    const recent = snapshot.filter((e) => e.timestamp >= cutoffMs);
    for (const event of recent) {
      await this._handlePerceivedEvent(event);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async _handlePerceivedEvent(_event: any): Promise<void> {
    // En M2 el loop observa pero no actúa — la acción llega en M3.
    // Aquí se podrían detectar patrones como:
    //   - error repetido → sugerir diagnóstico
    //   - tool_call_finished con error.rate > umbral → rebaja nivel de autonomía
    // Por ahora es un no-op observable.
  }

  // ── Transiciones de estado ────────────────────────────────────────────────────

  private _transition(
    next: LiveCoreState,
    by: "user" | "autonomous",
    activity?: string
  ): void {
    this._state = next;
    this._activity = activity;

    const presenceState = PRESENCE_PROJECTION[next];
    this.publisher?.publish({
      state: presenceState,
      message: activity,
      control: this._control,
      initiatedBy: by,
    });

    const status = this.getStatus();
    for (const listener of this.stateListeners) {
      try {
        listener(status);
      } catch {
        // listener no debe crashear el loop
      }
    }
  }

  // ── Kill-switch ───────────────────────────────────────────────────────────────

  private async _loadKillSwitch(): Promise<KillSwitchJson | null> {
    if (!this.killSwitchFs) return null;
    try {
      return await this.killSwitchFs.read();
    } catch {
      return null;
    }
  }

  private async _saveKillSwitch(data: KillSwitchJson): Promise<void> {
    if (!this.killSwitchFs) return;
    try {
      await this.killSwitchFs.write(data);
    } catch {
      // best-effort
    }
  }
}

// ── Factory helper ────────────────────────────────────────────────────────────

/**
 * Crea un `KillSwitchFs` backed by AKI (`fs.read` / `fs.write`).
 * Ruta por defecto: `~/.config/intelligence/livecore.json`.
 */
export function createAkiKillSwitchFs(opts: {
  aki: { invoke(tool: string, args: Record<string, unknown>): Promise<unknown> };
  path?: string;
}): KillSwitchFs {
  const path = opts.path ?? "~/.config/intelligence/livecore.json";

  return {
    async read(): Promise<KillSwitchJson | null> {
      try {
        const raw = (await opts.aki.invoke("fs.read", {
          path,
          encoding: "utf-8",
        })) as { content?: string } | string;
        const content = typeof raw === "string" ? raw : raw.content;
        if (!content) return null;
        return JSON.parse(content) as KillSwitchJson;
      } catch {
        return null;
      }
    },
    async write(data: KillSwitchJson): Promise<void> {
      await opts.aki.invoke("fs.write", {
        path,
        content: JSON.stringify(data, null, 2),
        encoding: "utf-8",
      });
    },
  };
}

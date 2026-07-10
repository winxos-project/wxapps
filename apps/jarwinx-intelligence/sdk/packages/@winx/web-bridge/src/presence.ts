// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Contrato de **presencia del agente vivo** — fuente única compartida entre el
 * servicio autónomo (p. ej. `org.winx.intelligence`) y su superficie de
 * presencia visual/sonora (el avatar `org.winx.jarwinx.avatar`).
 *
 * El servicio publica `AgentPresenceEvent` en el canal InterWinX
 * {@link PRESENCE_CHANNEL}; el avatar (u otra UI) se suscribe y traduce el
 * estado a feedback visual y, cuando procede, a voz.
 *
 * Este módulo es solo-tipos + constantes: no contiene comportamiento, de modo
 * que ambas apps importen exactamente el mismo contrato y no diverjan.
 */

/**
 * Canal InterWinX canónico por el que el agente publica su presencia.
 * Debe coincidir con `presence_channel` del `[app.service]` del servicio.
 */
export const PRESENCE_CHANNEL = "org.winx.intelligence:state.changed" as const;

/**
 * Niveles de control del agente sobre el sistema (de menor a mayor impacto).
 *
 * - `C0` Observación: solo lectura, nunca pregunta.
 * - `C1` Asistencia: cambios reversibles de bajo impacto, sin diálogo.
 * - `C2` Operación: cambios de estado reversibles, confirmación la primera vez.
 * - `C3` Administración: acciones irreversibles o críticas, confirmación siempre.
 */
export type CLevel = "C0" | "C1" | "C2" | "C3";

/**
 * Estado de presencia que el agente comunica al exterior. Cada valor tiene una
 * representación visual definida (color dominante de la nube de partículas del
 * avatar) y semántica de feedback para el humano.
 *
 * - `idle`           En espera, sin actividad. (neutro)
 * - `perceiving`     Observando el sistema en segundo plano (bucle de percepción).
 * - `thinking`       Razonando / planificando (ReAct, subagentes).
 * - `working`        Ejecutando trabajo autónomo (acciones C0–C1).
 * - `communicating`  Respondiendo o informando al humano.
 * - `correcting`     Refinando o autocorrigiéndose tras un fallo.
 * - `asking`         Necesita atención del humano: pregunta (voz/diálogo).
 * - `paused`         Pausado por el humano (kill-switch).
 */
export type AgentPresenceState =
  | "idle"
  | "perceiving"
  | "thinking"
  | "working"
  | "communicating"
  | "correcting"
  | "asking"
  | "paused";

/** Conjunto de todos los estados de presencia válidos (para validación/UI). */
export const AGENT_PRESENCE_STATES: readonly AgentPresenceState[] = [
  "idle",
  "perceiving",
  "thinking",
  "working",
  "communicating",
  "correcting",
  "asking",
  "paused",
] as const;

/** Origen de la actividad que generó el evento de presencia. */
export type ActivityOrigin = "user" | "autonomous";

/** Tipo de respuesta que el agente espera del humano ante una pregunta por voz. */
export type VoiceAnswerKind = "confirm" | "choice" | "free_text";

/**
 * Solicitud de interacción por voz. Presente en `AgentPresenceEvent.voice`
 * únicamente cuando `state === "asking"`. La superficie de presencia (avatar)
 * sintetiza `prompt` por TTS y, si `expects` lo requiere, escucha la respuesta
 * del humano por STT.
 */
export interface VoicePrompt {
  /** Identificador de la pregunta, para correlacionar la respuesta. */
  id: string;
  /** Texto que el avatar pronuncia (TTS) y muestra en la burbuja. */
  prompt: string;
  /** Tipo de respuesta esperada. */
  expects: VoiceAnswerKind;
  /** Opciones para `expects === "choice"`. */
  choices?: string[];
  /**
   * Nivel de control que el agente quiere alcanzar si el humano aprueba.
   * Permite que la UI muestre el impacto de la elevación solicitada.
   */
  requestedControl?: CLevel;
  /** Urgencia de la pregunta (modula la intensidad/pulso visual). */
  urgency?: "low" | "normal" | "high";
}

/**
 * Evento de presencia publicado por el agente en {@link PRESENCE_CHANNEL}.
 * Contrato estable consumido por el avatar y cualquier otra UI de presencia.
 */
export interface AgentPresenceEvent {
  /** Estado de presencia actual. */
  state: AgentPresenceState;
  /** Texto corto para tooltip/burbuja (≤80 chars recomendado). */
  message?: string;
  /** Contexto adicional opcional (tarea concreta, herramienta en uso, etc.). */
  detail?: string;
  /** Nivel de control activo en este momento. */
  control?: CLevel;
  /** Quién inició la actividad: el usuario o el propio agente. */
  initiatedBy?: ActivityOrigin;
  /** Petición de voz; solo presente cuando `state === "asking"`. */
  voice?: VoicePrompt;
  /** Marca temporal del evento (epoch ms). */
  timestamp: number;
}

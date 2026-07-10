// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Tipos compartidos del JarWinX Avatar.
 *
 * AvatarState: estado operativo del agente Intelligence. Es un alias del
 * contrato canónico `AgentPresenceState` definido en `@winx/web-bridge`,
 * de modo que el avatar y el servicio Intelligence no diverjan.
 * Cada estado se mapea a una paleta de colores en la nube de partículas.
 */

import type {
  AgentPresenceState,
  AgentPresenceEvent,
  VoicePrompt,
} from "@winx/web-bridge";

export type { VoicePrompt };

/**
 * Estado de operación que determina el esquema de colores de la nube.
 *
 * - `idle`          En espera — blanco/plata
 * - `perceiving`    Observando el sistema en background — cian/turquesa
 * - `thinking`      Razonando / planificando — rojo (mayoría)
 * - `working`       Trabajo autónomo en curso — ámbar/naranja
 * - `communicating` Respondiendo / hablando — verde (mayoría)
 * - `correcting`    Corrigiendo / refinando — azul (mayoría)
 * - `asking`        Necesita atención del humano (pregunta por voz) — violeta, pulsante
 * - `paused`        Pausado por el humano (kill-switch) — gris atenuado
 */
export type AvatarState = AgentPresenceState;

/** Paleta RGBA de una partícula según el estado activo. */
export interface ParticleColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Descripción de una partícula individual de la nube. */
export interface Particle {
  /** Posición actual X relativa al canvas (0-1). */
  x: number;
  /** Posición actual Y relativa al canvas (0-1). */
  y: number;
  /** Velocidad X por frame (normalizada). */
  vx: number;
  /** Velocidad Y por frame (normalizada). */
  vy: number;
  /** Radio del punto en píxeles. */
  radius: number;
  /** Color base asignado a esta partícula. */
  color: ParticleColor;
  /** Color objetivo al que se está interpolando. */
  targetColor: ParticleColor;
  /** Ángulo de órbita personal (radianes). */
  angle: number;
  /** Velocidad angular propia (rad/frame). */
  angularSpeed: number;
  /** Radio orbital respecto al centroide de la nube. */
  orbitalRadius: number;
  /** Fase de oscilación para movimiento browniano. */
  phase: number;
  /** Amplitud de la oscilación browniana. */
  amplitude: number;
  /** Opacidad actual (0-1). */
  opacity: number;
  /** Opacidad objetivo. */
  targetOpacity: number;
}

/** Ítem del menú contextual del avatar. */
export interface ContextMenuItem {
  /** Identificador interno único. */
  id: string;
  /** Etiqueta visible en el menú. */
  label: string;
  /** Icono MUI (nombre del componente) — opcional. */
  icon?: string;
  /** Si true, dibuja un divisor antes de este ítem. */
  divider?: boolean;
  /** Callback al activar el ítem. */
  action: () => void;
  /** Si true, el ítem aparece deshabilitado. */
  disabled?: boolean;
}

/** Evento publicado por el bus InterWinX de Intelligence. */
export type IntelligenceStateEvent = AgentPresenceEvent;

/** Props del componente AvatarCloud. */
export interface AvatarCloudProps {
  state: AvatarState;
  /** Diámetro de la nube en píxeles. Por defecto 120. */
  size?: number;
  /** Número de partículas. Por defecto 90. */
  particleCount?: number;
}

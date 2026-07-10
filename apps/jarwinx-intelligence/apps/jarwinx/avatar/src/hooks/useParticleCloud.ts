// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { useEffect, useRef, useCallback } from "react";
import type { Particle, ParticleColor, AvatarState } from "../types";

/**
 * Paletas de color dominante por estado.
 * ~70% de las partículas adoptarán el color principal,
 * el resto se distribuye entre variantes y neutros.
 */
const STATE_PALETTES: Record<AvatarState, ParticleColor[]> = {
  idle: [
    { r: 240, g: 240, b: 255, a: 1 }, // blanco-azulado (70%)
    { r: 200, g: 200, b: 220, a: 1 }, // gris claro (20%)
    { r: 170, g: 170, b: 195, a: 1 }, // gris medio (10%)
  ],
  perceiving: [
    { r: 40,  g: 200, b: 220, a: 1 }, // cian principal (60%)
    { r: 90,  g: 230, b: 240, a: 1 }, // cian claro (20%)
    { r: 20,  g: 150, b: 180, a: 1 }, // turquesa oscuro (10%)
    { r: 190, g: 235, b: 240, a: 1 }, // cian pálido (10%)
  ],
  thinking: [
    { r: 220, g: 40,  b: 50,  a: 1 }, // rojo principal (60%)
    { r: 255, g: 80,  b: 80,  a: 1 }, // rojo claro (20%)
    { r: 180, g: 20,  b: 30,  a: 1 }, // rojo oscuro (10%)
    { r: 240, g: 200, b: 200, a: 1 }, // rosáceo (10%)
  ],
  working: [
    { r: 245, g: 165, b: 40,  a: 1 }, // ámbar principal (60%)
    { r: 255, g: 200, b: 90,  a: 1 }, // ámbar claro (20%)
    { r: 200, g: 120, b: 20,  a: 1 }, // naranja oscuro (10%)
    { r: 250, g: 225, b: 180, a: 1 }, // ámbar pálido (10%)
  ],
  communicating: [
    { r: 40,  g: 200, b: 80,  a: 1 }, // verde principal (60%)
    { r: 80,  g: 255, b: 120, a: 1 }, // verde claro (20%)
    { r: 20,  g: 150, b: 50,  a: 1 }, // verde oscuro (10%)
    { r: 180, g: 240, b: 190, a: 1 }, // verde pálido (10%)
  ],
  correcting: [
    { r: 40,  g: 100, b: 220, a: 1 }, // azul principal (60%)
    { r: 80,  g: 150, b: 255, a: 1 }, // azul claro (20%)
    { r: 20,  g: 60,  b: 180, a: 1 }, // azul oscuro (10%)
    { r: 180, g: 210, b: 255, a: 1 }, // azul pálido (10%)
  ],
  asking: [
    { r: 200, g: 60,  b: 230, a: 1 }, // violeta/magenta principal (60%)
    { r: 230, g: 110, b: 250, a: 1 }, // violeta claro (20%)
    { r: 150, g: 30,  b: 190, a: 1 }, // violeta oscuro (10%)
    { r: 235, g: 200, b: 245, a: 1 }, // violeta pálido (10%)
  ],
  paused: [
    { r: 120, g: 120, b: 135, a: 1 }, // gris atenuado principal (70%)
    { r: 150, g: 150, b: 165, a: 1 }, // gris medio (20%)
    { r: 95,  g: 95,  b: 110, a: 1 }, // gris oscuro (10%)
  ],
};

/** Pesos de probabilidad correspondientes a cada color de la paleta. */
const STATE_WEIGHTS: Record<AvatarState, number[]> = {
  idle:          [0.70, 0.20, 0.10],
  perceiving:    [0.60, 0.20, 0.10, 0.10],
  thinking:      [0.60, 0.20, 0.10, 0.10],
  working:       [0.60, 0.20, 0.10, 0.10],
  communicating: [0.60, 0.20, 0.10, 0.10],
  correcting:    [0.60, 0.20, 0.10, 0.10],
  asking:        [0.60, 0.20, 0.10, 0.10],
  paused:        [0.70, 0.20, 0.10],
};

/** Velocidad base de transición de color (0-1 por frame, ~60 fps). */
const COLOR_LERP_SPEED = 0.035;
/** Velocidad de interpolación de opacidad. */
const OPACITY_LERP_SPEED = 0.05;

function weightedRandom(weights: number[]): number {
  const r = Math.random();
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i] ?? 0;
    if (r < acc) return i;
  }
  return weights.length - 1;
}

function lerpColor(from: ParticleColor, to: ParticleColor, t: number): ParticleColor {
  return {
    r: from.r + (to.r - from.r) * t,
    g: from.g + (to.g - from.g) * t,
    b: from.b + (to.b - from.b) * t,
    a: from.a + (to.a - from.a) * t,
  };
}

function colorToStyle(c: ParticleColor, opacity: number): string {
  return `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${(c.a * opacity).toFixed(3)})`;
}

function createParticle(canvasSize: number, state: AvatarState): Particle {
  const palette = STATE_PALETTES[state];
  const weights = STATE_WEIGHTS[state];
  const colorIdx = weightedRandom(weights);
  const color = palette[colorIdx] ?? (palette[0] as ParticleColor);

  // Distribución gaussiana del radio orbital para dar densidad al centro
  const orbitalRadius = Math.abs((Math.random() + Math.random() - 1) * 0.42) * (canvasSize / 2);
  const angle = Math.random() * Math.PI * 2;

  return {
    x: 0.5 + Math.cos(angle) * orbitalRadius / canvasSize,
    y: 0.5 + Math.sin(angle) * orbitalRadius / canvasSize,
    vx: (Math.random() - 0.5) * 0.0015,
    vy: (Math.random() - 0.5) * 0.0015,
    radius: 1.5 + Math.random() * 2.5,
    color: { ...color },
    targetColor: { ...color },
    angle,
    angularSpeed: (Math.random() - 0.5) * 0.008,
    orbitalRadius,
    phase: Math.random() * Math.PI * 2,
    amplitude: 0.005 + Math.random() * 0.02,
    opacity: 0.6 + Math.random() * 0.4,
    targetOpacity: 0.6 + Math.random() * 0.4,
  };
}

function assignTargetColors(particles: Particle[], state: AvatarState): void {
  const palette = STATE_PALETTES[state];
  const weights = STATE_WEIGHTS[state];
  for (const p of particles) {
    const idx = weightedRandom(weights);
    const col = palette[idx] ?? (palette[0] as ParticleColor);
    p.targetColor = { ...col };
    p.targetOpacity = 0.55 + Math.random() * 0.45;
  }
}

function updateParticle(p: Particle, canvasSize: number, time: number): void {
  // Movimiento orbital + browniano
  p.angle += p.angularSpeed;
  const cx = 0.5 + Math.cos(p.angle) * p.orbitalRadius / canvasSize;
  const cy = 0.5 + Math.sin(p.angle) * p.orbitalRadius / canvasSize;

  // Oscilación browniana en torno al punto orbital
  p.x = cx + Math.sin(time * 0.001 + p.phase) * p.amplitude;
  p.y = cy + Math.cos(time * 0.0013 + p.phase * 1.3) * p.amplitude;

  // Clamp suave dentro del canvas
  p.x = Math.max(0.02, Math.min(0.98, p.x));
  p.y = Math.max(0.02, Math.min(0.98, p.y));

  // Interpolación de color
  p.color = lerpColor(p.color, p.targetColor, COLOR_LERP_SPEED);
  p.opacity += (p.targetOpacity - p.opacity) * OPACITY_LERP_SPEED;
}

export interface UseParticleCloudOptions {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  state: AvatarState;
  size: number;
  particleCount: number;
}

/**
 * Hook que gestiona el bucle de animación de la nube de partículas.
 * Devuelve un callback `forceStateUpdate` para forzar la transición de color.
 */
export function useParticleCloud({
  canvasRef,
  state,
  size,
  particleCount,
}: UseParticleCloudOptions): { forceStateUpdate: () => void } {
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef<number | null>(null);
  const stateRef = useRef<AvatarState>(state);

  // Sincronizar el estado actual sin reiniciar partículas
  useEffect(() => {
    stateRef.current = state;
    if (particlesRef.current.length > 0) {
      assignTargetColors(particlesRef.current, state);
    }
  }, [state]);

  // Inicializar partículas cuando el canvas esté disponible
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    particlesRef.current = Array.from({ length: particleCount }, () =>
      createParticle(size, stateRef.current),
    );

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    let startTime = performance.now();

    function draw(now: number): void {
      if (!canvas || !ctx) return;
      const elapsed = now - startTime;

      ctx.clearRect(0, 0, size, size);

      // Halo de fondo muy tenue
      const gradient = ctx.createRadialGradient(
        size / 2, size / 2, size * 0.05,
        size / 2, size / 2, size * 0.48,
      );
      gradient.addColorStop(0, "rgba(255,255,255,0.04)");
      gradient.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);

      for (const p of particlesRef.current) {
        updateParticle(p, size, elapsed);

        const px = p.x * size;
        const py = p.y * size;

        // Resplandor suave detrás de la partícula
        const glow = ctx.createRadialGradient(px, py, 0, px, py, p.radius * 3);
        glow.addColorStop(0, colorToStyle(p.color, p.opacity * 0.35));
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(px, py, p.radius * 3, 0, Math.PI * 2);
        ctx.fill();

        // Punto principal
        ctx.fillStyle = colorToStyle(p.color, p.opacity);
        ctx.beginPath();
        ctx.arc(px, py, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(draw);
    }

    rafRef.current = requestAnimationFrame(draw);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [canvasRef, size, particleCount]);

  const forceStateUpdate = useCallback(() => {
    if (particlesRef.current.length > 0) {
      assignTargetColors(particlesRef.current, stateRef.current);
    }
  }, []);

  return { forceStateUpdate };
}

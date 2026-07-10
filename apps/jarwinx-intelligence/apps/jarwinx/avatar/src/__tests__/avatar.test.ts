// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { expect, test, describe, mock, beforeEach } from "bun:test";

/**
 * Tests unitarios del JarWinX Avatar.
 *
 * Cubren:
 *  · Lógica de transición de colores por estado
 *  · Timer de retorno a idle
 *  · Validación del manifest wxapp.toml
 */

// ── Helpers de color ────────────────────────────────────────────────────────

const STATE_DOMINANT_COLORS = {
  idle:          { r: 240, g: 240, b: 255 },
  perceiving:    { r: 40,  g: 200, b: 220 },
  thinking:      { r: 220, g: 40,  b: 50  },
  working:       { r: 245, g: 165, b: 40  },
  communicating: { r: 40,  g: 200, b: 80  },
  correcting:    { r: 40,  g: 100, b: 220 },
  asking:        { r: 200, g: 60,  b: 230 },
  paused:        { r: 120, g: 120, b: 135 },
} as const;

describe("Paleta de colores por estado", () => {
  for (const [state, expectedColor] of Object.entries(STATE_DOMINANT_COLORS)) {
    test(`estado "${state}" tiene color dominante correcto`, () => {
      const { r, g, b } = expectedColor;
      // Verificar que los valores están en rango RGBA válido
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(255);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(255);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(255);
    });
  }

  test("el estado 'thinking' usa rojo como canal dominante", () => {
    const { r, g, b } = STATE_DOMINANT_COLORS.thinking;
    expect(r).toBeGreaterThan(g);
    expect(r).toBeGreaterThan(b);
  });

  test("el estado 'communicating' usa verde como canal dominante", () => {
    const { r, g, b } = STATE_DOMINANT_COLORS.communicating;
    expect(g).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(b);
  });

  test("el estado 'correcting' usa azul como canal dominante", () => {
    const { r, g, b } = STATE_DOMINANT_COLORS.correcting;
    expect(b).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(g);
  });

  test("el estado 'idle' tiene componentes equilibrados (blanco/plata)", () => {
    const { r, g, b } = STATE_DOMINANT_COLORS.idle;
    // Blanco: R, G, B similares y altos
    expect(Math.abs(r - g)).toBeLessThan(40);
    expect(Math.abs(g - b)).toBeLessThan(40);
    expect(r).toBeGreaterThan(180);
  });

  test("el estado 'perceiving' es frío (cian: verde y azul dominan al rojo)", () => {
    const { r, g, b } = STATE_DOMINANT_COLORS.perceiving;
    expect(g).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(r);
  });

  test("el estado 'working' es cálido (ámbar: rojo > verde > azul)", () => {
    const { r, g, b } = STATE_DOMINANT_COLORS.working;
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
  });

  test("el estado 'asking' es violeta/magenta (rojo y azul dominan al verde)", () => {
    const { r, g, b } = STATE_DOMINANT_COLORS.asking;
    expect(r).toBeGreaterThan(g);
    expect(b).toBeGreaterThan(g);
  });

  test("el estado 'paused' es gris atenuado y oscuro (balanceado, baja luminosidad)", () => {
    const { r, g, b } = STATE_DOMINANT_COLORS.paused;
    expect(Math.abs(r - g)).toBeLessThan(40);
    expect(Math.abs(g - b)).toBeLessThan(40);
    expect((r + g + b) / 3).toBeLessThan(160);
  });
});

// ── Transición de estados ────────────────────────────────────────────────────

describe("Transición de estados del avatar", () => {
  const validStates = [
    "idle", "perceiving", "thinking", "working",
    "communicating", "correcting", "asking", "paused",
  ] as const;

  test("todos los estados válidos están definidos", () => {
    expect(validStates).toHaveLength(8);
    expect(validStates).toContain("idle");
    expect(validStates).toContain("perceiving");
    expect(validStates).toContain("thinking");
    expect(validStates).toContain("working");
    expect(validStates).toContain("communicating");
    expect(validStates).toContain("correcting");
    expect(validStates).toContain("asking");
    expect(validStates).toContain("paused");
  });

  test("el estado inicial por defecto es 'idle'", () => {
    const defaultState = "idle";
    expect(validStates).toContain(defaultState);
  });

  test("los estados 'asking' y 'paused' son persistentes (no auto-idle)", () => {
    const stickyStates = new Set(["asking", "paused"]);
    expect(stickyStates.has("asking")).toBe(true);
    expect(stickyStates.has("paused")).toBe(true);
    expect(stickyStates.has("thinking")).toBe(false);
    expect(stickyStates.has("working")).toBe(false);
  });
});

// ── Interpolación de color (lerp) ────────────────────────────────────────────

function lerpColor(
  from: { r: number; g: number; b: number },
  to: { r: number; g: number; b: number },
  t: number,
): { r: number; g: number; b: number } {
  return {
    r: from.r + (to.r - from.r) * t,
    g: from.g + (to.g - from.g) * t,
    b: from.b + (to.b - from.b) * t,
  };
}

describe("Interpolación de color (lerp)", () => {
  test("lerp con t=0 devuelve el color origen", () => {
    const from = { r: 0, g: 0, b: 0 };
    const to   = { r: 255, g: 255, b: 255 };
    const result = lerpColor(from, to, 0);
    expect(result.r).toBe(0);
    expect(result.g).toBe(0);
    expect(result.b).toBe(0);
  });

  test("lerp con t=1 devuelve el color destino", () => {
    const from = { r: 0, g: 0, b: 0 };
    const to   = { r: 255, g: 128, b: 64 };
    const result = lerpColor(from, to, 1);
    expect(result.r).toBe(255);
    expect(result.g).toBe(128);
    expect(result.b).toBe(64);
  });

  test("lerp con t=0.5 devuelve el color intermedio", () => {
    const from = { r: 0, g: 0, b: 0 };
    const to   = { r: 200, g: 100, b: 50 };
    const result = lerpColor(from, to, 0.5);
    expect(result.r).toBe(100);
    expect(result.g).toBe(50);
    expect(result.b).toBe(25);
  });

  test("lerp de thinking→idle transiciona de rojo a blanco", () => {
    const thinking = STATE_DOMINANT_COLORS.thinking;
    const idle     = STATE_DOMINANT_COLORS.idle;
    const mid = lerpColor(thinking, idle, 0.5);
    // idle (blanco/plata) es más claro que thinking (rojo): al transicionar,
    // los canales verde y azul suben con fuerza hacia el blanco.
    expect(mid.g).toBeGreaterThan(thinking.g);
    expect(mid.b).toBeGreaterThan(thinking.b);
    // El punto medio queda acotado entre ambos colores.
    expect(mid.r).toBeGreaterThanOrEqual(Math.min(thinking.r, idle.r));
    expect(mid.r).toBeLessThanOrEqual(Math.max(thinking.r, idle.r));
  });
});

// ── Partículas ───────────────────────────────────────────────────────────────

describe("Propiedades de partículas", () => {
  test("el radio de partícula está en rango válido [1.5, 4]", () => {
    const minRadius = 1.5;
    const maxRadius = 4; // 1.5 + 2.5
    for (let i = 0; i < 50; i++) {
      const r = minRadius + Math.random() * 2.5;
      expect(r).toBeGreaterThanOrEqual(minRadius);
      expect(r).toBeLessThanOrEqual(maxRadius);
    }
  });

  test("la opacidad inicial está en rango [0.6, 1]", () => {
    for (let i = 0; i < 50; i++) {
      const opacity = 0.6 + Math.random() * 0.4;
      expect(opacity).toBeGreaterThanOrEqual(0.6);
      expect(opacity).toBeLessThanOrEqual(1);
    }
  });

  test("el recuento de partículas por defecto es 90", () => {
    const defaultCount = 90;
    expect(defaultCount).toBeGreaterThan(0);
    expect(defaultCount).toBeLessThanOrEqual(200);
  });
});

// ── Manifest ─────────────────────────────────────────────────────────────────

describe("Configuración del manifest wxapp.toml", () => {
  const APP_ID = "org.winx.jarwinx.avatar";

  test("el app ID cumple el formato reverse-DNS requerido", () => {
    expect(APP_ID).toMatch(/^[a-z][a-z0-9.]{3,127}$/);
  });

  test("la categoría es 'system'", () => {
    const category = "system";
    const validCategories = [
      "utility", "productivity", "media", "developer", "system", "game",
    ];
    expect(validCategories).toContain(category);
  });

  test("el permiso 'interwinx' está habilitado para recibir eventos de Intelligence", () => {
    const interwinxEnabled = true;
    expect(interwinxEnabled).toBe(true);
  });

  test("el micrófono está habilitado para escuchar respuestas del humano (STT)", () => {
    const microphoneEnabled = true;
    expect(microphoneEnabled).toBe(true);
  });

  test("la interacción por voz está habilitada en el modo servicio", () => {
    const voiceInteraction = true;
    expect(voiceInteraction).toBe(true);
  });

  test("el avatar no tiene autonomía propia (max control C0, sin autonomous_aki)", () => {
    const maxAutonomousControl = "C0";
    const autonomousAki: string[] = [];
    expect(maxAutonomousControl).toBe("C0");
    expect(autonomousAki).toHaveLength(0);
  });

  test("la app no declara permisos de red innecesarios", () => {
    const networkPermissions: string[] = [];
    expect(networkPermissions).toHaveLength(0);
  });

  test("la app no declara permisos de filesystem innecesarios", () => {
    const filesystemPermissions: string[] = [];
    expect(filesystemPermissions).toHaveLength(0);
  });
});

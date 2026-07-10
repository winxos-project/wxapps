// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Pure password generation + strength estimation (testable).

const LOWER = "abcdefghijklmnopqrstuvwxyz";
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";
const SYMBOLS = "!@#$%^&*()-_=+[]{};:,.?";

export interface GenOpts {
  length: number;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
}

export const DEFAULT_OPTS: GenOpts = { length: 20, upper: true, digits: true, symbols: true };

function randomByte(): number {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.getRandomValues) {
    const a = new Uint8Array(1);
    c.getRandomValues(a);
    return a[0];
  }
  return Math.floor(Math.random() * 256);
}

/** Build the active charset for the options. */
export function charset(opts: GenOpts): string {
  let cs = LOWER;
  if (opts.upper) cs += UPPER;
  if (opts.digits) cs += DIGITS;
  if (opts.symbols) cs += SYMBOLS;
  return cs;
}

/** Generate a random password from the active charset (CSPRNG when available). */
export function generatePassword(opts: GenOpts = DEFAULT_OPTS): string {
  const cs = charset(opts);
  const len = Math.max(1, opts.length);
  let out = "";
  for (let i = 0; i < len; i++) out += cs[randomByte() % cs.length];
  return out;
}

export interface Strength { score: 0 | 1 | 2 | 3 | 4; label: string }

/** Rough password strength from length + character variety. */
export function passwordStrength(pw: string): Strength {
  let variety = 0;
  if (/[a-z]/.test(pw)) variety++;
  if (/[A-Z]/.test(pw)) variety++;
  if (/[0-9]/.test(pw)) variety++;
  if (/[^a-zA-Z0-9]/.test(pw)) variety++;
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (variety >= 3) score++;
  if (pw.length >= 16 && variety === 4) score++;
  const s = Math.min(4, score) as Strength["score"];
  const label = ["muy débil", "débil", "aceptable", "fuerte", "muy fuerte"][s];
  return { score: s, label };
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Firewall bridge — backed by nftables (`nft(8)`) on the host side, elevated
// via pkexec/polkit when the caller is not root. WinX ships a deny-all OUTPUT
// policy by default (privacy requirement); this module manages the whitelist
// of ACCEPT rules. See ADR-0036.

import { call } from "./_bridge.ts";

/** Veredicto de una regla del chain OUTPUT. */
export type RuleTarget = "ACCEPT" | "DROP" | "REJECT";

/** Política por defecto del chain (WinX impone `drop`). */
export type ChainPolicy = "drop" | "accept";

export interface FirewallRule {
  /** Handle nftables (identificador estable para borrar la regla). */
  handle: string;
  target: RuleTarget;
  /** Protocolo (`tcp`/`udp`) o cadena vacía si la regla no lo fija. */
  proto: string;
  /** Dirección destino (host/IP/CIDR) o cadena vacía para «cualquiera». */
  daddr: string;
  /** Puerto destino o cadena vacía para «cualquiera». */
  dport: string;
  /** Comentario legible opcional (p. ej. la regla deny-all por defecto). */
  comment?: string;
}

export interface FirewallStatus {
  /** Política del chain OUTPUT de la tabla `inet winx`. */
  policy: ChainPolicy;
  /** Reglas actuales del chain OUTPUT. */
  rules: FirewallRule[];
  /** true si el backend `nft` no está disponible (dev/CI → datos mock). */
  mock: boolean;
}

/** Parámetros para autorizar una salida (whitelist OUTPUT). */
export interface AddRuleInput {
  /** Host/IP/CIDR destino. Vacío = cualquiera. */
  daddr?: string;
  /** Puerto destino. Vacío = cualquiera. */
  dport?: string;
  /** Protocolo. Por defecto `tcp` cuando se indica un puerto. */
  proto?: "tcp" | "udp";
  /** Comentario opcional para identificar la regla. */
  comment?: string;
}

/** Lee el estado actual del firewall (política + reglas OUTPUT). */
export async function status(): Promise<FirewallStatus> {
  return call<FirewallStatus>("firewall.status");
}

/**
 * Añade una regla de whitelist ACCEPT al chain OUTPUT. Requiere elevación
 * (el host la solicita vía pkexec). Devuelve el handle de la regla creada.
 */
export async function add(input: AddRuleInput): Promise<string> {
  const { handle } = await call<{ handle: string }>("firewall.add", input);
  return handle;
}

/** Elimina la regla con el handle indicado. Requiere elevación. */
export async function remove(handle: string): Promise<void> {
  await call("firewall.remove", { handle });
}

/**
 * Cambia la política por defecto del chain OUTPUT. WinX recomienda `drop`
 * (deny-all). Cambiar a `accept` es una acción destructiva para la privacidad
 * y la GUI debe pedir confirmación explícita antes de invocarla.
 */
export async function setPolicy(policy: ChainPolicy): Promise<void> {
  await call("firewall.policy", { policy });
}

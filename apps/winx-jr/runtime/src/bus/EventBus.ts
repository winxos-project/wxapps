// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Bus de eventos pub/sub inter-app (lado host del runtime, WINXJR.md §5.1.4).
// El control de acceso vive en el host: cada app sólo puede publicar/suscribir
// los temas que su manifiesto (wxapp.toml) tenga concedidos como capacidades.
// La lógica es pura y testeable: el transporte (socket compartido) se cablea
// encima sin tocar esta clase.

export interface BusEvent {
  topic: string;
  payload: unknown;
  /** appId emisor. */
  from: string;
  ts: number;
  /** Secuencia monotónica global (orden total de entrega). */
  seq: number;
}

export type Deliver = (e: BusEvent) => void;

export interface AuditRecord {
  action: "grant" | "publish" | "subscribe" | "deny";
  appId: string;
  topic?: string;
  detail?: string;
  ts: number;
}
export type AuditSink = (rec: AuditRecord) => void;

export interface PublishResult {
  delivered: number;
  /** true si la app no tenía capacidad de publicación para el tema. */
  denied?: boolean;
}

export interface SubscribeResult {
  ok: boolean;
  subId?: string;
  error?: string;
}

/**
 * Coincidencia de tema por patrón. Segmentos separados por ".".
 *   "*"  coincide con exactamente un segmento.
 *   "**" coincide con cero o más segmentos finales (debe ser el último).
 * Ejemplos: "clipboard.*" ~ "clipboard.copy"; "doc.**" ~ "doc" y "doc.a.b".
 */
export function topicMatches(pattern: string, topic: string): boolean {
  const pat = pattern.split(".");
  const top = topic.split(".");
  let i = 0;
  for (; i < pat.length; i++) {
    const p = pat[i];
    if (p === "**") return true; // absorbe el resto (incl. vacío)
    if (i >= top.length) return false;
    if (p === "*") continue;
    if (p !== top[i]) return false;
  }
  return i === top.length;
}

interface Subscription {
  id: string;
  appId: string;
  topic: string;
  deliver?: Deliver;
  queue: BusEvent[];
}

/** Prefijos de capacidad reconocidos. */
const PUB = "pub:";
const SUB = "sub:";

export class EventBus {
  private readonly grants = new Map<string, Set<string>>();
  private readonly subs = new Map<string, Subscription>();
  private seq = 0;
  private subSeq = 0;

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly audit: AuditSink = () => {},
  ) {}

  /** Concesión de capacidades (sólo host / entitlements del manifiesto). */
  grant(appId: string, caps: readonly string[]): void {
    let set = this.grants.get(appId);
    if (!set) {
      set = new Set<string>();
      this.grants.set(appId, set);
    }
    for (const c of caps) {
      set.add(c);
      this.audit({ action: "grant", appId, detail: c, ts: this.now() });
    }
  }

  grantsFor(appId: string): string[] {
    return [...(this.grants.get(appId) ?? [])];
  }

  /**
   * Una app declara qué capacidades quiere usar; se le devuelven sólo las que
   * el host ya le concedió (default-deny). Auditable.
   */
  requestCapabilities(
    appId: string,
    caps: readonly string[],
  ): { granted: string[]; denied: string[] } {
    const owned = this.grants.get(appId) ?? new Set<string>();
    const granted: string[] = [];
    const denied: string[] = [];
    for (const c of caps) {
      if (owned.has(c)) granted.push(c);
      else {
        denied.push(c);
        this.audit({ action: "deny", appId, detail: c, ts: this.now() });
      }
    }
    return { granted, denied };
  }

  canPublish(appId: string, topic: string): boolean {
    return this.hasCap(appId, PUB, topic);
  }

  canSubscribe(appId: string, topic: string): boolean {
    return this.hasCap(appId, SUB, topic);
  }

  private hasCap(appId: string, prefix: string, topic: string): boolean {
    const owned = this.grants.get(appId);
    if (!owned) return false;
    for (const cap of owned) {
      if (cap.startsWith(prefix) && topicMatches(cap.slice(prefix.length), topic)) {
        return true;
      }
    }
    return false;
  }

  subscribe(appId: string, topic: string, deliver?: Deliver): SubscribeResult {
    if (!this.canSubscribe(appId, topic)) {
      this.audit({ action: "deny", appId, topic, detail: "subscribe", ts: this.now() });
      return { ok: false, error: "EPERM" };
    }
    const id = `s${++this.subSeq}`;
    this.subs.set(id, { id, appId, topic, deliver, queue: [] });
    this.audit({ action: "subscribe", appId, topic, ts: this.now() });
    return { ok: true, subId: id };
  }

  unsubscribe(subId: string): boolean {
    return this.subs.delete(subId);
  }

  publish(appId: string, topic: string, payload: unknown): PublishResult {
    if (!this.canPublish(appId, topic)) {
      this.audit({ action: "deny", appId, topic, detail: "publish", ts: this.now() });
      return { delivered: 0, denied: true };
    }
    const event: BusEvent = { topic, payload, from: appId, ts: this.now(), seq: ++this.seq };
    let delivered = 0;
    for (const sub of this.subs.values()) {
      if (!topicMatches(sub.topic, topic)) continue;
      delivered++;
      if (sub.deliver) sub.deliver(event);
      else sub.queue.push(event);
    }
    this.audit({ action: "publish", appId, topic, detail: `n=${delivered}`, ts: this.now() });
    return { delivered };
  }

  /** Modelo de sondeo: vacía y devuelve los eventos encolados de una suscripción. */
  drain(subId: string): BusEvent[] {
    const sub = this.subs.get(subId);
    if (!sub) return [];
    const out = sub.queue;
    sub.queue = [];
    return out;
  }

  subscriptionCount(topic?: string): number {
    if (topic === undefined) return this.subs.size;
    let n = 0;
    for (const s of this.subs.values()) if (topicMatches(s.topic, topic)) n++;
    return n;
  }
}

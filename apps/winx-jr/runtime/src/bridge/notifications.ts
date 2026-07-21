// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// notifications.* bridge — centro de notificaciones del SO (ADR-0029).
//
// Spool COMPARTIDO en /run/winx/notifications.jsonl: cada proceso winx-jr
// (apps) y el daemon freedesktop (winx-notifyd, terceros vía D-Bus) escriben
// ahí. Formato por línea: {id, appName, summary, body, icon?, urgency,
// timestamp}. Como hay MÚLTIPLES escritores en procesos distintos, toda
// lectura-modificación-escritura (asignar id, compactar, cerrar) se hace bajo
// un lock de exclusión por LOCKFILE O_EXCL — el MISMO protocolo que honra
// winx-notifyd (Python), para que no haya ids duplicados ni updates perdidos.
// ponytail: la ruta canónica sería un único dueño del spool (winx-notifyd) al
// que el bridge delegue por IPC; el lockfile es el mínimo correcto entre dos
// runtimes (Bun + Python) hasta entonces.

import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "fs";

const SPOOL = process.env.WINX_NOTIFY_SPOOL ?? "/run/winx/notifications.jsonl";
const LOCK = `${SPOOL}.lock`;
const MAX_KEEP = 100;

export interface NotificationRecord {
  id: number;
  appName: string;
  summary: string;
  body: string;
  icon?: string;
  urgency: "low" | "normal" | "critical";
  timestamp: number;
}

/** Ejecuta `fn` con exclusión mutua sobre el spool (lockfile O_EXCL, spin con
 *  timeout best-effort). Compartido con winx-notifyd. */
function withLock<T>(fn: () => T): T {
  let fd = -1;
  const deadline = Date.now() + 1000;
  for (;;) {
    try { fd = openSync(LOCK, "wx"); break; }         // crea exclusivo → lock
    catch {
      if (Date.now() > deadline) break;               // best-effort: seguir
      // pequeña espera activa; las notificaciones son de escala humana
      const until = Date.now() + 5;
      while (Date.now() < until) { /* spin corto */ }
    }
  }
  try { return fn(); }
  finally {
    if (fd >= 0) { try { closeSync(fd); } catch { /* */ } }
    try { unlinkSync(LOCK); } catch { /* */ }
  }
}

function readAll(): NotificationRecord[] {
  if (!existsSync(SPOOL)) return [];
  const out: NotificationRecord[] = [];
  for (const line of readFileSync(SPOOL, "utf8").split("\n")) {
    const t = line.trim();
    if (!t) continue;
    try {
      const r = JSON.parse(t) as NotificationRecord;
      if (typeof r.id === "number") out.push(r);
    } catch { /* línea corrupta: ignorar */ }
  }
  return out;
}

/** Escritura ATÓMICA (tmp + rename) para que un lector nunca vea un fichero a
 *  medias. Bajo lock, así que no compite con appends. */
function writeAllAtomic(records: NotificationRecord[]): void {
  try {
    mkdirSync("/run/winx", { recursive: true });
    const tmp = `${SPOOL}.tmp`;
    writeFileSync(tmp, `${records.map((r) => JSON.stringify(r)).join("\n")}\n`);
    renameSync(tmp, SPOOL);
  } catch { /* host sin /run/winx */ }
}

export async function handle(
  fn: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "notify": {
      return withLock(() => {
        const records = readAll();
        const id = records.reduce((m, r) => Math.max(m, r.id), 0) + 1;
        const rec: NotificationRecord = {
          id,
          appName: String(params.appName ?? params.app ?? "app"),
          summary: String(params.summary ?? params.title ?? ""),
          body: String(params.body ?? ""),
          icon: typeof params.icon === "string" ? params.icon : undefined,
          urgency: params.urgency === "low" || params.urgency === "critical"
            ? params.urgency : "normal",
          timestamp: Date.now(),
        };
        try {
          mkdirSync("/run/winx", { recursive: true });
          appendFileSync(SPOOL, `${JSON.stringify(rec)}\n`);
        } catch { /* host */ }
        // El SDK (notifications.notify) espera el id numérico a pelo.
        return id;
      });
    }
    case "list": {
      // Más recientes arriba; compactar (bajo lock) si el spool crece.
      return withLock(() => {
        let records = readAll();
        if (records.length > MAX_KEEP) {
          records = records.slice(-MAX_KEEP);
          writeAllAtomic(records);
        }
        return records.slice().reverse();
      });
    }
    case "close": {
      const id = Number(params.id ?? 0);
      return withLock(() => {
        writeAllAtomic(readAll().filter((r) => r.id !== id));
        return {};
      });
    }
    case "clear": {
      return withLock(() => { writeAllAtomic([]); return {}; });
    }
    case "invoke":
      // Acciones de notificación: pendiente (ADR-0029 §acciones).
      return {};
    default:
      throw new Error(`notifications.${fn} not implemented`);
  }
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Wrapper genérico tipado sobre `AkiBridge.invoke` (M1.25).
 *
 * `aki.invoke` devuelve `Promise<unknown>`. Este wrapper añade un parámetro
 * de tipo `T` que el llamador puede aportar cuando conoce la forma del
 * resultado, y proporciona helpers para los dominios `notifications` y
 * `clipboard` del catálogo AKI v1.2.
 *
 * La validación de tipos en runtime queda fuera del scope de estos wrappers;
 * el objetivo es mejorar la ergonomía en TypeScript sin duplicar lógica de
 * validación que ya existe en el kernel.
 *
 * Ref: ROADMAP-INTELLIGENCE.md M1.23–M1.25
 */

import type { AkiBridge, AkiToolId } from "@winx/aki";

// ── Wrapper genérico ─────────────────────────────────────────────────────────

/**
 * Invoca una herramienta AKI con tipo de retorno explícito `T`.
 *
 * Ejemplo:
 * ```ts
 * const info = await invoke<{ version: string }>(aki, "sys.info", {});
 * console.log(info.version);
 * ```
 */
export async function invoke<T = unknown>(
  aki: AkiBridge,
  toolId: AkiToolId | string,
  args: Record<string, unknown> = {}
): Promise<T> {
  return aki.invoke(toolId as AkiToolId, args) as Promise<T>;
}

// ── Notificaciones ───────────────────────────────────────────────────────────

export type NotificationUrgency = "low" | "normal" | "critical";

export interface NotifyOptions {
  title: string;
  body: string;
  urgency?: NotificationUrgency;
  /** Icono de la notificación (nombre de icono freedesktop o URL). */
  icon?: string;
  /** Duración en ms (0 = persistente hasta que el usuario la cierre). */
  timeoutMs?: number;
}

/**
 * Muestra una notificación de escritorio mediante `notifications.send`.
 *
 * Este wrapper convierte los campos opcionales a la forma que espera el AKI y
 * omite los undefined para no sobrecargar el schema.
 */
export async function notify(
  aki: AkiBridge,
  opts: NotifyOptions
): Promise<void> {
  const args: Record<string, unknown> = {
    title: opts.title,
    body: opts.body,
    urgency: opts.urgency ?? "normal",
  };
  if (opts.icon !== undefined) args["icon"] = opts.icon;
  if (opts.timeoutMs !== undefined) args["timeout_ms"] = opts.timeoutMs;

  await aki.invoke("notifications.send", args);
}

// ── Clipboard ────────────────────────────────────────────────────────────────

/**
 * Lee el contenido del portapapeles como texto plano.
 */
export async function clipboardReadText(aki: AkiBridge): Promise<string> {
  const result = await aki.invoke("clipboard.read", { mime: "text/plain" });
  if (typeof result === "string") return result;
  if (result && typeof result === "object" && "text" in result) {
    return String((result as Record<string, unknown>)["text"]);
  }
  return "";
}

/**
 * Escribe texto en el portapapeles.
 */
export async function clipboardWriteText(
  aki: AkiBridge,
  text: string
): Promise<void> {
  await aki.invoke("clipboard.write", { mime: "text/plain", content: text });
}

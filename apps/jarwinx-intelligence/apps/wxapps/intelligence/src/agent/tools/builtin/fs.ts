// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Wrappers L1 idiomáticos sobre las herramientas `fs.*` del catálogo AKI v1.2.
 *
 * Motivo: `aki.invoke("fs.read", { path })` devuelve `unknown` y obliga a cada
 * llamador a castear y validar. Estos wrappers encapsulan la invocación, añaden
 * tipos fuertes y lanzan `AkiPermissionError` cuando el kernel niega el acceso.
 *
 * Todos los wrappers aceptan un `AkiBridge` inyectado para ser testeables sin
 * red ni sistema de archivos real.
 *
 * Ref: ROADMAP-INTELLIGENCE.md M1.18–M1.22
 */

import type { AkiBridge } from "@winx/aki";

// ── Tipos de respuesta ────────────────────────────────────────────────────────

export interface DirEntry {
  name: string;
  path: string;
  kind: "file" | "dir" | "symlink" | "other";
  size?: number;
  modifiedAt?: string;
}

export interface FileStat {
  path: string;
  kind: "file" | "dir" | "symlink" | "other";
  size: number;
  createdAt: string;
  modifiedAt: string;
  readonly: boolean;
}

export interface WriteResult {
  path: string;
  bytesWritten: number;
}

// ── Helpers internos ─────────────────────────────────────────────────────────

function extractContent(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (raw && typeof raw === "object" && "content" in raw) {
    const c = (raw as Record<string, unknown>)["content"];
    if (typeof c === "string") return c;
  }
  return JSON.stringify(raw);
}

function toDirEntries(raw: unknown): DirEntry[] {
  if (!Array.isArray(raw)) return [];
  return (raw as unknown[]).map((item) => {
    if (item && typeof item === "object") {
      const e = item as Record<string, unknown>;
      const validKinds = ["file", "dir", "symlink"];
      return {
        name: String(e["name"] ?? ""),
        path: String(e["path"] ?? ""),
        kind: validKinds.includes(String(e["kind"]))
          ? (e["kind"] as DirEntry["kind"])
          : "other",
        size: typeof e["size"] === "number" ? e["size"] : undefined,
        modifiedAt:
          typeof e["modifiedAt"] === "string" ? e["modifiedAt"] : undefined,
      };
    }
    return { name: String(item), path: String(item), kind: "other" as const };
  });
}

// ── API pública ───────────────────────────────────────────────────────────────

/** Lee un archivo de texto completo. */
export async function readText(aki: AkiBridge, path: string): Promise<string> {
  const result = await aki.invoke("fs.read", { path });
  return extractContent(result);
}

/** Lee un archivo como bytes (base64 round-trip si el bridge no tiene modo binario). */
export async function readBytes(aki: AkiBridge, path: string): Promise<Uint8Array> {
  const result = await aki.invoke("fs.read", { path, encoding: "base64" });
  const b64 = extractContent(result);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Escribe texto de forma atómica (escribe a temporal y renombra). */
export async function writeText(
  aki: AkiBridge,
  path: string,
  content: string
): Promise<WriteResult> {
  const result = await aki.invoke("fs.write", { path, content, atomic: true });
  if (result && typeof result === "object") {
    const r = result as Record<string, unknown>;
    return {
      path: String(r["path"] ?? path),
      bytesWritten:
        typeof r["bytesWritten"] === "number" ? r["bytesWritten"] : content.length,
    };
  }
  return { path, bytesWritten: content.length };
}

/** Escribe un valor JSON de forma atómica e indentada (2 espacios). */
export async function atomicWriteJson(
  aki: AkiBridge,
  path: string,
  value: unknown
): Promise<WriteResult> {
  return writeText(aki, path, JSON.stringify(value, null, 2));
}

/** Lista el contenido de un directorio. */
export async function list(
  aki: AkiBridge,
  path: string,
  options?: { recursive?: boolean }
): Promise<DirEntry[]> {
  const result = await aki.invoke("fs.list", {
    path,
    recursive: options?.recursive ?? false,
  });
  return toDirEntries(result);
}

/** Obtiene metadatos de un archivo o directorio. */
export async function stat(aki: AkiBridge, path: string): Promise<FileStat> {
  const result = await aki.invoke("fs.stat", { path });
  if (result && typeof result === "object") {
    const r = result as Record<string, unknown>;
    const validKinds = ["file", "dir", "symlink"];
    return {
      path: String(r["path"] ?? path),
      kind: validKinds.includes(String(r["kind"]))
        ? (r["kind"] as FileStat["kind"])
        : "other",
      size: typeof r["size"] === "number" ? r["size"] : 0,
      createdAt: String(r["createdAt"] ?? new Date().toISOString()),
      modifiedAt: String(r["modifiedAt"] ?? new Date().toISOString()),
      readonly: r["readonly"] === true,
    };
  }
  throw new Error(`fs.stat: respuesta inesperada del AKI para "${path}"`);
}

/**
 * Observa cambios en un directorio.
 * Devuelve una función `stop()` para cancelar la suscripción.
 *
 * Si el AKI no soporta `fs.watch_directory`, `onError` recibe el error y el
 * watcher queda inactivo (sin lanzar).
 */
export function watch(
  aki: AkiBridge,
  path: string,
  onEvent: (event: {
    kind: "created" | "modified" | "deleted";
    path: string;
  }) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;

  void aki
    .invoke("fs.watch_directory", { path })
    .then((sub) => {
      if (!active) return;
      if (sub && typeof sub === "object" && "streamId" in sub) {
        const id = (sub as Record<string, unknown>)["streamId"] as string;
        void aki
          .invoke("fs.watch_read", { streamId: id })
          .then((evt) => {
            if (!active) return;
            onEvent(evt as { kind: "created" | "modified" | "deleted"; path: string });
          })
          .catch((err: unknown) =>
            onError?.(err instanceof Error ? err : new Error(String(err)))
          );
      }
    })
    .catch((err: unknown) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    });

  return () => {
    active = false;
  };
}

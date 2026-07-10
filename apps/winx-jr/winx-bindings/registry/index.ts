// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * @winx/registry — NT Registry access bindings for winx-jr.
 *
 * Issues `winx.reg.read` / `winx.reg.write` JSON-RPC calls against the AKI
 * broker socket (`/run/winx/aki.sock`). The broker mediates access to the
 * in-kernel registry hive (HKLM/HKCU/HKCR/HKU) using the caller's AKI
 * capabilities (see docs/01_Arquitectura_Kernel.md §AKI).
 */

import { connect } from "node:net";

const AKI_SOCKET_PATH = process.env.WINX_AKI_SOCKET ?? "/run/winx/aki.sock";

export type RegistryHive =
  | "HKEY_LOCAL_MACHINE"
  | "HKEY_CURRENT_USER"
  | "HKEY_CLASSES_ROOT"
  | "HKEY_USERS";

type AkiResult<T> = { result?: T; error?: { code: number; message: string } };

async function akiCall<T>(method: string, params: Record<string, unknown>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const sock = connect(AKI_SOCKET_PATH);
    let buf = "";
    sock.on("data", (chunk) => {
      buf += chunk.toString("utf8");
    });
    sock.on("end", () => {
      try {
        const reply = JSON.parse(buf) as AkiResult<T>;
        if (reply.error) reject(new Error(`AKI ${method}: ${reply.error.message}`));
        else if (reply.result === undefined) reject(new Error(`AKI ${method}: empty reply`));
        else resolve(reply.result);
      } catch (e) {
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
    sock.on("error", reject);
    sock.write(JSON.stringify({ method, params }) + "\n");
    sock.end();
  });
}

/** Read a registry value.  Returns undefined if the key/value does not exist. */
export async function getRegistryValue(
  hive: RegistryHive,
  keyPath: string,
  valueName: string,
): Promise<string | number | Buffer | undefined> {
  type Reply = { kind: "sz" | "dword" | "qword" | "binary"; value: string | number };
  let reply: Reply;
  try {
    reply = await akiCall<Reply>("winx.reg.read", { hive, key: keyPath, value: valueName });
  } catch (e) {
    if (e instanceof Error && /not.found|ENOENT/i.test(e.message)) return undefined;
    throw e;
  }
  switch (reply.kind) {
    case "sz":     return String(reply.value);
    case "dword":
    case "qword":  return Number(reply.value);
    case "binary": return Buffer.from(String(reply.value), "base64");
  }
}

/** Write a registry string value. */
export async function setRegistryValue(
  hive: RegistryHive,
  keyPath: string,
  valueName: string,
  value: string,
): Promise<void> {
  await akiCall<{ ok: true }>("winx.reg.write", {
    hive,
    key: keyPath,
    value: valueName,
    kind: "sz",
    data: value,
  });
}

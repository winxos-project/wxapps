"use strict";
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.IpcConnectEmulator = void 0;
/**
 * IpcConnectEmulator — AkiBridge de test que emula el proxy `ipc.connect`
 * del AKI (kernel/aki/src/tools/ipc.rs) con su MISMA semántica, pero en
 * userspace TS sobre node:net:
 *
 *   - allowlist fija de alias de socket ("jarwinx" → path)
 *   - frame saliente JSON-RPC 2.0 con id=1, NDJSON
 *   - acumula frames del backend (notificaciones incluidas) hasta la
 *     respuesta con "id":1
 *   - desempaqueta `result` (o lanza con `error.message`) — el contrato que
 *     el broker AKI aplicará al copiar `out` hacia el cliente wxapp
 *
 * Sirve como referencia ejecutable del contrato extremo-a-extremo mientras
 * el proxy Rust espera el rebuild de kernel (ROADMAP §6.2).
 */
const net = __importStar(require("node:net"));
const aki_1 = require("@winx/aki");
const TIMEOUT_MS = 5_000;
class IpcConnectEmulator {
    /** allowlist alias → path (espejo de ALLOWLIST en ipc.rs). */
    allowlist;
    /** Notificaciones (llm.delta…) observadas en el último invoke. */
    lastNotifications = [];
    constructor(jarwinxSocketPath) {
        this.allowlist = new Map([["jarwinx", jarwinxSocketPath]]);
    }
    async invoke(tool, args) {
        if (tool !== "ipc.connect") {
            // Igual que el broker: tool fuera de la whitelist del manifest.
            throw new aki_1.AkiPermissionError(tool, `tool no soportada por el emulador: ${tool}`);
        }
        const alias = String(args["socket"] ?? "");
        const path = this.allowlist.get(alias);
        if (!path) {
            // ipc.rs → EPERM {"error":"socket_not_allowed"}
            return { error: "socket_not_allowed" };
        }
        const method = args["method"];
        if (typeof method !== "string" || method === "") {
            return { error: "missing_method" }; // EINVAL
        }
        const params = args["params"] ?? {};
        return new Promise((resolve) => {
            const frames = [];
            let buf = "";
            this.lastNotifications.length = 0;
            const sock = net.createConnection({ path });
            const timer = setTimeout(() => {
                sock.destroy();
                resolve({ error: "timeout" }); // ETIMEDOUT
            }, TIMEOUT_MS);
            sock.on("error", () => {
                clearTimeout(timer);
                resolve({ error: "backend_unavailable" }); // ECONNREFUSED
            });
            sock.on("connect", () => {
                sock.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })}\n`);
            });
            sock.on("data", (chunk) => {
                buf += chunk.toString("utf8");
                let nl;
                while ((nl = buf.indexOf("\n")) !== -1) {
                    const line = buf.slice(0, nl);
                    buf = buf.slice(nl + 1);
                    if (!line.trim())
                        continue;
                    frames.push(line);
                    const msg = JSON.parse(line);
                    if (msg.id === 1) {
                        clearTimeout(timer);
                        sock.destroy();
                        if (msg.error) {
                            resolve({ error: msg.error.message });
                        }
                        else {
                            resolve((msg.result ?? {}));
                        }
                        return;
                    }
                    // Notificación intermedia (p. ej. llm.delta) — se acumula, igual
                    // que el proxy Rust copia todos los frames a `out`.
                    if (msg.method) {
                        this.lastNotifications.push({ method: msg.method, params: msg.params ?? {} });
                    }
                }
            });
            sock.on("close", () => {
                clearTimeout(timer);
                resolve({ error: "connection_reset" }); // ECONNRESET sin respuesta
            });
        });
    }
    // eslint-disable-next-line require-yield
    async *stream() {
        throw new Error("stream no soportado por ipc.connect (AKI v2)");
    }
    async listTools() {
        return [
            {
                id: "ipc.connect",
                description: "Puente JSON-RPC a daemons Tier-3 allowlisted (ADR-0057)",
                schema: { type: "object", properties: {}, required: [] },
                dynamic: false,
            },
        ];
    }
    disconnect() {
        /* sin estado persistente */
    }
}
exports.IpcConnectEmulator = IpcConnectEmulator;

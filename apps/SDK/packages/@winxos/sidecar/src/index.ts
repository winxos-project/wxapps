// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Patron P1 de la nativizacion (ADR-0078): una app `.wxapp` (React+MUI) habla con
// un sidecar (Rust) que envuelve un CLI/lib y publica sus capacidades como tools
// AKI declaradas en `wxapp.toml [[app.tools]]`. Este modulo da el cliente tipado:
// `createSidecarClient<Map>(ns)` invoca `ns.tool` por el bridge `__winxBridge`
// (el mismo transporte que usa @winxos/aki) y degrada con gracia en dev/CI.

/** Mapa de tools publicadas por un sidecar: nombre -> {params, result}. */
export interface SidecarToolMap {
  // `params?: unknown` (not Record<string, unknown>) so tool maps can declare
  // specific interface param types without tripping the index-signature check
  // (TS2411). For known tools, M[K]["params"] still resolves to the exact type.
  [tool: string]: { params?: unknown; result: unknown };
}

export interface SidecarClient<M extends SidecarToolMap> {
  /** Invoca `<namespace>.<tool>` por el bridge AKI. */
  call<K extends keyof M & string>(tool: K, params?: M[K]["params"]): Promise<M[K]["result"]>;
  /** True si hay transporte AKI inyectado (hay sidecar real disponible). */
  available(): boolean;
  readonly namespace: string;
}

interface InjectedBridge {
  // El bridge real inyectado por winx-jr expone `call` (ver inject.ts). Antes este
  // tipo declaraba `invoke`, que no existe → `b.invoke(...)` lanzaba TypeError y
  // ninguna app sidecar funcionaba.
  call(method: string, params?: Record<string, unknown>): Promise<unknown>;
}

function bridge(): InjectedBridge | undefined {
  return (globalThis as { __winxBridge?: InjectedBridge }).__winxBridge;
}

export class SidecarUnavailableError extends Error {
  constructor(method: string) {
    super(`sidecar AKI no disponible (llamada a ${method})`);
    this.name = "SidecarUnavailableError";
  }
}

/** Mocks por tool para dev/CI sin sidecar (clave = nombre corto del tool).
 *  El parámetro es `any` a propósito: como `SidecarToolMap` lleva firma de
 *  índice, `keyof M` colapsa a `string` y un parámetro tipado dispararía
 *  bivarianza estricta. Los mocks son sólo para dev/CI; el tipado real de los
 *  params lo aporta `SidecarClient.call`. */
export type SidecarMocks<M extends SidecarToolMap> = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [K in keyof M]?: (params?: any) => M[K]["result"] | Promise<M[K]["result"]>;
};

/**
 * Crea un cliente de sidecar para un `namespace` (p.ej. "vpn", "vault").
 * Si no hay bridge inyectado: usa `mocks[tool]` si existe, o lanza
 * `SidecarUnavailableError`. Mismo patron de degradado que `useFirewall`.
 */
export function createSidecarClient<M extends SidecarToolMap>(
  namespace: string,
  mocks?: SidecarMocks<M>,
): SidecarClient<M> {
  return {
    namespace,
    available() {
      return bridge() !== undefined;
    },
    async call(tool, params) {
      const method = `${namespace}.${tool}`;
      const b = bridge();
      const mock = mocks?.[tool];
      // PREVIEW (winx-runtime host): no hay sidecars reales, así que prefiere el
      // mock demo para que la app se vea COMPLETA (datos) en vez de vacía. En el
      // SO real (__WINX_PREVIEW ausente) usa el transporte real.
      if (mock && (globalThis as { __WINX_PREVIEW?: boolean }).__WINX_PREVIEW) {
        return (await mock(params)) as never;
      }
      // Intenta el transporte real (winx-jr `.call`). Si el namespace del sidecar
      // no está implementado en el host (lanza), degrada al mock demo en vez de
      // propagar el error y dejar la app sin datos.
      if (b && typeof b.call === "function") {
        try {
          return (await b.call(method, params as Record<string, unknown>)) as never;
        } catch (err) {
          if (mock) return (await mock(params)) as never;
          throw err;
        }
      }
      if (mock) return (await mock(params)) as never;
      throw new SidecarUnavailableError(method);
    },
  };
}

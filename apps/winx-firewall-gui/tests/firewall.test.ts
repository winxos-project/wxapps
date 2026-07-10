// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { beforeEach, expect, test } from "bun:test";
import { firewall } from "@winxos/desktop";

interface Recorded {
  method: string;
  params?: unknown;
}

let calls: Recorded[];

beforeEach(() => {
  calls = [];
  globalThis.__winxBridge = {
    call: async (method: string, params?: unknown) => {
      calls.push({ method, params });
      switch (method) {
        case "firewall.status":
          return {
            policy: "drop",
            mock: false,
            rules: [
              { handle: "4", target: "ACCEPT", proto: "tcp", daddr: "1.1.1.1", dport: "443" },
            ],
          };
        case "firewall.add":
          return { handle: "7" };
        default:
          return undefined;
      }
    },
  };
});

test("status() returns parsed firewall state", async () => {
  const s = await firewall.status();
  expect(s.policy).toBe("drop");
  expect(s.rules).toHaveLength(1);
  expect(s.rules[0].target).toBe("ACCEPT");
  expect(calls[0].method).toBe("firewall.status");
});

test("add() forwards rule input and returns the new handle", async () => {
  const handle = await firewall.add({ daddr: "9.9.9.9", dport: "53", proto: "udp" });
  expect(handle).toBe("7");
  expect(calls[0]).toEqual({
    method: "firewall.add",
    params: { daddr: "9.9.9.9", dport: "53", proto: "udp" },
  });
});

test("remove() passes the handle", async () => {
  await firewall.remove("4");
  expect(calls[0]).toEqual({ method: "firewall.remove", params: { handle: "4" } });
});

test("setPolicy() passes the policy", async () => {
  await firewall.setPolicy("accept");
  expect(calls[0]).toEqual({ method: "firewall.policy", params: { policy: "accept" } });
});

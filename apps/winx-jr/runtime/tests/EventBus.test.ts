// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { EventBus, topicMatches, type AuditRecord } from "../src/bus/EventBus.ts";

describe("topicMatches", () => {
  test("exact + single wildcard", () => {
    expect(topicMatches("clipboard.copy", "clipboard.copy")).toBe(true);
    expect(topicMatches("clipboard.*", "clipboard.copy")).toBe(true);
    expect(topicMatches("clipboard.*", "clipboard.copy.x")).toBe(false);
    expect(topicMatches("clipboard.*", "clipboard")).toBe(false);
  });
  test("multi wildcard absorbs the rest", () => {
    expect(topicMatches("doc.**", "doc")).toBe(true);
    expect(topicMatches("doc.**", "doc.a.b")).toBe(true);
    expect(topicMatches("**", "any.thing")).toBe(true);
  });
});

describe("EventBus ACL (default-deny)", () => {
  test("publish/subscribe denied without grant", () => {
    const bus = new EventBus();
    expect(bus.canPublish("a", "t")).toBe(false);
    expect(bus.publish("a", "t", 1).denied).toBe(true);
    expect(bus.subscribe("a", "t").ok).toBe(false);
  });

  test("requestCapabilities returns only granted subset", () => {
    const bus = new EventBus();
    bus.grant("a", ["pub:clipboard.*"]);
    const r = bus.requestCapabilities("a", ["pub:clipboard.*", "sub:doc.**"]);
    expect(r.granted).toEqual(["pub:clipboard.*"]);
    expect(r.denied).toEqual(["sub:doc.**"]);
  });
});

describe("EventBus pub/sub", () => {
  test("delivers to matching subscribers and drains queue", () => {
    const bus = new EventBus(() => 100);
    bus.grant("pub", ["pub:doc.changed"]);
    bus.grant("sub", ["sub:doc.**"]);
    const { subId } = bus.subscribe("sub", "doc.**");
    const res = bus.publish("pub", "doc.changed", { id: 7 });
    expect(res.delivered).toBe(1);
    const events = bus.drain(subId!);
    expect(events.length).toBe(1);
    expect(events[0]!.payload).toEqual({ id: 7 });
    expect(events[0]!.from).toBe("pub");
    expect(bus.drain(subId!)).toEqual([]); // drained
  });

  test("push delivery via callback", () => {
    const bus = new EventBus();
    bus.grant("p", ["pub:x"]);
    bus.grant("s", ["sub:x"]);
    const seen: number[] = [];
    bus.subscribe("s", "x", (e) => seen.push((e.payload as { n: number }).n));
    bus.publish("p", "x", { n: 1 });
    bus.publish("p", "x", { n: 2 });
    expect(seen).toEqual([1, 2]);
  });

  test("audit records grant/publish/deny", () => {
    const recs: AuditRecord[] = [];
    const bus = new EventBus(() => 1, (r) => recs.push(r));
    bus.grant("a", ["pub:x"]);
    bus.publish("a", "x", 1);
    bus.publish("a", "y", 1); // denied
    expect(recs.map((r) => r.action)).toEqual(["grant", "publish", "deny"]);
  });
});

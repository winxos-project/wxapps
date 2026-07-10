// SPDX-License-Identifier: MIT
// firewall.* — nftables (tabla `inet winx`, chain OUTPUT). WinX impone deny-all
// OUTPUT (ADR-0036/ADR-0003); este bridge gestiona la whitelist ACCEPT. Lectura
// con `nft -j`; mutaciones con pkexec. Sin nft → datos mock (mock:true).

import { run } from "./_exec.ts";

type RuleTarget = "ACCEPT" | "DROP" | "REJECT";
type ChainPolicy = "drop" | "accept";

interface FirewallRule {
  handle: string;
  target: RuleTarget;
  proto: string;
  daddr: string;
  dport: string;
  comment?: string;
}

interface FirewallStatus {
  policy: ChainPolicy;
  rules: FirewallRule[];
  mock: boolean;
}

const MOCK: FirewallStatus = {
  policy: "drop",
  rules: [
    { handle: "mock-1", target: "ACCEPT", proto: "tcp", daddr: "", dport: "443", comment: "HTTPS saliente" },
    { handle: "mock-2", target: "ACCEPT", proto: "udp", daddr: "", dport: "53", comment: "DNS" },
    { handle: "mock-3", target: "ACCEPT", proto: "tcp", daddr: "", dport: "123", comment: "NTP/actualizaciones" },
  ],
  mock: true,
};

interface NftMatch {
  match?: { left?: { payload?: { protocol?: string; field?: string } }; right?: unknown };
  accept?: unknown;
  drop?: unknown;
  reject?: unknown;
}

function parseRule(rule: { handle?: number; comment?: string; expr?: NftMatch[] }): FirewallRule {
  let proto = "";
  let daddr = "";
  let dport = "";
  let target: RuleTarget = "ACCEPT";
  for (const e of rule.expr ?? []) {
    if (e.match?.left?.payload) {
      const p = e.match.left.payload;
      if (p.field === "dport") {
        dport = String(e.match.right ?? "");
        if (p.protocol) proto = p.protocol;
      } else if (p.field === "daddr") {
        daddr = String(e.match.right ?? "");
      }
    }
    if ("accept" in e) target = "ACCEPT";
    else if ("drop" in e) target = "DROP";
    else if ("reject" in e) target = "REJECT";
  }
  return { handle: String(rule.handle ?? ""), target, proto, daddr, dport, comment: rule.comment };
}

async function status(): Promise<FirewallStatus> {
  const r = await run(["nft", "-j", "list", "table", "inet", "winx"]);
  if (!r.ok || !r.out.trim()) return MOCK;
  try {
    const data = JSON.parse(r.out) as { nftables: Array<Record<string, unknown>> };
    let policy: ChainPolicy = "drop";
    const rules: FirewallRule[] = [];
    for (const item of data.nftables) {
      const chain = item.chain as { name?: string; policy?: string } | undefined;
      if (chain?.name === "OUTPUT" && (chain.policy === "drop" || chain.policy === "accept")) {
        policy = chain.policy;
      }
      const rule = item.rule as { chain?: string; handle?: number; comment?: string; expr?: NftMatch[] } | undefined;
      if (rule?.chain === "OUTPUT") rules.push(parseRule(rule));
    }
    return { policy, rules, mock: false };
  } catch {
    return MOCK;
  }
}

async function add(input: { daddr?: string; dport?: string; proto?: string; comment?: string }): Promise<{ handle: string }> {
  const proto = input.proto === "udp" ? "udp" : "tcp";
  const parts = ["pkexec", "nft", "add", "rule", "inet", "winx", "OUTPUT"];
  if (input.daddr) parts.push("ip", "daddr", input.daddr);
  if (input.dport) parts.push(proto, "dport", String(input.dport));
  parts.push("accept");
  if (input.comment) parts.push("comment", `"${input.comment.replace(/"/g, "")}"`);
  await run(parts);
  // Releer para localizar el handle de la regla recién creada.
  const st = await status();
  const match = st.rules.find(
    (r) => r.dport === String(input.dport ?? "") && r.daddr === (input.daddr ?? "") && r.target === "ACCEPT",
  );
  return { handle: match?.handle ?? "" };
}

async function remove(handle: string): Promise<Record<string, never>> {
  if (handle && !handle.startsWith("mock")) {
    await run(["pkexec", "nft", "delete", "rule", "inet", "winx", "OUTPUT", "handle", handle]);
  }
  return {};
}

async function setPolicy(policy: ChainPolicy): Promise<Record<string, never>> {
  const p = policy === "accept" ? "accept" : "drop";
  await run(["pkexec", "nft", "add", "chain", "inet", "winx", "OUTPUT", `{ type filter hook output priority 0 ; policy ${p} ; }`]);
  return {};
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "status":
      return status();
    case "add":
      return add(params as { daddr?: string; dport?: string; proto?: string; comment?: string });
    case "remove":
      return remove(String(params.handle ?? ""));
    case "policy":
      return setPolicy(params.policy === "accept" ? "accept" : "drop");
    default:
      throw new Error(`firewall.${fn} not implemented`);
  }
}

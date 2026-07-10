// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { NavigationItem } from "@winxos/ui";
import type { VpnTunnel } from "../sidecar.ts";

export interface TunnelListProps {
  tunnels: VpnTunnel[];
  selected?: string;
  onSelect: (name: string) => void;
}
export function TunnelList({ tunnels, selected, onSelect }: TunnelListProps): JSX.Element {
  return (
    <>
      {tunnels.map((t) => (
        <NavigationItem
          key={t.name}
          icon={t.up ? "shield-halved" : "shield"}
          label={t.name}
          selected={t.name === selected}
          onClick={() => onSelect(t.name)}
        />
      ))}
    </>
  );
}

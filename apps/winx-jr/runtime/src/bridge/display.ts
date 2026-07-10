// SPDX-License-Identifier: MIT
// display.* bridge — Wayland output management via wlr-randr.

export async function handle(
  fn:     string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "outputs":      return outputs();
    case "setMode":      return setMode(String(params.name), params.mode as Mode);
    case "setScale":     return setScale(String(params.name), Number(params.scale));
    case "setTransform": return setTransform(String(params.name), String(params.transform));
    case "setPrimary":   return {};   // wlr-randr has no --primary; no-op
    case "setEnabled":   return setEnabled(String(params.name), Boolean(params.enabled));
    case "setPreset":    return {};   // mirror/extend — not yet implemented
    case "nightLight":   return getNightLight();
    case "setNightLight":return setNightLight(params as NightLightConfig);
    case "setBrightness":return setBrightness(Number(params.percent));
    default: throw new Error(`display.${fn} not implemented`);
  }
}

// ─── types ───────────────────────────────────────────────────────────────────

interface Mode {
  width:   number;
  height:  number;
  refresh: number;
}

interface OutputInfo {
  name:      string;
  enabled:   boolean;
  primary:   boolean;
  width:     number;
  height:    number;
  refresh:   number;
  scale:     number;
  transform: string;
  modes:     Mode[];
}

interface NightLightConfig {
  enabled?:     boolean;
  temperature?: number;
}

// ─── outputs ─────────────────────────────────────────────────────────────────

// Night-light: estado en memoria + proceso gammastep gestionado (aplica la
// temperatura de color real al gamma del compositor; al matarlo restaura).
let nightLight: NightLightConfig = { enabled: false, temperature: 4500 };
let nightProc: { kill: () => void } | null = null;

async function outputs(): Promise<OutputInfo[]> {
  try {
    const proc   = Bun.spawn(["wlr-randr"], { stdout: "pipe", stderr: "ignore" });
    const text   = await new Response(proc.stdout).text();
    const parsed = parseWlrRandr(text);
    if (parsed.length > 0) return parsed;
  } catch { /* wlr-randr not installed or compositor not Wayland */ }

  // Fallback: virtual display matching Weston's configured mode
  return [virtualOutput()];
}

async function setMode(name: string, mode: Mode): Promise<{}> {
  const modeStr = `${mode.width}x${mode.height}@${mode.refresh.toFixed(3)}Hz`;
  try {
    const proc = Bun.spawn(
      ["wlr-randr", "--output", name, "--mode", modeStr],
      { stdout: "ignore", stderr: "ignore" },
    );
    await proc.exited;
  } catch { /* best-effort */ }
  return {};
}

async function setScale(name: string, scale: number): Promise<{}> {
  try {
    const proc = Bun.spawn(
      ["wlr-randr", "--output", name, "--scale", String(scale)],
      { stdout: "ignore", stderr: "ignore" },
    );
    await proc.exited;
  } catch {}
  return {};
}

async function setTransform(name: string, transform: string): Promise<{}> {
  try {
    const proc = Bun.spawn(
      ["wlr-randr", "--output", name, "--transform", transform],
      { stdout: "ignore", stderr: "ignore" },
    );
    await proc.exited;
  } catch {}
  return {};
}

async function setEnabled(name: string, enabled: boolean): Promise<{}> {
  const flag = enabled ? "--on" : "--off";
  try {
    const proc = Bun.spawn(
      ["wlr-randr", "--output", name, flag],
      { stdout: "ignore", stderr: "ignore" },
    );
    await proc.exited;
  } catch {}
  return {};
}

function getNightLight(): NightLightConfig {
  return nightLight;
}

function setNightLight(cfg: NightLightConfig): {} {
  nightLight = { ...nightLight, ...cfg };
  // Reaplicar: matar el proceso previo (restaura el gamma) y, si está activado,
  // fijar la temperatura con gammastep (-O = oneshot/constante); fallback wlsunset.
  if (nightProc) { try { nightProc.kill(); } catch { /* */ } nightProc = null; }
  if (nightLight.enabled) {
    const temp = String(Math.round(nightLight.temperature ?? 4500));
    try {
      nightProc = Bun.spawn(["gammastep", "-O", temp], { stdout: "ignore", stderr: "ignore" });
    } catch {
      try {
        nightProc = Bun.spawn(["wlsunset", "-T", temp, "-t", temp], { stdout: "ignore", stderr: "ignore" });
      } catch { /* sin backend de gamma */ }
    }
  }
  return {};
}

// Brillo del backlight 0..100 vía brightnessctl (el nombre de salida se ignora;
// brightnessctl opera sobre el dispositivo de retroiluminación por defecto).
async function setBrightness(percent: number): Promise<{}> {
  if (!Number.isFinite(percent)) return {};
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  try {
    const proc = Bun.spawn(["brightnessctl", "set", `${p}%`], { stdout: "ignore", stderr: "ignore" });
    await proc.exited;
  } catch { /* sin brightnessctl */ }
  return {};
}

// ─── wlr-randr parser ────────────────────────────────────────────────────────
// Example output:
//   Virtual-1 (HEAD-0) 1280x800 @ 60.000 Hz
//     Modes:
//       1920x1080 @ 60.000 Hz
//       1280x800 @ 60.000 Hz (current)
//     Position: 0,0
//     Transform: normal
//     Scale: 1.000000
//     Enabled: yes

function parseWlrRandr(text: string): OutputInfo[] {
  const outputs: OutputInfo[] = [];
  let cur: Partial<OutputInfo> | null = null;

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trimEnd();

    // New output header (no leading spaces)
    if (line.length > 0 && !line.startsWith(" ") && !line.startsWith("\t")) {
      if (cur) outputs.push(finalise(cur));
      // "Virtual-1 (HEAD-0) 1280x800 @ 60.000 Hz"
      const m = line.match(/^(\S+)\s+.*?(\d+)x(\d+)\s+@\s+([\d.]+)\s+Hz/);
      cur = {
        name:      m ? m[1] : line.split(" ")[0],
        enabled:   true,
        primary:   outputs.length === 0,
        width:     m ? parseInt(m[2], 10) : 1280,
        height:    m ? parseInt(m[3], 10) : 800,
        refresh:   m ? parseFloat(m[4]) : 60,
        scale:     1,
        transform: "normal",
        modes:     [],
      };
      continue;
    }

    if (!cur) continue;
    const t = line.trim();

    const modeMatch = t.match(/^(\d+)x(\d+)\s+@\s+([\d.]+)\s+Hz/);
    if (modeMatch) {
      cur.modes!.push({
        width:   parseInt(modeMatch[1], 10),
        height:  parseInt(modeMatch[2], 10),
        refresh: parseFloat(modeMatch[3]),
      });
      if (t.includes("(current)")) {
        cur.width   = cur.modes![cur.modes!.length - 1].width;
        cur.height  = cur.modes![cur.modes!.length - 1].height;
        cur.refresh = cur.modes![cur.modes!.length - 1].refresh;
      }
      continue;
    }
    if (t.startsWith("Transform:")) cur.transform = t.split(":")[1]?.trim() ?? "normal";
    if (t.startsWith("Scale:"))     cur.scale     = parseFloat(t.split(":")[1] ?? "1");
    if (t.startsWith("Enabled:"))   cur.enabled   = t.includes("yes");
  }

  if (cur) outputs.push(finalise(cur));
  return outputs;
}

function finalise(o: Partial<OutputInfo>): OutputInfo {
  return {
    name:      o.name      ?? "Unknown",
    enabled:   o.enabled   ?? true,
    primary:   o.primary   ?? false,
    width:     o.width     ?? 1280,
    height:    o.height    ?? 800,
    refresh:   o.refresh   ?? 60,
    scale:     o.scale     ?? 1,
    transform: o.transform ?? "normal",
    modes:     o.modes?.length ? o.modes : standardModes(),
  };
}

function virtualOutput(): OutputInfo {
  return {
    name:      "Virtual-1",
    enabled:   true,
    primary:   true,
    width:     1280,
    height:    800,
    refresh:   60,
    scale:     1,
    transform: "normal",
    modes:     standardModes(),
  };
}

function standardModes(): Mode[] {
  return [
    { width: 1920, height: 1080, refresh: 60 },
    { width: 1280, height:  800, refresh: 60 },
    { width: 1280, height:  720, refresh: 60 },
    { width: 1024, height:  768, refresh: 60 },
    { width:  800, height:  600, refresh: 60 },
  ];
}

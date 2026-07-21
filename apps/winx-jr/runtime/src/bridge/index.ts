// SPDX-License-Identifier: MIT
// Bridge RPC router — maps method names to implementations.

import { run as spawnRun }  from "./spawn.ts";
import { handle as window } from "./window.ts";
import { handle as proc }   from "./proc.ts";
import { handle as procmgr }from "./process.ts";
import { handle as mcp, proxyTool, handleAki } from "./aki-proxy.ts"; // mcp.*/aki.*/sys/config/power → winx-akid
import { handle as perf }   from "./perf.ts";
import { handle as fs }     from "./fs.ts";
import { handle as display} from "./display.ts";
import { handle as ntreg }  from "./registry.ts";
import { handle as input }  from "./input.ts";
import { handle as toplevel}from "./toplevel.ts";
import { handle as app }    from "./app.ts";
import { handle as pkg }    from "./pkg.ts";
import { handle as theme }  from "./theme.ts";
import { handle as shell }  from "./shell.ts";
import { handle as greeter }from "./greeter.ts";
import { handle as session } from "./session.ts";
import { handle as notifications } from "./notifications.ts";
import { handle as intelligence } from "./intelligence.ts";
import { handle as clipboard } from "./clipboard.ts";
import { handle as sessions } from "./sessions.ts";
import { handle as audio }   from "./audio.ts";
import { handle as net }     from "./net.ts";
import { handle as bluetooth } from "./bluetooth.ts";
import { handle as services } from "./services.ts";
import { handle as autostart } from "./autostart.ts";
import { handle as firewall } from "./firewall.ts";
import { handle as update }   from "./update.ts";
import { handle as workspaces } from "./workspaces.ts";
import { handle as ai }        from "./ai.ts";
import { handle as speech }    from "./speech.ts";
import { handle as installer } from "./installer.ts";

export async function handleRPC(
  method: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  const dot = method.indexOf(".");
  if (dot === -1) throw new Error(`Malformed bridge method: ${method}`);

  const ns = method.slice(0, dot);
  const fn = method.slice(dot + 1);

  switch (ns) {
    case "spawn":           return spawnRun(params);
    case "window":          return window(fn, params);
    case "proc":            return proc(fn, params);
    case "process":         return procmgr(fn, params); // PTY interactivo (winx-terminal, ADR-0060)
    case "perf":            return perf(fn, params);
    case "fs":              return fs(fn, params);
    case "display":         return display(fn, params);
    case "ntreg":           return ntreg(fn, params);
    case "input":           return input(fn, params);
    case "foreignToplevel": return toplevel(fn, params);
    case "app":             return app(fn, params);   // bus pub/sub inter-app
    case "pkg":             return pkg(fn, params);    // gestor de paquetes (Store)
    case "theme":           return theme(fn, params);  // tema/apariencia compartido
    case "shortcuts":       return {};   // no-op: keyboard shortcuts registration
    case "shell":           return shell(fn, params);  // setInputGrab + shell.notify
    case "greeter":         return greeter(fn, params); // login gráfico → winxos-session
    case "session":         return session(fn, params); // lock/unlock/status (ADR-0065)
    case "notifications":   return notifications(fn, params); // spool compartido (ADR-0029)
    case "intelligence":    return intelligence(fn, params); // estado del Orbe (ADR-0057)
    case "clipboard":       return clipboard(fn, params); // portapapeles (wl-clipboard)
    case "sessions":        return sessions(fn, params);  // logind (current/list/terminate)
    case "audio":           return audio(fn, params);     // PipeWire (wpctl/pactl)
    case "net":             return net(fn, params);       // NetworkManager (nmcli)
    case "bluetooth":       return bluetooth(fn, params); // BlueZ (bluetoothctl)
    case "services":        return services(fn, params); // systemd (systemctl)
    case "autostart":       return autostart(fn, params);// XDG autostart
    case "firewall":        return firewall(fn, params); // nftables (nft)
    case "update":          return update(fn, params);   // winxos-update (check/apply firmado)
    case "workspaces":      return workspaces(fn, params); // virtual desktops (compositor rpc.c)
    case "ai":              return ai(fn, params);        // IA dashboard: catálogo/estado de modelos LLM
    case "speech":          return speech(fn, params);    // voz (TTS orbe/Intelligence → winx-speechd)
    case "installer":       return installer(fn, params); // instalador gráfico → winxos-installerd
    case "mcp":             return mcp(fn, params);     // federación AKI → winx-akid (ADR-0071)
    // Tools del catálogo core que winx-jr NO implementa → broker winx-akid:
    case "sys":             return proxyTool(ns, fn, params);  // sys.info
    case "config":          return proxyTool(ns, fn, params);  // config.get/set/list/delete
    case "power":           return proxyTool(ns, fn, params);  // power.info
    case "aki":             return handleAki(fn, params);      // aki.listTools/callTool/perms/grant/revoke
    case "ipc":             return proxyTool(ns, fn, params);  // ipc.send → servicios (jarwinx-shell, ADR-0010)
    default:
      throw new Error(`Unknown bridge namespace: ${ns}`);
  }
}

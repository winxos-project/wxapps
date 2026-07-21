// Smoke: carga dist/main.js del panel en happy-dom con __winxBridge stubeado.
import { Window } from "happy-dom";

const win = new Window({ url: "http://127.0.0.1:9999/index.html" });
const doc = win.document;
doc.body.innerHTML = '<div id="root"></div>';

const stub = async (method) => {
  if (method === "theme.get") return { mode: "dark", accent: "#4da3ff" };
  if (method.endsWith(".list") || method.endsWith(".connections")) return [];
  return {};
};
async function* streamStub() {}
const bridge = { call: stub, invoke: stub, stream: streamStub };

for (const k of ["document", "navigator", "location", "history", "localStorage", "sessionStorage",
  "CustomEvent", "Event", "EventTarget", "MutationObserver", "ResizeObserver", "IntersectionObserver",
  "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia",
  "HTMLElement", "Element", "Node", "SVGElement", "DOMParser", "XMLSerializer", "FileReader",
  "innerWidth", "innerHeight", "screen", "devicePixelRatio", "performance", "fetch",
  "addEventListener", "removeEventListener", "dispatchEvent", "setTimeout", "clearTimeout",
  "setInterval", "clearInterval", "queueMicrotask", "atob", "btoa", "Image", "Audio", "AudioContext",
  "WebSocket", "Notification", "crypto"]) {
  try {
    const v = win[k];
    if (v !== undefined && globalThis[k] === undefined) {
      globalThis[k] = typeof v === "function" && !/^[A-Z]/.test(k) ? v.bind(win) : v;
    }
  } catch {}
}
globalThis.window = win;
globalThis.__winxBridge = bridge;
win.__winxBridge = bridge;

const errors = [];
win.addEventListener("error", (e) => errors.push("window.onerror: " + (e.message || e.error)));
process.on("unhandledRejection", (r) => errors.push("unhandledRejection: " + (r && r.stack || r)));

try {
  await import(process.argv[2] || "./winx-panel/dist/main.js");
  console.log("IMPORT_OK");
} catch (e) {
  console.log("IMPORT_THREW:");
  console.log(e && e.stack || String(e));
}

await new Promise((r) => setTimeout(r, 3000));
const root = doc.getElementById("root");
console.log("root children:", root ? root.childElementCount : "NO ROOT");
console.log("root html length:", root ? root.innerHTML.length : 0);
for (const e of errors.slice(0, 5)) console.log("ERR:", e);
process.exit(0);

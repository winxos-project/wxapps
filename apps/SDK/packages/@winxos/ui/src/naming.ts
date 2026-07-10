// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Regla de nombres (diseño): los prefijos `winx-`/`jarwinx-`/`winxos-` distinguen
// INTERNAMENTE apps de sistema (WinX) de apps de IA (JarWinX), pero NO se muestran
// al usuario. El nombre EXPUESTO no lleva el prefijo:
//   winx-calc → "Calc" · jarwinx-shell → "Shell" · winxos-settings → "Settings".

const PRODUCT_PREFIX = /^(winxos|winx|jarwinx)[-\s]+/i;

const ACRONYMS: Record<string, string> = {
  Ai: "AI", Vpn: "VPN", Mcp: "MCP", Api: "API", Usb: "USB", Tts: "TTS",
  Ui: "UI", Id: "ID", Ocr: "OCR", Gpu: "GPU", Cpu: "CPU", Pdf: "PDF",
};

/** Quita el prefijo de producto de un título mostrado ("WinX Vault" → "Vault",
 *  "JarWinX Shell" → "Shell", "WinXOS Settings" → "Settings"). */
export function stripProductPrefix(title: string): string {
  return (title ?? "").replace(PRODUCT_PREFIX, "").trim();
}

/** Nombre EXPUESTO de una app a partir de su slug/id ("winx-color-picker" →
 *  "Color Picker", "jarwinx-files" → "Files", "winxos-store-gui" → "Store"). */
export function appDisplayName(slug: string): string {
  const base = (slug ?? "")
    .replace(/^org\.winx(os)?\.app\./i, "")
    .replace(/^(winxos|winx|jarwinx)[-.]?/i, "")
    .replace(/-gui$/i, "")
    .replace(/[-_.]+/g, " ")
    .trim();
  return base
    .split(" ")
    .filter(Boolean)
    .map((w) => {
      const cap = w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      return ACRONYMS[cap] ?? cap;
    })
    .join(" ")
    .trim();
}

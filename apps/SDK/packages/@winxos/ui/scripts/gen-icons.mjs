// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Generador de iconos de app del WinX Glass Design System.
//
// Produce, para cada app, un icono "azulejo" coherente: rectángulo redondeado
// con el degradado del ACENTO WinX + un glifo blanco centrado. Master vectorial
// 512x512 (SVG) + PNG a 512/256/48/32/16 si `sharp` está instalado.
//
//   bun run sdk/packages/@winxos/ui/scripts/gen-icons.mjs
//   # o:  node sdk/packages/@winxos/ui/scripts/gen-icons.mjs
//
// Para añadir una app: una línea en APPS con su glifo (path d de 24x24) y, si
// quiere, su acento. Los glifos se toman de Material Symbols (mismo lenguaje
// visual que la iconografía Icons.*); o usa el de marca por defecto.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");

// Acento WinX por defecto (degradado claro→oscuro del primary).
const ACCENT = ["#8b85ff", "#5b54e6"];

// Glifos (path d en viewBox 0 0 24 24).
const GLYPH = {
  // Marca WinX (la "W").
  brand: "M2 4h3.1l2.85 10.3L11 4h2l3.05 10.3L18.9 4H22l-4.5 16h-3l-2.5-8.7L7.5 20h-3L2 4Z",
  // Hub (winx-mcp).
  hub: "M8.4 18.2c.38.5.6 1.12.6 1.8 0 1.66-1.34 3-3 3s-3-1.34-3-3 1.34-3 3-3c.44 0 .85.09 1.23.26l1.41-1.77c-.92-1.03-1.29-2.39-1.09-3.69l-2.03-.68c-.54.83-1.46 1.38-2.52 1.38-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3c0 .07 0 .14-.01.21l2.03.68c.64-1.21 1.82-2.09 3.22-2.32V5.91C9.96 5.57 9 4.4 9 3c0-1.66 1.34-3 3-3s3 1.34 3 3c0 1.4-.96 2.57-2.25 2.91v2.16c1.4.23 2.58 1.11 3.22 2.32L18 9.71V9.5c0-1.66 1.34-3 3-3s3 1.34 3 3-1.34 3-3 3c-1.06 0-1.98-.55-2.52-1.37l-2.03.68c.2 1.29-.16 2.65-1.09 3.69l1.41 1.77Q17.34 17 18 17c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3c0-.68.22-1.3.6-1.8l-1.41-1.77c-1.35.75-3.01.76-4.37 0z",
  // Widgets (galería).
  widgets: "M13 13v8h8v-8zM3 21h8v-8H3zM3 3v8h8V3zm13.66-1.31L11 7.34 16.66 13l5.66-5.66z",
};

// Apps a generar. `out` y `favicons` son rutas relativas a la raíz del repo.
const APPS = [
  {
    id: "winxos-brand",
    glyph: GLYPH.brand,
    out: "sdk/packages/@winxos/ui/assets",
    favicons: [],
  },
  {
    id: "winx-mcp",
    glyph: GLYPH.hub,
    out: "apps/winx-mcp/icons",
    favicons: ["apps/winx-mcp/public/icon.svg"],
  },
  {
    id: "winx-ui-gallery",
    glyph: GLYPH.widgets,
    out: "apps/wxapps/winx-ui-gallery/icons",
    favicons: ["apps/wxapps/winx-ui-gallery/public/icon.svg"],
  },
];

const PNG_SIZES = [512, 256, 48, 32, 16];

/** SVG maestro 512x512: azulejo redondeado con degradado + glifo centrado. */
function tileSvg({ glyph, accent = ACCENT, glyphSize = 264 }) {
  const scale = glyphSize / 24;
  const off = (512 - glyphSize) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" role="img">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${accent[0]}"/>
      <stop offset="1" stop-color="${accent[1]}"/>
    </linearGradient>
  </defs>
  <rect x="32" y="32" width="448" height="448" rx="100" fill="url(#bg)"/>
  <g transform="translate(${off} ${off}) scale(${scale})">
    <path d="${glyph}" fill="#ffffff"/>
  </g>
</svg>
`;
}

async function ensureDir(p) {
  await mkdir(p, { recursive: true });
}

async function main() {
  let sharp = null;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    // sharp opcional: sin él se generan solo los SVG.
  }

  for (const app of APPS) {
    const svg = tileSvg(app);
    const outDir = join(ROOT, app.out);
    await ensureDir(outDir);

    const svgPath = join(outDir, "icon.svg");
    await writeFile(svgPath, svg, "utf8");
    process.stdout.write(`✓ ${app.id}: ${app.out}/icon.svg\n`);

    for (const fav of app.favicons ?? []) {
      const favPath = join(ROOT, fav);
      await ensureDir(dirname(favPath));
      await writeFile(favPath, svg, "utf8");
      process.stdout.write(`  ↳ favicon: ${fav}\n`);
    }

    if (sharp) {
      for (const size of PNG_SIZES) {
        const pngPath = join(outDir, `${size}.png`);
        await sharp(Buffer.from(svg)).resize(size, size).png().toFile(pngPath);
      }
      process.stdout.write(`  ↳ PNG: ${PNG_SIZES.join("/")} px\n`);
    }
  }

  if (!sharp) {
    process.stdout.write(
      "\n⚠ PNG omitido: falta `sharp`. SVG vectorial generado (sirve como icono).\n" +
        "  Para PNG: `bun add -d sharp` (o npm i -D sharp) y re-ejecuta este script.\n",
    );
  }
}

main().catch((err) => {
  process.stderr.write(`${err?.stack ?? err}\n`);
  process.exit(1);
});

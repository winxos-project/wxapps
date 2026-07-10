// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Embebe pdf.js — base del visor `winx-docview` (P2).
export interface PdfOptions {
  scale?: number;
  page?: number;
}
export interface PdfHandle {
  pages: number;
  renderPage(n: number): Promise<void>;
  dispose(): void;
}

/** Carga perezosa de pdfjs-dist y renderiza un PDF en un <canvas> dentro de `el`. */
export async function mountPdf(el: HTMLElement, url: string, opts: PdfOptions = {}): Promise<PdfHandle> {
  const spec = "pdfjs-dist";
  const pdfjs: any = await import(/* @vite-ignore */ spec);
  const doc = await pdfjs.getDocument(url).promise;
  const scale = opts.scale ?? 1.25;
  const canvas = document.createElement("canvas");
  el.appendChild(canvas);
  const ctx = canvas.getContext("2d");

  async function renderPage(n: number): Promise<void> {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: ctx, viewport }).promise;
  }
  await renderPage(opts.page ?? 1);
  return {
    pages: doc.numPages,
    renderPage,
    dispose: () => { canvas.remove(); doc.destroy?.(); },
  };
}

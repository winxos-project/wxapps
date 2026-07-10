// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `document.extract` — herramienta de extracción de documentos (M4.17).
 *
 * Extrae texto y datos estructurados de documentos (PDF, imágenes) usando
 * dos capas de procesamiento:
 *
 * - **Capa 1 (pdfjs-dist)**: extrae texto de PDFs con capa de texto nativa.
 * - **Capa 2 (Tesseract.js)**: OCR sobre páginas que no tienen texto (escaneos).
 *
 * El texto extraído se trocea, se indexa en `VecDB` y se devuelve al agente
 * como `DocumentExtraction` para su análisis posterior.
 *
 * En producción las libs pdfjs-dist y Tesseract.js se cargan dinámicamente
 * (`import()`) para no penalizar el tiempo de arranque. Aquí se modelan como
 * interfaces inyectables para que la tool sea testeable sin deps.
 *
 * Módulo puro de lógica: sin imports de valor de `@winx/*`.
 */

import type { ToolDefinition } from "../Tool";
import type { VecDB } from "../../context/VecDB";

// ── Tipos de extracción ───────────────────────────────────────────────────────

export interface DocumentPage {
  pageNumber: number;
  /** Texto extraído (vacío si era imagen sin OCR). */
  text: string;
  /** Si el texto vino de OCR. */
  fromOcr: boolean;
  /** Número de palabras. */
  wordCount: number;
}

export interface DocumentExtraction {
  /** ID único del documento (hash o ruta). */
  documentId: string;
  /** Nombre del archivo. */
  filename: string;
  /** Número total de páginas. */
  totalPages: number;
  /** Páginas extraídas. */
  pages: DocumentPage[];
  /** Texto completo concatenado. */
  fullText: string;
  /** Número de chunks indexados en VecDB (si `indexInVecDb === true`). */
  chunksIndexed: number;
  /** Campos estructurados detectados por el agente. */
  structured?: {
    nif?: string;
    total?: number;
    currency?: string;
    date?: string;
    invoiceNumber?: string;
  };
}

// ── Interfaces de providers (inyectables) ─────────────────────────────────────

export interface PdfExtractor {
  /** Extrae el texto de un PDF dado como Uint8Array. */
  extractText(data: Uint8Array): Promise<Array<{ pageNumber: number; text: string }>>;
}

export interface OcrProvider {
  /** Realiza OCR sobre una imagen dada como Uint8Array (PNG/JPEG). */
  recognize(data: Uint8Array): Promise<string>;
}

// ── Opciones de la tool ───────────────────────────────────────────────────────

export interface DocumentExtractToolOptions {
  /** Base de datos vectorial para indexar chunks (opcional). */
  vecDb?: VecDB;
  /** Extractor PDF (opcional; sin él solo se procesa texto plano). */
  pdfExtractor?: PdfExtractor;
  /** Proveedor OCR (opcional). */
  ocrProvider?: OcrProvider;
  /** AKI para leer el fichero desde FS. */
  aki?: { invoke(tool: string, args: Record<string, unknown>): Promise<unknown> };
  /** Tamaño de chunk en caracteres (para VecDB). Default: 500. */
  chunkSize?: number;
  /** Solapamiento entre chunks. Default: 50. */
  chunkOverlap?: number;
}

// ── Utilidades de chunking ────────────────────────────────────────────────────

function chunkText(
  text: string,
  size: number,
  overlap: number
): string[] {
  if (text.length === 0) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + size, text.length);
    chunks.push(text.slice(start, end));
    start += size - overlap;
    if (start >= text.length) break;
  }
  return chunks;
}

// ── Extracción de campos estructurados ───────────────────────────────────────

function extractStructuredFields(text: string): DocumentExtraction["structured"] {
  const structured: DocumentExtraction["structured"] = {};

  // NIF/CIF español: [A-Z]\d{7}[A-Z0-9] o \d{8}[A-Z]
  const nifMatch = text.match(/\b([A-Z]\d{7}[A-Z0-9]|\d{8}[A-Z])\b/);
  if (nifMatch) structured.nif = nifMatch[0];

  // Total monetario: número con € o EUR
  const totalMatch = text.match(/(?:TOTAL|Total|total)[^\d]*(\d[\d.,]+)\s*(?:€|EUR)/);
  if (totalMatch) {
    const raw = (totalMatch[1] ?? "").replace(/\./g, "").replace(",", ".");
    const n = parseFloat(raw);
    if (!isNaN(n)) {
      structured.total = n;
      structured.currency = "EUR";
    }
  }

  // Fecha: DD/MM/YYYY o YYYY-MM-DD
  const dateMatch = text.match(/\b(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\b/);
  if (dateMatch) structured.date = dateMatch[0];

  // Número de factura
  const invMatch = text.match(/(?:Factura|N[°º]\.?\s*factura|Invoice)[^\w]*([A-Z0-9/-]{4,20})/i);
  if (invMatch) structured.invoiceNumber = invMatch[1]?.trim();

  return structured;
}

// ── createDocumentExtractTool ─────────────────────────────────────────────────

/**
 * Crea la tool `document.extract`.
 *
 * @example
 * ```typescript
 * const tool = createDocumentExtractTool({ vecDb, pdfExtractor, aki });
 * registry.upsert(tool);
 * ```
 */
export function createDocumentExtractTool(
  opts: DocumentExtractToolOptions = {}
): ToolDefinition {
  const chunkSize = opts.chunkSize ?? 500;
  const chunkOverlap = opts.chunkOverlap ?? 50;

  return {
    id: "document.extract",
    description:
      "Extrae texto y datos estructurados de un documento (PDF, imagen). " +
      "Si hay VecDB disponible, indexa el contenido para búsqueda semántica. " +
      "Parámetros: path (string, ruta del archivo), indexInVecDb (boolean, default false).",
    trust: "L1",
    cLevel: "C0",
    requiresConfirmation: false,
    modes: ["explore", "agent", "task_planner", "task_agent"],
    schema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "Ruta del documento a extraer.",
        },
        indexInVecDb: {
          type: "boolean",
          description: "Si indexar los chunks en VecDB (default: false).",
        },
      },
      required: ["path"],
    },

    async run(args): Promise<DocumentExtraction> {
      const path = String(args["path"] ?? "");
      const indexInVecDb = Boolean(args["indexInVecDb"] ?? false);

      // Leer el fichero via AKI
      let fileData: Uint8Array | null = null;
      let filename = path.split("/").pop() ?? path.split("\\").pop() ?? "document";

      if (opts.aki) {
        try {
          const raw = await opts.aki.invoke("fs.read", {
            path,
            encoding: "binary",
          });
          if (raw instanceof Uint8Array) {
            fileData = raw;
          } else if (typeof raw === "string") {
            // base64 o texto plano
            fileData = new TextEncoder().encode(raw);
          } else if (typeof raw === "object" && raw !== null) {
            const content = (raw as Record<string, unknown>)["content"];
            if (typeof content === "string") {
              fileData = new TextEncoder().encode(content);
            }
          }
        } catch {
          // fallback: procesar sin datos de fichero
        }
      }

      const documentId = `doc-${filename}-${Date.now()}`;
      const pages: DocumentPage[] = [];

      // Capa 1: PDF
      if (fileData && opts.pdfExtractor && filename.toLowerCase().endsWith(".pdf")) {
        try {
          const pdfPages = await opts.pdfExtractor.extractText(fileData);
          for (const p of pdfPages) {
            pages.push({
              pageNumber: p.pageNumber,
              text: p.text,
              fromOcr: false,
              wordCount: p.text.split(/\s+/).filter(Boolean).length,
            });
          }
        } catch {
          // PDF extraction failed; fall through to text
        }
      }

      // Capa 2: OCR si hay páginas sin texto
      if (opts.ocrProvider && fileData) {
        const emptyPages = pages.filter((p) => p.wordCount < 5);
        for (const p of emptyPages) {
          try {
            const ocrText = await opts.ocrProvider.recognize(fileData);
            p.text = ocrText;
            p.fromOcr = true;
            p.wordCount = ocrText.split(/\s+/).filter(Boolean).length;
          } catch {
            // OCR fallido; mantener página vacía
          }
        }
      }

      // Fallback: si no hay páginas extraídas, tratar fileData como texto plano
      if (pages.length === 0 && fileData) {
        const text = new TextDecoder().decode(fileData);
        pages.push({
          pageNumber: 1,
          text,
          fromOcr: false,
          wordCount: text.split(/\s+/).filter(Boolean).length,
        });
      }

      const fullText = pages.map((p) => p.text).join("\n\n");
      let chunksIndexed = 0;

      // Indexar en VecDB si se solicita
      if (indexInVecDb && opts.vecDb && fullText.trim().length > 0) {
        const chunks = chunkText(fullText, chunkSize, chunkOverlap);
        const batchItems = chunks.map((text, i) => ({
          id: `${documentId}-chunk-${i}`,
          documentId,
          text,
          metadata: { filename, chunkIndex: i, totalChunks: chunks.length },
        }));
        await opts.vecDb.indexBatch(batchItems);
        chunksIndexed = chunks.length;
      }

      const structuredRaw = extractStructuredFields(fullText);
      const hasStructured = structuredRaw !== undefined && Object.keys(structuredRaw).length > 0;

      return {
        documentId,
        filename,
        totalPages: pages.length,
        pages,
        fullText,
        chunksIndexed,
        structured: hasStructured ? structuredRaw : undefined,
      };
    },
  };
}

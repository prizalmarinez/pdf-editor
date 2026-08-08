import type { PDFDocumentProxy } from "pdfjs-dist";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/* ------------------------------------------------------------------ *
 *  Types shared between the editor overlay and the pdf-lib bake step.
 *  All item coordinates are in CSS pixels relative to the rendered
 *  page canvas; `PageMeta.scale` maps css px -> PDF points.
 * ------------------------------------------------------------------ */

export type TextBox = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  fontSize: number;
};

export type SignatureStamp = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  dataUrl: string;
};

export type PageItems = {
  texts: TextBox[];
  sigs: SignatureStamp[];
};

export type PageMeta = {
  index: number;
  cssW: number;
  cssH: number;
  scale: number;
};

export const emptyPageItems = (): PageItems => ({ texts: [], sigs: [] });

/* ------------------------------------------------------------------ *
 *  pdf.js rendering
 * ------------------------------------------------------------------ */

import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

async function pdfjs() {
  const isNode = typeof process !== "undefined" && !!process.versions?.node;
  // pdf.js's modern build needs `Promise.try` (ES2025), so node tests must use
  // the legacy build; the browser bundle always uses the modern one.
  const mod = await import(
    isNode ? "pdfjs-dist/legacy/build/pdf.mjs" : "pdfjs-dist"
  );
  if (!mod.GlobalWorkerOptions.workerSrc) {
    mod.GlobalWorkerOptions.workerSrc = workerUrl;
  }
  return mod;
}

/** A pdf.js document plus its cleanup handle (v6 moved destroy() to the task). */
export type OpenedPdf = {
  pdf: PDFDocumentProxy;
  destroy: () => Promise<void>;
};

/** Opens a PDF for rendering. Caller must `destroy()` when done.
 * The input is copied before handing it to pdf.js — v6 transfers the
 * `data.buffer` to its worker (detaching it), so we must not give it the
 * caller's bytes directly or they'd be unusable afterwards. */
export async function openPdf(data: Uint8Array): Promise<OpenedPdf> {
  const { getDocument } = await pdfjs();
  const task = getDocument({ data: data.slice() });
  try {
    const pdf = await task.promise;
    return { pdf, destroy: () => task.destroy() };
  } catch (err) {
    // getDocument rejects with a wrapped Error object containing the cause.
    throw err instanceof Error ? err : new Error(String(err));
  }
}

/** Counts pages without ever touching a canvas (used at upload time). */
export async function getPdfPageCount(data: Uint8Array): Promise<number> {
  const opened = await openPdf(data);
  try {
    return opened.pdf.numPages;
  } finally {
    void opened.destroy();
  }
}

/** Renders page `pageIndex` (0-based) into `canvas`, sized to fit `maxCssW`.
 * Returns the css size + scale used, which is what bake() needs. */
export async function renderPage(
  pdf: PDFDocumentProxy,
  pageIndex: number,
  canvas: HTMLCanvasElement,
  maxCssW: number,
): Promise<PageMeta> {
  const page = await pdf.getPage(pageIndex + 1);
  const base = page.getViewport({ scale: 1 });
  const scale = maxCssW / base.width;
  const ratio =
    typeof window !== "undefined" && window.devicePixelRatio > 1
      ? window.devicePixelRatio
      : 1;
  const vp = page.getViewport({ scale: scale * ratio });

  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  canvas.style.width = `${Math.floor(vp.width / ratio)}px`;
  canvas.style.height = `${Math.floor(vp.height / ratio)}px`;

  await page.render({ canvas, viewport: vp }).promise;
  return {
    index: pageIndex,
    cssW: Math.floor(vp.width / ratio),
    cssH: Math.floor(vp.height / ratio),
    scale,
  };
}

/** Computes the css size + scale for every page without rendering (cheap —
 * used to build the full `PageMeta[]` needed by bake()). */
export async function getPageMetas(
  pdf: PDFDocumentProxy,
  maxCssW: number,
): Promise<PageMeta[]> {
  const metas: PageMeta[] = [];
  for (let i = 0; i < pdf.numPages; i++) {
    const page = await pdf.getPage(i + 1);
    const base = page.getViewport({ scale: 1 });
    const scale = maxCssW / base.width;
    metas.push({
      index: i,
      cssW: Math.floor(base.width * scale),
      cssH: Math.floor(base.height * scale),
      scale,
    });
  }
  return metas;
}

/* ------------------------------------------------------------------ *
 *  Pure coordinate helpers
 * ------------------------------------------------------------------ */

/** Converts a css-px top-left point on the page overlay to a PDF
 * bottom-left point (in PDF units), for a box of height `boxH`. */
export function cssToPdfPoint(
  x: number,
  y: number,
  boxH: number,
  cssH: number,
  scale: number,
): { x: number; y: number } {
  return { x: x / scale, y: (cssH - (y + boxH)) / scale };
}

export async function blobToBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

export async function dataUrlToBytes(dataUrl: string): Promise<Uint8Array> {
  const res = await fetch(dataUrl);
  return new Uint8Array(await res.arrayBuffer());
}

/* ------------------------------------------------------------------ *
 *  Bake: draw text + signatures into the source PDF (pdf-lib)
 * ------------------------------------------------------------------ */

/** Returns new PDF bytes with all page items baked in. `source` is the base
 * (original, or previously-edited) bytes. Pure PDF operations only — safe to
 * run in node for tests. */
export async function bakePdf(
  source: Uint8Array,
  pages: PageMeta[],
  itemsByPage: Record<number, PageItems>,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(source, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const meta of pages) {
    const items = itemsByPage[meta.index];
    if (!items) continue;
    if (items.texts.length === 0 && items.sigs.length === 0) continue;

    const page = doc.getPage(meta.index);

    for (const t of items.texts) {
      if (!t.text.trim()) continue;
      const pt = cssToPdfPoint(t.x, t.y, t.h, meta.cssH, meta.scale);
      page.drawText(t.text, {
        x: pt.x,
        y: pt.y,
        size: t.fontSize / meta.scale,
        font,
        color: rgb(0.07, 0.09, 0.11),
        maxWidth: t.w / meta.scale,
      });
    }

    for (const s of items.sigs) {
      const png = await doc.embedPng(await dataUrlToBytes(s.dataUrl));
      const pt = cssToPdfPoint(s.x, s.y, s.h, meta.cssH, meta.scale);
      page.drawImage(png, {
        x: pt.x,
        y: pt.y,
        width: s.w / meta.scale,
        height: s.h / meta.scale,
      });
    }
  }

  return doc.save();
}

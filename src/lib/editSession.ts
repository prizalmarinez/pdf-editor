import type { PDFDocumentProxy } from "pdfjs-dist";
import { getPageMetas, openPdf, type PageMeta } from "./pdfEditing";

export type EditSession = {
  bytes: Uint8Array;
  pdf: PDFDocumentProxy;
  metasAt(width: number): Promise<PageMeta[]>;
  destroy(): Promise<void>;
};

export async function openEditSession(bytes: Uint8Array): Promise<EditSession> {
  const opened = await openPdf(bytes);
  return {
    bytes,
    pdf: opened.pdf,
    metasAt: (width) => getPageMetas(opened.pdf, width),
    destroy: () => opened.destroy(),
  };
}

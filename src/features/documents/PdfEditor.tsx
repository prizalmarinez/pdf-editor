import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft,
  Download,
  Info,
  Minus,
  PenLine,
  Plus,
  Save,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cn, uid } from "@/lib/cn";
import { getDoc, putDoc, type DocRecord } from "@/lib/docStore";
import {
  bakePdf,
  blobToBytes,
  emptyPageItems,
  getPageMetas,
  openPdf,
  renderPage,
  type PageItems,
  type PageMeta,
  type SignatureStamp,
  type TextBox,
} from "@/lib/pdfEditing";
import { Button } from "@/components/ui/button";
import { safeFileName } from "@/lib/format";
import {
  deleteStamp,
  isPngFile,
  listStamps,
  putStamp,
  readImageFile,
  type StampRecord,
} from "@/lib/stampStore";
import { SignatureDialog, type Signature } from "./SignatureDialog";
import { StampPicker } from "./StampPicker";
import {
  loadRailSide,
  PageSpine,
  RAIL_SIDE_KEY,
  type RailSide,
} from "./PageSpine";

const TARGET_W = 720;

const ACTIVE_STAMP_KEY = "pdf-editor:active-stamp";

function loadActiveStampId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_STAMP_KEY);
  } catch {
    return null;
  }
}

const clamp = (v: number, min: number, max: number) =>
  Math.min(Math.max(v, min), Math.max(min, max));

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function beginPointerDrag(
  e: ReactPointerEvent<HTMLElement>,
  onMove: (dx: number, dy: number, shiftKey: boolean) => void,
  onEnd?: () => void,
) {
  e.preventDefault();
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  const startX = e.clientX;
  const startY = e.clientY;
  let lastX = 0;
  let lastY = 0;
  let moved = false;
  const handleMove = (ev: PointerEvent) => {
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (!moved && Math.hypot(dx, dy) > 4) moved = true;
    if (moved) {
      onMove(dx - lastX, dy - lastY, ev.shiftKey);
      lastX = dx;
      lastY = dy;
    }
  };
  const handleUp = (ev: PointerEvent) => {
    el.releasePointerCapture(ev.pointerId);
    el.removeEventListener("pointermove", handleMove);
    el.removeEventListener("pointerup", handleUp);
    onEnd?.();
  };
  el.addEventListener("pointermove", handleMove);
  el.addEventListener("pointerup", handleUp);
}

function CropMarks() {
  return (
    <>
      <div className="crop-mark tl" />
      <div className="crop-mark tr" />
      <div className="crop-mark bl" />
      <div className="crop-mark br" />
    </>
  );
}

/* ---------------------------- text boxes ---------------------------- */

type TextBoxItemProps = {
  box: TextBox;
  selected: boolean;
  editing: boolean;
  panning: boolean;
  onSelect: () => void;
  onBeginEdit: () => void;
  onEndEdit: () => void;
  onCommitText: (text: string) => void;
  onMove: (dx: number, dy: number) => void;
  onResize: (dw: number, dh: number) => void;
  onChangeFontSize: (delta: number) => void;
  onDelete: () => void;
};

function TextBoxItem({
  box,
  selected,
  editing,
  panning,
  onSelect,
  onBeginEdit,
  onEndEdit,
  onCommitText,
  onMove,
  onResize,
  onChangeFontSize,
  onDelete,
}: TextBoxItemProps) {
  const editableRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editing) return;
    const el = editableRef.current;
    if (!el) return;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, [editing]);

  const toolBelow = box.y < 40;

  return (
    <div
      className={cn(
        "group pointer-events-auto absolute",
        selected ? "z-10" : "z-[5]",
      )}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      onPointerDown={(e) => {
        if (panning || editing) return;
        onSelect();
        beginPointerDrag(e, onMove);
      }}
      onDoubleClick={onBeginEdit}
    >
      <div
        ref={editableRef}
        contentEditable
        suppressContentEditableWarning
        onFocus={onBeginEdit}
        onBlur={(e) => {
          onCommitText(e.currentTarget.textContent ?? "");
          onEndEdit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            (e.currentTarget as HTMLElement).blur();
          } else if (e.key === "Escape") {
            (e.currentTarget as HTMLElement).blur();
          }
        }}
        className={cn(
          "h-full w-full select-text overflow-hidden whitespace-pre-wrap break-words px-1.5 py-1 outline-none",
          editing
            ? "cursor-text bg-white/25 shadow-[inset_0_0_0_1px_hsl(var(--accent)/0.6)]"
            : "cursor-move",
        )}
        style={{ fontSize: box.fontSize, lineHeight: 1.2, color: "#10131a" }}
        dangerouslySetInnerHTML={{ __html: escapeHtml(box.text) }}
      />

      <div
        className={cn(
          "pointer-events-none absolute inset-0 border border-dashed",
          selected
            ? "border-accent"
            : "border-transparent group-hover:border-accent/40",
        )}
      />

      {selected && !editing && (
        <>
          <div
            className={cn(
              "absolute right-0 flex animate-tick-in items-center gap-0.5 rounded-md border border-border bg-surface px-1 py-0.5 shadow-card",
              toolBelow ? "top-full mt-1.5" : "-top-9",
            )}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="flex size-6 items-center justify-center rounded text-muted-foreground transition hover:bg-muted hover:text-foreground"
              onClick={() => onChangeFontSize(-2)}
              aria-label="Smaller text"
            >
              <Minus className="size-3" />
            </button>
            <span className="w-7 text-center font-mono text-[10px] text-muted-foreground">
              {box.fontSize}
            </span>
            <button
              type="button"
              className="flex size-6 items-center justify-center rounded text-muted-foreground transition hover:bg-muted hover:text-foreground"
              onClick={() => onChangeFontSize(2)}
              aria-label="Larger text"
            >
              <Plus className="size-3" />
            </button>
            <span className="mx-0.5 h-3 w-px bg-border" />
            <button
              type="button"
              className="flex size-6 items-center justify-center rounded text-destructive transition hover:bg-destructive/15"
              onClick={onDelete}
              aria-label="Delete text"
            >
              <Trash2 className="size-3" />
            </button>
          </div>
          <div
            className="absolute -bottom-2 -right-2 size-4 cursor-nwse-resize rounded-sm border border-accent-foreground bg-accent shadow"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (panning) return;
              beginPointerDrag(e, onResize);
            }}
          />
        </>
      )}
    </div>
  );
}

/* --------------------------- signature stamps --------------------------- */

type SignatureItemProps = {
  stamp: SignatureStamp;
  selected: boolean;
  panning: boolean;
  onSelect: () => void;
  onMove: (dx: number, dy: number) => void;
  onResize: (dw: number, dh: number, shiftKey: boolean) => void;
  onDelete: () => void;
};

function SignatureItem({
  stamp,
  selected,
  panning,
  onSelect,
  onMove,
  onResize,
  onDelete,
}: SignatureItemProps) {
  return (
    <div
      className={cn(
        "group pointer-events-auto absolute cursor-move",
        selected ? "z-10" : "z-[5]",
      )}
      style={{ left: stamp.x, top: stamp.y, width: stamp.w, height: stamp.h }}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (panning) return;
        onSelect();
        beginPointerDrag(e, onMove);
      }}
    >
      <img
        src={stamp.dataUrl}
        alt="signature"
        draggable={false}
        className="h-full w-full select-none"
      />
      <div
        className={cn(
          "pointer-events-none absolute inset-0 border border-dashed",
          selected
            ? "border-accent"
            : "border-transparent group-hover:border-accent/50",
        )}
      />
      {selected && (
        <>
          <div
            className="absolute -top-8 right-0 flex items-center gap-0.5 rounded-md border border-border bg-surface p-0.5 shadow-card"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="group/hint relative flex size-6 items-center justify-center rounded text-muted-foreground transition hover:bg-muted hover:text-foreground"
              aria-label="Resize hint"
            >
              <Info className="size-3" />
              <span className="pointer-events-none absolute right-0 bottom-full z-20 mb-2 whitespace-nowrap rounded-md border border-border bg-surface px-2.5 py-1.5 text-[10px] font-medium tracking-wide text-foreground shadow-card">
                Hold Shift + drag corner to keep ratio
              </span>
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="flex size-6 items-center justify-center rounded text-destructive transition hover:bg-destructive/15"
              aria-label="Delete signature"
            >
              <Trash2 className="size-3" />
            </button>
          </div>
          <div
            className="absolute -bottom-2 -right-2 size-4 cursor-nwse-resize rounded-sm border border-accent-foreground bg-accent shadow"
            title="Shift + drag to keep the aspect ratio"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (panning) return;
              beginPointerDrag(e, onResize);
            }}
          />
        </>
      )}
    </div>
  );
}

/* -------------------------------- editor -------------------------------- */

export function PdfEditor() {
  const { docId } = useParams<{ docId: string }>();
  const navigate = useNavigate();

  const [doc, setDoc] = useState<DocRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [metas, setMetas] = useState<PageMeta[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [itemsByPage, setItemsByPage] = useState<Record<number, PageItems>>({});
  const [mode, setMode] = useState<"text" | "signature">("text");
  const [fontSize, setFontSize] = useState(10);
  const [stamps, setStamps] = useState<StampRecord[]>([]);
  const [activeStampId, setActiveStampId] = useState<string | null>(null);
  const activeStamp = stamps.find((s) => s.id === activeStampId) ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pageReady, setPageReady] = useState(false);
  const [sigOpen, setSigOpen] = useState(false);
  const [revertArmed, setRevertArmed] = useState(false);
  const [railSide, setRailSide] = useState<RailSide>(loadRailSide);
  const [spaceDown, setSpaceDown] = useState(false);

  const panRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    startLeft: 0,
    startTop: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const destroyRef = useRef<(() => Promise<void>) | null>(null);
  const bytesRef = useRef<Uint8Array>(new Uint8Array());

  /* page css width, fitted to the desk so the whole sheet fits on screen,
   * then scaled by the user's zoom (100% = fit). */
  const deskRef = useRef<HTMLDivElement>(null);
  const [fitBase, setFitBase] = useState(TARGET_W);
  const [zoom, setZoom] = useState(100);
  const [maxCssW, setMaxCssW] = useState(TARGET_W);
  const prevCssWRef = useRef(TARGET_W);

  const meta = metas[pageIndex];
  const items = itemsByPage[pageIndex] ?? emptyPageItems();

  /* load the document (base = edited, else original) */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!docId) return;
      const record = await getDoc(docId);
      if (!record) {
        toast.error("Document not found");
        navigate("/documents", { replace: true });
        return;
      }
      try {
        const base = record.edited ?? record.original;
        const bytes = await blobToBytes(base);
        const opened = await openPdf(bytes);
        const pageMetas = await getPageMetas(opened.pdf, prevCssWRef.current);
        if (cancelled) {
          void opened.destroy();
          return;
        }
        bytesRef.current = bytes;
        pdfRef.current = opened.pdf;
        destroyRef.current = opened.destroy;
        setDoc(record);
        setPdf(opened.pdf);
        setMetas(pageMetas);
        setPageIndex(0);
        setItemsByPage({});
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          toast.error(
            err instanceof Error ? err.message : "Failed to open this PDF",
          );
          navigate("/documents", { replace: true });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [docId, navigate]);

  /* destroy the pdf.js document on unmount */
  useEffect(() => {
    return () => {
      void destroyRef.current?.();
      destroyRef.current = null;
      pdfRef.current = null;
    };
  }, []);

  /* load the locally-saved signature library and restore the active stamp */
  useEffect(() => {
    let cancelled = false;
    void listStamps().then((list) => {
      if (cancelled) return;
      const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
      setStamps(sorted);
      const saved = loadActiveStampId();
      setActiveStampId(
        saved && sorted.some((s) => s.id === saved)
          ? saved
          : sorted[0]?.id ?? null,
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /* remember which stamp is active so it survives a reload */
  useEffect(() => {
    if (!activeStampId) return;
    try {
      localStorage.setItem(ACTIVE_STAMP_KEY, activeStampId);
    } catch {
      /* ignore quota errors */
    }
  }, [activeStampId]);

  /* fit the page to the desk: pick the width that keeps the whole sheet
   * visible (honoring both available width and height), then keep it in sync
   * with the desk's size (window resizes, rail side toggles, etc). */
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk || !pdf) return;
    let raf = 0;
    const update = async () => {
      if (desk.clientWidth === 0 || desk.clientHeight === 0) return;
      const base = await (await pdf.getPage(1)).getViewport({ scale: 1 });
      const aspect = base.height / base.width;
      const fitW = desk.clientWidth - 48; // px-6 (left + right)
      const fitH = desk.clientHeight - 112; // py-14 (top + bottom)
      const next = Math.max(360, Math.min(fitW, fitH / aspect, 1600));
      setFitBase((prev) => (prev === next ? prev : next));
    };
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => void update());
    });
    ro.observe(desk);
    void update();
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [pdf]);

  /* apply the user's zoom on top of the fitted base width */
  useEffect(() => {
    const next = clamp(Math.round(fitBase * (zoom / 100)), 240, 3200);
    setMaxCssW((prev) => (prev === next ? prev : next));
  }, [fitBase, zoom]);

  /* when the fitted width changes, recompute page sizes and rescale any
   * in-flight items (css-px coordinates) proportionally so they stay put. */
  useEffect(() => {
    if (!pdf || maxCssW === prevCssWRef.current) return;
    const factor = maxCssW / prevCssWRef.current;
    prevCssWRef.current = maxCssW;
    setItemsByPage((prev) => {
      const next: Record<number, PageItems> = {};
      for (const [idx, page] of Object.entries(prev)) {
        next[Number(idx)] = {
          texts: page.texts.map((t) => ({
            ...t,
            x: t.x * factor,
            y: t.y * factor,
            w: t.w * factor,
            h: t.h * factor,
            fontSize: t.fontSize * factor,
          })),
          sigs: page.sigs.map((s) => ({
            ...s,
            x: s.x * factor,
            y: s.y * factor,
            w: s.w * factor,
            h: s.h * factor,
          })),
        };
      }
      return next;
    });
    getPageMetas(pdf, maxCssW).then(setMetas);
  }, [pdf, maxCssW]);

  /* render the current page */
  useEffect(() => {
    if (!pdf || !canvasRef.current) return;
    let cancelled = false;
    setPageReady(false);
    (async () => {
      try {
        await renderPage(pdf, pageIndex, canvasRef.current!, maxCssW);
        if (!cancelled) setPageReady(true);
      } catch {
        if (!cancelled) toast.error("Could not render this page");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf, pageIndex, maxCssW]);

  /* warn before closing the tab with unsaved edits */
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  /* auto-disarm the revert button */
  useEffect(() => {
    if (!revertArmed) return;
    const t = setTimeout(() => setRevertArmed(false), 3000);
    return () => clearTimeout(t);
  }, [revertArmed]);

  /* keyboard: space holds pan mode, Delete removes the selection, Escape
   * clears it (and exits pan mode) */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el?.isContentEditable) return;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) setSpaceDown(true);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        removeItem(selectedId);
      } else if (e.key === "Escape") {
        setEditingId(null);
        setSelectedId(null);
        setSpaceDown(false);
      } else if (e.key === "ArrowLeft" && !editingId) {
        e.preventDefault();
        go(-1);
      } else if (e.key === "ArrowRight" && !editingId) {
        e.preventDefault();
        go(1);
      } else if ((e.metaKey || e.ctrlKey) && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        setZoom((z) => Math.min(400, z + 10));
      } else if ((e.metaKey || e.ctrlKey) && e.key === "-") {
        e.preventDefault();
        setZoom((z) => Math.max(25, z - 10));
      } else if ((e.metaKey || e.ctrlKey) && e.key === "0") {
        e.preventDefault();
        setZoom(100);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceDown(false);
    };
    const onBlur = () => setSpaceDown(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  });

  /* ------------------------- item mutations ------------------------- */

  const patchTextBox = (id: string, patch: (t: TextBox) => TextBox) => {
    setItemsByPage((prev) => {
      const page = prev[pageIndex] ?? emptyPageItems();
      const box = page.texts.find((t) => t.id === id);
      if (!box) return prev;
      return {
        ...prev,
        [pageIndex]: {
          ...page,
          texts: page.texts.map((t) => (t.id === id ? patch(t) : t)),
        },
      };
    });
    setDirty(true);
  };

  const patchStamp = (
    id: string,
    patch: (s: SignatureStamp) => SignatureStamp,
  ) => {
    setItemsByPage((prev) => {
      const page = prev[pageIndex] ?? emptyPageItems();
      const stamp = page.sigs.find((s) => s.id === id);
      if (!stamp) return prev;
      return {
        ...prev,
        [pageIndex]: {
          ...page,
          sigs: page.sigs.map((s) => (s.id === id ? patch(s) : s)),
        },
      };
    });
    setDirty(true);
  };

  const removeItem = (id: string) => {
    setItemsByPage((prev) => {
      const page = prev[pageIndex] ?? emptyPageItems();
      const texts = page.texts.filter((t) => t.id !== id);
      const sigs = page.sigs.filter((s) => s.id !== id);
      if (
        texts.length === page.texts.length &&
        sigs.length === page.sigs.length
      )
        return prev;
      return { ...prev, [pageIndex]: { texts, sigs } };
    });
    setSelectedId(null);
    setEditingId(null);
    setDirty(true);
  };

  const addTextBox = (x: number, y: number) => {
    if (!meta) return;
    const w = Math.min(280, meta.cssW * 0.55);
    const h = Math.max(44, Math.round(fontSize * 1.9));
    const box: TextBox = {
      id: uid("txt"),
      x: clamp(x - w / 2, 0, meta.cssW - w),
      y: clamp(y - h / 2, 0, meta.cssH - h),
      w,
      h,
      text: "",
      fontSize,
    };
    setItemsByPage((prev) => {
      const page = prev[pageIndex] ?? emptyPageItems();
      return {
        ...prev,
        [pageIndex]: { ...page, texts: [...page.texts, box] },
      };
    });
    setSelectedId(box.id);
    setEditingId(box.id);
    setDirty(true);
  };

  const addSignatureStamp = (x: number, y: number) => {
    if (!meta || !activeStamp) return;
    const w = Math.min(320, meta.cssW * 0.42);
    const h = Math.round(w / activeStamp.aspect);
    const stamp: SignatureStamp = {
      id: uid("sig"),
      x: clamp(x - w / 2, 0, meta.cssW - w),
      y: clamp(y - h / 2, 0, meta.cssH - h),
      w,
      h,
      dataUrl: activeStamp.dataUrl,
    };
    setItemsByPage((prev) => {
      const page = prev[pageIndex] ?? emptyPageItems();
      return {
        ...prev,
        [pageIndex]: { ...page, sigs: [...page.sigs, stamp] },
      };
    });
    setSelectedId(stamp.id);
    setDirty(true);
  };

  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.target !== canvasRef.current || !meta) return;
    if (spaceDown) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (mode === "text") addTextBox(x, y);
    else if (mode === "signature") addSignatureStamp(x, y);
  };

  /* pan the desk by dragging while space is held */
  const handleDeskPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!spaceDown) return;
    const desk = e.currentTarget;
    desk.setPointerCapture(e.pointerId);
    panRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startLeft: desk.scrollLeft,
      startTop: desk.scrollTop,
    };
    e.preventDefault();
  };

  const handleDeskPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panRef.current;
    if (!pan.active) return;
    const desk = e.currentTarget;
    desk.scrollLeft = pan.startLeft - (e.clientX - pan.startX);
    desk.scrollTop = pan.startTop - (e.clientY - pan.startY);
  };

  const handleDeskPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!panRef.current.active) return;
    panRef.current.active = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  /* ------------------------- save / revert ------------------------- */

  const handleSave = async () => {
    if (!doc || !pdf) return;
    setSaving(true);
    try {
      const out = await bakePdf(bytesRef.current, metas, itemsByPage);
      // Reload the pdf.js document from the baked bytes so the edits stay
      // visible on the canvas (it renders from the pdf.js doc, not the
      // overlay, once the overlay is cleared).
      const opened = await openPdf(out);
      const pageMetas = await getPageMetas(opened.pdf, prevCssWRef.current);
      const edited = new Blob([new Uint8Array(out)], {
        type: "application/pdf",
      });
      const updated = { ...doc, edited, updatedAt: Date.now() };
      await putDoc(updated);
      void destroyRef.current?.();
      bytesRef.current = out;
      pdfRef.current = opened.pdf;
      destroyRef.current = opened.destroy;
      setDoc(updated);
      setPdf(opened.pdf);
      setMetas(pageMetas);
      setItemsByPage({});
      setSelectedId(null);
      setEditingId(null);
      setDirty(false);
      toast.success("Edits baked into the document");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save edits");
    } finally {
      setSaving(false);
    }
  };

  const handleRevert = async () => {
    if (!doc) return;
    try {
      const originalBytes = await blobToBytes(doc.original);
      const opened = await openPdf(originalBytes);
      const pageMetas = await getPageMetas(opened.pdf, prevCssWRef.current);
      void destroyRef.current?.();
      bytesRef.current = originalBytes;
      pdfRef.current = opened.pdf;
      destroyRef.current = opened.destroy;
      const updated = { ...doc, edited: null, updatedAt: Date.now() };
      await putDoc(updated);
      setDoc(updated);
      setPdf(opened.pdf);
      setMetas(pageMetas);
      setItemsByPage({});
      setPageIndex(0);
      setSelectedId(null);
      setEditingId(null);
      setDirty(false);
      toast.success("Reverted to the original");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revert");
    }
  };

  const handleDownload = async () => {
    if (!doc) return;
    const name = `${safeFileName(doc.title)}.pdf`;
    if (dirty && pdf) {
      setDownloading(true);
      try {
        const out = await bakePdf(bytesRef.current, metas, itemsByPage);
        downloadBlob(
          new Blob([new Uint8Array(out)], { type: "application/pdf" }),
          name,
        );
        toast.success("Downloaded with your current edits");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to export the PDF",
        );
      } finally {
        setDownloading(false);
      }
      return;
    }
    downloadBlob(doc.edited ?? doc.original, name);
  };

  const handleBack = () => {
    if (dirty && !window.confirm("Discard unsaved edits?")) return;
    navigate("/documents");
  };

  const go = (delta: number) => {
    setPageIndex((i) => clamp(i + delta, 0, Math.max(0, metas.length - 1)));
  };

  const handleRailSideChange = (side: RailSide) => {
    setRailSide(side);
    try {
      localStorage.setItem(RAIL_SIDE_KEY, side);
    } catch {
      /* ignore quota errors */
    }
  };

  const handleSigConfirm = (sig: Signature) => {
    const drawnCount = stamps.filter((s) => s.kind === "drawn").length;
    const stamp: StampRecord = {
      id: uid("stamp"),
      kind: "drawn",
      name: `Signature ${drawnCount + 1}`,
      dataUrl: sig.dataUrl,
      aspect: sig.aspect,
      createdAt: Date.now(),
    };
    void (async () => {
      try {
        await putStamp(stamp);
        setStamps((prev) => [stamp, ...prev]);
        setActiveStampId(stamp.id);
        setMode("signature");
        toast.success("Signature saved to your stamp library");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to save signature",
        );
      }
    })();
  };

  const handleUploadPng = async (file: File) => {
    if (file.size > 6 * 1024 * 1024) {
      toast.error("Image is too large — keep it under 6 MB");
      return;
    }
    try {
      const looksLikePng =
        file.type === "image/png" || file.name.toLowerCase().endsWith(".png");
      if (!looksLikePng || !(await isPngFile(file))) {
        toast.error("Please choose a PNG image");
        return;
      }
      const { dataUrl, aspect } = await readImageFile(file);
      const stamp: StampRecord = {
        id: uid("stamp"),
        kind: "uploaded",
        name: file.name.replace(/\.png$/i, "") || "Uploaded image",
        dataUrl,
        aspect,
        createdAt: Date.now(),
      };
      await putStamp(stamp);
      setStamps((prev) => [stamp, ...prev]);
      setActiveStampId(stamp.id);
      setMode("signature");
      toast.success("Image saved to your stamp library");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not read this image",
      );
    }
  };

  const handleDeleteStamp = async (stamp: StampRecord) => {
    try {
      await deleteStamp(stamp.id);
      const next = stamps.filter((s) => s.id !== stamp.id);
      setStamps(next);
      setActiveStampId((cur) =>
        cur === stamp.id ? next[0]?.id ?? null : cur,
      );
      toast.success("Stamp deleted");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete stamp",
      );
    }
  };

  const handleRenameStamp = async (stamp: StampRecord, name: string) => {
    const next = name.trim();
    if (!next || next === stamp.name) return;
    try {
      await putStamp({ ...stamp, name: next });
      setStamps((prev) =>
        prev.map((s) => (s.id === stamp.id ? { ...s, name: next } : s)),
      );
      toast.success("Stamp renamed");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to rename stamp",
      );
    }
  };

  /* ------------------------------ render ------------------------------ */

  if (loading) {
    return (
      <div className="desk-dots flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="size-8 animate-spin rounded-full border-2 border-border border-t-accent" />
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
            opening document
          </p>
        </div>
      </div>
    );
  }

  if (!doc) return null;

  return (
    <div className="flex h-full flex-col">
      {/* tool rack */}
      <div className="border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-2 px-4 py-2 md:px-8">
          <button
            type="button"
            onClick={handleBack}
            className="btn-ghost-row flex shrink-0 items-center gap-1.5"
          >
            <ArrowLeft className="size-4" /> Vault
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif text-lg leading-tight tracking-tight">
              {doc.title}
            </p>
          </div>
          {dirty && (
            <span
              className="size-2 shrink-0 animate-pulse rounded-full bg-warning"
              title="Unsaved edits"
            />
          )}
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleDownload()}
              disabled={saving || downloading}
            >
              <Download /> {downloading ? "Exporting…" : "Download"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                revertArmed ? void handleRevert() : setRevertArmed(true)
              }
              disabled={saving || !doc.edited}
              className={cn(
                revertArmed && "border-destructive/50 text-destructive",
              )}
            >
              <Undo2 />
              {revertArmed ? "Confirm revert" : "Revert"}
            </Button>
            <Button
              variant="accent"
              size="sm"
              onClick={() => void handleSave()}
              disabled={saving || !dirty}
            >
              <Save /> {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 px-4 pb-3 md:px-8">
          <div className="flex overflow-hidden rounded-md border border-border">
            <button
              type="button"
              onClick={() => setMode("text")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-sm transition-colors",
                mode === "text"
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Type className="size-3.5" /> Text
            </button>
            <button
              type="button"
              onClick={() =>
                activeStamp ? setMode("signature") : setSigOpen(true)
              }
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-sm transition-colors",
                mode === "signature"
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <PenLine className="size-3.5" /> Sign
            </button>
          </div>

          <div className="relative">
            <div className="flex items-center overflow-hidden rounded-md border border-border">
              <button
                type="button"
                className="flex size-7 items-center justify-center text-muted-foreground transition hover:bg-muted hover:text-foreground"
                onClick={() => setZoom((z) => Math.max(25, z - 10))}
                aria-label="Zoom out"
                title="Zoom out (⌘/Ctrl −)"
              >
                <ZoomOut className="size-3.5" />
              </button>
              <button
                type="button"
                className="w-11 py-1 text-center font-mono text-xs text-muted-foreground transition hover:text-foreground"
                onClick={() => setZoom(100)}
                title="Reset zoom (⌘/Ctrl 0)"
              >
                {zoom === 100 ? "Fit" : `${zoom}%`}
              </button>
              <button
                type="button"
                className="flex size-7 items-center justify-center text-muted-foreground transition hover:bg-muted hover:text-foreground"
                onClick={() => setZoom((z) => Math.min(400, z + 10))}
                aria-label="Zoom in"
                title="Zoom in (⌘/Ctrl =)"
              >
                <ZoomIn className="size-3.5" />
              </button>
            </div>
            {zoom > 100 && (
              <span className="pointer-events-none absolute right-0 top-full z-20 mt-2 flex items-center gap-1 whitespace-nowrap rounded-md border border-border bg-surface px-2.5 py-1.5 text-[10px] font-medium tracking-wide text-foreground shadow-card">
                <Info className="size-3" /> Hold <kbd className="rounded border border-border bg-muted px-1 font-mono text-[9px]">Space</kbd> to pan
              </span>
            )}
          </div>

          {mode === "text" && (
            <div className="flex items-center">
              <button
                type="button"
                className="btn-ghost-row"
                onClick={() => setFontSize((s) => Math.max(8, s - 2))}
                aria-label="Smaller default text"
              >
                <Minus className="size-3.5" />
              </button>
              <span className="w-9 text-center font-mono text-xs text-muted-foreground">
                {fontSize}
              </span>
              <button
                type="button"
                className="btn-ghost-row"
                onClick={() => setFontSize((s) => Math.min(72, s + 2))}
                aria-label="Larger default text"
              >
                <Plus className="size-3.5" />
              </button>
            </div>
          )}

          <StampPicker
            stamps={stamps}
            activeId={activeStampId}
            onSelect={(stamp) => {
              setActiveStampId(stamp.id);
              setMode("signature");
            }}
            onDraw={() => setSigOpen(true)}
            onUpload={(file) => void handleUploadPng(file)}
            onDelete={(stamp) => void handleDeleteStamp(stamp)}
            onRename={(stamp, name) => void handleRenameStamp(stamp, name)}
          />
        </div>
      </div>

      {/* drafting desk + page rail */}
      <div className="flex min-h-0 flex-1">
        {railSide === "left" && (
          <PageSpine
            side="left"
            pdf={pdf}
            pageIndex={pageIndex}
            pageCount={metas.length}
            onSideChange={handleRailSideChange}
            onPageChange={setPageIndex}
          />
        )}
        <div
          ref={deskRef}
          className={cn(
            "desk-dots relative min-w-0 flex-1 overflow-auto px-6 py-14",
            spaceDown && "cursor-grab active:cursor-grabbing",
          )}
          onPointerDown={handleDeskPointerDown}
          onPointerMove={handleDeskPointerMove}
          onPointerUp={handleDeskPointerUp}
        >
          <div className="mx-auto w-fit">
            <div className="relative" style={{ width: meta?.cssW }}>
              <CropMarks />
              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                className={cn(
                  "block transition-opacity duration-200",
                  pageReady ? "opacity-100" : "opacity-0",
                  spaceDown
                    ? "cursor-grab"
                    : mode === "signature"
                      ? "cursor-crosshair"
                      : "cursor-copy",
                )}
                style={{ boxShadow: "0 30px 80px -30px rgba(0,0,0,0.85)" }}
              />
              {meta && (
                <div className="pointer-events-none absolute inset-0">
                  {items.texts.map((box) => (
                    <TextBoxItem
                      key={box.id}
                      box={box}
                      selected={selectedId === box.id}
                      editing={editingId === box.id}
                      panning={spaceDown}
                      onSelect={() => {
                        setSelectedId(box.id);
                        setEditingId(null);
                      }}
                      onBeginEdit={() => {
                        setSelectedId(box.id);
                        setEditingId(box.id);
                      }}
                      onEndEdit={() => setEditingId(null)}
                      onCommitText={(text) =>
                        patchTextBox(box.id, (t) => ({
                          ...t,
                          text: text.replace(/\n/g, " "),
                        }))
                      }
                      onMove={(dx, dy) =>
                        patchTextBox(box.id, (t) => ({
                          ...t,
                          x: clamp(t.x + dx, 0, meta.cssW - t.w),
                          y: clamp(t.y + dy, 0, meta.cssH - t.h),
                        }))
                      }
                      onResize={(dw, dh) =>
                        patchTextBox(box.id, (t) => ({
                          ...t,
                          w: clamp(t.w + dw, 60, meta.cssW - t.x),
                          h: clamp(t.h + dh, 28, meta.cssH - t.y),
                        }))
                      }
                      onChangeFontSize={(delta) =>
                        patchTextBox(box.id, (t) => ({
                          ...t,
                          fontSize: clamp(t.fontSize + delta, 10, 96),
                        }))
                      }
                      onDelete={() => removeItem(box.id)}
                    />
                  ))}
                  {items.sigs.map((stamp) => (
                    <SignatureItem
                      key={stamp.id}
                      stamp={stamp}
                      selected={selectedId === stamp.id}
                      panning={spaceDown}
                      onSelect={() => {
                        setSelectedId(stamp.id);
                        setEditingId(null);
                      }}
                      onMove={(dx, dy) =>
                        patchStamp(stamp.id, (s) => ({
                          ...s,
                          x: clamp(s.x + dx, 0, meta.cssW - s.w),
                          y: clamp(s.y + dy, 0, meta.cssH - s.h),
                        }))
                      }
                      onResize={(dw, dh, shiftKey) =>
                        patchStamp(stamp.id, (s) => {
                          if (shiftKey) {
                            const aspect = s.w / s.h;
                            const w = clamp(s.w + dw, 40, meta.cssW - s.x);
                            const h = clamp(w / aspect, 20, meta.cssH - s.y);
                            return {
                              ...s,
                              w: clamp(h * aspect, 40, meta.cssW - s.x),
                              h,
                            };
                          }
                          return {
                            ...s,
                            w: clamp(s.w + dw, 40, meta.cssW - s.x),
                            h: clamp(s.h + dh, 20, meta.cssH - s.y),
                          };
                        })
                      }
                      onDelete={() => removeItem(stamp.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        {railSide === "right" && (
          <PageSpine
            side="right"
            pdf={pdf}
            pageIndex={pageIndex}
            pageCount={metas.length}
            onSideChange={handleRailSideChange}
            onPageChange={setPageIndex}
          />
        )}
      </div>

      <SignatureDialog
        open={sigOpen}
        onOpenChange={setSigOpen}
        onConfirm={handleSigConfirm}
      />
    </div>
  );
}

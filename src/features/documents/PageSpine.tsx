import { useEffect, useRef, useState } from "react";
import { PanelLeftClose, PanelLeftOpen, Settings2 } from "lucide-react";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperType } from "swiper";
import { Mousewheel } from "swiper/modules";
import "swiper/css";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cn } from "@/lib/cn";
import { renderPage } from "@/lib/pdfEditing";

export type RailSide = "left" | "right";

export const RAIL_SIDE_KEY = "pdf-editor:rail-side";
const RAIL_COLLAPSED_KEY = "pdf-editor:rail-collapsed";

// eslint-disable-next-line react-refresh/only-export-components
export function loadRailSide(): RailSide {
  try {
    return localStorage.getItem(RAIL_SIDE_KEY) === "right" ? "right" : "left";
  } catch {
    return "left";
  }
}

function loadRailCollapsed(): boolean {
  try {
    return localStorage.getItem(RAIL_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

const THUMB_W = 120;

function RailGlyph({ side, active }: { side: RailSide; active: boolean }) {
  return (
    <span className="relative block h-6 w-8 shrink-0 overflow-hidden rounded-[3px] border border-border bg-surface-muted">
      <span
        className={cn(
          "absolute inset-y-0 w-2 transition-colors",
          active ? "bg-accent" : "bg-muted-foreground/40",
          side === "left" ? "left-0" : "right-0",
        )}
      />
      <span className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-border/80" />
    </span>
  );
}

function RailOption({
  side,
  active,
  onSelect,
}: {
  side: RailSide;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
        active
          ? "bg-accent/10 text-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <RailGlyph side={side} active={active} />
      <span className="flex-1">
        {side === "left" ? "Left rail" : "Right rail"}
      </span>
      {active && <span className="size-1.5 rounded-full bg-accent" />}
    </button>
  );
}

function PageThumb({
  pdf,
  pageIndex,
  active,
  onClick,
}: {
  pdf: PDFDocumentProxy;
  pageIndex: number;
  active: boolean;
  onClick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      if (!ref.current) return;
      try {
        await renderPage(pdf, pageIndex, ref.current, THUMB_W);
        if (!cancelled) setLoading(false);
      } catch {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf, pageIndex]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Go to page ${pageIndex + 1}`}
      className="group relative mx-auto block w-full max-w-[120px]"
    >
      <div
        className={cn(
          "relative overflow-hidden rounded-[3px] border transition-all duration-200",
          active
            ? "border-accent shadow-[0_0_0_1px_hsl(var(--accent)/0.35),0_0_22px_-6px_hsl(var(--accent)/0.55)]"
            : "border-border/70 opacity-70 group-hover:border-border group-hover:opacity-100",
        )}
      >
        <canvas ref={ref} className="block w-full" />
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-muted">
            <span className="size-3 animate-spin rounded-full border border-border border-t-accent" />
          </div>
        )}
        {active && (
          <div className="pointer-events-none absolute inset-0 bg-accent/10" />
        )}
      </div>
      <p
        className={cn(
          "mt-1.5 text-center font-mono text-[9px] transition-colors",
          active
            ? "text-accent"
            : "text-muted-foreground/70 group-hover:text-muted-foreground",
        )}
      >
        {String(pageIndex + 1).padStart(2, "0")}
      </p>
    </button>
  );
}

type PageSpineProps = {
  side: RailSide;
  pdf: PDFDocumentProxy | null;
  pageIndex: number;
  pageCount: number;
  onSideChange: (side: RailSide) => void;
  onPageChange: (index: number) => void;
};

export function PageSpine({
  side,
  pdf,
  pageIndex,
  pageCount,
  onSideChange,
  onPageChange,
}: PageSpineProps) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(loadRailCollapsed);
  const anchorRef = useRef<HTMLDivElement>(null);
  const swiperRef = useRef<SwiperType | null>(null);

  useEffect(() => {
    const sw = swiperRef.current;
    if (sw && sw.activeIndex !== pageIndex) {
      sw.slideTo(pageIndex, 280);
    }
  }, [pageIndex]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const selectSide = (s: RailSide) => {
    onSideChange(s);
    setOpen(false);
  };

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem(RAIL_COLLAPSED_KEY, String(next));
      } catch {
        /* ignore quota errors */
      }
      return next;
    });
  };

  const slides: React.ReactNode[] = [];
  for (let i = 0; i < pageCount; i++) {
    slides.push(
      <SwiperSlide key={i} style={{ width: "100%", height: "auto" }}>
        {pdf ? (
          <PageThumb
            pdf={pdf}
            pageIndex={i}
            active={i === pageIndex}
            onClick={() => onPageChange(i)}
          />
        ) : (
          <div className="aspect-[3/4] w-full rounded-[3px] border border-border/70 bg-surface-muted" />
        )}
      </SwiperSlide>,
    );
  }

  return (
    <aside
      aria-label="Page navigation rail"
      className={cn(
        "relative z-10 flex h-full shrink-0 animate-fade-up select-none flex-col items-center bg-surface/70 backdrop-blur-sm",
        collapsed ? "w-14" : "w-44",
        side === "left"
          ? "border-r border-border/70"
          : "border-l border-border/70",
      )}
    >
      {/* crop ticks echoing the page's printer marks */}
      <span
        className={cn(
          "pointer-events-none absolute top-2.5",
          side === "left" ? "right-2.5" : "left-2.5",
        )}
      >
        <span
          className={cn(
            "block size-3 border-t-2 border-accent/50",
            side === "left" ? "border-r-2" : "border-l-2",
          )}
        />
      </span>
      <span
        className={cn(
          "pointer-events-none absolute bottom-2.5",
          side === "left" ? "right-2.5" : "left-2.5",
        )}
      >
        <span
          className={cn(
            "block size-3 border-b-2 border-accent/50",
            side === "left" ? "border-r-2" : "border-l-2",
          )}
        />
      </span>

      {/* sheet label + counter */}
      <div className="flex w-full flex-col items-center gap-1 pt-5">
        {!collapsed && (
          <p className="font-mono text-[9px] uppercase tracking-[0.35em] text-white/60">
            sheets
          </p>
        )}
        {collapsed ? (
          <div className="flex flex-col items-center gap-0.5 font-mono text-sm leading-none">
            <span className="text-white">
              {String(pageIndex + 1).padStart(2, "0")}
            </span>
            <span className="text-white/70">/</span>
            <span className="text-white">
              {String(pageCount).padStart(2, "0")}
            </span>
          </div>
        ) : (
          <p className="num font-mono text-sm text-white">
            {String(pageIndex + 1).padStart(2, "0")}
            <span className="text-white/70"> / </span>
            {String(pageCount).padStart(2, "0")}
          </p>
        )}
      </div>

      {/* vertical film strip of page thumbs */}
      {!collapsed && (
        <div className="relative mt-3 min-h-0 w-full flex-1 px-2">
          <Swiper
            modules={[Mousewheel]}
            direction="vertical"
            slidesPerView="auto"
            spaceBetween={10}
            grabCursor
            mousewheel={{ forceToAxis: true }}
            onSwiper={(sw) => {
              swiperRef.current = sw;
            }}
            className="h-full w-full"
          >
            {slides}
          </Swiper>
        </div>
      )}

      {/* controls */}
      <div className="relative mt-auto flex w-full flex-col items-center gap-1 pb-3 pt-2">
        <div className="flex items-center gap-1">
          {!collapsed && (
            <div ref={anchorRef} className="relative">
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-label="Rail settings"
                aria-expanded={open}
                className={cn(
                  "flex size-9 items-center justify-center rounded-md transition-colors",
                  open
                    ? "bg-muted text-accent"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Settings2
                  className={cn(
                    "size-4 transition-transform duration-300",
                    open && "rotate-45",
                  )}
                />
              </button>

              {open && (
                <div
                  className={cn(
                    "absolute bottom-10 z-50 w-44 animate-scale-in rounded-lg border border-border bg-popover p-1.5 shadow-card",
                    side === "left" ? "left-0" : "right-0",
                  )}
                >
                  <p className="px-2 py-1.5 font-mono text-[9px] uppercase tracking-[0.28em] text-muted-foreground">
                    Rail position
                  </p>
                  <RailOption
                    side="left"
                    active={side === "left"}
                    onSelect={() => selectSide("left")}
                  />
                  <RailOption
                    side="right"
                    active={side === "right"}
                    onSelect={() => selectSide("right")}
                  />
                  <div className="mx-1 my-1 h-px bg-border" />
                  <p className="px-2 pb-1 pt-1 font-mono text-[8px] uppercase tracking-[0.2em] text-muted-foreground/60">
                    click a sheet to open · drag to scroll · ← / → to flip
                  </p>
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand rail" : "Collapse rail"}
            aria-pressed={collapsed}
            className="flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}

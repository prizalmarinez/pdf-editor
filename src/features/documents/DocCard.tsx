import { useState } from "react";
import { format } from "date-fns";
import {
  Download,
  MoreHorizontal,
  PencilLine,
  Trash2,
  Undo2,
} from "lucide-react";
import type { DocRecord } from "@/lib/docStore";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";

type Props = {
  doc: DocRecord;
  index: number;
  onOpen: () => void;
  onDownload: () => void;
  onRename: () => void;
  onRevert: () => void;
  onDelete: () => void;
};

export function DocCard({
  doc,
  index,
  onOpen,
  onDownload,
  onRename,
  onRevert,
  onDelete,
}: Props) {
  const [confirming, setConfirming] = useState<null | "delete" | "revert">(
    null,
  );
  const edited = doc.edited !== null;

  return (
    <article
      className="paper-grain animate-rise group relative flex min-h-[190px] flex-col rounded-[3px] bg-paper text-ink shadow-[0_24px_48px_-28px_rgba(0,0,0,0.75),0_1px_0_rgba(255,255,255,0.5)_inset] transition-transform duration-300 hover:-translate-y-1"
      style={{ animationDelay: `${index * 45}ms` }}
    >
      {/* manila tab */}
      <div className="absolute -top-2.5 left-6 flex h-7 -rotate-2 items-center rounded-t-[4px] bg-paper-deep px-2.5 shadow-sm transition-transform duration-300 group-hover:-translate-y-0.5">
        <span className="font-mono text-[10px] font-semibold tracking-[0.2em] text-ink/70">
          PDF
        </span>
      </div>

      <button
        type="button"
        onClick={onOpen}
        className="flex flex-1 cursor-pointer flex-col items-start gap-3 px-5 pb-3 pt-9 text-left"
      >
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-faint">
          {doc.pageCount} {doc.pageCount === 1 ? "page" : "pages"} ·{" "}
          {formatBytes(doc.sizeBytes)}
        </span>
        <span className="line-clamp-2 font-serif text-[22px] leading-[1.15] tracking-tight">
          {doc.title}
        </span>
        <span
          className={cn(
            "mt-auto inline-block rotate-[-4deg] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.25em]",
            edited
              ? "bg-stamp text-white shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
              : "border border-ink/30 text-ink-faint",
          )}
        >
          {edited ? "edited" : "original"}
        </span>
      </button>

      <div className="flex items-center justify-between border-t border-ink/10 px-4 py-2.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-faint">
          {edited ? "updated" : "filed"} {format(doc.updatedAt, "MMM d")}
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpen}
            className="h-8 bg-ink px-3 font-medium text-paper hover:bg-ink/90 hover:text-paper"
          >
            Open
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex size-8 items-center justify-center rounded-md text-ink-faint transition hover:bg-ink/10 hover:text-ink"
                aria-label="Document actions"
              >
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onSelect={onDownload}>
                <Download /> Download
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onRename}>
                <PencilLine /> Rename
              </DropdownMenuItem>
              {edited && (
                <DropdownMenuItem onSelect={() => setConfirming("revert")}>
                  <Undo2 /> Revert to original
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => setConfirming("delete")}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* folded corner */}
      <div
        className="pointer-events-none absolute bottom-0 right-0 size-6 bg-gradient-to-tr from-ink/30 via-ink/10 to-transparent"
        style={{ clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }}
      />

      {/* inline two-step confirm (kept minimal per AGENTS.md) */}
      {confirming && (
        <div className="paper-grain absolute inset-0 z-10 flex animate-tick-in flex-col items-center justify-center gap-3 bg-paper/95 px-6 text-center">
          <p className="font-serif text-lg leading-tight">
            {confirming === "delete"
              ? "Delete this document?"
              : "Revert to the original?"}
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-faint">
            {confirming === "delete"
              ? "No undo — the file leaves this device"
              : "All baked edits will be discarded"}
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => setConfirming(null)}
              className="bg-ink text-paper hover:bg-ink/85"
            >
              Keep
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setConfirming(null);
                if (confirming === "delete") onDelete();
                else onRevert();
              }}
              className="bg-destructive text-destructive-foreground hover:opacity-90"
            >
              {confirming === "delete" ? "Delete" : "Revert"}
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}

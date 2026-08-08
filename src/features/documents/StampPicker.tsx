import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ImagePlus,
  PenLine,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/cn";
import type { StampRecord } from "@/lib/stampStore";

type Props = {
  stamps: StampRecord[];
  activeId: string | null;
  onSelect: (stamp: StampRecord) => void;
  onDraw: () => void;
  onUpload: (file: File) => void;
  onDelete: (stamp: StampRecord) => void;
  onRename: (stamp: StampRecord, name: string) => void;
};

function StampRow({
  stamp,
  active,
  onSelect,
  onDelete,
  onRename,
}: {
  stamp: StampRecord;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onRename: (name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(stamp.name);
  const editingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, [editing]);

  const startEdit = () => {
    editingRef.current = true;
    setValue(stamp.name);
    setEditing(true);
  };

  const stopEdit = () => {
    editingRef.current = false;
    setEditing(false);
  };

  const commit = () => {
    if (!editingRef.current) return;
    stopEdit();
    const next = value.trim();
    if (next && next !== stamp.name) onRename(next);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => {
        if (editing) return;
        onSelect();
      }}
      onKeyDown={(e) => {
        if (editing) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        "group flex w-full cursor-default items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-sm outline-none transition-colors",
        active
          ? "bg-accent text-accent-foreground"
          : "text-popover-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center overflow-hidden rounded border bg-white",
          active ? "border-accent-foreground/20" : "border-border",
        )}
      >
        <img
          src={stamp.dataUrl}
          alt=""
          draggable={false}
          className="h-full w-full object-contain p-0.5"
        />
      </span>

      {editing ? (
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              stopEdit();
            }
          }}
          onBlur={commit}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            "min-w-0 flex-1 rounded-sm border bg-surface px-1.5 py-0.5 text-sm outline-none",
            active
              ? "border-accent-foreground/30 text-accent-foreground"
              : "border-border text-foreground focus:border-accent",
          )}
        />
      ) : (
        <span className="min-w-0 flex-1 truncate">{stamp.name}</span>
      )}

      <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider opacity-60">
        {stamp.kind}
      </span>
      {active && <Check className="size-3.5 shrink-0" />}

      <button
        type="button"
        aria-label={`Rename ${stamp.name}`}
        title="Rename"
        onClick={(e) => {
          e.stopPropagation();
          if (!editing) startEdit();
        }}
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded transition-colors",
          active
            ? "text-accent-foreground/70 hover:bg-accent-foreground/15 hover:text-accent-foreground"
            : "text-muted-foreground opacity-0 hover:bg-muted hover:text-foreground group-hover:opacity-100",
        )}
      >
        <Pencil className="size-3.5" />
      </button>

      <button
        type="button"
        aria-label={`Delete ${stamp.name}`}
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded transition-colors",
          active
            ? "text-accent-foreground/70 hover:bg-accent-foreground/15 hover:text-accent-foreground"
            : "text-muted-foreground opacity-0 hover:bg-destructive/15 hover:text-destructive group-hover:opacity-100",
        )}
      >
        <Trash2 className="size-3.5" />
      </button>
    </div>
  );
}

export function StampPicker({
  stamps,
  activeId,
  onSelect,
  onDraw,
  onUpload,
  onDelete,
  onRename,
}: Props) {
  const [open, setOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const active = stamps.find((s) => s.id === activeId) ?? null;

  const select = (stamp: StampRecord) => {
    setOpen(false);
    onSelect(stamp);
  };

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              "group flex items-center gap-2 rounded-md border border-border bg-surface-muted px-2 py-1 transition hover:border-accent/40",
              open && "border-accent/40",
            )}
            title="Choose which signature to place"
          >
            {active ? (
              <img
                src={active.dataUrl}
                alt=""
                draggable={false}
                className="h-7 max-w-20 object-contain"
              />
            ) : (
              <span className="flex items-center gap-1.5 text-muted-foreground group-hover:text-foreground">
                <ImagePlus className="size-3.5" />
                <span className="text-sm">Add stamp</span>
              </span>
            )}
            <ChevronDown
              className={cn(
                "size-3.5 text-muted-foreground transition-transform duration-200",
                open && "rotate-180",
              )}
            />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="start"
          sideOffset={6}
          className="w-80"
        >
          <p className="px-2 py-1.5 font-mono text-[9px] uppercase tracking-[0.28em] text-muted-foreground">
            Stamp library
          </p>

          {stamps.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground/70">
              No signatures yet — draw one or upload a PNG.
            </p>
          ) : (
            <div className="flex flex-col gap-0.5 py-0.5">
              {stamps.map((stamp) => (
                <StampRow
                  key={stamp.id}
                  stamp={stamp}
                  active={stamp.id === activeId}
                  onSelect={() => select(stamp)}
                  onDelete={() => {
                    setOpen(false);
                    onDelete(stamp);
                  }}
                  onRename={(name) => {
                    setOpen(false);
                    onRename(stamp, name);
                  }}
                />
              ))}
            </div>
          )}

          <div className="mx-1 my-1 h-px bg-border" />

          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              setOpen(false);
              onDraw();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setOpen(false);
                onDraw();
              }
            }}
            className="flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-popover-foreground outline-none transition-colors hover:bg-muted hover:text-foreground"
          >
            <PenLine className="size-4 text-muted-foreground" />
            Draw signature…
          </div>

          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              setOpen(false);
              fileRef.current?.click();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setOpen(false);
                fileRef.current?.click();
              }
            }}
            className="flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-popover-foreground outline-none transition-colors hover:bg-muted hover:text-foreground"
          >
            <Upload className="size-4 text-muted-foreground" />
            Upload PNG…
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      <input
        ref={fileRef}
        type="file"
        accept="image/png"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onUpload(file);
          e.target.value = "";
        }}
      />
    </>
  );
}

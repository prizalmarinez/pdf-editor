import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { FileText } from "lucide-react";
import { cn } from "@/lib/cn";

type Props = {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
};

export function DocDropzone({ onFiles, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const pick = (list: FileList | null) => {
    if (!list) return;
    const files = Array.from(list).filter(
      (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name),
    );
    if (files.length) onFiles(files);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (disabled) return;
    pick(e.dataTransfer.files);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    pick(e.target.files);
    e.target.value = "";
  };

  return (
    <div
      onDrop={handleDrop}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onClick={() => !disabled && inputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
      }}
      className={cn(
        "group relative flex cursor-pointer flex-col items-center gap-3 overflow-hidden rounded-lg border-2 border-dashed px-8 py-14 text-center transition-all duration-300",
        disabled && "cursor-not-allowed opacity-50",
        over
          ? "scale-[1.01] border-accent/70 bg-accent/5 shadow-glow"
          : "border-muted-foreground/25 hover:border-accent/40 hover:bg-surface-muted/60",
      )}
    >
      {/* faint registration ticks along the tray edge */}
      <div className="pointer-events-none absolute inset-x-6 top-3 flex justify-between text-[9px] tracking-[0.35em] text-muted-foreground/30">
        <span>+</span>
        <span>+</span>
        <span>+</span>
        <span>+</span>
        <span>+</span>
        <span>+</span>
        <span>+</span>
        <span>+</span>
      </div>

      <div
        className={cn(
          "flex size-14 items-center justify-center rounded-md border border-border bg-surface-muted text-muted-foreground transition-transform duration-300",
          over && "-translate-y-1 scale-110 border-accent/60 text-accent",
        )}
      >
        <FileText className="size-6" strokeWidth={1.5} />
      </div>
      <div>
        <p className="font-serif text-2xl tracking-tight text-foreground">
          Drop PDFs onto the tray
        </p>
        <p className="mt-1.5 text-[11px] uppercase tracking-[0.25em] text-muted-foreground">
          or click to browse — PDF only, stays on this device
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="application/pdf,.pdf"
        onChange={handleChange}
        className="hidden"
      />
    </div>
  );
}

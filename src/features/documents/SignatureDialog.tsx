import { useEffect, useRef, useState, type PointerEvent } from "react";
import { RotateCcw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export type Signature = {
  dataUrl: string;
  aspect: number; // width / height
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (sig: Signature) => void;
};

const PAD_W = 640;
const PAD_H = 220;
const INK = "#18202b";

export function SignatureDialog({ open, onOpenChange, onConfirm }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  const clearPad = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    setHasInk(false);
  };

  useEffect(() => {
    if (open) clearPad();
  }, [open]);

  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (c.width / r.width),
      y: (e.clientY - r.top) * (c.height / r.height),
    };
  };

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const r = c.getBoundingClientRect();
    const p = point(e);
    ctx.strokeStyle = INK;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.6 * (c.width / r.width);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    drawing.current = true;
    c.setPointerCapture(e.pointerId);
    setHasInk(true);
  };

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const c = canvasRef.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const p = point(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const up = () => {
    drawing.current = false;
  };

  const useSignature = () => {
    const c = canvasRef.current;
    if (!c) return;
    const dataUrl = c.toDataURL("image/png");
    onConfirm({ dataUrl, aspect: c.width / c.height });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">Draw your signature</DialogTitle>
          <DialogDescription className="font-mono text-[11px] uppercase tracking-[0.2em]">
            mouse, trackpad, or finger — black ink
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <div className="pointer-events-none absolute inset-x-8 top-1/2 border-t border-dashed border-ink/20" />
          <canvas
            ref={canvasRef}
            width={PAD_W}
            height={PAD_H}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className="relative w-full cursor-crosshair touch-none rounded-lg bg-white/95 shadow-[inset_0_0_0_1px_hsl(var(--border))]"
            style={{ aspectRatio: `${PAD_W} / ${PAD_H}` }}
          />
        </div>

        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={clearPad}
            disabled={!hasInk}
          >
            <RotateCcw /> Clear
          </Button>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            exported as transparent png
          </span>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="accent" onClick={useSignature} disabled={!hasInk}>
            Use signature
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

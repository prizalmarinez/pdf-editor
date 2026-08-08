import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { FileX2 } from "lucide-react";
import {
  createDocId,
  deleteDoc,
  getDoc,
  listDocs,
  putDoc,
  type DocRecord,
} from "@/lib/docStore";
import { blobToBytes, getPdfPageCount } from "@/lib/pdfEditing";
import { formatBytes, safeFileName } from "@/lib/format";
import { DocDropzone } from "./DocDropzone";
import { DocCard } from "./DocCard";
import { RenameDialog } from "./RenameDialog";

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

const MAX_FILE_BYTES = 60 * 1024 * 1024;

export function Documents() {
  const navigate = useNavigate();
  const [docs, setDocs] = useState<DocRecord[]>([]);
  const [uploading, setUploading] = useState(false);
  const [renaming, setRenaming] = useState<DocRecord | null>(null);

  const load = useCallback(async () => {
    const all = await listDocs();
    setDocs(all.sort((a, b) => b.updatedAt - a.updatedAt));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleFiles = useCallback(
    async (files: File[]) => {
      setUploading(true);
      let added = 0;
      let failed = 0;

      await Promise.all(
        files.map(async (file) => {
          if (file.size > MAX_FILE_BYTES) {
            failed++;
            toast.error(`"${file.name}" is larger than 60 MB`);
            return;
          }
          try {
            const original = file;
            const bytes = await blobToBytes(original);
            const pageCount = await getPdfPageCount(bytes);
            const now = Date.now();
            const title = file.name.replace(/\.pdf$/i, "") || "Untitled";
            await putDoc({
              id: createDocId(),
              title,
              original,
              edited: null,
              pageCount,
              sizeBytes: original.size,
              createdAt: now,
              updatedAt: now,
            });
            added++;
          } catch (err) {
            failed++;
            const reason = err instanceof Error ? err.message : "";
            toast.error(
              `Couldn't read "${file.name}"${reason ? `: ${reason}` : ""}`,
            );
          }
        }),
      );

      if (added > 0) {
        toast.success(
          `Filed ${added} document${added !== 1 ? "s" : ""} in the local vault`,
        );
      }
      if (failed > 0) {
        toast.error(`${failed} file${failed !== 1 ? "s" : ""} skipped`);
      }
      setUploading(false);
      await load();
    },
    [load],
  );

  const handleDownload = (doc: DocRecord) => {
    const current = doc.edited ?? doc.original;
    downloadBlob(current, `${safeFileName(doc.title)}.pdf`);
  };

  const handleRename = async (title: string) => {
    if (!renaming) return;
    const updated = { ...renaming, title, updatedAt: Date.now() };
    await putDoc(updated);
    setRenaming(null);
    toast.success("Title updated");
    await load();
  };

  const handleRevert = async (doc: DocRecord) => {
    await putDoc({ ...doc, edited: null, updatedAt: Date.now() });
    toast.success("Reverted to the original");
    await load();
  };

  const handleDelete = async (doc: DocRecord) => {
    await deleteDoc(doc.id);
    toast.success("Document deleted");
    await load();
  };

  const handleOpen = async (doc: DocRecord) => {
    const fresh = await getDoc(doc.id);
    navigate(`/documents/${fresh?.id ?? doc.id}`);
  };

  const totalBytes = docs.reduce(
    (sum, d) => sum + d.sizeBytes + (d.edited?.size ?? 0),
    0,
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8 md:py-10">
      <header className="animate-rise mb-9">
        <div className="flex items-end justify-between gap-6">
          <div>
            <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.3em] text-accent">
              Local vault
            </p>
            <h1 className="font-serif text-5xl leading-none tracking-tight md:text-6xl">
              Documents
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
              A private desk for PDFs. Type onto pages, drop an e-signature, and
              re-print — nothing ever leaves this browser.
            </p>
          </div>
          <div className="hidden shrink-0 text-right md:block">
            <p className="font-mono text-2xl font-medium leading-none tracking-tight text-foreground">
              {docs.length}
            </p>
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
              {docs.length === 1 ? "file" : "files"} · {formatBytes(totalBytes)}
            </p>
          </div>
        </div>
      </header>

      <div className="animate-rise mb-10" style={{ animationDelay: "80ms" }}>
        <DocDropzone onFiles={handleFiles} disabled={uploading} />
      </div>

      {docs.length > 0 ? (
        <section
          className="animate-rise grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
          style={{ animationDelay: "140ms" }}
        >
          {docs.map((doc, i) => (
            <DocCard
              key={doc.id}
              doc={doc}
              index={i}
              onOpen={() => void handleOpen(doc)}
              onDownload={() => handleDownload(doc)}
              onRename={() => setRenaming(doc)}
              onRevert={() => void handleRevert(doc)}
              onDelete={() => void handleDelete(doc)}
            />
          ))}
        </section>
      ) : (
        <section
          className="animate-rise flex flex-col items-center gap-4 py-20 text-center"
          style={{ animationDelay: "140ms" }}
        >
          <FileX2
            className="size-7 text-muted-foreground/50"
            strokeWidth={1.5}
          />
          <div>
            <p className="font-serif text-3xl tracking-tight">
              The desk is clear.
            </p>
            <p className="mx-auto mt-3 max-w-xs font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              Drop a PDF above to start your first document
            </p>
          </div>
        </section>
      )}

      <RenameDialog
        open={renaming !== null}
        onOpenChange={(open) => !open && setRenaming(null)}
        initialTitle={renaming?.title ?? ""}
        onSave={(title) => void handleRename(title)}
      />
    </div>
  );
}

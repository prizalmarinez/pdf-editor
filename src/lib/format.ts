/** Formats a byte count into a short human-readable string. */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Strips characters that are illegal in filenames. */
export function safeFileName(title: string): string {
  return title.replace(/[\\/:*?"<>|]/g, "").trim() || "document";
}

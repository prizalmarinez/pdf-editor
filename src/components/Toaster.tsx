import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-center"
      toastOptions={{
        className:
          "!border-border !bg-surface !text-foreground !shadow-card !font-sans",
        style: {
          borderRadius: "var(--radius-md)",
        },
      }}
    />
  );
}

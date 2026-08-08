import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Documents } from "@/features/documents/Documents";
import { PdfEditor } from "@/features/documents/PdfEditor";
import { Toaster } from "@/components/Toaster";

export function App() {
  return (
    <>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/documents" replace />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/documents/:docId" element={<PdfEditor />} />
          <Route path="*" element={<Navigate to="/documents" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster />
    </>
  );
}

"use client";

import React, { useState } from "react";
import { Download, FileText, Loader2 } from "lucide-react";
import { downloadAndOpenReportFile } from "@/lib/mobileFileDownload";

interface QuickExportButtonProps {
  recordId: string;
  partName: string;
  inspectionDate: string;
  kind: "xlsx" | "pdf";
}

export default function QuickExportButton({
  recordId,
  partName,
  inspectionDate,
  kind,
}: QuickExportButtonProps) {
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    setBusy(true);
    const safeSlug = (partName || "Report").replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 36);
    try {
      await downloadAndOpenReportFile({
        url:
          kind === "xlsx"
            ? `/api/inspections/${recordId}/export-xlsx`
            : `/api/inspections/${recordId}/export-pdf`,
        fallbackFilename: `Inspection-Record-${safeSlug}-${inspectionDate}.${kind}`,
        mimeType:
          kind === "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "application/pdf",
      });
    } catch (err) {
      alert(err instanceof Error ? err.message : `Gagal mengunduh file ${kind.toUpperCase()}.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleClick}
      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-bold text-white disabled:opacity-60 ${
        kind === "pdf" ? "bg-red-600 hover:bg-red-700" : "bg-emerald-600 hover:bg-emerald-700"
      }`}
    >
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : kind === "pdf" ? (
        <FileText className="h-3.5 w-3.5" />
      ) : (
        <Download className="h-3.5 w-3.5" />
      )}
      {kind === "pdf" ? "PDF" : ".xlsx"}
    </button>
  );
}

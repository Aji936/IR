"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Save,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { extractPartFolderGroup } from "@/lib/partGrouping";

interface ExcelImportItem {
  id: string;
  sheetName: string;
  partName: string;
  folderGroup: string;
  partNo: string;
  registerNo: string;
  moldNo: string;
  cavityCount: number;
  measurementCount: number;
  defaultItemsCount: number;
  drawingUrl: string | null;
  action: "CREATED" | "UPDATED";
}

interface ExcelImportSummary {
  fileName: string;
  totalSheets: number;
  createdCount: number;
  updatedCount: number;
  items: ExcelImportItem[];
}

interface PdfDraftPreview {
  sourceFileName: string;
  drawingUrl: string;
  partName: string;
  folderGroup: string;
  partNo: string;
  registerNo: string;
  revisionNo: string;
  effectiveDate: string;
  gradeMaterial: string;
  color: string;
  modelCustomer: string;
  moldNo: string;
  cavityCount: number;
  extractedTextSnippet: string;
}

interface PartFileImportZoneProps {
  onImported: () => Promise<void> | void;
}

function parseMetadataFromPdfText(rawText: string, fileName: string) {
  const flat = rawText.replace(/\s+/g, " ").trim();
  const findAfter = (regex: RegExp): string => {
    const m = flat.match(regex);
    return m?.[1]?.trim() || "";
  };

  const baseName = fileName.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim();
  const partName =
    findAfter(/Part\s*Name\s*[:\-]?\s*([A-Z0-9()/\-.\s]{3,42}?)(?=\s+(?:Model|Part\s*No|Mold|Checked|Production|Grade|Register|$))/i) ||
    baseName.toUpperCase();
  const partNo =
    findAfter(/Part\s*No\.?\s*[:\-]?\s*([A-Z0-9\-./]{3,28}?)(?=\s+(?:Production|Model|Grade|Mold|Machine|Inspection|$))/i) ||
    "";
  const registerNo =
    findAfter(/Register\s*No\.?\s*[:\-]?\s*([A-Z0-9.\-/]{4,24})/i) ||
    `IR.INJ.${new Date().getFullYear().toString().slice(-2)}`;
  const revisionNo = findAfter(/Revision\s*No\.?\s*[:\-]?\s*(\d{1,3})/i) || "00";
  const effectiveDate =
    findAfter(/Effective\s*Date\s*[:\-]?\s*([0-9]{1,2}[-\/][A-Za-z0-9]{2,3}[-\/][0-9]{2,4})/i) ||
    new Date().toISOString().slice(0, 10);
  const moldNo =
    findAfter(/Mold\s*No\.?\s*[:\-]?\s*([A-Z0-9\-]{2,20})/i) || "";
  const gradeMaterial =
    findAfter(/Grade\s*Material\s*[:\-]?\s*([A-Za-z0-9()/\-.\s]{2,28}?)(?=\s+(?:Inspection|Color|Cavity|Model|Mold|$))/i) ||
    "";
  const color =
    findAfter(/Color\s*[:\-]?\s*([A-Za-z0-9\-]{2,16}?)(?=\s+(?:Inspection|Shift|Check|Mold|Cavity|$))/i) ||
    "";
  const modelCustomer =
    findAfter(/Model\s*\/\s*Customer\s*[:\-]?\s*([A-Za-z0-9()/\-.\s]{2,28}?)(?=\s+(?:Mold|Production|Checked|Part|$))/i) ||
    "";
  const cavMatch = flat.match(/Cavity\s*[:\-]?\s*(?:\/\s*)?(\d{1,2})/i);
  const cavityCount = cavMatch ? Math.max(1, Math.min(16, Number(cavMatch[1]) || 4)) : 4;

  return {
    partName,
    folderGroup: extractPartFolderGroup(partName),
    partNo,
    registerNo,
    revisionNo,
    effectiveDate,
    gradeMaterial,
    color,
    modelCustomer,
    moldNo,
    cavityCount,
    extractedTextSnippet: flat.slice(0, 260),
  };
}

export default function PartFileImportZone({ onImported }: PartFileImportZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [excelSummary, setExcelSummary] = useState<ExcelImportSummary | null>(null);
  const [pdfPreview, setPdfPreview] = useState<PdfDraftPreview | null>(null);
  const [savingPdfMaster, setSavingPdfMaster] = useState(false);
  const [pdfSuccessMsg, setPdfSuccessMsg] = useState<string | null>(null);

  const handleExcelFile = async (file: File) => {
    setErrorMsg(null);
    setExcelSummary(null);
    setPdfSuccessMsg(null);
    setBusyLabel(`Memproses Excel "${file.name}" (membaca worksheet, gambar teknik & default Cavity)...`);

    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/parts/import-excel", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal mengimpor file Excel.");
        return;
      }
      setExcelSummary(data as ExcelImportSummary);
      await onImported();
    } catch {
      setErrorMsg("Kesalahan jaringan saat mengunggah file Excel.");
    } finally {
      setBusyLabel(null);
    }
  };

  const handlePdfFile = async (file: File) => {
    setErrorMsg(null);
    setExcelSummary(null);
    setPdfSuccessMsg(null);
    setBusyLabel(`Mengekstrak gambar & teks dari PDF "${file.name}"...`);

    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

      const arrayBuf = await file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: arrayBuf });
      const pdfDoc = await loadingTask.promise;
      const page = await pdfDoc.getPage(1);

      // 1. Extract text content for smart metadata pre-fill
      let rawText = "";
      try {
        const textContent = await page.getTextContent();
        rawText = textContent.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ");
      } catch {
        rawText = "";
      }

      // 2. Render page 1 to crisp PNG on an offscreen canvas
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context tidak tersedia di browser.");

      await page.render({ canvasContext: ctx, viewport, canvas }).promise;

      const pngBlob: Blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Gagal mengonversi halaman PDF ke PNG"))),
          "image/png"
        );
      });

      const baseSlug = file.name.replace(/\.pdf$/i, "").replace(/[^a-zA-Z0-9_-]+/g, "_");
      const pngFile = new File([pngBlob], `${baseSlug || "pdf-drawing"}.png`, {
        type: "image/png",
      });

      const uploadFd = new FormData();
      uploadFd.append("file", pngFile);
      uploadFd.append("folder", "drawings");

      const uploadRes = await fetch("/api/upload", { method: "POST", body: uploadFd });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        throw new Error(uploadData.error || "Gagal menyimpan gambar hasil ekstraksi PDF.");
      }

      const parsed = parseMetadataFromPdfText(rawText, file.name);
      setPdfPreview({
        sourceFileName: file.name,
        drawingUrl: uploadData.url,
        ...parsed,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Gagal memproses file PDF: ${err.message}`
          : "Terjadi kesalahan saat mengekstrak PDF."
      );
    } finally {
      setBusyLabel(null);
    }
  };

  const handleSelectedFile = async (file: File | null | undefined) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
      await handleExcelFile(file);
    } else if (lower.endsWith(".pdf")) {
      await handlePdfFile(file);
    } else {
      setErrorMsg("Format file tidak didukung. Gunakan file Excel (.xlsx / .xls) atau PDF (.pdf).");
    }
  };

  const handleSavePdfMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfPreview) return;
    if (!pdfPreview.partName.trim() || !pdfPreview.partNo.trim() || !pdfPreview.registerNo.trim()) {
      setErrorMsg("Part Name, Part No., dan Register No. wajib diisi sebelum menyimpan.");
      return;
    }

    setSavingPdfMaster(true);
    setErrorMsg(null);
    try {
      const payload = {
        registerNo: pdfPreview.registerNo.trim(),
        revisionNo: pdfPreview.revisionNo.trim() || "00",
        effectiveDate: pdfPreview.effectiveDate.trim() || new Date().toISOString().slice(0, 10),
        partName: pdfPreview.partName.trim(),
        folderGroup:
          pdfPreview.folderGroup.trim() || extractPartFolderGroup(pdfPreview.partName.trim()),
        partNo: pdfPreview.partNo.trim(),
        gradeMaterial: pdfPreview.gradeMaterial.trim() || "-",
        color: pdfPreview.color.trim() || "-",
        modelCustomer: pdfPreview.modelCustomer.trim() || "-",
        moldNo: pdfPreview.moldNo.trim() || "-",
        cavityCount: pdfPreview.cavityCount,
        drawingUrl: pdfPreview.drawingUrl,
        appearanceItems: [
          { sortOrder: 1, itemNo: "1", item: "Flashing", limit: "Max 0.05" },
          { sortOrder: 2, itemNo: "2", item: "Dented / Scratch", limit: "Free" },
          { sortOrder: 3, itemNo: "3", item: "Short Mold", limit: "Free" },
        ],
        materialItems: [
          { sortOrder: 1, itemNo: "1", item: "Material Name", specification: pdfPreview.gradeMaterial || "-" },
          { sortOrder: 2, itemNo: "2", item: "Grade", specification: pdfPreview.gradeMaterial || "-" },
          { sortOrder: 3, itemNo: "3", item: "Color", specification: pdfPreview.color || "-" },
          { sortOrder: 4, itemNo: "4", item: "Material Mixing Ratio", specification: "V : 100%" },
        ],
        revisions: [
          {
            sortOrder: 1,
            revNo: pdfPreview.revisionNo.trim() || "00",
            revDate: pdfPreview.effectiveDate.trim() || new Date().toISOString().slice(0, 10),
            description: `Impor dari PDF (${pdfPreview.sourceFileName})`,
            by: "Admin",
          },
        ],
        measurementItems: [
          {
            sortOrder: 1,
            blockOrder: 1,
            blockName: "MEASURE RESULT",
            itemLabel: "1",
            itemName: "Check Point 1",
            itemType: "NUMERIC",
            basic: "0.00",
            toleranceMax: "0.05",
            toleranceMin: "0.00",
            instrumentUse: "DM",
            equipmentNo: "QC 00 DM",
          },
        ],
      };

      const res = await fetch("/api/parts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal menyimpan Master Part dari PDF.");
        return;
      }

      // Best-effort upsert supporting masters (customer, mold, grade)
      const bestEffort = (url: string, body: Record<string, unknown>) =>
        fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }).catch(() => {});

      if (pdfPreview.modelCustomer.trim() && pdfPreview.modelCustomer.trim() !== "-") {
        void bestEffort("/api/masters/customers", { name: pdfPreview.modelCustomer.trim() });
      }
      if (pdfPreview.moldNo.trim() && pdfPreview.moldNo.trim() !== "-") {
        void bestEffort("/api/masters/molds", {
          moldNo: pdfPreview.moldNo.trim(),
          defaultCavity: pdfPreview.cavityCount,
          description: `${pdfPreview.partName.trim()} (${pdfPreview.partNo.trim()})`,
        });
      }
      if (pdfPreview.gradeMaterial.trim() && pdfPreview.gradeMaterial.trim() !== "-") {
        void bestEffort("/api/masters/grades", { gradeName: pdfPreview.gradeMaterial.trim() });
      }

      setPdfSuccessMsg(
        `Master Part "${pdfPreview.partName.trim()}" berhasil dibuat dari PDF "${pdfPreview.sourceFileName}" (Folder: ${payload.folderGroup}).`
      );
      setPdfPreview(null);
      await onImported();
    } catch {
      setErrorMsg("Kesalahan jaringan saat menyimpan Master Part dari PDF.");
    } finally {
      setSavingPdfMaster(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* DRAG & DROP ZONE */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          void handleSelectedFile(file);
        }}
        onClick={() => !busyLabel && inputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 transition ${
          dragging
            ? "border-blue-600 bg-blue-50 shadow-md"
            : "border-blue-300 bg-gradient-to-br from-blue-50/60 via-white to-amber-50/40 hover:border-blue-500 hover:bg-blue-50/40"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            void handleSelectedFile(f);
          }}
        />

        <div className="flex flex-col items-center justify-center gap-2 text-center sm:flex-row sm:justify-between sm:text-left">
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
              {busyLabel ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <UploadCloud className="h-6 w-6" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                  Drag &amp; Drop File Excel (.xlsx) atau PDF (.pdf) -&gt; Master Part Otomatis
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                  <Sparkles className="h-3 w-3" />
                  Auto-Parser
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                {busyLabel ? (
                  <span className="font-bold text-blue-700">{busyLabel}</span>
                ) : (
                  "Tarik & lepas file ke sini atau klik untuk memilih dari PC/HP. Excel langsung mengekstrak seluruh worksheet, gambar teknik, spesifikasi & default Cavity; PDF mengekstrak gambar & teks ke form konfirmasi preview."
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              .xlsx / .xls
            </span>
            <span className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-800">
              <FileText className="h-3.5 w-3.5" />
              .pdf
            </span>
          </div>
        </div>
      </div>

      {/* ERROR MESSAGE */}
      {errorMsg && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="rounded p-0.5 hover:bg-red-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* EXCEL IMPORT RESULT NOTIFICATION */}
      {excelSummary && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50/90 p-4 shadow-sm">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-700" />
              <div>
                <h3 className="text-sm font-extrabold text-emerald-950">
                  Impor Excel Berhasil — {excelSummary.fileName}
                </h3>
                <p className="text-xs font-semibold text-emerald-800">
                  {excelSummary.totalSheets} worksheet diproses ({excelSummary.createdCount} Master baru,{" "}
                  {excelSummary.updatedCount} diperbarui) &amp; otomatis dikelompokkan ke Folder Induk.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setExcelSummary(null)}
              className="rounded-lg p-1 text-emerald-800 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {excelSummary.items.map((item) => (
              <div
                key={`${item.id}-${item.sheetName}`}
                className="rounded-xl border border-emerald-200 bg-white p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate font-extrabold text-slate-900">{item.partName}</span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                      item.action === "CREATED"
                        ? "bg-emerald-600 text-white"
                        : "bg-blue-600 text-white"
                    }`}
                  >
                    {item.action}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1 font-mono text-[10px] text-slate-600">
                  <span className="rounded bg-amber-50 px-1.5 py-0.5 font-sans font-bold text-amber-900">
                    Folder: {item.folderGroup}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5">Sheet: {item.sheetName}</span>
                  <span className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700">{item.partNo}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5">Mold: {item.moldNo}</span>
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
                  {item.cavityCount} Cav • {item.measurementCount} titik ukur ({item.defaultItemsCount} default Cav.)
                  {item.drawingUrl ? " • Drawing ✓" : ""}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PDF IMPORT SUCCESS NOTICE */}
      {pdfSuccessMsg && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{pdfSuccessMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setPdfSuccessMsg(null)}
            className="rounded p-0.5 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* PDF CONFIRMATION PREVIEW MODAL / CARD */}
      {pdfPreview && (
        <form
          onSubmit={handleSavePdfMaster}
          className="rounded-2xl border-2 border-blue-400 bg-white p-4 shadow-lg sm:p-5"
        >
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-red-600" />
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
                  Konfirmasi Preview Impor PDF — {pdfPreview.sourceFileName}
                </h3>
                <p className="text-xs text-slate-500">
                  Periksa atau lengkapi metadata hasil ekstraksi PDF sebelum disimpan sebagai Master Part baru.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPdfPreview(null)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Extracted PDF Image Preview */}
            <div className="lg:col-span-5">
              <div className="mb-1 text-xs font-bold text-slate-600">
                Gambar Check Point Hasil Ekstraksi PDF
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                <img
                  src={pdfPreview.drawingUrl}
                  alt="PDF Extracted Drawing"
                  className="mx-auto max-h-72 w-full rounded bg-white object-contain shadow-sm"
                />
              </div>
            </div>

            {/* Editable Metadata Fields */}
            <div className="grid grid-cols-2 gap-2.5 lg:col-span-7">
              <div className="col-span-2 sm:col-span-1">
                <label className="mb-0.5 block text-[11px] font-bold text-slate-600">Part Name *</label>
                <input
                  required
                  value={pdfPreview.partName}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setPdfPreview((prev) =>
                      prev
                        ? {
                            ...prev,
                            partName: nextName,
                            folderGroup: extractPartFolderGroup(nextName),
                          }
                        : null
                    );
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-bold text-slate-900"
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="mb-0.5 block text-[11px] font-bold text-amber-800">
                  Group / Judul Folder
                </label>
                <input
                  value={pdfPreview.folderGroup}
                  onChange={(e) =>
                    setPdfPreview((prev) => (prev ? { ...prev, folderGroup: e.target.value } : null))
                  }
                  className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-2.5 py-2 text-xs font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-bold text-slate-600">Part No. *</label>
                <input
                  required
                  value={pdfPreview.partNo}
                  onChange={(e) =>
                    setPdfPreview((prev) => (prev ? { ...prev, partNo: e.target.value } : null))
                  }
                  placeholder="Contoh: AE861413-3971"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-bold text-slate-600">Register No. *</label>
                <input
                  required
                  value={pdfPreview.registerNo}
                  onChange={(e) =>
                    setPdfPreview((prev) => (prev ? { ...prev, registerNo: e.target.value } : null))
                  }
                  placeholder="IR.INJ.001.26"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-bold text-slate-600">Mold No.</label>
                <input
                  value={pdfPreview.moldNo}
                  onChange={(e) =>
                    setPdfPreview((prev) => (prev ? { ...prev, moldNo: e.target.value } : null))
                  }
                  placeholder="AS-K208"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-bold text-slate-600">Jumlah Cavity</label>
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={pdfPreview.cavityCount}
                  onChange={(e) =>
                    setPdfPreview((prev) =>
                      prev
                        ? { ...prev, cavityCount: Math.max(1, Math.min(16, Number(e.target.value) || 4)) }
                        : null
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-bold text-slate-600">Model / Customer</label>
                <input
                  value={pdfPreview.modelCustomer}
                  onChange={(e) =>
                    setPdfPreview((prev) =>
                      prev ? { ...prev, modelCustomer: e.target.value } : null
                    )
                  }
                  placeholder="/ DMIA"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-bold text-slate-600">Grade Material</label>
                <input
                  value={pdfPreview.gradeMaterial}
                  onChange={(e) =>
                    setPdfPreview((prev) =>
                      prev ? { ...prev, gradeMaterial: e.target.value } : null
                    )
                  }
                  placeholder="Mytex / APG25"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[11px] font-bold text-slate-600">Color</label>
                <input
                  value={pdfPreview.color}
                  onChange={(e) =>
                    setPdfPreview((prev) => (prev ? { ...prev, color: e.target.value } : null))
                  }
                  placeholder="BK / NATURAL"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-0.5 block text-[11px] font-bold text-slate-600">Rev. No</label>
                  <input
                    value={pdfPreview.revisionNo}
                    onChange={(e) =>
                      setPdfPreview((prev) =>
                        prev ? { ...prev, revisionNo: e.target.value } : null
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-bold text-slate-600">Eff. Date</label>
                  <input
                    value={pdfPreview.effectiveDate}
                    onChange={(e) =>
                      setPdfPreview((prev) =>
                        prev ? { ...prev, effectiveDate: e.target.value } : null
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setPdfPreview(null)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingPdfMaster}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
            >
              {savingPdfMaster ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {savingPdfMaster ? "Menyimpan..." : "Simpan sebagai Master Part Baru"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

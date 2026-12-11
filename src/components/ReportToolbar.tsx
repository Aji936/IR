"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Download,
  Edit3,
  FileText,
  FolderOpen,
  Loader2,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import BackButton from "@/components/BackButton";
import { ReportSettingDTO } from "@/lib/types";
import { DEFAULT_REPORT_SETTING, sanitizeReportSetting } from "@/lib/reportSettings";
import { downloadAndOpenReportFile, isNativeMobileApp } from "@/lib/mobileFileDownload";

interface ReportToolbarProps {
  recordId: string;
  partId: string;
  partName: string;
  registerNo: string;
  overallResult: string;
  setting: ReportSettingDTO;
  onApplySetting: (next: ReportSettingDTO) => Promise<void>;
  onResetSetting: () => Promise<void>;
}

export default function ReportToolbar({
  recordId,
  partId,
  partName,
  registerNo,
  overallResult,
  setting,
  onApplySetting,
  onResetSetting,
}: ReportToolbarProps) {
  const [openSettings, setOpenSettings] = useState(false);
  const [draft, setDraft] = useState<ReportSettingDTO>(setting);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [downloadingType, setDownloadingType] = useState<"xlsx" | "pdf" | null>(null);
  const [downloadToast, setDownloadToast] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    setDraft(setting);
  }, [setting]);

  const handleApply = async () => {
    setSaving(true);
    try {
      const clean = sanitizeReportSetting(draft);
      await onApplySetting(clean);
      setSavedNotice("Pengaturan layout diterapkan ke Preview, PDF & Excel!");
      setTimeout(() => setSavedNotice(null), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      setDraft({ ...DEFAULT_REPORT_SETTING });
      await onResetSetting();
      setSavedNotice("Layout dikembalikan ke pengaturan default.");
      setTimeout(() => setSavedNotice(null), 2500);
    } finally {
      setSaving(false);
    }
  };

  // Build Excel & PDF export query carrying active settings for guaranteed live sync
  const exportQuery = new URLSearchParams({
    printScale: String(setting.printScale),
    marginTop: String(setting.marginTop),
    marginBottom: String(setting.marginBottom),
    marginLeft: String(setting.marginLeft),
    marginRight: String(setting.marginRight),
    drawingHeightMm: String(setting.drawingHeightMm),
    tableFontSize: String(setting.tableFontSize),
    rowHeightPx: String(setting.rowHeightPx),
    checkedColWidth: String(setting.checkedColWidth),
  }).toString();

  const safeSlug = (partName || "Report").replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 36);

  const handleExportExcel = async () => {
    setDownloadToast(null);
    setDownloadingType("xlsx");
    try {
      const res = await downloadAndOpenReportFile({
        url: `/api/inspections/${recordId}/export-xlsx?${exportQuery}`,
        fallbackFilename: `Inspection-Record-${safeSlug}.xlsx`,
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      setDownloadToast({
        type: "ok",
        text:
          res.mode === "native"
            ? `File Excel "${res.filename}" dibuka${res.savedToDownloads ? " & disimpan di folder Downloads/InspectionRecord" : ""}.`
            : `File Excel "${res.filename}" berhasil diunduh.`,
      });
      setTimeout(() => setDownloadToast(null), 5000);
    } catch (err) {
      setDownloadToast({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal mengekspor Excel (.xlsx).",
      });
    } finally {
      setDownloadingType(null);
    }
  };

  const handleExportPdf = async () => {
    setDownloadToast(null);
    setDownloadingType("pdf");
    try {
      const res = await downloadAndOpenReportFile({
        url: `/api/inspections/${recordId}/export-pdf?${exportQuery}`,
        fallbackFilename: `Inspection-Record-${safeSlug}.pdf`,
        mimeType: "application/pdf",
      });
      setDownloadToast({
        type: "ok",
        text:
          res.mode === "native"
            ? `File PDF "${res.filename}" dibuka${res.savedToDownloads ? " & disimpan di folder Downloads/InspectionRecord" : ""}.`
            : `File PDF "${res.filename}" berhasil diunduh.`,
      });
      setTimeout(() => setDownloadToast(null), 5000);
    } catch (err) {
      setDownloadToast({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal membuat file PDF.",
      });
    } finally {
      setDownloadingType(null);
    }
  };

  const handlePrintClick = () => {
    // On Android APK WebView, window.print() is a no-op -> directly generate & open real PDF!
    if (isNativeMobileApp()) {
      void handleExportPdf();
      return;
    }
    window.print();
  };

  return (
    <div className="no-print sticky top-14 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
      <div className="mx-auto max-w-[205mm] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BackButton href={`/folders/${partId}`} label="Back" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                  Report Preview — {partName}
                </h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                    overallResult === "NG"
                      ? "bg-red-600 text-white"
                      : overallResult === "OK"
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {overallResult}
                </span>
              </div>
              <p className="font-mono text-xs text-slate-500">
                {registerNo} • A4 Portrait ({setting.printScale}% • Margin {setting.marginTop}mm)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOpenSettings((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold shadow-sm transition ${
                openSettings
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Setting Report
            </button>

            <Link
              href={`/folders/${partId}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FolderOpen className="h-4 w-4 text-amber-600" />
              Folder Part
            </Link>

            <Link
              href={`/inspections/${recordId}/edit`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-4 w-4" />
              Edit / TTD
            </Link>

            <button
              type="button"
              disabled={downloadingType !== null}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {downloadingType === "xlsx" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {downloadingType === "xlsx" ? "Memproses Excel..." : "Export Excel (.xlsx)"}
            </button>

            <button
              type="button"
              disabled={downloadingType !== null}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
            >
              {downloadingType === "pdf" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              {downloadingType === "pdf" ? "Membuat PDF..." : "Download / Buka PDF"}
            </button>

            <button
              type="button"
              disabled={downloadingType !== null}
              onClick={handlePrintClick}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
            >
              <Printer className="h-4 w-4" />
              Print (A4 Portrait)
            </button>
          </div>
        </div>

        {downloadToast && (
          <div
            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
              downloadToast.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            <span>{downloadToast.text}</span>
            <button
              type="button"
              onClick={() => setDownloadToast(null)}
              className="rounded p-0.5 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* MANUAL SETTING REPORT PANEL */}
        {openSettings && (
          <div className="rounded-2xl border border-blue-200 bg-slate-50 p-4 shadow-inner">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-blue-600" />
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  Setting Layout Report Manual (Preview, Print PDF &amp; Export Excel)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpenSettings(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {savedNotice && (
              <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                {savedNotice}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {/* Skala Cetak / Zoom */}
              <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>Skala / Zoom</span>
                  <span className="font-mono text-blue-700">{draft.printScale}%</span>
                </label>
                <input
                  type="range"
                  min={80}
                  max={120}
                  step={1}
                  value={draft.printScale}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, printScale: Number(e.target.value) }))
                  }
                  className="w-full accent-blue-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>80%</span>
                  <span>100%</span>
                  <span>120%</span>
                </div>
              </div>

              {/* Tinggi Kotak Gambar Check Point */}
              <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>Tinggi Gambar</span>
                  <span className="font-mono text-blue-700">{draft.drawingHeightMm} mm</span>
                </label>
                <input
                  type="range"
                  min={35}
                  max={140}
                  step={2}
                  value={draft.drawingHeightMm}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, drawingHeightMm: Number(e.target.value) }))
                  }
                  className="w-full accent-blue-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>35mm</span>
                  <span>78mm</span>
                  <span>140mm</span>
                </div>
              </div>

              {/* Ukuran Font Tabel */}
              <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>Font Tabel</span>
                  <span className="font-mono text-blue-700">{draft.tableFontSize} px</span>
                </label>
                <input
                  type="range"
                  min={5.5}
                  max={10}
                  step={0.2}
                  value={draft.tableFontSize}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, tableFontSize: Number(e.target.value) }))
                  }
                  className="w-full accent-blue-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>5.5</span>
                  <span>7.4</span>
                  <span>10</span>
                </div>
              </div>

              {/* Tinggi Baris Data */}
              <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>Tinggi Baris</span>
                  <span className="font-mono text-blue-700">{draft.rowHeightPx} px</span>
                </label>
                <input
                  type="range"
                  min={12}
                  max={28}
                  step={1}
                  value={draft.rowHeightPx}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, rowHeightPx: Number(e.target.value) }))
                  }
                  className="w-full accent-blue-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>12px</span>
                  <span>17px</span>
                  <span>28px</span>
                </div>
              </div>

              {/* Lebar Kolom Checked by & Approved by */}
              <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>Lebar Checked/Appr.</span>
                  <span className="font-mono text-blue-700">{draft.checkedColWidth}%</span>
                </label>
                <input
                  type="range"
                  min={8}
                  max={18}
                  step={0.5}
                  value={draft.checkedColWidth}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, checkedColWidth: Number(e.target.value) }))
                  }
                  className="w-full accent-blue-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>8%</span>
                  <span>12.5%</span>
                  <span>18%</span>
                </div>
              </div>
            </div>

            {/* Margin Halaman (Atas, Bawah, Kiri, Kanan dalam mm) */}
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(
                [
                  ["marginTop", "Margin Atas (mm)"],
                  ["marginBottom", "Margin Bawah (mm)"],
                  ["marginLeft", "Margin Kiri (mm)"],
                  ["marginRight", "Margin Kanan (mm)"],
                ] as const
              ).map(([field, lbl]) => (
                <div key={field} className="rounded-xl border border-slate-200 bg-white px-2.5 py-2">
                  <label className="mb-1 block text-[10px] font-bold text-slate-600">{lbl}</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={draft[field]}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [field]: Number(e.target.value) }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1 font-mono text-xs font-bold text-slate-900"
                  />
                </div>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Default
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleApply}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                {saving ? "Menyimpan..." : "Terapkan"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  List,
  Loader2,
  Plus,
  Printer,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import BackButton from "@/components/BackButton";
import PartFolderBrowser, { PartFolderSummary } from "@/components/PartFolderBrowser";
import { downloadAndOpenReportFile } from "@/lib/mobileFileDownload";
import { groupPartsIntoParentFolders } from "@/lib/partGrouping";

interface InspectionListItem {
  id: string;
  productionDate: string;
  inspectionDate: string;
  inspectionTime: string;
  machineNo: string;
  shift: string;
  sampleAs: string;
  materialLotNo: string;
  overallResult: string;
  inspectedByName: string | null;
  checkedByName: string | null;
  approvedByName: string | null;
  part: {
    id: string;
    registerNo: string;
    partName: string;
    partNo: string;
    moldNo: string;
    cavityCount: number;
    modelCustomer: string;
  };
}

interface PartApiItem {
  id: string;
  partName: string;
  folderGroup?: string | null;
  partNo: string;
  registerNo: string;
  moldNo: string;
  gradeMaterial: string;
  modelCustomer: string;
  cavityCount: number;
  drawingUrl: string | null;
  measurementItems?: unknown[];
  _count?: { inspections: number };
}

export default function InspectionsHistoryPage() {
  const [viewMode, setViewMode] = useState<"folders" | "all">("folders");
  const [folders, setFolders] = useState<PartFolderSummary[]>([]);
  const [records, setRecords] = useState<InspectionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const handleDownload = async (rec: InspectionListItem, kind: "xlsx" | "pdf") => {
    const key = `${rec.id}:${kind}`;
    setDownloadingKey(key);
    const safeSlug = (rec.part.partName || "Report").replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 36);
    try {
      await downloadAndOpenReportFile({
        url:
          kind === "xlsx"
            ? `/api/inspections/${rec.id}/export-xlsx`
            : `/api/inspections/${rec.id}/export-pdf`,
        fallbackFilename: `Inspection-Record-${safeSlug}-${rec.inspectionDate}.${kind}`,
        mimeType:
          kind === "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "application/pdf",
      });
    } catch (err) {
      alert(err instanceof Error ? err.message : `Gagal mengunduh ${kind.toUpperCase()}.`);
    } finally {
      setDownloadingKey(null);
    }
  };
  const [q, setQ] = useState("");
  const [resultFilter, setResultFilter] = useState("ALL");

  const loadAllData = async (search = q, resFilter = resultFilter) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (resFilter !== "ALL") params.set("result", resFilter);

      const [partsRes, recRes] = await Promise.all([
        fetch("/api/parts"),
        fetch(`/api/inspections?${params.toString()}`),
      ]);

      const recData: InspectionListItem[] = recRes.ok ? await recRes.json() : [];
      setRecords(recData);

      if (partsRes.ok) {
        const partsData: PartApiItem[] = await partsRes.json();
        // Map latest inspection per part from fetched records (if unfiltered)
        const latestByPart = new Map<string, { date: string; result: string }>();
        for (const r of recData) {
          if (!latestByPart.has(r.part.id)) {
            latestByPart.set(r.part.id, { date: r.inspectionDate, result: r.overallResult });
          }
        }
        setFolders(
          partsData.map((p) => ({
            id: p.id,
            partName: p.partName,
            folderGroup: p.folderGroup ?? null,
            partNo: p.partNo,
            registerNo: p.registerNo,
            moldNo: p.moldNo,
            gradeMaterial: p.gradeMaterial,
            modelCustomer: p.modelCustomer,
            cavityCount: p.cavityCount,
            drawingUrl: p.drawingUrl,
            recordCount: p._count?.inspections ?? 0,
            measurementCount: Array.isArray(p.measurementItems) ? p.measurementItems.length : 0,
            latestInspectionDate: latestByPart.get(p.id)?.date ?? null,
            latestResult: latestByPart.get(p.id)?.result ?? null,
          }))
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDelete = async (rec: InspectionListItem) => {
    if (
      !confirm(
        `Hapus Inspection Record "${rec.part.partName}" (${rec.inspectionDate} / ${rec.machineNo})?`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/inspections/${rec.id}`, { method: "DELETE" });
    if (res.ok) {
      loadAllData();
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
      {/* View Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <BackButton href="/" label="Back" />
          <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setViewMode("folders")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              viewMode === "folders"
                ? "bg-amber-500 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <FolderOpen className="h-4 w-4" />
            Folder Induk ({groupPartsIntoParentFolders(folders).length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode("all")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              viewMode === "all"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <List className="h-4 w-4" />
            Semua Riwayat ({records.length})
          </button>
          </div>
        </div>

        <Link
          href="/inspect"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 sm:text-sm"
        >
          <Plus className="h-4 w-4" />
          Input Inspeksi Baru
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-40 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : viewMode === "folders" ? (
        <PartFolderBrowser
          folders={folders}
          mode="report"
          title="Arsip & Report — Folder per Master Part"
          subtitle="Setiap Master Part memiliki folder khusus berisi seluruh riwayat inspeksi, cetak PDF A4 Portrait (1 halaman penuh), dan Export Excel (.xlsx)."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-6 w-6 text-blue-600" />
            <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
              Semua Riwayat Inspection Record
            </h1>
          </div>

          {/* Filters */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  loadAllData(e.target.value, resultFilter);
                }}
                placeholder="Cari Part Name, Part No., Mesin, Material Lot, atau Inspector..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm shadow-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="flex gap-1.5">
              {["ALL", "OK", "NG"].map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => {
                    setResultFilter(status);
                    loadAllData(q, status);
                  }}
                  className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${
                    resultFilter === status
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {status === "ALL" ? "Semua" : status}
                </button>
              ))}
            </div>
          </div>

          {/* Flat Records List */}
          {records.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-12 text-center">
              <p className="text-sm font-medium text-slate-500">
                Belum ada riwayat Inspection Record yang cocok.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {records.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md lg:flex-row lg:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          rec.overallResult === "NG"
                            ? "bg-red-100 text-red-700"
                            : rec.overallResult === "OK"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {rec.overallResult === "NG" ? (
                          <XCircle className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {rec.overallResult}
                      </span>
                      <Link
                        href={`/folders/${rec.part.id}`}
                        className="text-base font-bold text-slate-900 hover:text-blue-700 hover:underline"
                      >
                        {rec.part.partName}
                      </Link>
                      <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-blue-700">
                        {rec.part.partNo}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                        {rec.part.registerNo}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>
                        Tgl Inspeksi: <strong className="text-slate-700">{rec.inspectionDate}</strong> ({rec.inspectionTime})
                      </span>
                      <span>
                        Mesin: <strong className="text-slate-700">{rec.machineNo || "-"}</strong> • Shift{" "}
                        <strong className="text-slate-700">{rec.shift}</strong>
                      </span>
                      <span>
                        Sample:{" "}
                        <strong className="text-slate-700">
                          {rec.sampleAs === "START_UP"
                            ? "Start Up"
                            : rec.sampleAs === "END"
                              ? "End"
                              : "Mass Prod."}
                        </strong>
                      </span>
                      <span>
                        Lot: <strong className="font-mono text-slate-700">{rec.materialLotNo || "-"}</strong>
                      </span>
                      <span>
                        Inspector: <strong className="text-slate-700">{rec.inspectedByName || "-"}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/inspections/${rec.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Report Portrait
                    </Link>
                    <button
                      type="button"
                      disabled={downloadingKey !== null}
                      onClick={() => handleDownload(rec, "pdf")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {downloadingKey === `${rec.id}:pdf` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileText className="h-3.5 w-3.5" />
                      )}
                      PDF
                    </button>
                    <button
                      type="button"
                      disabled={downloadingKey !== null}
                      onClick={() => handleDownload(rec, "xlsx")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {downloadingKey === `${rec.id}:xlsx` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      Excel
                    </button>
                    <Link
                      href={`/inspections/${rec.id}/edit`}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit / TTD
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(rec)}
                      className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 p-2 text-red-600 hover:bg-red-100"
                      title="Hapus Record"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

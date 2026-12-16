"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import BackButton from "@/components/BackButton";
import {
  Calendar,
  CheckCircle2,
  ClipboardPlus,
  Download,
  Edit3,
  FileText,
  FolderOpen,
  Layers,
  Loader2,
  Printer,
  Search,
  Trash2,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { downloadAndOpenReportFile } from "@/lib/mobileFileDownload";

export interface FolderRecordItem {
  id: string;
  partId: string;
  partName: string;
  partNo: string;
  moldNo: string;
  toolingLabel: string;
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
}

export interface FolderPartInfo {
  id: string;
  partName: string;
  toolingLabel: string;
  partNo: string;
  registerNo: string;
  revisionNo: string;
  moldNo: string;
  gradeMaterial: string;
  color: string;
  modelCustomer: string;
  cavityCount: number;
  cavityLabels: string[];
  drawingUrl: string | null;
  measurementCount: number;
  appearanceCount: number;
  recordCount: number;
}

interface PartFolderWorkspaceProps {
  groupTitle: string;
  initialActivePartId: string;
  siblings: FolderPartInfo[];
  initialRecords: FolderRecordItem[];
  backHref?: string;
}

export default function PartFolderWorkspace({
  groupTitle,
  initialActivePartId,
  siblings,
  initialRecords,
  backHref = "/inspections",
}: PartFolderWorkspaceProps) {
  const [selectedPartId, setSelectedPartId] = useState<string>(initialActivePartId);
  const [recordScope, setRecordScope] = useState<"selected" | "all">(
    siblings.length > 1 ? "all" : "selected"
  );
  const [records, setRecords] = useState<FolderRecordItem[]>(initialRecords);
  const [dateFilter, setDateFilter] = useState("");
  const [shiftFilter, setShiftFilter] = useState("ALL");
  const [resultFilter, setResultFilter] = useState("ALL");
  const [searchText, setSearchText] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const part = useMemo(
    () => siblings.find((s) => s.id === selectedPartId) ?? siblings[0],
    [siblings, selectedPartId]
  );

  // Per-tooling live record counts (updated cleanly after delete)
  const recordCountByPart = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of records) {
      map.set(r.partId, (map.get(r.partId) ?? 0) + 1);
    }
    return map;
  }, [records]);

  const scopedRecords = useMemo(() => {
    if (recordScope === "all" || siblings.length <= 1) return records;
    return records.filter((r) => r.partId === part.id);
  }, [records, recordScope, part.id, siblings.length]);

  const filteredRecords = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return scopedRecords.filter((rec) => {
      if (dateFilter && rec.inspectionDate !== dateFilter) return false;
      if (shiftFilter !== "ALL" && rec.shift !== shiftFilter) return false;
      if (resultFilter !== "ALL" && rec.overallResult !== resultFilter) return false;
      if (q) {
        const hay = [
          rec.partName,
          rec.partNo,
          rec.moldNo,
          rec.toolingLabel,
          rec.machineNo,
          rec.materialLotNo,
          rec.inspectedByName || "",
          rec.checkedByName || "",
          rec.inspectionDate,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedRecords, dateFilter, shiftFilter, resultFilter, searchText]);

  const okCount = useMemo(
    () => scopedRecords.filter((r) => r.overallResult === "OK").length,
    [scopedRecords]
  );
  const ngCount = useMemo(
    () => scopedRecords.filter((r) => r.overallResult === "NG").length,
    [scopedRecords]
  );

  const handleDownloadReport = async (rec: FolderRecordItem, kind: "xlsx" | "pdf") => {
    const key = `${rec.id}:${kind}`;
    setDownloadNotice(null);
    setDownloadingKey(key);
    const safeSlug = (rec.partName || "Report").replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 36);
    try {
      const res = await downloadAndOpenReportFile({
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
      setDownloadNotice({
        type: "ok",
        text:
          res.mode === "native"
            ? `File "${res.filename}" dibuka${res.savedToDownloads ? " & disimpan di Downloads/InspectionRecord" : ""}.`
            : `File "${res.filename}" berhasil diunduh.`,
      });
      setTimeout(() => setDownloadNotice(null), 4500);
    } catch (err) {
      setDownloadNotice({
        type: "err",
        text: err instanceof Error ? err.message : `Gagal mengunduh file ${kind.toUpperCase()}.`,
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDelete = async (rec: FolderRecordItem) => {
    if (
      !confirm(
        `Hapus Inspection Record "${rec.partName}" tanggal ${rec.inspectionDate} (Mesin ${rec.machineNo || "-"}, Shift ${rec.shift})?`
      )
    ) {
      return;
    }
    setDeletingId(rec.id);
    try {
      const res = await fetch(`/api/inspections/${rec.id}`, { method: "DELETE" });
      if (res.ok) {
        setRecords((prev) => prev.filter((item) => item.id !== rec.id));
      }
    } finally {
      setDeletingId(null);
    }
  };

  const hasActiveFilters =
    Boolean(dateFilter) || shiftFilter !== "ALL" || resultFilter !== "ALL" || Boolean(searchText);

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-5">
      {/* Top Bar: Back Button + Breadcrumb + Primary Input CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <BackButton href={backHref} label="Back" />
          <span className="hidden sm:inline">/</span>
          <span className="hidden truncate font-bold text-slate-900 sm:inline">
            Folder Induk / {groupTitle}
          </span>
        </div>

        <Link
          href={`/inspect?partId=${part.id}`}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-blue-700 sm:text-sm"
        >
          <ClipboardPlus className="h-4 w-4" />
          + Input Inspeksi ({siblings.length > 1 ? `${part.toolingLabel} • ${part.moldNo}` : part.partName})
        </Link>
      </div>

      {/* LEVEL 2: PARENT FOLDER & TOOLING SELECTOR */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 bg-gradient-to-r from-amber-50 to-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5 text-amber-600" />
            <div>
              <div className="text-[10px] font-extrabold tracking-wide text-amber-800 uppercase">
                Folder Induk ({siblings.length} Tooling)
              </div>
              <h1 className="text-base font-black text-slate-900 sm:text-lg">{groupTitle}</h1>
            </div>
          </div>
          <span className="rounded-full bg-slate-900 px-3 py-1 font-mono text-[11px] font-bold text-white">
            Aktif: {part.registerNo} • Rev.{part.revisionNo}
          </span>
        </div>

        {/* Tooling Tabs / Selector Cards when folder contains multiple toolings */}
        {siblings.length > 1 && (
          <div className="border-b border-slate-200 bg-slate-50/80 px-4 py-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
              <Wrench className="h-3.5 w-3.5 text-blue-600" />
              Pilih Tooling di dalam Folder {groupTitle}:
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {siblings.map((s) => {
                const isSelected = s.id === part.id;
                const cnt = recordCountByPart.get(s.id) ?? 0;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedPartId(s.id);
                      setRecordScope("selected");
                    }}
                    className={`flex flex-col items-start gap-1 rounded-xl border-2 px-3 py-2.5 text-left transition ${
                      isSelected
                        ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/40"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="text-sm font-black">{s.toolingLabel}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          isSelected
                            ? "bg-white/20 text-white"
                            : cnt > 0
                              ? "bg-blue-100 text-blue-700"
                              : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {cnt} rec
                      </span>
                    </div>
                    <div
                      className={`truncate font-mono text-[11px] font-bold ${
                        isSelected ? "text-blue-100" : "text-slate-600"
                      }`}
                    >
                      Mold: {s.moldNo}
                    </div>
                    <div
                      className={`truncate font-mono text-[10px] ${
                        isSelected ? "text-blue-100/90" : "text-slate-500"
                      }`}
                    >
                      {s.partNo} • {s.cavityCount} Cav
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Tooling Detail Card */}
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
          {/* Technical Drawing Preview */}
          <div className="flex h-24 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2 sm:w-32">
            {part.drawingUrl ? (
              <img
                src={part.drawingUrl}
                alt={part.partName}
                className="h-full w-full object-contain"
              />
            ) : (
              <span className="text-xs text-slate-400">No Drawing</span>
            )}
          </div>

          {/* Selected Tooling Specs */}
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                  {part.partName}
                </h2>
                {siblings.length > 1 && (
                  <span className="rounded-lg bg-blue-100 px-2 py-0.5 text-xs font-extrabold text-blue-800">
                    Tooling {part.toolingLabel}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-blue-700">
                  {part.partNo}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  Mold: {part.moldNo}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                  {part.gradeMaterial} ({part.color})
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  {part.modelCustomer}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 font-semibold">
                <Layers className="h-3.5 w-3.5 text-blue-600" />
                {part.cavityCount} Cavity ({part.cavityLabels.join(", ")})
              </span>
              <span>• {part.measurementCount} Check Point</span>
              <span>• {part.appearanceCount} Appearance Item</span>
            </div>
          </div>

          {/* Mini Folder Stats */}
          <div className="grid grid-cols-3 gap-2 sm:w-56">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Total</div>
              <div className="text-lg font-black text-slate-900">{scopedRecords.length}</div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-center">
              <div className="text-[10px] font-bold text-emerald-700 uppercase">OK</div>
              <div className="text-lg font-black text-emerald-700">{okCount}</div>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-center">
              <div className="text-[10px] font-bold text-red-700 uppercase">NG</div>
              <div className="text-lg font-black text-red-700">{ngCount}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Bar for Inspection Records */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
              Riwayat Input &amp; Report ({filteredRecords.length})
            </h2>
            {siblings.length > 1 && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setRecordScope("selected")}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    recordScope === "selected"
                      ? "bg-white text-blue-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Khusus {part.toolingLabel} ({recordCountByPart.get(part.id) ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setRecordScope("all")}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    recordScope === "all"
                      ? "bg-white text-blue-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Semua Tooling ({records.length})
                </button>
              </div>
            )}
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setDateFilter("");
                setShiftFilter("ALL");
                setResultFilter("ALL");
                setSearchText("");
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200"
            >
              <X className="h-3.5 w-3.5" />
              Reset Filter
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Date filter */}
          <div className="relative">
            <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2 pr-3 pl-9 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
              aria-label="Filter Tanggal Inspeksi"
            />
          </div>

          {/* Shift filter */}
          <div className="flex items-center gap-1">
            {[
              { val: "ALL", label: "Semua Shift" },
              { val: "1", label: "S1" },
              { val: "2", label: "S2" },
              { val: "3", label: "S3" },
            ].map((s) => (
              <button
                key={s.val}
                type="button"
                onClick={() => setShiftFilter(s.val)}
                className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                  shiftFilter === s.val
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Status OK/NG filter */}
          <div className="flex items-center gap-1">
            {["ALL", "OK", "NG"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setResultFilter(st)}
                className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                  resultFilter === st
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {st === "ALL" ? "Semua" : st}
              </button>
            ))}
          </div>

          {/* Text search */}
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari Tooling, Mesin, Lot, Inspector..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2 pr-3 pl-9 text-xs font-medium text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      {downloadNotice && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
            downloadNotice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span>{downloadNotice.text}</span>
          <button
            type="button"
            onClick={() => setDownloadNotice(null)}
            className="rounded p-0.5 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Records List */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-10 text-center">
          <FolderOpen className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-600">
            {scopedRecords.length === 0
              ? `Belum ada hasil input inspeksi untuk ${
                  recordScope === "all" && siblings.length > 1
                    ? `folder ${groupTitle}`
                    : part.partName
                }.`
              : "Tidak ada record yang cocok dengan filter tanggal/shift saat ini."}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Link
              href={`/inspect?partId=${part.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
            >
              <ClipboardPlus className="h-4 w-4" />
              Mulai Input Inspeksi ({part.toolingLabel})
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((rec) => (
            <div
              key={rec.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-300 hover:shadow-md lg:flex-row lg:items-center"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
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

                  {siblings.length > 1 && (
                    <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-extrabold text-indigo-700">
                      {rec.toolingLabel} ({rec.moldNo})
                    </span>
                  )}

                  <span className="text-sm font-extrabold text-slate-900">
                    {rec.inspectionDate}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                    {rec.inspectionTime}
                  </span>
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-700">
                    Shift {rec.shift}
                  </span>
                  <span className="rounded bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                    {rec.sampleAs === "START_UP"
                      ? "Start Up"
                      : rec.sampleAs === "END"
                        ? "End"
                        : "Mass Prod."}
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>
                    Tgl Prod: <strong className="text-slate-700">{rec.productionDate}</strong>
                  </span>
                  <span>
                    Mesin: <strong className="font-mono text-slate-700">{rec.machineNo || "-"}</strong>
                  </span>
                  <span>
                    Lot Resin: <strong className="font-mono text-slate-700">{rec.materialLotNo || "-"}</strong>
                  </span>
                  <span>
                    Inspector: <strong className="text-slate-700">{rec.inspectedByName || "-"}</strong>
                  </span>
                  {rec.checkedByName && (
                    <span>
                      Checked: <strong className="text-slate-700">{rec.checkedByName}</strong>
                    </span>
                  )}
                </div>
              </div>

              {/* 1-Tap Report Portrait / PDF / Excel / Edit / Delete */}
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/inspections/${rec.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Report Portrait / PDF
                </Link>
                <button
                  type="button"
                  disabled={downloadingKey !== null}
                  onClick={() => handleDownloadReport(rec, "pdf")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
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
                  onClick={() => handleDownloadReport(rec, "xlsx")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                >
                  {downloadingKey === `${rec.id}:xlsx` ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Excel (.xlsx)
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
                  disabled={deletingId === rec.id}
                  onClick={() => handleDelete(rec)}
                  className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 p-2 text-red-600 hover:bg-red-100 disabled:opacity-50"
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
  );
}

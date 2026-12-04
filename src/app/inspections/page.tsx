"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Printer,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";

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

export default function InspectionsHistoryPage() {
  const [records, setRecords] = useState<InspectionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [resultFilter, setResultFilter] = useState("ALL");

  const loadRecords = async (search = q, resFilter = resultFilter) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (resFilter !== "ALL") params.set("result", resFilter);
      const res = await fetch(`/api/inspections?${params.toString()}`);
      if (res.ok) {
        setRecords(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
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
      loadRecords();
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-6 w-6 text-blue-600" />
            <h1 className="text-2xl font-bold text-slate-900">Riwayat Inspection Record</h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Arsip digital seluruh hasil inspeksi Injection &amp; QA-QC. Cetak A4 Landscape atau Export Excel kapan saja.
          </p>
        </div>

        <Link
          href="/inspect"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Input Inspeksi Baru
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              loadRecords(e.target.value, resultFilter);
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
                loadRecords(q, status);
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

      {/* Records List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : records.length === 0 ? (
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
                  <h2 className="text-base font-bold text-slate-900">{rec.part.partName}</h2>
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
                  Report / Print A4
                </Link>
                <a
                  href={`/api/inspections/${rec.id}/export-xlsx`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Excel
                </a>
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
  );
}

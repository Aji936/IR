"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Download, Edit3, FolderOpen, Printer } from "lucide-react";

interface ReportToolbarProps {
  recordId: string;
  partId: string;
  partName: string;
  registerNo: string;
  overallResult: string;
}

export default function ReportToolbar({
  recordId,
  partId,
  partName,
  registerNo,
  overallResult,
}: ReportToolbarProps) {
  return (
    <div className="no-print sticky top-14 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
      <div className="mx-auto flex max-w-[202mm] flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href={`/folders/${partId}`}
            title="Kembali ke Folder Part"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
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
              {registerNo} • Format Cetak A4 Portrait (1 Halaman Penuh)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          <a
            href={`/api/inspections/${recordId}/export-xlsx`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" />
            Export Excel (.xlsx)
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
          >
            <Printer className="h-4 w-4" />
            Print / PDF (A4 Portrait)
          </button>
        </div>
      </div>
    </div>
  );
}

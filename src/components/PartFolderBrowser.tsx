"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  ClipboardPlus,
  FileSpreadsheet,
  Folder,
  FolderOpen,
  Layers,
  Search,
  Wrench,
  X,
} from "lucide-react";
import {
  extractToolingLabel,
  groupPartsIntoParentFolders,
  GroupablePartSummary,
} from "@/lib/partGrouping";

export type PartFolderSummary = GroupablePartSummary;

interface PartFolderBrowserProps {
  folders: PartFolderSummary[];
  mode: "input" | "report";
  title: string;
  subtitle: string;
}

export default function PartFolderBrowser({
  folders,
  mode,
  title,
  subtitle,
}: PartFolderBrowserProps) {
  const [search, setSearch] = useState("");
  const [onlyWithRecords, setOnlyWithRecords] = useState(false);

  const parentGroups = useMemo(() => groupPartsIntoParentFolders(folders), [folders]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parentGroups.filter((g) => {
      if (onlyWithRecords && g.totalRecords === 0) return false;
      if (!q) return true;
      if (g.groupTitle.toLowerCase().includes(q)) return true;
      return g.parts.some(
        (f) =>
          f.partName.toLowerCase().includes(q) ||
          f.partNo.toLowerCase().includes(q) ||
          f.moldNo.toLowerCase().includes(q) ||
          f.registerNo.toLowerCase().includes(q) ||
          f.gradeMaterial.toLowerCase().includes(q) ||
          f.modelCustomer.toLowerCase().includes(q)
      );
    });
  }, [parentGroups, search, onlyWithRecords]);

  const totalRecords = useMemo(
    () => folders.reduce((sum, f) => sum + f.recordCount, 0),
    [folders]
  );

  const fromQuery = mode === "input" ? "?from=input" : "";

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <FolderOpen className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">{title}</h1>
          </div>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-amber-800 ring-1 ring-amber-200">
            <Folder className="h-3.5 w-3.5" />
            {parentGroups.length} Folder Induk
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-slate-700 ring-1 ring-slate-200">
            <Wrench className="h-3.5 w-3.5" />
            {folders.length} Tooling
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-blue-800 ring-1 ring-blue-200">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {totalRecords} Total Record
          </span>
        </div>
      </div>

      {/* Search & Quick Filter Bar */}
      <div className="sticky top-14 z-20 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari folder induk (misal: GEAR 0840, HOUSING GEAR), Part No., Mold No..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2.5 pr-9 pl-10 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                title="Bersihkan pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setOnlyWithRecords(false)}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                !onlyWithRecords
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Semua ({parentGroups.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyWithRecords(true)}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                onlyWithRecords
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Ada Report ({parentGroups.filter((g) => g.totalRecords > 0).length})
            </button>
          </div>
        </div>
      </div>

      {/* LEVEL 1: Parent Folder Grid */}
      {filteredGroups.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-10 text-center">
          <Folder className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-600">
            Tidak ada Folder Induk yang cocok dengan &quot;{search}&quot;.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setOnlyWithRecords(false);
            }}
            className="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
          >
            Tampilkan Semua Folder
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredGroups.map((group) => {
            const firstPart = group.parts[0];
            const isSingle = group.parts.length === 1;
            const folderHref = `/folders/${firstPart.id}${fromQuery}`;
            const uniqueToolingSummary = Array.from(new Set(group.toolingLabels)).join(", ");

            return (
              <div
                key={group.groupTitle}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-amber-400 hover:shadow-md"
              >
                {/* Parent Folder Top Tab Accent */}
                <div className="flex items-center justify-between border-b border-amber-100 bg-gradient-to-r from-amber-50 to-slate-50 px-3.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Folder className="h-4 w-4 shrink-0 fill-amber-400 text-amber-600" />
                    <span className="truncate text-[11px] font-extrabold text-amber-900">
                      {group.parts.length} Tooling
                      {group.parts.length > 1 ? `: ${uniqueToolingSummary}` : ""}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                      group.totalRecords > 0
                        ? "bg-blue-600 text-white"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {group.totalRecords} {group.totalRecords === 1 ? "Record" : "Records"}
                  </span>
                </div>

                {/* Folder Body (Click opens Level 2 Folder -> Tooling Workspace) */}
                <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                  <Link href={folderHref} className="flex items-start gap-3">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-1">
                      {group.drawingUrl ? (
                        <img
                          src={group.drawingUrl}
                          alt={group.groupTitle}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-400">
                          No Img
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <h2 className="line-clamp-2 text-base font-extrabold leading-snug text-slate-900 group-hover:text-blue-700">
                        {group.groupTitle}
                      </h2>
                      <div className="flex flex-wrap items-center gap-1">
                        {group.partNos.map((pn) => (
                          <span
                            key={pn}
                            className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-blue-700"
                          >
                            {pn}
                          </span>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Layers className="h-3 w-3 text-slate-400" />
                          {isSingle
                            ? `${firstPart.cavityCount} Cav • Mold ${firstPart.moldNo}`
                            : `${group.moldNos.length} Mold`}
                        </span>
                        {group.latestInspectionDate && (
                          <span className="font-semibold text-emerald-700">
                            • Last: {group.latestInspectionDate}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>

                  {/* Quick Tooling Pills inside the Parent Folder Card */}
                  {group.parts.length > 1 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {group.parts.map((tp) => {
                        const tLabel = extractToolingLabel(tp.partName, true);
                        return (
                          <Link
                            key={tp.id}
                            href={
                              mode === "input"
                                ? `/folders/${tp.id}?from=input`
                                : `/folders/${tp.id}`
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800"
                            title={`${tp.partName} — ${tp.partNo} (${tp.moldNo})`}
                          >
                            <span>{tLabel}</span>
                            <span className="font-mono text-[10px] font-normal text-slate-500">
                              ({tp.moldNo})
                            </span>
                            {tp.recordCount > 0 && (
                              <span className="rounded-full bg-blue-600 px-1.5 text-[9px] text-white">
                                {tp.recordCount}
                              </span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Folder Quick Actions Footer */}
                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 bg-slate-50/70 px-3 py-2">
                  {isSingle ? (
                    <Link
                      href={`/inspect?partId=${firstPart.id}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-2.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
                    >
                      <ClipboardPlus className="h-3.5 w-3.5" />
                      Input Baru
                    </Link>
                  ) : (
                    <Link
                      href={folderHref}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-2.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      Pilih Tooling
                    </Link>
                  )}
                  <Link
                    href={folderHref}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 transition hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-amber-600" />
                    Buka Folder
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

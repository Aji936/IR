"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ClipboardPlus,
  Copy,
  Database,
  Edit3,
  Plus,
  Search,
  Trash2,
  Layers,
  Ruler,
} from "lucide-react";
import BackButton from "@/components/BackButton";
import PartFileImportZone from "@/components/PartFileImportZone";
import { PartTemplateDTO } from "@/lib/types";

export default function AdminPartsPage() {
  const [parts, setParts] = useState<PartTemplateDTO[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const loadParts = async (q = "") => {
    setLoading(true);
    try {
      const res = await fetch(`/api/parts${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      if (res.ok) {
        const data = await res.json();
        setParts(data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadParts();
  }, []);

  const handleDelete = async (part: PartTemplateDTO) => {
    if (
      !confirm(
        `Hapus Master Part "${part.partName}" (${part.partNo}) beserta seluruh riwayat inspeksinya?`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/parts/${part.id}`, { method: "DELETE" });
    if (res.ok) {
      loadParts(query);
    }
  };

  const handleDuplicate = async (part: PartTemplateDTO) => {
    const payload = {
      ...part,
      id: undefined,
      registerNo: `${part.registerNo}-COPY`,
      partName: `${part.partName} (COPY)`,
      appearanceItems: part.appearanceItems.map(({ id: _id, ...rest }) => rest),
      materialItems: part.materialItems.map(({ id: _id, ...rest }) => rest),
      revisions: part.revisions.map(({ id: _id, ...rest }) => rest),
      measurementItems: part.measurementItems.map(({ id: _id, ...rest }) => rest),
    };
    const res = await fetch("/api/parts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      loadParts(query);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <BackButton href="/admin/masters" label="Back" className="mt-0.5" />
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-6 w-6 text-blue-600" />
              <h1 className="text-2xl font-bold text-slate-900">Master Part &amp; Template Configurator</h1>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Kelola 17+ Master Part Injection Molding, gambar check point, spesifikasi material, dan toleransi ukur dinamis.
            </p>
          </div>
        </div>

        <Link
          href="/admin/parts/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Tambah Master Part Baru
        </Link>
      </div>

      {/* Drag & Drop Excel / PDF Auto-Import Zone */}
      <PartFileImportZone onImported={() => loadParts(query)} />

      {/* Search Bar */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              loadParts(e.target.value);
            }}
            placeholder="Cari Part Name, Part No., Register No., atau Mold No...."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <div className="hidden items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 sm:flex">
          Total Template: <span className="ml-1.5 text-base font-bold text-blue-600">{parts.length}</span>
        </div>
      </div>

      {/* Part Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : parts.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-500">
            Tidak ada Master Part ditemukan. Klik tombol &quot;Tambah Master Part Baru&quot; untuk memulai.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {parts.map((part) => (
            <div
              key={part.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
            >
              {/* Drawing Thumbnail */}
              <div className="relative h-40 border-b border-slate-100 bg-slate-50 p-2">
                {part.drawingUrl ? (
                  <img
                    src={part.drawingUrl}
                    alt={part.partName}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    Belum ada gambar teknik
                  </div>
                )}
                <span className="absolute top-2.5 left-2.5 rounded-md bg-slate-900/90 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                  {part.registerNo}
                </span>
                <span className="absolute top-2.5 right-2.5 rounded-md bg-blue-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  {part.cavityCount} Cavity
                </span>
              </div>

              {/* Part Info */}
              <div className="flex flex-1 flex-col p-4">
                <div className="mb-1 flex items-start justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">{part.partName}</h2>
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                    Rev.{part.revisionNo}
                  </span>
                </div>
                <p className="font-mono text-xs font-semibold text-blue-700">{part.partNo}</p>

                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-600">
                  <div>
                    <span className="text-slate-400">Mold:</span>{" "}
                    <strong className="font-mono text-slate-800">{part.moldNo || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Customer:</span>{" "}
                    <strong className="text-slate-800">{part.modelCustomer || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Material:</span>{" "}
                    <strong className="text-slate-800">{part.gradeMaterial || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Color:</span>{" "}
                    <strong className="text-slate-800">{part.color || "-"}</strong>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Ruler className="h-3.5 w-3.5 text-blue-500" />
                    {part.measurementItems.length} Titik Ukur
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Layers className="h-3.5 w-3.5 text-emerald-500" />
                    {part._count?.inspections ?? 0} Record
                  </span>
                </div>

                {/* Actions */}
                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                  <Link
                    href={`/inspect?partId=${part.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <ClipboardPlus className="h-3.5 w-3.5" />
                    Inspeksi
                  </Link>
                  <Link
                    href={`/admin/parts/${part.id}/edit`}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    title="Edit Master Part"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(part)}
                    className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
                    title="Duplikat Template"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(part)}
                    className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-2 text-red-600 hover:bg-red-100"
                    title="Hapus Master Part"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

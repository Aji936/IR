"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ImagePlus,
  Plus,
  Save,
  Trash2,
  Ruler,
  Eye,
  Layers,
  History,
  FileText,
  PenLine,
} from "lucide-react";
import Link from "next/link";
import {
  AppearanceItemDTO,
  MaterialItemDTO,
  MeasurementItemDTO,
  PartRevisionDTO,
  PartTemplateDTO,
} from "@/lib/types";
import SignaturePad from "./SignaturePad";

interface PartTemplateFormProps {
  initialData?: PartTemplateDTO;
  mode: "create" | "edit";
}

const DEFAULT_APPEARANCE: AppearanceItemDTO[] = [
  { sortOrder: 1, itemNo: "1", item: "Flashing", limit: "Max 0.05" },
  { sortOrder: 2, itemNo: "2", item: "Dented / Scratch", limit: "Free" },
  { sortOrder: 3, itemNo: "3", item: "Short Mold", limit: "Free" },
  { sortOrder: 4, itemNo: "4", item: "Sink Mark", limit: "Free" },
  { sortOrder: 5, itemNo: "5", item: "Black Dot / Contamination", limit: "Free" },
  { sortOrder: 6, itemNo: "6", item: "Gate Cut", limit: "Max 0.10" },
];

const DEFAULT_MATERIAL: MaterialItemDTO[] = [
  { sortOrder: 1, itemNo: "1", item: "Material Name", specification: "" },
  { sortOrder: 2, itemNo: "2", item: "Grade", specification: "" },
  { sortOrder: 3, itemNo: "3", item: "Color", specification: "" },
  { sortOrder: 4, itemNo: "4", item: "Material Mixing Ratio", specification: "100% Virgin" },
];

const DEFAULT_REVISIONS: PartRevisionDTO[] = [
  {
    sortOrder: 1,
    revNo: "00",
    revDate: new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "2-digit",
    }).replace(/ /g, "-"),
    description: "Initial Standard Release",
    by: "Eng. QA",
  },
];

const DEFAULT_MEASUREMENTS: MeasurementItemDTO[] = [
  {
    sortOrder: 1,
    itemLabel: "1",
    itemName: "Outer Diameter",
    itemType: "NUMERIC",
    basic: "20.00",
    toleranceMax: "20.05",
    toleranceMin: "19.95",
    instrumentUse: "DM",
    equipmentNo: "DM-001",
  },
];

const INSTRUMENTS = ["DM", "DI", "TG", "PP", "PG", "DC", "VM", "CMM", "HG", "MIC"];

export default function PartTemplateForm({ initialData, mode }: PartTemplateFormProps) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [uploadingDrawing, setUploadingDrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [registerNo, setRegisterNo] = useState(initialData?.registerNo ?? "IR.INJ.");
  const [revisionNo, setRevisionNo] = useState(initialData?.revisionNo ?? "00");
  const [effectiveDate, setEffectiveDate] = useState(
    initialData?.effectiveDate ??
      new Date()
        .toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" })
        .replace(/ /g, "-")
  );
  const [partName, setPartName] = useState(initialData?.partName ?? "");
  const [partNo, setPartNo] = useState(initialData?.partNo ?? "");
  const [gradeMaterial, setGradeMaterial] = useState(initialData?.gradeMaterial ?? "");
  const [color, setColor] = useState(initialData?.color ?? "");
  const [modelCustomer, setModelCustomer] = useState(initialData?.modelCustomer ?? "");
  const [moldNo, setMoldNo] = useState(initialData?.moldNo ?? "");
  const [cavityCount, setCavityCount] = useState<number>(initialData?.cavityCount ?? 4);
  const [cavityLabelsText, setCavityLabelsText] = useState<string>(() => {
    const raw = initialData?.cavityLabels;
    if (Array.isArray(raw)) return raw.join(", ");
    if (typeof raw === "string" && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.join(", ");
      } catch {
        return raw;
      }
    }
    return "";
  });
  const [hasPartWeight, setHasPartWeight] = useState<boolean>(Boolean(initialData?.hasPartWeight));
  const [hasBaseAcs, setHasBaseAcs] = useState<boolean>(Boolean(initialData?.hasBaseAcs));
  const [logoUrl, setLogoUrl] = useState<string | null>(
    initialData?.logoUrl ?? "/images/templates/company-logo-kepi.png"
  );
  const [drawingUrl, setDrawingUrl] = useState<string | null>(initialData?.drawingUrl ?? null);
  const [specDrawingUrl, setSpecDrawingUrl] = useState<string | null>(
    initialData?.specDrawingUrl ?? null
  );

  const [docNo, setDocNo] = useState(initialData?.docNo ?? "QP 8.2.4/A1");
  const [docRevisionNo, setDocRevisionNo] = useState(initialData?.docRevisionNo ?? "01");
  const [docEffectiveDate, setDocEffectiveDate] = useState(
    initialData?.docEffectiveDate ?? "01-sep-04"
  );

  const [engPreparedName, setEngPreparedName] = useState(initialData?.engPreparedName ?? "");
  const [engPreparedSign, setEngPreparedSign] = useState<string | null>(
    initialData?.engPreparedSign ?? null
  );
  const [engCheckedName, setEngCheckedName] = useState(initialData?.engCheckedName ?? "");
  const [engCheckedSign, setEngCheckedSign] = useState<string | null>(
    initialData?.engCheckedSign ?? null
  );
  const [engApprovedName, setEngApprovedName] = useState(initialData?.engApprovedName ?? "");
  const [engApprovedSign, setEngApprovedSign] = useState<string | null>(
    initialData?.engApprovedSign ?? null
  );

  const [appearanceItems, setAppearanceItems] = useState<AppearanceItemDTO[]>(
    initialData?.appearanceItems?.length ? initialData.appearanceItems : DEFAULT_APPEARANCE
  );
  const [materialItems, setMaterialItems] = useState<MaterialItemDTO[]>(
    initialData?.materialItems?.length ? initialData.materialItems : DEFAULT_MATERIAL
  );
  const [revisions, setRevisions] = useState<PartRevisionDTO[]>(
    initialData?.revisions?.length ? initialData.revisions : DEFAULT_REVISIONS
  );
  const [measurementItems, setMeasurementItems] = useState<MeasurementItemDTO[]>(
    initialData?.measurementItems?.length ? initialData.measurementItems : DEFAULT_MEASUREMENTS
  );

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (url: string | null) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDrawing(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "drawings");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal upload gambar teknik");
      } else {
        setter(data.url);
      }
    } catch {
      setError("Terjadi kesalahan saat upload gambar");
    } finally {
      setUploadingDrawing(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!registerNo.trim() || !partName.trim() || !partNo.trim()) {
      setError("Register No., Part Name, dan Part No. wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        registerNo,
        revisionNo,
        effectiveDate,
        partName,
        partNo,
        gradeMaterial,
        color,
        modelCustomer,
        moldNo,
        cavityCount,
        cavityLabels: cavityLabelsText.trim()
          ? cavityLabelsText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : null,
        hasPartWeight,
        hasBaseAcs,
        logoUrl,
        drawingUrl,
        specDrawingUrl,
        docNo,
        docRevisionNo,
        docEffectiveDate,
        engPreparedName,
        engPreparedSign,
        engCheckedName,
        engCheckedSign,
        engApprovedName,
        engApprovedSign,
        appearanceItems,
        materialItems,
        revisions,
        measurementItems,
      };

      const url = mode === "edit" && initialData ? `/api/parts/${initialData.id}` : "/api/parts";
      const method = mode === "edit" ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Gagal menyimpan Master Part");
        setSaving(false);
        return;
      }

      router.push("/admin/masters");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan jaringan saat menyimpan.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/masters"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </Link>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {mode === "edit" ? `Edit Master Part: ${initialData?.partName}` : "Tambah Master Part Baru"}
            </h1>
            <p className="text-xs text-slate-500">
              Konfigurasi standar spesifikasi, gambar check point, dan parameter ukur dinamis
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? "Menyimpan..." : "Simpan Master Template"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {/* SECTION 1: HEADER & PART IDENTIFICATION */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
          <FileText className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-bold text-slate-800">1. Identitas Part &amp; Header Dokumen</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Register No. *</label>
            <input
              required
              value={registerNo}
              onChange={(e) => setRegisterNo(e.target.value)}
              placeholder="IR.INJ.009.24"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Revision No.</label>
            <input
              value={revisionNo}
              onChange={(e) => setRevisionNo(e.target.value)}
              placeholder="00"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Effective Date</label>
            <input
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              placeholder="20-Jun-24"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Part Name *</label>
            <input
              required
              value={partName}
              onChange={(e) => setPartName(e.target.value)}
              placeholder="WORM GEAR"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Part No. *</label>
            <input
              required
              value={partNo}
              onChange={(e) => setPartNo(e.target.value)}
              placeholder="D1D-0100-10"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Model / Customer</label>
            <input
              value={modelCustomer}
              onChange={(e) => setModelCustomer(e.target.value)}
              placeholder="D1D / DAIHATSU"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Grade Material</label>
            <input
              value={gradeMaterial}
              onChange={(e) => setGradeMaterial(e.target.value)}
              placeholder="POM M90-44"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Color</label>
            <input
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="NATURAL"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Mold No.</label>
            <input
              value={moldNo}
              onChange={(e) => setMoldNo(e.target.value)}
              placeholder="JV-K167"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Jumlah Cavity</label>
            <div className="flex items-center gap-2">
              {[1, 2, 4, 8].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCavityCount(n)}
                  className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${
                    cavityCount === n
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {n} Cav
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={16}
                value={cavityCount}
                onChange={(e) => setCavityCount(Math.max(1, Math.min(16, Number(e.target.value) || 1)))}
                className="w-20 rounded-lg border border-slate-300 px-2.5 py-2 text-center text-sm font-bold"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Footer Doc No.</label>
            <input
              value={docNo}
              onChange={(e) => setDocNo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Doc Rev.</label>
              <input
                value={docRevisionNo}
                onChange={(e) => setDocRevisionNo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Doc Eff. Date</label>
              <input
                value={docEffectiveDate}
                onChange={(e) => setDocEffectiveDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Custom Nama Cavity (pisahkan koma â€” opsional)
              </label>
              <input
                value={cavityLabelsText}
                onChange={(e) => setCavityLabelsText(e.target.value)}
                placeholder="Contoh: Cav K13, Cav K14, Cav K15, Cav K16 (kosongkan untuk Cav. 1..N)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex flex-col justify-center gap-2 text-xs font-semibold text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasPartWeight}
                  onChange={(e) => setHasPartWeight(e.target.checked)}
                />
                Aktifkan Part Weight (1 cav &amp; All Cav)
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasBaseAcs}
                  onChange={(e) => setHasBaseAcs(e.target.checked)}
                />
                Aktifkan Appearence (Other) Base ACS
              </label>
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Custom Nama Cavity (pisahkan koma — opsional)
              </label>
              <input
                value={cavityLabelsText}
                onChange={(e) => setCavityLabelsText(e.target.value)}
                placeholder="Contoh: Cav K13, Cav K14, Cav K15, Cav K16 (kosongkan untuk Cav. 1..N)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex flex-col justify-center gap-2 text-xs font-semibold text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasPartWeight}
                  onChange={(e) => setHasPartWeight(e.target.checked)}
                />
                Aktifkan Part Weight (1 cav &amp; All Cav)
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasBaseAcs}
                  onChange={(e) => setHasBaseAcs(e.target.checked)}
                />
                Aktifkan Appearence (Other) Base ACS
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: UPLOAD CHECK POINT TECHNICAL DRAWING */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <ImagePlus className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-800">
              2. Gambar Teknik (Check Point Drawing &amp; Tabel Spec)
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800">
              <ImagePlus className="h-4 w-4" />
              {uploadingDrawing ? "Mengunggah..." : drawingUrl ? "Ganti Drawing Utama" : "Upload Drawing Utama"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleUploadImage(e, setDrawingUrl)}
              />
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <ImagePlus className="h-4 w-4" />
              {specDrawingUrl ? "Ganti Gambar Spec" : "+ Upload Gambar Spec (Opsional)"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleUploadImage(e, setSpecDrawingUrl)}
              />
            </label>
          </div>
        </div>

        <p className="mb-3 text-xs text-slate-500">
          Mendukung upload dari galeri/kamera HP maupun PC (PNG / JPG). Gambar otomatis tampil di form mobile operator (zoomable), cetak A4 Landscape, dan tertanam di file Export Excel `.xlsx`.
        </p>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1.5 text-xs font-bold text-slate-600">Gambar Check Point Utama</div>
            {drawingUrl ? (
              <div className="relative rounded-xl border border-slate-200 bg-slate-50 p-2">
                <img
                  src={drawingUrl}
                  alt="Check Point Drawing Preview"
                  className="mx-auto max-h-60 rounded bg-white object-contain p-1 shadow-sm"
                />
                <button
                  type="button"
                  onClick={() => setDrawingUrl(null)}
                  className="absolute top-2.5 right-2.5 rounded-lg bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                >
                  Hapus
                </button>
              </div>
            ) : (
              <label className="flex h-44 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:border-blue-400">
                <ImagePlus className="mb-1.5 h-7 w-7 text-slate-400" />
                <span className="text-xs font-medium text-slate-600">Upload / Foto Check Point Drawing</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadImage(e, setDrawingUrl)}
                />
              </label>
            )}
          </div>

          <div>
            <div className="mb-1.5 text-xs font-bold text-slate-600">
              Gambar Tabel Gear Spec / Catatan Tambahan (Opsional)
            </div>
            {specDrawingUrl ? (
              <div className="relative rounded-xl border border-slate-200 bg-slate-50 p-2">
                <img
                  src={specDrawingUrl}
                  alt="Spec Drawing Preview"
                  className="mx-auto max-h-60 rounded bg-white object-contain p-1 shadow-sm"
                />
                <button
                  type="button"
                  onClick={() => setSpecDrawingUrl(null)}
                  className="absolute top-2.5 right-2.5 rounded-lg bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                >
                  Hapus
                </button>
              </div>
            ) : (
              <label className="flex h-44 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:border-blue-400">
                <ImagePlus className="mb-1.5 h-7 w-7 text-slate-400" />
                <span className="text-xs font-medium text-slate-600">Upload Tabel Spec / Catatan</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadImage(e, setSpecDrawingUrl)}
                />
              </label>
            )}
          </div>
          <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Custom Nama Cavity (pisahkan koma — opsional)
              </label>
              <input
                value={cavityLabelsText}
                onChange={(e) => setCavityLabelsText(e.target.value)}
                placeholder="Contoh: Cav K13, Cav K14, Cav K15, Cav K16 (kosongkan untuk Cav. 1..N)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex flex-col justify-center gap-2 text-xs font-semibold text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasPartWeight}
                  onChange={(e) => setHasPartWeight(e.target.checked)}
                />
                Aktifkan Part Weight (1 cav &amp; All Cav)
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasBaseAcs}
                  onChange={(e) => setHasBaseAcs(e.target.checked)}
                />
                Aktifkan Appearence (Other) Base ACS
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: MEASUREMENT ITEMS (DYNAMIC PARAMETERS) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Ruler className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-800">
              3. Parameter Pengukuran (Measurement Items)
            </h2>
          </div>
          <button
            type="button"
            onClick={() =>
              setMeasurementItems((prev) => [
                ...prev,
                {
                  sortOrder: prev.length + 1,
                  itemLabel: String(prev.length + 1),
                  itemName: "",
                  itemType: "NUMERIC",
                  basic: "",
                  toleranceMax: "",
                  toleranceMin: "",
                  instrumentUse: "DM",
                  equipmentNo: "",
                },
              ])
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Plus className="h-4 w-4" />
            Tambah Titik Ukur
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-2 py-2 font-bold">Item</th>
                <th className="px-2 py-2 font-bold">Simbol</th>
                <th className="px-2 py-2 font-bold">Deskripsi (HP)</th>
                <th className="px-2 py-2 font-bold">Tipe</th>
                <th className="px-2 py-2 font-bold">Basic</th>
                <th className="px-2 py-2 font-bold">+Tol / -Tol</th>
                <th className="px-2 py-2 font-bold">Tol. Max</th>
                <th className="px-2 py-2 font-bold">Tol. Min</th>
                <th className="px-2 py-2 font-bold">Inst.</th>
                <th className="px-2 py-2 font-bold">Equip No.</th>
                <th className="px-2 py-2 text-center font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {measurementItems.map((m, idx) => (
                <tr key={m.id ?? `new-m-${idx}`} className="hover:bg-slate-50/70">
                  <td className="p-1.5">
                    <input
                      value={m.itemLabel}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMeasurementItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, itemLabel: val } : row))
                        );
                      }}
                      placeholder="1, 4(a), 5(Go)"
                      className="w-20 rounded border border-slate-300 px-2 py-1.5 font-mono font-bold"
                    />
                  </td>
                  <td className="p-1.5">
                    <select
                      value={m.symbol ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMeasurementItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, symbol: val || null } : row))
                        );
                      }}
                      className="rounded border border-slate-300 bg-white px-1.5 py-1.5 text-xs"
                    >
                      <option value="">â€”</option>
                      <option value="STAR">â˜…</option>
                      <option value="WHEEL">â˜¸</option>
                    </select>
                  </td>
                  <td className="p-1.5">
                    <input
                      value={m.itemName ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMeasurementItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, itemName: val } : row))
                        );
                      }}
                      placeholder="Outer Dia, Bore, dll"
                      className="w-32 rounded border border-slate-300 px-2 py-1.5"
                    />
                  </td>
                  <td className="p-1.5">
                    <select
                      value={m.itemType}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMeasurementItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, itemType: val } : row))
                        );
                      }}
                      className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium"
                    >
                      <option value="NUMERIC">Angka</option>
                      <option value="ATTRIBUTE">Go/Stop</option>
                    </select>
                  </td>
                  <td className="p-1.5">
                    <input
                      value={m.basic}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMeasurementItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, basic: val } : row))
                        );
                      }}
                      placeholder="14.3"
                      className="w-24 rounded border border-slate-300 px-2 py-1.5 font-mono"
                    />
                  </td>
                  <td className="p-1.5">
                    <div className="flex gap-1">
                      <input
                        value={m.tolUpper ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMeasurementItems((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, tolUpper: val } : row))
                          );
                        }}
                        placeholder="+0.05"
                        className="w-12 rounded border border-slate-300 px-1 py-1.5 font-mono text-[11px]"
                      />
                      <input
                        value={m.tolLower ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMeasurementItems((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, tolLower: val } : row))
                          );
                        }}
                        placeholder="-0.05"
                        className="w-12 rounded border border-slate-300 px-1 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                  </td>
                  <td className="p-1.5">
                    <input
                      value={m.toleranceMax}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMeasurementItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, toleranceMax: val } : row))
                        );
                      }}
                      placeholder="24.55"
                      className="w-20 rounded border border-slate-300 px-2 py-1.5 font-mono"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      value={m.toleranceMin}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMeasurementItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, toleranceMin: val } : row))
                        );
                      }}
                      placeholder="24.45"
                      className="w-20 rounded border border-slate-300 px-2 py-1.5 font-mono"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      list="instruments-list"
                      value={m.instrumentUse}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMeasurementItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, instrumentUse: val } : row))
                        );
                      }}
                      placeholder="DM"
                      className="w-16 rounded border border-slate-300 px-2 py-1.5 font-mono uppercase"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      value={m.equipmentNo}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMeasurementItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, equipmentNo: val } : row))
                        );
                      }}
                      placeholder="DM-012"
                      className="w-24 rounded border border-slate-300 px-2 py-1.5 font-mono"
                    />
                  </td>
                  <td className="p-1.5 text-center">
                    <button
                      type="button"
                      onClick={() =>
                        setMeasurementItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="rounded p-1.5 text-red-500 hover:bg-red-50"
                      title="Hapus baris"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <datalist id="instruments-list">
            {INSTRUMENTS.map((ins) => (
              <option key={ins} value={ins} />
            ))}
          </datalist>
          <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Custom Nama Cavity (pisahkan koma — opsional)
              </label>
              <input
                value={cavityLabelsText}
                onChange={(e) => setCavityLabelsText(e.target.value)}
                placeholder="Contoh: Cav K13, Cav K14, Cav K15, Cav K16 (kosongkan untuk Cav. 1..N)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex flex-col justify-center gap-2 text-xs font-semibold text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasPartWeight}
                  onChange={(e) => setHasPartWeight(e.target.checked)}
                />
                Aktifkan Part Weight (1 cav &amp; All Cav)
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasBaseAcs}
                  onChange={(e) => setHasBaseAcs(e.target.checked)}
                />
                Aktifkan Appearence (Other) Base ACS
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: APPEARANCE CHECK & MATERIAL IDENTIFICATION (2 COLUMNS) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Appearance Check */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Eye className="h-5 w-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-800">4. Appearance Check</h2>
            </div>
            <button
              type="button"
              onClick={() =>
                setAppearanceItems((prev) => [
                  ...prev,
                  { sortOrder: prev.length + 1, itemNo: String(prev.length + 1), item: "", limit: "Free" },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah
            </button>
          </div>
          <div className="space-y-2">
            {appearanceItems.map((item, idx) => (
              <div key={item.id ?? `app-${idx}`} className="flex items-center gap-2">
                <input
                  value={item.itemNo}
                  onChange={(e) =>
                    setAppearanceItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, itemNo: e.target.value } : r))
                    )
                  }
                  className="w-12 rounded border border-slate-300 px-2 py-1.5 text-center text-xs font-bold"
                />
                <input
                  value={item.item}
                  onChange={(e) =>
                    setAppearanceItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, item: e.target.value } : r))
                    )
                  }
                  placeholder="Item (Flashing, Dented...)"
                  className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  value={item.limit}
                  onChange={(e) =>
                    setAppearanceItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, limit: e.target.value } : r))
                    )
                  }
                  placeholder="Limit (Max 0.05 / Free)"
                  className="w-28 rounded border border-slate-300 px-2 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setAppearanceItems((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded p-1.5 text-red-500 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Material Identification */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-800">5. Material Identification</h2>
            </div>
            <button
              type="button"
              onClick={() =>
                setMaterialItems((prev) => [
                  ...prev,
                  {
                    sortOrder: prev.length + 1,
                    itemNo: String(prev.length + 1),
                    item: "",
                    specification: "",
                  },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah
            </button>
          </div>
          <div className="space-y-2">
            {materialItems.map((item, idx) => (
              <div key={item.id ?? `mat-${idx}`} className="flex items-center gap-2">
                <input
                  value={item.itemNo}
                  onChange={(e) =>
                    setMaterialItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, itemNo: e.target.value } : r))
                    )
                  }
                  className="w-12 rounded border border-slate-300 px-2 py-1.5 text-center text-xs font-bold"
                />
                <input
                  value={item.item}
                  onChange={(e) =>
                    setMaterialItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, item: e.target.value } : r))
                    )
                  }
                  placeholder="Material Name / Grade / Ratio"
                  className="w-40 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  value={item.specification}
                  onChange={(e) =>
                    setMaterialItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, specification: e.target.value } : r))
                    )
                  }
                  placeholder="Spesifikasi standar..."
                  className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setMaterialItems((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded p-1.5 text-red-500 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* SECTION 6: REVISION HISTORY */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-800">6. Revision History</h2>
          </div>
          <button
            type="button"
            onClick={() =>
              setRevisions((prev) => [
                ...prev,
                {
                  sortOrder: prev.length + 1,
                  revNo: String(prev.length).padStart(2, "0"),
                  revDate: "",
                  description: "",
                  by: "",
                },
              ])
            }
            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Revisi
          </button>
        </div>

        <div className="space-y-2">
          {revisions.map((rev, idx) => (
            <div key={`rev-${idx}`} className="grid grid-cols-12 items-center gap-2">
              <input
                value={rev.revNo}
                onChange={(e) =>
                  setRevisions((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, revNo: e.target.value } : r))
                  )
                }
                placeholder="No"
                className="col-span-2 rounded border border-slate-300 px-2 py-1.5 text-center text-xs sm:col-span-1"
              />
              <input
                value={rev.revDate}
                onChange={(e) =>
                  setRevisions((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, revDate: e.target.value } : r))
                  )
                }
                placeholder="Date (20-Jun-24)"
                className="col-span-3 rounded border border-slate-300 px-2 py-1.5 text-xs sm:col-span-2"
              />
              <input
                value={rev.description}
                onChange={(e) =>
                  setRevisions((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r))
                  )
                }
                placeholder="Deskripsi perubahan revisi..."
                className="col-span-5 rounded border border-slate-300 px-2.5 py-1.5 text-xs sm:col-span-6"
              />
              <input
                value={rev.by}
                onChange={(e) =>
                  setRevisions((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, by: e.target.value } : r))
                  )
                }
                placeholder="By"
                className="col-span-1 rounded border border-slate-300 px-2 py-1.5 text-xs sm:col-span-2"
              />
              <button
                type="button"
                onClick={() => setRevisions((prev) => prev.filter((_, i) => i !== idx))}
                className="col-span-1 flex justify-center rounded p-1.5 text-red-500 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Custom Nama Cavity (pisahkan koma — opsional)
              </label>
              <input
                value={cavityLabelsText}
                onChange={(e) => setCavityLabelsText(e.target.value)}
                placeholder="Contoh: Cav K13, Cav K14, Cav K15, Cav K16 (kosongkan untuk Cav. 1..N)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex flex-col justify-center gap-2 text-xs font-semibold text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasPartWeight}
                  onChange={(e) => setHasPartWeight(e.target.checked)}
                />
                Aktifkan Part Weight (1 cav &amp; All Cav)
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasBaseAcs}
                  onChange={(e) => setHasBaseAcs(e.target.checked)}
                />
                Aktifkan Appearence (Other) Base ACS
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: ENGINEERING DEPARTMENT DEFAULT SIGNATURES */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-3">
          <PenLine className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-bold text-slate-800">
            7. Default Engineering Department Approval (Footer Dokumen)
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <SignaturePad
            label="Prepared (Eng)"
            nameValue={engPreparedName}
            signValue={engPreparedSign}
            onNameChange={setEngPreparedName}
            onSignChange={setEngPreparedSign}
            compact
          />
          <SignaturePad
            label="Checked (Eng)"
            nameValue={engCheckedName}
            signValue={engCheckedSign}
            onNameChange={setEngCheckedName}
            onSignChange={setEngCheckedSign}
            compact
          />
          <SignaturePad
            label="Approved (Eng)"
            nameValue={engApprovedName}
            signValue={engApprovedSign}
            onNameChange={setEngApprovedName}
            onSignChange={setEngApprovedSign}
            compact
          />
          <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Custom Nama Cavity (pisahkan koma — opsional)
              </label>
              <input
                value={cavityLabelsText}
                onChange={(e) => setCavityLabelsText(e.target.value)}
                placeholder="Contoh: Cav K13, Cav K14, Cav K15, Cav K16 (kosongkan untuk Cav. 1..N)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex flex-col justify-center gap-2 text-xs font-semibold text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasPartWeight}
                  onChange={(e) => setHasPartWeight(e.target.checked)}
                />
                Aktifkan Part Weight (1 cav &amp; All Cav)
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={hasBaseAcs}
                  onChange={(e) => setHasBaseAcs(e.target.checked)}
                />
                Aktifkan Appearence (Other) Base ACS
              </label>
            </div>
          </div>
        </div>
      </section>

      <div className="flex justify-end gap-3 pt-2">
        <Link
          href="/admin/masters"
          className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Batal
        </Link>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? "Menyimpan..." : "Simpan Master Template"}
        </button>
      </div>
    </form>
  );
}

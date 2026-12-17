"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Box,
  Building2,
  ClipboardPlus,
  Copy,
  Cpu,
  Database,
  Edit3,
  Eye,
  EyeOff,
  FlaskConical,
  Layers,
  Plus,
  Ruler,
  Save,
  Shield,
  Stamp,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
} from "lucide-react";
import {
  MasterCustomerDTO,
  MasterGradeDTO,
  MasterMachineDTO,
  MasterMaterialDTO,
  MasterMoldDTO,
  MasterStampDTO,
  PartTemplateDTO,
  UserDTO,
} from "@/lib/types";
import BackButton from "@/components/BackButton";
import { resolvePartFolderGroup } from "@/lib/partGrouping";
import ImageAssetUploader from "@/components/ImageAssetUploader";
import PartFileImportZone from "@/components/PartFileImportZone";
import SignaturePad from "@/components/SignaturePad";

type TabKey =
  | "parts"
  | "stamps"
  | "materials"
  | "customers"
  | "molds"
  | "grades"
  | "machines"
  | "users";

const TABS: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "parts", label: "Part Name", icon: Box },
  { key: "stamps", label: "Master Stempel", icon: Stamp },
  { key: "materials", label: "Material Ident.", icon: Layers },
  { key: "customers", label: "Model / Customer", icon: Building2 },
  { key: "molds", label: "Mold No.", icon: Wrench },
  { key: "grades", label: "Grade Material", icon: FlaskConical },
  { key: "machines", label: "Machine No.", icon: Cpu },
  { key: "users", label: "User & Approver", icon: Users },
];

export default function AdminMastersPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("parts");
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [parts, setParts] = useState<PartTemplateDTO[]>([]);
  const [materials, setMaterials] = useState<MasterMaterialDTO[]>([]);
  const [customers, setCustomers] = useState<MasterCustomerDTO[]>([]);
  const [molds, setMolds] = useState<MasterMoldDTO[]>([]);
  const [grades, setGrades] = useState<MasterGradeDTO[]>([]);
  const [machines, setMachines] = useState<MasterMachineDTO[]>([]);
  const [stamps, setStamps] = useState<MasterStampDTO[]>([]);
  const [users, setUsers] = useState<UserDTO[]>([]);

  // Stamp form states
  const [stampLabel, setStampLabel] = useState("");
  const [stampCategory, setStampCategory] = useState("GENERAL");
  const [stampImageUrl, setStampImageUrl] = useState<string | null>(null);
  const [uploadingBulkStamps, setUploadingBulkStamps] = useState(false);

  // Inline form states for simple masters
  const [editingId, setEditingId] = useState<string | null>(null);

  // Material form
  const [matName, setMatName] = useState("");
  const [matGrade, setMatGrade] = useState("");
  const [matColor, setMatColor] = useState("");
  const [matRatio, setMatRatio] = useState("V : 100%");

  // Customer form
  const [custName, setCustName] = useState("");
  const [custCode, setCustCode] = useState("");

  // Mold form
  const [moldNo, setMoldNo] = useState("");
  const [moldDesc, setMoldDesc] = useState("");
  const [moldCav, setMoldCav] = useState(4);

  // Grade form
  const [gradeName, setGradeName] = useState("");
  const [resinType, setResinType] = useState("");

  // Machine form
  const [machineNo, setMachineNo] = useState("");
  const [tonnage, setTonnage] = useState("");
  const [location, setLocation] = useState("");

  // User & Approver form
  const [uFullName, setUFullName] = useState("");
  const [uUsername, setUUsername] = useState("");
  const [uPassword, setUPassword] = useState("");
  const [showUPassword, setShowUPassword] = useState(false);
  const [uRole, setURole] = useState<"Admin" | "User">("User");
  const [uPosition, setUPosition] = useState("");
  const [uCanInspect, setUCanInspect] = useState(true);
  const [uCanCheck, setUCanCheck] = useState(false);
  const [uCanApprove, setUCanApprove] = useState(false);
  const [uStampText, setUStampText] = useState("");
  const [uSignUrl, setUSignUrl] = useState<string | null>(null);
  const [uStampUrl, setUStampUrl] = useState<string | null>(null);
  const [uIsActive, setUIsActive] = useState(true);

  const flash = (msg: string) => {
    setErrorMsg(null);
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const resetForms = () => {
    setEditingId(null);
    setMatName("");
    setMatGrade("");
    setMatColor("");
    setMatRatio("V : 100%");
    setCustName("");
    setCustCode("");
    setMoldNo("");
    setMoldDesc("");
    setMoldCav(4);
    setGradeName("");
    setResinType("");
    setMachineNo("");
    setTonnage("");
    setLocation("");
    setStampLabel("");
    setStampCategory("GENERAL");
    setStampImageUrl(null);
    setUFullName("");
    setUUsername("");
    setUPassword("");
    setShowUPassword(false);
    setURole("User");
    setUPosition("");
    setUCanInspect(true);
    setUCanCheck(false);
    setUCanApprove(false);
    setUStampText("");
    setUSignUrl(null);
    setUStampUrl(null);
    setUIsActive(true);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [partsRes, mastersRes, usersRes] = await Promise.all([
        fetch("/api/parts"),
        fetch("/api/masters"),
        fetch("/api/users"),
      ]);
      if (partsRes.ok) setParts(await partsRes.json());
      if (mastersRes.ok) {
        const m = await mastersRes.json();
        setMaterials(m.materials ?? []);
        setCustomers(m.customers ?? []);
        setMolds(m.molds ?? []);
        setGrades(m.grades ?? []);
        setMachines(m.machines ?? []);
        setStamps(m.stamps ?? []);
      }
      if (usersRes.ok) setUsers(await usersRes.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Support deep link like /admin/masters?tab=stamps
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const tabParam = sp.get("tab") as TabKey | null;
      if (tabParam && TABS.some((t) => t.key === tabParam)) {
        setActiveTab(tabParam);
      }
    }
    loadAll();
  }, []);

  const uploadStampImageNormalized = async (file: File): Promise<string> => {
    let uploadFile = file;
    // Convert WebP to transparent PNG via canvas so ExcelJS (.xlsx) also embeds transparency cleanly
    if (file.type === "image/webp" || file.name.toLowerCase().endsWith(".webp")) {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
        const pngBlob: Blob | null = await new Promise((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/png")
        );
        if (pngBlob) {
          const base = file.name.replace(/\.webp$/i, "") || "stamp";
          uploadFile = new File([pngBlob], `${base}.png`, { type: "image/png" });
        }
      }
    }

    const fd = new FormData();
    fd.append("file", uploadFile);
    fd.append("folder", "stamps");
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Gagal upload gambar stempel");
    return String(data.url);
  };

  const handleBulkUploadStamps = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    setUploadingBulkStamps(true);
    setErrorMsg(null);
    let okCount = 0;
    try {
      for (const file of files) {
        const url = await uploadStampImageNormalized(file);
        const rawName = file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[_-]+/g, " ")
          .trim()
          .toUpperCase();
        const label = rawName || "STEMPEL";
        const cat = /\b(NG|HOLD|REJECT)\b/i.test(label)
          ? "NG"
          : /\b(OK|PASS|PASSED|APPROVE)\b/i.test(label)
            ? "OK"
            : "GENERAL";

        const res = await fetch("/api/masters/stamps", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ label, imageUrl: url, category: cat, isActive: true }),
        });
        if (res.ok) okCount++;
      }
      await loadAll();
      flash(`${okCount} gambar stempel berhasil diunggah ke Master Stempel.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal upload massal stempel.");
    } finally {
      setUploadingBulkStamps(false);
    }
  };

  const handleTabSwitch = (t: TabKey) => {
    setActiveTab(t);
    resetForms();
    setErrorMsg(null);
  };

  // Generic master save/delete
  const saveMasterEntity = async (entity: string, payload: Record<string, unknown>) => {
    setErrorMsg(null);
    const url = editingId ? `/api/masters/${entity}/${editingId}` : `/api/masters/${entity}`;
    const method = editingId ? "PUT" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Gagal menyimpan data");
      return;
    }
    resetForms();
    await loadAll();
    flash(editingId ? "Data master berhasil diperbarui" : "Data master berhasil ditambahkan");
  };

  const deleteMasterEntity = async (entity: string, id: string, label: string) => {
    if (!confirm(`Hapus "${label}"?`)) return;
    const res = await fetch(`/api/masters/${entity}/${id}`, { method: "DELETE" });
    if (res.ok) {
      await loadAll();
      flash("Data berhasil dihapus");
    }
  };

  // Part actions
  const duplicatePart = async (part: PartTemplateDTO) => {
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
      await loadAll();
      flash("Template Part berhasil diduplikasi");
    }
  };

  const deletePart = async (part: PartTemplateDTO) => {
    if (!confirm(`Hapus Master Part "${part.partName}" beserta seluruh recordnya?`)) return;
    const res = await fetch(`/api/parts/${part.id}`, { method: "DELETE" });
    if (res.ok) {
      await loadAll();
      flash("Master Part dihapus");
    }
  };

  // User actions
  const saveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!uFullName.trim() || !uUsername.trim() || (!editingId && !uPassword)) {
      setErrorMsg("Nama lengkap, username, dan password (untuk user baru) wajib diisi.");
      return;
    }
    const url = editingId ? `/api/users/${editingId}` : "/api/users";
    const method = editingId ? "PUT" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: uFullName,
        username: uUsername,
        password: uPassword || undefined,
        role: uRole,
        position: uPosition,
        canInspect: uCanInspect,
        canCheck: uCanCheck,
        canApprove: uCanApprove,
        stampText: uStampText,
        signatureUrl: uSignUrl,
        stampUrl: uStampUrl,
        isActive: uIsActive,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Gagal menyimpan user");
      return;
    }
    resetForms();
    await loadAll();
    flash(editingId ? "User diperbarui" : "User baru ditambahkan");
  };

  const deleteUser = async (user: UserDTO) => {
    if (!confirm(`Hapus user "${user.fullName}" (${user.username})?`)) return;
    const res = await fetch(`/api/users/${user.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Gagal menghapus user");
      return;
    }
    await loadAll();
    flash("User berhasil dihapus");
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <BackButton href="/" label="Back" className="mt-0.5" />
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-6 w-6 text-blue-600" />
              <h1 className="text-2xl font-bold text-slate-900">Kelola Master Data (Admin)</h1>
            </div>
            <p className="mt-0.5 text-sm text-slate-500">
              Atur Master Part (17+ item), Material, Customer, Mold, Grade, Mesin, serta User &amp; Approver.
            </p>
          </div>
        </div>

        <Link
          href="/admin/parts/new"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Tambah Master Part Baru
        </Link>
      </div>

      {/* Category Sub-Tabs */}
      <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleTabSwitch(tab.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          ✓ {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      ) : (
        <>
          {/* ================= TAB 1: MASTER PART NAME ================= */}
          {activeTab === "parts" && (
            <div className="space-y-5">
              {/* Drag & Drop Excel / PDF Auto-Import Zone */}
              <PartFileImportZone onImported={loadAll} />

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {parts.map((part) => (
                <div
                  key={part.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  <div className="relative h-36 border-b border-slate-100 bg-slate-50 p-2">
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
                    <span className="absolute top-2 left-2 rounded bg-slate-900/90 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                      {part.registerNo}
                    </span>
                    <span className="absolute top-2 right-2 rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {part.cavityCount} Cav
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{part.partName}</h3>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                        Rev.{part.revisionNo}
                      </span>
                    </div>
                    <p className="font-mono text-xs font-semibold text-blue-700">{part.partNo}</p>
                    <div className="mt-1">
                      <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-900 ring-1 ring-amber-200">
                        Folder: {resolvePartFolderGroup(part)}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">
                      <div>Mold: <strong>{part.moldNo}</strong></div>
                      <div>Color: <strong>{part.color}</strong></div>
                      <div className="col-span-2 truncate">Cust: <strong>{part.modelCustomer}</strong></div>
                      <div className="col-span-2 truncate">Grade: <strong>{part.gradeMaterial}</strong></div>
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Ruler className="h-3.5 w-3.5 text-blue-500" />
                        {part.measurementItems.length} Titik Ukur
                      </span>
                      <span>{part.appearanceItems.length} Appearance</span>
                    </div>
                    <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3">
                      <Link
                        href={`/inspect?partId=${part.id}`}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        <ClipboardPlus className="h-3.5 w-3.5" />
                        Inspeksi
                      </Link>
                      <Link
                        href={`/admin/parts/${part.id}/edit`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </Link>
                      <button
                        type="button"
                        onClick={() => duplicatePart(part)}
                        className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                        title="Duplikat"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePart(part)}
                        className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                        title="Hapus"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              </div>
            </div>
          )}

          {/* ================= TAB 1B: MASTER STEMPEL (RESULT STAMPS) ================= */}
          {activeTab === "stamps" && (
            <div className="space-y-5">
              {/* Form Upload / Edit Stempel */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!stampLabel.trim() || !stampImageUrl) {
                    setErrorMsg("Label stempel dan gambar stempel wajib diisi.");
                    return;
                  }
                  void saveMasterEntity("stamps", {
                    label: stampLabel.trim(),
                    imageUrl: stampImageUrl,
                    category: stampCategory,
                    isActive: true,
                  });
                }}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Stamp className="h-5 w-5 text-blue-600" />
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {editingId ? "Edit Master Stempel" : "Tambah Master Stempel Baru"}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Unggah gambar stempel PNG transparan / JPG / WebP (misal: OK, NG, PASSED, HOLD). Pilihan ini langsung tersedia pada kolom Result di form input.
                      </p>
                    </div>
                  </div>

                  {/* Bulk Multi-Upload Button */}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-indigo-700">
                    <Upload className="h-4 w-4" />
                    {uploadingBulkStamps
                      ? "Mengunggah..."
                      : "+ Upload Banyak Stempel Sekaligus"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      disabled={uploadingBulkStamps}
                      onChange={handleBulkUploadStamps}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                  <div className="space-y-3 md:col-span-5">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Label Stempel *
                      </label>
                      <input
                        required
                        value={stampLabel}
                        onChange={(e) => setStampLabel(e.target.value)}
                        placeholder="Contoh: OK, NG, PASSED, HOLD"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Kategori Label (Opsional)
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {["OK", "NG", "GENERAL"].map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setStampCategory(cat)}
                            className={`rounded-lg border py-1.5 text-xs font-extrabold transition ${
                              stampCategory === cat
                                ? cat === "NG"
                                  ? "border-red-600 bg-red-600 text-white"
                                  : cat === "OK"
                                    ? "border-emerald-600 bg-emerald-600 text-white"
                                    : "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-7">
                    <ImageAssetUploader
                      label="Gambar Stempel (PNG Transparan / JPG / WebP)"
                      folder="stamps"
                      value={stampImageUrl}
                      onChange={setStampImageUrl}
                      helperText="Background transparan PNG dipertahankan di Report Web, PDF, dan Export Excel."
                    />
                  </div>
                </div>

                <div className="mt-4 flex justify-end gap-2">
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForms}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Batal Edit
                    </button>
                  )}
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-blue-700"
                  >
                    <Save className="h-4 w-4" />
                    {editingId ? "Simpan Perubahan Stempel" : "Simpan ke Master Stempel"}
                  </button>
                </div>
              </form>

              {/* Master Stempel Gallery Grid */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="mb-3 text-sm font-extrabold text-slate-900">
                  Daftar Master Stempel ({stamps.length})
                </h3>
                {stamps.length === 0 ? (
                  <div className="rounded-xl border-2 border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                    Belum ada gambar stempel. Unggah 1 atau beberapa gambar stempel di form atas.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {stamps.map((st) => (
                      <div
                        key={st.id}
                        className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                      >
                        <div className="flex h-28 items-center justify-center bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:12px_12px] p-3">
                          <img
                            src={st.imageUrl}
                            alt={st.label}
                            className="max-h-20 max-w-full object-contain"
                          />
                        </div>
                        <div className="space-y-2 border-t border-slate-100 p-2.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-extrabold text-slate-900">
                              {st.label}
                            </span>
                            {st.category && (
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                                  st.category === "NG"
                                    ? "bg-red-100 text-red-700"
                                    : st.category === "OK"
                                      ? "bg-emerald-100 text-emerald-700"
                                      : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {st.category}
                              </span>
                            )}
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(st.id);
                                setStampLabel(st.label);
                                setStampCategory(st.category || "GENERAL");
                                setStampImageUrl(st.imageUrl);
                              }}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMasterEntity("stamps", st.id, st.label)}
                              className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-600 hover:bg-red-100"
                              title="Hapus Stempel"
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
            </div>
          )}

          {/* ================= TAB 2: MASTER MATERIAL IDENTIFICATION ================= */}
          {activeTab === "materials" && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveMasterEntity("materials", {
                    materialName: matName,
                    grade: matGrade,
                    color: matColor,
                    mixingRatio: matRatio,
                  });
                }}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingId ? "Edit Material Identification" : "Tambah Material Identification"}
                  </h2>
                  {editingId && (
                    <button type="button" onClick={resetForms} className="text-xs text-slate-500">
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <input
                  required
                  value={matName}
                  onChange={(e) => setMatName(e.target.value)}
                  placeholder="Material Name (misal: DURACON)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  value={matGrade}
                  onChange={(e) => setMatGrade(e.target.value)}
                  placeholder="Grade (misal: M90-44)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  value={matColor}
                  onChange={(e) => setMatColor(e.target.value)}
                  placeholder="Color (misal: NATURAL / BLACK)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  value={matRatio}
                  onChange={(e) => setMatRatio(e.target.value)}
                  placeholder="Material Mixing Ratio (misal: V : 100%)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Save className="h-4 w-4" />
                  {editingId ? "Simpan Perubahan" : "Tambah Material"}
                </button>
              </form>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Material Name</th>
                      <th className="py-2">Grade</th>
                      <th className="py-2">Color</th>
                      <th className="py-2">Mixing Ratio</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {materials.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 font-bold text-slate-900">{m.materialName}</td>
                        <td className="py-2.5 font-mono">{m.grade}</td>
                        <td className="py-2.5">{m.color}</td>
                        <td className="py-2.5">{m.mixingRatio}</td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(m.id);
                                setMatName(m.materialName);
                                setMatGrade(m.grade);
                                setMatColor(m.color);
                                setMatRatio(m.mixingRatio);
                              }}
                              className="rounded border border-slate-200 p-1.5 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMasterEntity("materials", m.id, m.materialName)}
                              className="rounded border border-red-200 bg-red-50 p-1.5 text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB 3: MASTER MODEL / CUSTOMER ================= */}
          {activeTab === "customers" && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveMasterEntity("customers", { name: custName, code: custCode });
                }}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingId ? "Edit Model / Customer" : "Tambah Model / Customer"}
                  </h2>
                  {editingId && (
                    <button type="button" onClick={resetForms}>
                      <X className="h-4 w-4 text-slate-500" />
                    </button>
                  )}
                </div>
                <input
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="Nama Model / Customer (misal: TILT MECHA / JKEI)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={custCode}
                  onChange={(e) => setCustCode(e.target.value)}
                  placeholder="Kode Customer (opsional)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Save className="h-4 w-4" />
                  {editingId ? "Simpan Perubahan" : "Tambah Customer"}
                </button>
              </form>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Model / Customer</th>
                      <th className="py-2">Kode</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 font-bold text-slate-900">{c.name}</td>
                        <td className="py-2.5 font-mono text-slate-600">{c.code || "-"}</td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(c.id);
                                setCustName(c.name);
                                setCustCode(c.code || "");
                              }}
                              className="rounded border border-slate-200 p-1.5 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMasterEntity("customers", c.id, c.name)}
                              className="rounded border border-red-200 bg-red-50 p-1.5 text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB 4: MASTER MOLD NO. ================= */}
          {activeTab === "molds" && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveMasterEntity("molds", {
                    moldNo,
                    description: moldDesc,
                    defaultCavity: moldCav,
                  });
                }}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingId ? "Edit Mold No." : "Tambah Mold No."}
                  </h2>
                  {editingId && (
                    <button type="button" onClick={resetForms}>
                      <X className="h-4 w-4 text-slate-500" />
                    </button>
                  )}
                </div>
                <input
                  required
                  value={moldNo}
                  onChange={(e) => setMoldNo(e.target.value)}
                  placeholder="Nomor Mold (misal: JV-K167)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
                <input
                  value={moldDesc}
                  onChange={(e) => setMoldDesc(e.target.value)}
                  placeholder="Deskripsi Mold (opsional)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Default Cavity
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={moldCav}
                    onChange={(e) => setMoldCav(Number(e.target.value) || 4)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Save className="h-4 w-4" />
                  {editingId ? "Simpan Perubahan" : "Tambah Mold"}
                </button>
              </form>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Mold No.</th>
                      <th className="py-2">Default Cavity</th>
                      <th className="py-2">Deskripsi</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {molds.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 font-mono font-bold text-slate-900">{m.moldNo}</td>
                        <td className="py-2.5">{m.defaultCavity} Cavity</td>
                        <td className="py-2.5 text-slate-600">{m.description || "-"}</td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(m.id);
                                setMoldNo(m.moldNo);
                                setMoldDesc(m.description || "");
                                setMoldCav(m.defaultCavity);
                              }}
                              className="rounded border border-slate-200 p-1.5 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMasterEntity("molds", m.id, m.moldNo)}
                              className="rounded border border-red-200 bg-red-50 p-1.5 text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB 5: MASTER GRADE MATERIAL ================= */}
          {activeTab === "grades" && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveMasterEntity("grades", { gradeName, resinType });
                }}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingId ? "Edit Grade Material" : "Tambah Grade Material"}
                  </h2>
                  {editingId && (
                    <button type="button" onClick={resetForms}>
                      <X className="h-4 w-4 text-slate-500" />
                    </button>
                  )}
                </div>
                <input
                  required
                  value={gradeName}
                  onChange={(e) => setGradeName(e.target.value)}
                  placeholder="Grade Material (misal: DURACON M90-44)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={resinType}
                  onChange={(e) => setResinType(e.target.value)}
                  placeholder="Jenis Resin (misal: POM / PA66 / PBT)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Save className="h-4 w-4" />
                  {editingId ? "Simpan Perubahan" : "Tambah Grade"}
                </button>
              </form>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Grade Material</th>
                      <th className="py-2">Jenis Resin</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {grades.map((g) => (
                      <tr key={g.id}>
                        <td className="py-2.5 font-bold text-slate-900">{g.gradeName}</td>
                        <td className="py-2.5 text-slate-600">{g.resinType || "-"}</td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(g.id);
                                setGradeName(g.gradeName);
                                setResinType(g.resinType || "");
                              }}
                              className="rounded border border-slate-200 p-1.5 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMasterEntity("grades", g.id, g.gradeName)}
                              className="rounded border border-red-200 bg-red-50 p-1.5 text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB 6: MASTER MACHINE NO. ================= */}
          {activeTab === "machines" && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveMasterEntity("machines", { machineNo, tonnage, location });
                }}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingId ? "Edit Machine No." : "Tambah Machine No."}
                  </h2>
                  {editingId && (
                    <button type="button" onClick={resetForms}>
                      <X className="h-4 w-4 text-slate-500" />
                    </button>
                  )}
                </div>
                <input
                  required
                  value={machineNo}
                  onChange={(e) => setMachineNo(e.target.value)}
                  placeholder="Nomor Mesin (misal: INJ-01)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
                <input
                  value={tonnage}
                  onChange={(e) => setTonnage(e.target.value)}
                  placeholder="Tonnage (misal: 150T)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Lokasi / Line (misal: Line A)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Save className="h-4 w-4" />
                  {editingId ? "Simpan Perubahan" : "Tambah Mesin"}
                </button>
              </form>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Machine No.</th>
                      <th className="py-2">Tonnage</th>
                      <th className="py-2">Lokasi</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {machines.map((mc) => (
                      <tr key={mc.id}>
                        <td className="py-2.5 font-mono font-bold text-slate-900">{mc.machineNo}</td>
                        <td className="py-2.5">{mc.tonnage || "-"}</td>
                        <td className="py-2.5 text-slate-600">{mc.location || "-"}</td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(mc.id);
                                setMachineNo(mc.machineNo);
                                setTonnage(mc.tonnage || "");
                                setLocation(mc.location || "");
                              }}
                              className="rounded border border-slate-200 p-1.5 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMasterEntity("machines", mc.id, mc.machineNo)}
                              className="rounded border border-red-200 bg-red-50 p-1.5 text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB 7: MASTER USER & APPROVER ================= */}
          {activeTab === "users" && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <form
                onSubmit={saveUser}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingId ? "Edit User & Approver" : "Tambah User & Approver"}
                  </h2>
                  {editingId && (
                    <button type="button" onClick={resetForms}>
                      <X className="h-4 w-4 text-slate-500" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Nama Lengkap *
                    </label>
                    <input
                      required
                      value={uFullName}
                      onChange={(e) => setUFullName(e.target.value)}
                      placeholder="Nama Lengkap"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Username (ID Login) *
                    </label>
                    <input
                      required
                      value={uUsername}
                      onChange={(e) => setUUsername(e.target.value.replace(/\s+/g, ""))}
                      placeholder="contoh: operator01"
                      autoCapitalize="none"
                      autoCorrect="off"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      ID unik untuk masuk aplikasi Web &amp; APK (tanpa spasi)
                    </p>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Role *
                    </label>
                    <select
                      value={uRole}
                      onChange={(e) => setURole(e.target.value as "Admin" | "User")}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                    >
                      <option value="User">User (Operator)</option>
                      <option value="Admin">Admin (Full Access)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Password {editingId ? "(kosongkan jika tidak diubah)" : "*"}
                  </label>
                  <div className="relative">
                    <input
                      type={showUPassword ? "text" : "password"}
                      required={!editingId}
                      value={uPassword}
                      onChange={(e) => setUPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-slate-300 py-2 pr-10 pl-3 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowUPassword((v) => !v)}
                      className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-500 hover:bg-slate-100"
                      title={showUPassword ? "Sembunyikan password" : "Tampilkan password"}
                    >
                      {showUPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Jabatan
                    </label>
                    <input
                      value={uPosition}
                      onChange={(e) => setUPosition(e.target.value)}
                      placeholder="QC Inspector / Leader / QA"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Teks Stempel
                    </label>
                    <input
                      value={uStampText}
                      onChange={(e) => setUStampText(e.target.value)}
                      placeholder="KEPI | QC | LIA"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-2 text-xs font-bold text-slate-700">
                    Tampilkan pada Dropdown Approval Form Inspeksi:
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-700">
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={uCanInspect}
                        onChange={(e) => setUCanInspect(e.target.checked)}
                      />
                      Inspected by
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={uCanCheck}
                        onChange={(e) => setUCanCheck(e.target.checked)}
                      />
                      Checked by
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={uCanApprove}
                        onChange={(e) => setUCanApprove(e.target.checked)}
                      />
                      Approved by
                    </label>
                  </div>
                  <div className="mt-2.5 border-t border-slate-200 pt-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <input
                        type="checkbox"
                        checked={uIsActive}
                        onChange={(e) => setUIsActive(e.target.checked)}
                      />
                      Akun Aktif (Dapat Login &amp; Muncul di Dropdown Approval)
                    </label>
                  </div>
                </div>

                <SignaturePad
                  label="Gambar Tanda Tangan User (Upload PNG/JPG atau Gores)"
                  nameValue={uFullName}
                  signValue={uSignUrl}
                  onNameChange={setUFullName}
                  onSignChange={setUSignUrl}
                  compact
                />

                <ImageAssetUploader
                  label="Gambar Stempel User (PNG Transparan / JPG)"
                  helperText="Otomatis digunakan pada kolom Result Before/After & Approval saat user ini login/dipilih"
                  folder="stamps"
                  value={uStampUrl}
                  onChange={setUStampUrl}
                  compact
                />

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Save className="h-4 w-4" />
                  {editingId ? "Simpan Perubahan User" : "Tambah User"}
                </button>
              </form>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-7">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Nama / Username</th>
                      <th className="py-2">Role</th>
                      <th className="py-2">Hak Approval</th>
                      <th className="py-2">TTD / Stempel</th>
                      <th className="py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id} className={!u.isActive ? "bg-slate-50/80 opacity-65" : ""}>
                        <td className="py-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900">{u.fullName}</span>
                            {!u.isActive && (
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">
                                NON-AKTIF
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-800">
                              ID: {u.username}
                            </span>
                            {u.position && <span>• {u.position}</span>}
                          </div>
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              u.role === "Admin"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {u.role === "Admin" && <Shield className="h-3 w-3" />}
                            {u.role}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {u.canInspect && (
                              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                                Inspect
                              </span>
                            )}
                            {u.canCheck && (
                              <span className="rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700">
                                Check
                              </span>
                            )}
                            {u.canApprove && (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Approve
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5">
                          <div className="flex items-center gap-2">
                            {u.signatureUrl && (
                              <img
                                src={u.signatureUrl}
                                alt="TTD"
                                title="Tanda Tangan"
                                className="h-7 max-w-16 rounded border border-slate-200 bg-slate-50 object-contain p-0.5"
                              />
                            )}
                            {u.stampUrl && (
                              <img
                                src={u.stampUrl}
                                alt="Stempel"
                                title="Stempel"
                                className="h-7 max-w-16 rounded border border-blue-200 bg-blue-50/40 object-contain p-0.5"
                              />
                            )}
                            {!u.signatureUrl && !u.stampUrl && (
                              <span className="text-[10px] italic text-slate-400">Belum diunggah</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(u.id);
                                setUFullName(u.fullName);
                                setUUsername(u.username);
                                setUPassword("");
                                setURole(u.role === "Admin" ? "Admin" : "User");
                                setUPosition(u.position || "");
                                setUCanInspect(u.canInspect);
                                setUCanCheck(u.canCheck);
                                setUCanApprove(u.canApprove);
                                setUStampText(u.stampText || "");
                                setUSignUrl(u.signatureUrl || null);
                                setUStampUrl(u.stampUrl || null);
                                setUIsActive(u.isActive);
                              }}
                              className="rounded border border-slate-200 p-1.5 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteUser(u)}
                              className="rounded border border-red-200 bg-red-50 p-1.5 text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

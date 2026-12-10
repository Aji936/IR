"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Save, Shield, User as UserIcon } from "lucide-react";
import BackButton from "@/components/BackButton";
import ImageAssetUploader from "@/components/ImageAssetUploader";
import SignaturePad from "@/components/SignaturePad";
import { UserDTO } from "@/lib/types";

export default function UserProfilePage() {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [position, setPosition] = useState("");
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [stampUrl, setStampUrl] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) {
          setUser(data.user);
          setFullName(data.user.fullName || "");
          setPosition(data.user.position || "");
          setSignatureUrl(data.user.signatureUrl || null);
          setStampUrl(data.user.stampUrl || null);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          position,
          signatureUrl,
          stampUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal menyimpan profil");
        return;
      }
      setUser(data.user);
      setSavedMsg("Tanda tangan & stempel berhasil disimpan ke akun Anda!");
    } catch {
      setErrorMsg("Kesalahan jaringan saat menyimpan profil");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BackButton href="/" label="Back" />
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Profil User — Tanda Tangan &amp; Stempel Digital
            </h1>
            <p className="text-xs text-slate-500">
              Unggah gambar tanda tangan dan stempel asli Anda (PNG/JPG transparan). Gambar otomatis digunakan saat input &amp; approval tanpa perlu upload ulang.
            </p>
          </div>
        </div>
      </div>

      {user && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              {user.role === "Admin" ? <Shield className="h-5 w-5" /> : <UserIcon className="h-5 w-5" />}
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">{user.fullName}</div>
              <div className="font-mono text-xs text-slate-500">
                ID Login: <strong>{user.username}</strong> • Role: <strong>{user.role}</strong>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            {user.canInspect && <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-blue-700">Inspected by</span>}
            {user.canCheck && <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-purple-700">Checked by</span>}
            {user.canApprove && <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-700">Approved by</span>}
          </div>
        </div>
      )}

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Nama Lengkap</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">Jabatan</label>
            <input
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              placeholder="QC Inspector / Leader / QA"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <SignaturePad
          label="Tanda Tangan Digital (Upload PNG/JPG atau Gores di Layar)"
          nameValue={fullName}
          signValue={signatureUrl}
          onNameChange={setFullName}
          onSignChange={setSignatureUrl}
        />

        <ImageAssetUploader
          label="Gambar Stempel Resmi User (Untuk Result Before / After & Approval)"
          helperText="Format PNG (background transparan) atau JPG. Hanya gambar yang diunggah di sini yang akan ditampilkan sebagai stempel."
          folder="stamps"
          value={stampUrl}
          onChange={setStampUrl}
        />

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "Menyimpan..." : "Simpan Tanda Tangan & Stempel"}
          </button>
        </div>
      </form>
    </div>
  );
}

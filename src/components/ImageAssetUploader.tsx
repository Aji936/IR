"use client";

import React, { useState } from "react";
import { Eraser, Image as ImageIcon, Upload } from "lucide-react";

interface ImageAssetUploaderProps {
  label: string;
  helperText?: string;
  folder: "signatures" | "stamps";
  value: string | null | undefined;
  onChange: (url: string | null) => void;
  compact?: boolean;
}

export default function ImageAssetUploader({
  label,
  helperText,
  folder,
  value,
  onChange,
  compact = false,
}: ImageAssetUploaderProps) {
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", folder);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (res.ok && data.url) {
        onChange(data.url);
      } else {
        alert(data.error || "Gagal mengunggah gambar");
      }
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-slate-800">{label}</div>
          {helperText && <div className="text-[10px] text-slate-500">{helperText}</div>}
        </div>
        <div className="flex items-center gap-1.5">
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-blue-700">
            <Upload className="h-3.5 w-3.5" />
            {uploading ? "Uploading..." : "Upload PNG/JPG"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              className="hidden"
              onChange={handleUpload}
            />
          </label>
          {value && (
            <button
              type="button"
              onClick={() => onChange(null)}
              title="Hapus gambar"
              className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Checkerboard preview so transparent PNG backgrounds are clearly visible */}
      <div
        className={`flex items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 p-2 ${
          compact ? "h-16" : "h-24"
        }`}
        style={{
          backgroundImage:
            "linear-gradient(45deg, #f1f5f9 25%, transparent 25%), linear-gradient(-45deg, #f1f5f9 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f1f5f9 75%), linear-gradient(-45deg, transparent 75%, #f1f5f9 75%)",
          backgroundSize: "12px 12px",
          backgroundPosition: "0 0, 0 6px, 6px -6px, -6px 0px",
          backgroundColor: "#ffffff",
        }}
      >
        {value ? (
          <img
            src={value}
            alt={label}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <ImageIcon className="h-4 w-4" />
            <span>Belum ada gambar diunggah (PNG transparan disarankan)</span>
          </div>
        )}
      </div>
    </div>
  );
}

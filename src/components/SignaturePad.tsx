"use client";

import React, { useRef, useState } from "react";
import { Eraser, PenTool, Upload, Check } from "lucide-react";

interface SignaturePadProps {
  label: string;
  nameValue: string;
  signValue: string | null | undefined;
  onNameChange: (name: string) => void;
  onSignChange: (sign: string | null) => void;
  compact?: boolean;
}

export default function SignaturePad({
  label,
  nameValue,
  signValue,
  onNameChange,
  onSignChange,
  compact = false,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawingMode, setDrawingMode] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [uploading, setUploading] = useState(false);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    setIsDrawing(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const saveCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    onSignChange(dataUrl);
    setDrawingMode(false);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "signatures");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (res.ok && data.url) {
        onSignChange(data.url);
      } else {
        alert(data.error || "Gagal upload tanda tangan");
      }
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-600">{label}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDrawingMode((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
          >
            <PenTool className="h-3 w-3" />
            {drawingMode ? "Tutup Pad" : "Tanda Tangan"}
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100">
            <Upload className="h-3 w-3" />
            {uploading ? "..." : "Upload"}
            <input type="file" accept="image/*" className="hidden" onChange={handleUploadFile} />
          </label>
          {signValue && (
            <button
              type="button"
              onClick={() => onSignChange(null)}
              className="rounded-md border border-red-200 bg-red-50 px-1.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-100"
              title="Hapus tanda tangan"
            >
              <Eraser className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Name Input */}
      <input
        type="text"
        value={nameValue}
        onChange={(e) => onNameChange(e.target.value)}
        placeholder={`Nama ${label}...`}
        className="mb-2 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
      />

      {/* Drawing Canvas */}
      {drawingMode ? (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-lg border-2 border-dashed border-blue-300 bg-slate-50">
            <canvas
              ref={canvasRef}
              width={420}
              height={140}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="h-28 w-full touch-none cursor-crosshair bg-white"
            />
            <span className="pointer-events-none absolute right-2 bottom-1 text-[10px] text-slate-400">
              Goreskan tanda tangan di sini
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={clearCanvas}
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Ulangi
            </button>
            <button
              type="button"
              onClick={saveCanvas}
              className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Check className="h-3.5 w-3.5" />
              Simpan TTD
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50/70 ${
            compact ? "h-14" : "h-16"
          }`}
        >
          {signValue ? (
            <img
              src={signValue}
              alt={`Signature ${label}`}
              className="max-h-full max-w-full object-contain p-1"
            />
          ) : (
            <span className="text-[11px] italic text-slate-400">Belum ada tanda tangan</span>
          )}
        </div>
      )}
    </div>
  );
}

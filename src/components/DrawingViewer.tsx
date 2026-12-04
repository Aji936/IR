"use client";

import React, { useRef, useState } from "react";
import { Maximize2, ZoomIn, ZoomOut, RotateCcw, X } from "lucide-react";

interface DrawingViewerProps {
  src: string | null | undefined;
  specSrc?: string | null | undefined;
  title: string;
}

export default function DrawingViewer({ src, specSrc, title }: DrawingViewerProps) {
  const [open, setOpen] = useState(false);
  const [activeSrc, setActiveSrc] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const pinchStartDist = useRef<number | null>(null);
  const pinchStartScale = useRef<number>(1);

  const openViewer = (imgUrl: string) => {
    setActiveSrc(imgUrl);
    setScale(1);
    setOpen(true);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDist.current = Math.hypot(dx, dy);
      pinchStartScale.current = scale;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDist.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const next = Math.min(4, Math.max(0.75, +(pinchStartScale.current * (dist / pinchStartDist.current)).toFixed(2)));
      setScale(next);
    }
  };

  const handleTouchEnd = () => {
    pinchStartDist.current = null;
  };

  if (!src && !specSrc) {
    return (
      <div className="flex h-40 flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-center text-sm text-slate-400">
        <span>Belum ada gambar Check Point untuk part ini</span>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-1.5">
          <span className="text-xs font-semibold text-slate-600">
            Check Point Drawing — {title}
          </span>
          {src && (
            <button
              type="button"
              onClick={() => openViewer(src)}
              className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Zoom / Pinch
            </button>
          )}
        </div>

        <div className="space-y-2 bg-white p-2">
          {src && (
            <div onClick={() => openViewer(src)} className="cursor-zoom-in">
              <img
                src={src}
                alt={`Check point drawing ${title}`}
                className="mx-auto max-h-60 w-full object-contain"
              />
            </div>
          )}
          {specSrc && (
            <div
              onClick={() => openViewer(specSrc)}
              className="cursor-zoom-in border-t border-dashed border-slate-200 pt-2"
            >
              <div className="mb-1 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Gear Specification &amp; Notes (Tap untuk Zoom)
              </div>
              <img
                src={specSrc}
                alt={`Specification table ${title}`}
                className="mx-auto max-h-52 w-full object-contain"
              />
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Pinch-Zoom Lightbox */}
      {open && activeSrc && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold">{title}</span>
              {src && specSrc && (
                <div className="flex rounded-lg bg-slate-800 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSrc(src);
                      setScale(1);
                    }}
                    className={`rounded px-2 py-1 font-semibold ${
                      activeSrc === src ? "bg-blue-600 text-white" : "text-slate-300"
                    }`}
                  >
                    Drawing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSrc(specSrc);
                      setScale(1);
                    }}
                    className={`rounded px-2 py-1 font-semibold ${
                      activeSrc === specSrc ? "bg-blue-600 text-white" : "text-slate-300"
                    }`}
                  >
                    Gear Spec
                  </button>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setScale((s) => Math.max(0.75, +(s - 0.25).toFixed(2)))}
                className="rounded-lg bg-slate-800 p-2 hover:bg-slate-700"
                title="Perkecil"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="min-w-12 text-center font-mono text-xs">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setScale((s) => Math.min(4, +(s + 0.25).toFixed(2)))}
                className="rounded-lg bg-slate-800 p-2 hover:bg-slate-700"
                title="Perbesar"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setScale(1)}
                className="rounded-lg bg-slate-800 p-2 hover:bg-slate-700"
                title="Reset"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="ml-1 rounded-lg bg-red-600 p-2 hover:bg-red-700"
                title="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 overflow-auto p-4"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <div className="flex min-h-full min-w-full items-center justify-center">
              <img
                src={activeSrc}
                alt={title}
                style={{
                  transform: `scale(${scale})`,
                  transformOrigin: "center center",
                }}
                className="max-h-[82vh] max-w-[95vw] rounded bg-white p-2 shadow-2xl transition-transform"
              />
            </div>
          </div>
          <div className="border-t border-slate-800 py-2 text-center text-xs text-slate-400">
            Pinch 2 jari atau gunakan tombol + / - untuk memperbesar titik ukur
          </div>
        </div>
      )}
    </>
  );
}

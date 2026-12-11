"use client";

import { Capacitor, registerPlugin } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

interface NativeFileOpenerPlugin {
  saveAndOpen(options: {
    base64: string;
    filename: string;
    mimeType: string;
  }): Promise<{
    opened: boolean;
    savedToDownloads: boolean;
    usedShareFallback?: boolean;
    filename: string;
    path: string;
  }>;
}

const NativeFileOpener = registerPlugin<NativeFileOpenerPlugin>("NativeFileOpener");

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 8192;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function extractFilenameFromHeader(
  header: string | null,
  fallback: string
): string {
  if (!header) return fallback;
  const utf8Match = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const simpleMatch = header.match(/filename="?([^";]+)"?/i);
  if (simpleMatch?.[1]) {
    return simpleMatch[1].trim();
  }
  return fallback;
}

export function isNativeMobileApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function downloadAndOpenReportFile(params: {
  url: string;
  fallbackFilename: string;
  mimeType: string;
}): Promise<{ filename: string; mode: "native" | "share" | "web"; savedToDownloads?: boolean }> {
  const res = await fetch(params.url, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) {
    let errMsg = `Gagal mengunduh file (HTTP ${res.status})`;
    try {
      const json = await res.json();
      if (json?.error) errMsg = String(json.error);
    } catch {
      // ignore non-json error body
    }
    throw new Error(errMsg);
  }

  const filename = extractFilenameFromHeader(
    res.headers.get("content-disposition"),
    params.fallbackFilename
  );
  const buffer = await res.arrayBuffer();

  if (isNativeMobileApp()) {
    const base64 = arrayBufferToBase64(buffer);

    // Primary: Custom NativeFileOpener (saves to Downloads + opens directly via FileProvider ACTION_VIEW)
    try {
      const result = await NativeFileOpener.saveAndOpen({
        base64,
        filename,
        mimeType: params.mimeType,
      });
      return {
        filename: result.filename || filename,
        mode: "native",
        savedToDownloads: result.savedToDownloads,
      };
    } catch {
      // Fallback: Official @capacitor/filesystem + @capacitor/share
      const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
      const written = await Filesystem.writeFile({
        path: safeName,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });
      await Share.share({
        title: filename,
        text: `Inspection Record — ${filename}`,
        files: [written.uri],
        dialogTitle: `Buka / Bagikan ${filename}`,
      });
      return { filename, mode: "share", savedToDownloads: false };
    }
  }

  // Standard Web Browser download (Desktop & Mobile Browser)
  const blob = new Blob([buffer], { type: params.mimeType });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  }, 1500);

  return { filename, mode: "web" };
}

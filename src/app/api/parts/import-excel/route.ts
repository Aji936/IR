import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { requireApiAdmin } from "@/lib/auth";
import { importExcelBufferAsMasterParts } from "@/lib/excelMasterParser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SIZE_BYTES = 25 * 1024 * 1024; // 25MB

export async function POST(req: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "File Excel (.xlsx) tidak ditemukan pada permintaan." },
        { status: 400 }
      );
    }

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file melebihi batas maksimal 25MB." },
        { status: 400 }
      );
    }

    const origName = file.name || "template.xlsx";
    const ext = path.extname(origName).toLowerCase();

    if (ext === ".xls") {
      return NextResponse.json(
        {
          error:
            "Format lama .xls (Excel 97-2003) belum mendukung ekstraksi gambar teknik otomatis. Silakan simpan ulang (Save As) sebagai .xlsx lalu drag & drop kembali.",
        },
        { status: 400 }
      );
    }

    if (ext !== ".xlsx") {
      return NextResponse.json(
        { error: "Hanya file Excel (.xlsx) yang didukung oleh endpoint ini." },
        { status: 400 }
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const items = await importExcelBufferAsMasterParts(buf, origName);

    if (items.length === 0) {
      return NextResponse.json(
        {
          error:
            "Tidak ditemukan worksheet template Inspection Record yang valid di dalam file Excel tersebut.",
        },
        { status: 400 }
      );
    }

    const createdCount = items.filter((i) => i.action === "CREATED").length;
    const updatedCount = items.filter((i) => i.action === "UPDATED").length;

    return NextResponse.json(
      {
        ok: true,
        fileName: origName,
        totalSheets: items.length,
        createdCount,
        updatedCount,
        items,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/parts/import-excel error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Gagal memproses file Excel: ${err.message}`
            : "Terjadi kesalahan saat membaca file Excel.",
      },
      { status: 500 }
    );
  }
}

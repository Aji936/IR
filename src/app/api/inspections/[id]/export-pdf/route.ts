import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs";
import os from "os";
import path from "path";
import { prisma } from "@/lib/prisma";
import { signPrintToken } from "@/lib/session-token";

const execFileAsync = promisify(execFile);

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function findChromiumExecutable(): string | null {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter(Boolean) as string[];

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const record = await prisma.inspectionRecord.findUnique({
    where: { id },
    include: {
      part: {
        select: { partName: true, partNo: true, registerNo: true },
      },
    },
  });

  if (!record) {
    return NextResponse.json({ error: "Inspection record not found" }, { status: 404 });
  }

  const browserExe = findChromiumExecutable();
  if (!browserExe) {
    return NextResponse.json(
      { error: "Headless browser (Edge/Chrome) tidak ditemukan di server untuk membuat PDF." },
      { status: 500 }
    );
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ir-pdf-"));
  const outPdfPath = path.join(tmpDir, `report-${id}.pdf`);
  const userDataDir = path.join(tmpDir, "profile");

  try {
    const printToken = await signPrintToken(id);
    const port = process.env.PORT || "3000";

    // Forward active ReportSetting query params to SSR page
    const forwardParams = new URLSearchParams();
    forwardParams.set("pdfMode", "1");
    forwardParams.set("printToken", printToken);
    for (const key of [
      "printScale",
      "marginTop",
      "marginBottom",
      "marginLeft",
      "marginRight",
      "drawingHeightMm",
      "tableFontSize",
      "rowHeightPx",
      "checkedColWidth",
    ]) {
      const val = req.nextUrl.searchParams.get(key);
      if (val !== null && val !== "") {
        forwardParams.set(key, val);
      }
    }

    const targetUrl = `http://127.0.0.1:${port}/inspections/${encodeURIComponent(id)}?${forwardParams.toString()}`;

    await execFileAsync(
      browserExe,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-extensions",
        "--no-first-run",
        `--user-data-dir=${userDataDir}`,
        "--run-all-compositor-stages-before-draw",
        "--virtual-time-budget=6000",
        "--no-pdf-header-footer",
        `--print-to-pdf=${outPdfPath}`,
        targetUrl,
      ],
      { timeout: 30_000, windowsHide: true }
    );

    if (!fs.existsSync(outPdfPath)) {
      return NextResponse.json({ error: "Gagal menghasilkan file PDF" }, { status: 500 });
    }

    const pdfBytes = fs.readFileSync(outPdfPath);
    const safePart = (record.part.partName || "Report")
      .replace(/[^A-Za-z0-9_-]+/g, "_")
      .slice(0, 40);
    const safeDate = (record.inspectionDate || "date").replace(/[^0-9-]+/g, "");
    const fileName = `Inspection-Record-${safePart}-${safeDate}.pdf`;

    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/inspections/[id]/export-pdf error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat membuat PDF di server." },
      { status: 500 }
    );
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors
    }
  }
}

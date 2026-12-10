import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { DEFAULT_REPORT_SETTING, sanitizeReportSetting } from "@/lib/reportSettings";

export async function GET() {
  try {
    const row = await prisma.reportSetting.findUnique({ where: { id: "default" } });
    if (!row) {
      return NextResponse.json(DEFAULT_REPORT_SETTING);
    }
    return NextResponse.json(sanitizeReportSetting(row));
  } catch (err) {
    console.error("GET /api/report-settings error:", err);
    return NextResponse.json(DEFAULT_REPORT_SETTING);
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const clean = body?.reset ? { ...DEFAULT_REPORT_SETTING } : sanitizeReportSetting(body);

    const saved = await prisma.reportSetting.upsert({
      where: { id: "default" },
      update: clean,
      create: { id: "default", ...clean },
    });

    return NextResponse.json(sanitizeReportSetting(saved));
  } catch (err) {
    console.error("PUT /api/report-settings error:", err);
    return NextResponse.json({ error: "Gagal menyimpan pengaturan report" }, { status: 500 });
  }
}

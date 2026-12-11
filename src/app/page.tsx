import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import QuickExportButton from "@/components/QuickExportButton";
import {
  CheckCircle2,
  ClipboardPlus,
  Database,
  FileSpreadsheet,
  Printer,
  ShieldCheck,
  XCircle,
  ArrowRight,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [user, parts, recentInspections, totalInspections, okCount, ngCount] = await Promise.all([
    getCurrentUser(),
    prisma.partTemplate.findMany({
      orderBy: [{ partName: "asc" }],
      include: {
        _count: { select: { inspections: true, measurementItems: true } },
      },
    }),
    prisma.inspectionRecord.findMany({
      take: 6,
      orderBy: [{ createdAt: "desc" }],
      include: {
        part: {
          select: {
            partName: true,
            partNo: true,
            registerNo: true,
            moldNo: true,
          },
        },
      },
    }),
    prisma.inspectionRecord.count(),
    prisma.inspectionRecord.count({ where: { overallResult: "OK" } }),
    prisma.inspectionRecord.count({ where: { overallResult: "NG" } }),
  ]);

  const passRate = totalInspections > 0 ? Math.round((okCount / totalInspections) * 100) : 100;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6">
      {/* HERO BANNER */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 p-6 text-white shadow-lg sm:p-8">
        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/20 px-3 py-1 text-xs font-semibold text-blue-200 ring-1 ring-blue-400/30">
              <ShieldCheck className="h-3.5 w-3.5" />
              Injection Molding &amp; QA-QC Digitalization
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              INSPECTION RECORD — Master Template Dinamis
            </h1>
            <p className="text-sm text-slate-300">
              Input inspeksi cepat langsung dari HP di area mesin injection dengan validasi Auto-Judge
              (<strong>O / D / X</strong>), gambar Check Point zoomable, tanda tangan digital, cetak
              A4 Portrait (1 halaman penuh), dan Export Excel (.xlsx) terkelompok per Folder Master.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/inspect"
              className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-blue-500"
            >
              <ClipboardPlus className="h-5 w-5" />
              Mulai Input Inspeksi
            </Link>
            {user?.role === "Admin" && (
              <Link
                href="/admin/masters"
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-600 bg-slate-800/80 px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-700"
              >
                <Database className="h-5 w-5" />
                Kelola Master Data
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* KPI CARDS */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Master Part Aktif</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">{parts.length}</span>
            <span className="text-xs font-medium text-blue-600">Template Dinamis</span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Total Inspeksi</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">{totalInspections}</span>
            <span className="text-xs font-medium text-slate-400">Record Tersimpan</span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Pass Rate (OK)</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-emerald-600">{passRate}%</span>
            <span className="text-xs font-medium text-emerald-700">{okCount} OK</span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Temuan NG</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className={`text-3xl font-extrabold ${ngCount > 0 ? "text-red-600" : "text-slate-900"}`}>
              {ngCount}
            </span>
            <span className="text-xs font-medium text-slate-400">Out of Spec</span>
          </div>
        </div>
      </section>

      {/* QUICK PICK PART FOR SHOP-FLOOR OPERATORS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Folder Master Part ({parts.length} Template)
            </h2>
            <p className="text-xs text-slate-500">
              Tap salah satu folder Master Part untuk membuka ruang kerja khusus part tersebut (Input Baru &amp; Arsip Report)
            </p>
          </div>
          {user?.role === "Admin" && (
            <Link
              href="/admin/masters"
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
            >
              Master Data <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {parts.slice(0, 9).map((p) => (
            <Link
              key={p.id}
              href={`/folders/${p.id}`}
              className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition hover:border-amber-400 hover:bg-amber-50/40"
            >
              <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white p-1">
                {p.drawingUrl ? (
                  <img
                    src={p.drawingUrl}
                    alt={p.partName}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-[10px] text-slate-400">
                    No Img
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="truncate text-sm font-bold text-slate-900 group-hover:text-blue-700">
                    {p.partName}
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      p._count.inspections > 0
                        ? "bg-blue-600 text-white"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {p._count.inspections} Rec
                  </span>
                </div>
                <div className="font-mono text-xs font-semibold text-blue-700">{p.partNo}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {p.registerNo} • {p.moldNo} • {p.cavityCount} Cav
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-amber-600" />
            </Link>
          ))}
        </div>
        {parts.length > 9 && (
          <div className="mt-4 text-center">
            <Link
              href="/inspect"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Lihat Semua {parts.length} Folder Master Part <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </section>

      {/* RECENT INSPECTIONS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Inspection Record Terbaru</h2>
          </div>
          <Link
            href="/inspections"
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
          >
            Lihat Semua <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentInspections.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            Belum ada data inspeksi tersimpan.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="pb-2.5 font-semibold">Status</th>
                  <th className="pb-2.5 font-semibold">Part &amp; Register</th>
                  <th className="pb-2.5 font-semibold">Tanggal / Shift</th>
                  <th className="pb-2.5 font-semibold">Mesin / Lot</th>
                  <th className="pb-2.5 font-semibold">Inspector</th>
                  <th className="pb-2.5 text-right font-semibold">Aksi Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentInspections.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-extrabold ${
                          rec.overallResult === "NG"
                            ? "bg-red-100 text-red-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {rec.overallResult === "NG" ? (
                          <XCircle className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {rec.overallResult}
                      </span>
                    </td>
                    <td className="py-3">
                      <div className="font-bold text-slate-900">{rec.part.partName}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {rec.part.partNo} • {rec.part.registerNo}
                      </div>
                    </td>
                    <td className="py-3 text-slate-700">
                      <div>{rec.inspectionDate}</div>
                      <div className="text-[11px] text-slate-400">
                        {rec.inspectionTime} • Shift {rec.shift}
                      </div>
                    </td>
                    <td className="py-3 text-slate-700">
                      <div className="font-semibold">{rec.machineNo || "-"}</div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {rec.materialLotNo || "-"}
                      </div>
                    </td>
                    <td className="py-3 font-medium text-slate-700">
                      {rec.inspectedByName || "-"}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/inspections/${rec.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 font-bold text-white hover:bg-blue-700"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Print A4
                        </Link>
                        <QuickExportButton
                          recordId={rec.id}
                          partName={rec.part.partName}
                          inspectionDate={rec.inspectionDate}
                          kind="pdf"
                        />
                        <QuickExportButton
                          recordId={rec.id}
                          partName={rec.part.partName}
                          inspectionDate={rec.inspectionDate}
                          kind="xlsx"
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

import Link from "next/link";
import { ArrowLeft, FolderOpen } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import InspectionInputForm from "@/components/InspectionInputForm";
import PartFolderBrowser, { PartFolderSummary } from "@/components/PartFolderBrowser";
import { MasterBundleDTO, PartTemplateDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function InspectPage({
  searchParams,
}: {
  searchParams: Promise<{ partId?: string }>;
}) {
  const sp = await searchParams;
  const requestedPartId = sp.partId?.trim();

  // If no specific Master Part folder is chosen yet, show the Folder Master Part Browser
  if (!requestedPartId) {
    const parts = await prisma.partTemplate.findMany({
      orderBy: [{ partName: "asc" }, { registerNo: "asc" }],
      include: {
        _count: {
          select: {
            inspections: true,
            measurementItems: true,
          },
        },
        inspections: {
          take: 1,
          orderBy: [{ createdAt: "desc" }],
          select: {
            inspectionDate: true,
            overallResult: true,
          },
        },
      },
    });

    const folders: PartFolderSummary[] = parts.map((p) => ({
      id: p.id,
      partName: p.partName,
      partNo: p.partNo,
      registerNo: p.registerNo,
      moldNo: p.moldNo,
      gradeMaterial: p.gradeMaterial,
      modelCustomer: p.modelCustomer,
      cavityCount: p.cavityCount,
      drawingUrl: p.drawingUrl,
      recordCount: p._count.inspections,
      measurementCount: p._count.measurementItems,
      latestInspectionDate: p.inspections[0]?.inspectionDate ?? null,
      latestResult: p.inspections[0]?.overallResult ?? null,
    }));

    return (
      <div className="mx-auto max-w-7xl px-4 py-6">
        <PartFolderBrowser
          folders={folders}
          mode="input"
          title="Input Inspeksi — Pilih Folder Master Part"
          subtitle="Ketuk folder Master Part untuk membuka ruang kerja khusus part tersebut atau langsung klik Input Baru untuk mengisi form inspeksi."
        />
      </div>
    );
  }

  // Otherwise load the full Inspection Input Form pre-selected to the requested Master Part folder
  const [currentUser, parts, materials, customers, molds, grades, machines, approvers] =
    await Promise.all([
      getCurrentUser(),
      prisma.partTemplate.findMany({
        orderBy: [{ partName: "asc" }],
        include: {
          appearanceItems: { orderBy: { sortOrder: "asc" } },
          materialItems: { orderBy: { sortOrder: "asc" } },
          revisions: { orderBy: { sortOrder: "asc" } },
          measurementItems: { orderBy: { sortOrder: "asc" } },
        },
      }),
      prisma.masterMaterial.findMany({ orderBy: { materialName: "asc" } }),
      prisma.masterCustomer.findMany({ orderBy: { name: "asc" } }),
      prisma.masterMold.findMany({ orderBy: { moldNo: "asc" } }),
      prisma.masterGrade.findMany({ orderBy: { gradeName: "asc" } }),
      prisma.masterMachine.findMany({ orderBy: { machineNo: "asc" } }),
      prisma.user.findMany({
        where: { isActive: true },
        orderBy: { fullName: "asc" },
        select: {
          id: true,
          fullName: true,
          username: true,
          role: true,
          position: true,
          canInspect: true,
          canCheck: true,
          canApprove: true,
          signatureUrl: true,
          stampText: true,
          isActive: true,
        },
      }),
    ]);

  const serialized: PartTemplateDTO[] = parts.map((p) => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));

  const masters: MasterBundleDTO = {
    materials,
    customers,
    molds,
    grades,
    machines,
    approvers,
  };

  const activePart = serialized.find((p) => p.id === requestedPartId) ?? serialized[0];

  return (
    <div>
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-3 pt-4 sm:px-4">
        <Link
          href="/inspect"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Semua Folder Master
        </Link>
        {activePart && (
          <Link
            href={`/folders/${activePart.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 shadow-sm hover:bg-amber-100"
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-600" />
            Lihat Arsip Folder: {activePart.partName}
          </Link>
        )}
      </div>

      <InspectionInputForm
        parts={serialized}
        masters={masters}
        currentUser={currentUser}
        initialPartId={requestedPartId}
      />
    </div>
  );
}

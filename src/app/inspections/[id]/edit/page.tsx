import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import BackButton from "@/components/BackButton";
import InspectionInputForm from "@/components/InspectionInputForm";
import { safeJsonParse } from "@/lib/autoJudge";
import {
  ChecklistResultsMap,
  InspectionRecordDTO,
  MasterBundleDTO,
  MeasurementValuesMap,
  PartRevisionDTO,
  PartTemplateDTO,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function EditInspectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [currentUser, record, parts, materials, customers, molds, grades, machines, stamps, approvers] =
    await Promise.all([
      getCurrentUser(),
      prisma.inspectionRecord.findUnique({ where: { id } }),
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
      prisma.masterStamp.findMany({
        where: { isActive: true },
        orderBy: [{ label: "asc" }, { createdAt: "desc" }],
      }),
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
          stampUrl: true,
          stampText: true,
          isActive: true,
        },
      }),
    ]);

  if (!record) notFound();

  const serializedParts: PartTemplateDTO[] = parts.map((p) => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));

  const serializedRecord: InspectionRecordDTO = {
    ...record,
    revisionEntries: record.revisionEntries
      ? safeJsonParse<PartRevisionDTO[] | null>(record.revisionEntries, null)
      : null,
    appearanceResults: safeJsonParse<ChecklistResultsMap>(record.appearanceResults, {}),
    materialResults: safeJsonParse<ChecklistResultsMap>(record.materialResults, {}),
    measurementValues: safeJsonParse<MeasurementValuesMap>(record.measurementValues, {}),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };

  const masters: MasterBundleDTO = {
    materials,
    customers,
    molds,
    grades,
    machines,
    stamps,
    approvers,
  };

  return (
    <div>
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-3 pt-4 sm:px-4">
        <BackButton href={`/folders/${record.partId}`} label="Back ke Folder" />
        <Link
          href={`/inspections/${record.id}`}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100"
        >
          <Printer className="h-3.5 w-3.5" />
          Preview Report Portrait
        </Link>
      </div>
      <InspectionInputForm
        parts={serializedParts}
        masters={masters}
        currentUser={currentUser}
        existingRecord={serializedRecord}
      />
    </div>
  );
}

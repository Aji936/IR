import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import InspectionInputForm from "@/components/InspectionInputForm";
import { safeJsonParse } from "@/lib/autoJudge";
import {
  ChecklistResultsMap,
  InspectionRecordDTO,
  MasterBundleDTO,
  MeasurementValuesMap,
  PartTemplateDTO,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function EditInspectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [currentUser, record, parts, materials, customers, molds, grades, machines, approvers] =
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

  if (!record) notFound();

  const serializedParts: PartTemplateDTO[] = parts.map((p) => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));

  const serializedRecord: InspectionRecordDTO = {
    ...record,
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
    approvers,
  };

  return (
    <InspectionInputForm
      parts={serializedParts}
      masters={masters}
      currentUser={currentUser}
      existingRecord={serializedRecord}
    />
  );
}

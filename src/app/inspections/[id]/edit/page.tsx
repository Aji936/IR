import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import InspectionInputForm from "@/components/InspectionInputForm";
import { safeJsonParse } from "@/lib/autoJudge";
import {
  ChecklistResultsMap,
  InspectionRecordDTO,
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

  const [record, parts] = await Promise.all([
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

  return <InspectionInputForm parts={serializedParts} existingRecord={serializedRecord} />;
}

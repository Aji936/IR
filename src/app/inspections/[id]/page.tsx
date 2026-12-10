import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/autoJudge";
import {
  ChecklistResultsMap,
  InspectionRecordDTO,
  MeasurementValuesMap,
  PartRevisionDTO,
  PartTemplateDTO,
} from "@/lib/types";
import ReportToolbar from "@/components/ReportToolbar";
import InspectionReportSheet from "@/components/InspectionReportSheet";

export const dynamic = "force-dynamic";

export default async function InspectionReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const record = await prisma.inspectionRecord.findUnique({
    where: { id },
    include: {
      part: {
        include: {
          appearanceItems: { orderBy: { sortOrder: "asc" } },
          materialItems: { orderBy: { sortOrder: "asc" } },
          revisions: { orderBy: { sortOrder: "asc" } },
          measurementItems: { orderBy: { sortOrder: "asc" } },
        },
      },
    },
  });

  if (!record) notFound();

  const partDTO: PartTemplateDTO = {
    ...record.part,
    createdAt: record.part.createdAt.toISOString(),
    updatedAt: record.part.updatedAt.toISOString(),
  };

  const recordDTO: InspectionRecordDTO = {
    ...record,
    part: partDTO,
    revisionEntries: record.revisionEntries
      ? safeJsonParse<PartRevisionDTO[] | null>(record.revisionEntries, null)
      : null,
    appearanceResults: safeJsonParse<ChecklistResultsMap>(record.appearanceResults, {}),
    materialResults: safeJsonParse<ChecklistResultsMap>(record.materialResults, {}),
    measurementValues: safeJsonParse<MeasurementValuesMap>(record.measurementValues, {}),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };

  return (
    <div className="min-h-screen bg-slate-200/80">
      <ReportToolbar
        recordId={record.id}
        partId={partDTO.id}
        partName={partDTO.partName}
        registerNo={partDTO.registerNo}
        overallResult={record.overallResult}
      />

      <div className="print-container overflow-x-auto px-4 py-6">
        <InspectionReportSheet record={recordDTO} part={partDTO} />
      </div>
    </div>
  );
}

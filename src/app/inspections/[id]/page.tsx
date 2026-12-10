import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/autoJudge";
import { DEFAULT_REPORT_SETTING, sanitizeReportSetting } from "@/lib/reportSettings";
import {
  ChecklistResultsMap,
  InspectionRecordDTO,
  MeasurementValuesMap,
  PartRevisionDTO,
  PartTemplateDTO,
} from "@/lib/types";
import ReportPreviewContainer from "@/components/ReportPreviewContainer";

export const dynamic = "force-dynamic";

export default async function InspectionReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [record, savedSetting] = await Promise.all([
    prisma.inspectionRecord.findUnique({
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
    }),
    prisma.reportSetting.findUnique({ where: { id: "default" } }),
  ]);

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

  const initialSetting = savedSetting
    ? sanitizeReportSetting(savedSetting)
    : { ...DEFAULT_REPORT_SETTING };

  return (
    <ReportPreviewContainer
      record={recordDTO}
      part={partDTO}
      initialSetting={initialSetting}
    />
  );
}

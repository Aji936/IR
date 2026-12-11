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
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const pdfMode = sp.pdfMode === "1";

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

  const baseSetting = savedSetting
    ? sanitizeReportSetting(savedSetting)
    : { ...DEFAULT_REPORT_SETTING };

  const numParam = (k: string): number | undefined => {
    const raw = sp[k];
    const str = Array.isArray(raw) ? raw[0] : raw;
    if (str === undefined || str === "") return undefined;
    const n = Number(str);
    return Number.isFinite(n) ? n : undefined;
  };

  const initialSetting = sanitizeReportSetting({
    printScale: numParam("printScale") ?? baseSetting.printScale,
    marginTop: numParam("marginTop") ?? baseSetting.marginTop,
    marginBottom: numParam("marginBottom") ?? baseSetting.marginBottom,
    marginLeft: numParam("marginLeft") ?? baseSetting.marginLeft,
    marginRight: numParam("marginRight") ?? baseSetting.marginRight,
    drawingHeightMm: numParam("drawingHeightMm") ?? baseSetting.drawingHeightMm,
    tableFontSize: numParam("tableFontSize") ?? baseSetting.tableFontSize,
    rowHeightPx: numParam("rowHeightPx") ?? baseSetting.rowHeightPx,
    checkedColWidth: numParam("checkedColWidth") ?? baseSetting.checkedColWidth,
  });

  return (
    <ReportPreviewContainer
      record={recordDTO}
      part={partDTO}
      initialSetting={initialSetting}
      pdfMode={pdfMode}
    />
  );
}

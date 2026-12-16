import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCavityLabels } from "@/lib/autoJudge";
import {
  extractToolingLabel,
  extractToolingSortRank,
  resolvePartFolderGroup,
} from "@/lib/partGrouping";
import PartFolderWorkspace, {
  FolderPartInfo,
  FolderRecordItem,
} from "@/components/PartFolderWorkspace";

export const dynamic = "force-dynamic";

export default async function PartFolderPage({
  params,
  searchParams,
}: {
  params: Promise<{ partId: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { partId } = await params;
  const sp = await searchParams;
  const backHref = sp.from === "input" ? "/inspect" : "/inspections";

  const activePart = await prisma.partTemplate.findUnique({
    where: { id: partId },
    select: {
      id: true,
      partName: true,
      folderGroup: true,
    },
  });

  if (!activePart) notFound();

  const groupTitle = resolvePartFolderGroup(activePart);

  // Fetch all Master Parts so we gather every sibling tooling belonging to this Parent Folder Group
  const allParts = await prisma.partTemplate.findMany({
    include: {
      _count: {
        select: {
          measurementItems: true,
          appearanceItems: true,
          inspections: true,
        },
      },
    },
  });

  const siblingRaw = allParts
    .filter((p) => resolvePartFolderGroup(p) === groupTitle)
    .sort((a, b) => {
      const rankDiff = extractToolingSortRank(a.partName) - extractToolingSortRank(b.partName);
      if (rankDiff !== 0) return rankDiff;
      const partNoDiff = a.partNo.localeCompare(b.partNo);
      if (partNoDiff !== 0) return partNoDiff;
      return a.moldNo.localeCompare(b.moldNo);
    });

  const multi = siblingRaw.length > 1;
  const siblingIds = siblingRaw.map((p) => p.id);

  const rawRecords = await prisma.inspectionRecord.findMany({
    where: { partId: { in: siblingIds } },
    orderBy: [{ inspectionDate: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      partId: true,
      productionDate: true,
      inspectionDate: true,
      inspectionTime: true,
      machineNo: true,
      shift: true,
      sampleAs: true,
      materialLotNo: true,
      overallResult: true,
      inspectedByName: true,
      checkedByName: true,
      approvedByName: true,
    },
  });

  const siblings: FolderPartInfo[] = siblingRaw.map((p) => ({
    id: p.id,
    partName: p.partName,
    toolingLabel: extractToolingLabel(p.partName, multi),
    partNo: p.partNo,
    registerNo: p.registerNo,
    revisionNo: p.revisionNo,
    moldNo: p.moldNo,
    gradeMaterial: p.gradeMaterial,
    color: p.color,
    modelCustomer: p.modelCustomer,
    cavityCount: p.cavityCount,
    cavityLabels: getCavityLabels(p.cavityLabels, p.cavityCount),
    drawingUrl: p.drawingUrl,
    measurementCount: p._count.measurementItems,
    appearanceCount: p._count.appearanceItems,
    recordCount: p._count.inspections,
  }));

  const siblingById = new Map(siblings.map((s) => [s.id, s]));

  const records: FolderRecordItem[] = rawRecords.map((r) => {
    const owner = siblingById.get(r.partId);
    return {
      ...r,
      partName: owner?.partName ?? activePart.partName,
      partNo: owner?.partNo ?? "",
      moldNo: owner?.moldNo ?? "",
      toolingLabel: owner?.toolingLabel ?? "Standard",
    };
  });

  return (
    <PartFolderWorkspace
      groupTitle={groupTitle}
      initialActivePartId={activePart.id}
      siblings={siblings}
      initialRecords={records}
      backHref={backHref}
    />
  );
}

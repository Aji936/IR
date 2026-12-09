import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCavityLabels } from "@/lib/autoJudge";
import PartFolderWorkspace, {
  FolderPartInfo,
  FolderRecordItem,
} from "@/components/PartFolderWorkspace";

export const dynamic = "force-dynamic";

export default async function PartFolderPage({
  params,
}: {
  params: Promise<{ partId: string }>;
}) {
  const { partId } = await params;

  const part = await prisma.partTemplate.findUnique({
    where: { id: partId },
    include: {
      _count: {
        select: {
          measurementItems: true,
          appearanceItems: true,
        },
      },
      inspections: {
        orderBy: [{ inspectionDate: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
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
      },
    },
  });

  if (!part) notFound();

  const partInfo: FolderPartInfo = {
    id: part.id,
    partName: part.partName,
    partNo: part.partNo,
    registerNo: part.registerNo,
    revisionNo: part.revisionNo,
    moldNo: part.moldNo,
    gradeMaterial: part.gradeMaterial,
    color: part.color,
    modelCustomer: part.modelCustomer,
    cavityCount: part.cavityCount,
    cavityLabels: getCavityLabels(part.cavityLabels, part.cavityCount),
    drawingUrl: part.drawingUrl,
    measurementCount: part._count.measurementItems,
    appearanceCount: part._count.appearanceItems,
  };

  const records: FolderRecordItem[] = part.inspections;

  return <PartFolderWorkspace part={partInfo} initialRecords={records} />;
}

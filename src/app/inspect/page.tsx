import { prisma } from "@/lib/prisma";
import InspectionInputForm from "@/components/InspectionInputForm";
import { PartTemplateDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function InspectPage({
  searchParams,
}: {
  searchParams: Promise<{ partId?: string }>;
}) {
  const sp = await searchParams;
  const parts = await prisma.partTemplate.findMany({
    orderBy: [{ partName: "asc" }],
    include: {
      appearanceItems: { orderBy: { sortOrder: "asc" } },
      materialItems: { orderBy: { sortOrder: "asc" } },
      revisions: { orderBy: { sortOrder: "asc" } },
      measurementItems: { orderBy: { sortOrder: "asc" } },
    },
  });

  const serialized: PartTemplateDTO[] = parts.map((p) => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));

  return <InspectionInputForm parts={serialized} initialPartId={sp.partId} />;
}

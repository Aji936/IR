import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import PartTemplateForm from "@/components/PartTemplateForm";
import { PartTemplateDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function EditPartPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const part = await prisma.partTemplate.findUnique({
    where: { id },
    include: {
      appearanceItems: { orderBy: { sortOrder: "asc" } },
      materialItems: { orderBy: { sortOrder: "asc" } },
      revisions: { orderBy: { sortOrder: "asc" } },
      measurementItems: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!part) {
    notFound();
  }

  const serialized: PartTemplateDTO = {
    ...part,
    createdAt: part.createdAt.toISOString(),
    updatedAt: part.updatedAt.toISOString(),
  };

  return <PartTemplateForm mode="edit" initialData={serialized} />;
}

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import InspectionInputForm from "@/components/InspectionInputForm";
import { MasterBundleDTO, PartTemplateDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function InspectPage({
  searchParams,
}: {
  searchParams: Promise<{ partId?: string }>;
}) {
  const sp = await searchParams;
  const [currentUser, parts, materials, customers, molds, grades, machines, approvers] =
    await Promise.all([
      getCurrentUser(),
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

  const serialized: PartTemplateDTO[] = parts.map((p) => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));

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
      parts={serialized}
      masters={masters}
      currentUser={currentUser}
      initialPartId={sp.partId}
    />
  );
}

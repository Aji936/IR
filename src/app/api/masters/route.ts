import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const [materials, customers, molds, grades, machines, stamps, approvers] = await Promise.all([
      prisma.masterMaterial.findMany({ orderBy: [{ materialName: "asc" }, { grade: "asc" }] }),
      prisma.masterCustomer.findMany({ orderBy: { name: "asc" } }),
      prisma.masterMold.findMany({ orderBy: { moldNo: "asc" } }),
      prisma.masterGrade.findMany({ orderBy: { gradeName: "asc" } }),
      prisma.masterMachine.findMany({ orderBy: { machineNo: "asc" } }),
      prisma.masterStamp.findMany({ where: { isActive: true }, orderBy: [{ label: "asc" }, { createdAt: "desc" }] }),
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
          stampUrl: true,
          stampText: true,
          isActive: true,
        },
      }),
    ]);

    return NextResponse.json({
      materials,
      customers,
      molds,
      grades,
      machines,
      stamps,
      approvers,
    });
  } catch (err) {
    console.error("GET /api/masters error:", err);
    return NextResponse.json({ error: "Gagal memuat master data" }, { status: 500 });
  }
}

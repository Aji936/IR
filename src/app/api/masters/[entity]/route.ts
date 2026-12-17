import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin, requireApiAuth } from "@/lib/auth";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { entity } = await context.params;
  try {
    switch (entity) {
      case "materials":
        return NextResponse.json(
          await prisma.masterMaterial.findMany({ orderBy: { materialName: "asc" } })
        );
      case "customers":
        return NextResponse.json(
          await prisma.masterCustomer.findMany({ orderBy: { name: "asc" } })
        );
      case "molds":
        return NextResponse.json(
          await prisma.masterMold.findMany({ orderBy: { moldNo: "asc" } })
        );
      case "grades":
        return NextResponse.json(
          await prisma.masterGrade.findMany({ orderBy: { gradeName: "asc" } })
        );
      case "machines":
        return NextResponse.json(
          await prisma.masterMachine.findMany({ orderBy: { machineNo: "asc" } })
        );
      case "stamps":
        return NextResponse.json(
          await prisma.masterStamp.findMany({ orderBy: [{ label: "asc" }, { createdAt: "desc" }] })
        );
      default:
        return NextResponse.json({ error: "Unknown master entity" }, { status: 404 });
    }
  } catch (err) {
    console.error(`GET /api/masters/${entity} error:`, err);
    return NextResponse.json({ error: "Gagal memuat data master" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  const { entity } = await context.params;
  try {
    const body = await req.json();
    switch (entity) {
      case "materials": {
        const created = await prisma.masterMaterial.create({
          data: {
            materialName: String(body.materialName ?? "").trim(),
            grade: String(body.grade ?? "").trim(),
            color: String(body.color ?? "").trim(),
            mixingRatio: String(body.mixingRatio ?? "V : 100%").trim(),
          },
        });
        return NextResponse.json(created, { status: 201 });
      }
      case "customers": {
        const created = await prisma.masterCustomer.create({
          data: {
            name: String(body.name ?? "").trim(),
            code: body.code ? String(body.code).trim() : null,
          },
        });
        return NextResponse.json(created, { status: 201 });
      }
      case "molds": {
        const created = await prisma.masterMold.create({
          data: {
            moldNo: String(body.moldNo ?? "").trim(),
            description: body.description ? String(body.description).trim() : null,
            defaultCavity: Math.max(1, Math.min(16, Number(body.defaultCavity) || 4)),
          },
        });
        return NextResponse.json(created, { status: 201 });
      }
      case "grades": {
        const created = await prisma.masterGrade.create({
          data: {
            gradeName: String(body.gradeName ?? "").trim(),
            resinType: body.resinType ? String(body.resinType).trim() : null,
          },
        });
        return NextResponse.json(created, { status: 201 });
      }
      case "machines": {
        const created = await prisma.masterMachine.create({
          data: {
            machineNo: String(body.machineNo ?? "").trim(),
            tonnage: body.tonnage ? String(body.tonnage).trim() : null,
            location: body.location ? String(body.location).trim() : null,
          },
        });
        return NextResponse.json(created, { status: 201 });
      }
      case "stamps": {
        const label = String(body.label ?? "").trim();
        const imageUrl = String(body.imageUrl ?? "").trim();
        if (!label || !imageUrl) {
          return NextResponse.json(
            { error: "Label stempel dan gambar stempel wajib diisi." },
            { status: 400 }
          );
        }
        const created = await prisma.masterStamp.create({
          data: {
            label,
            imageUrl,
            category: body.category ? String(body.category).trim() : null,
            isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
          },
        });
        return NextResponse.json(created, { status: 201 });
      }
      default:
        return NextResponse.json({ error: "Unknown master entity" }, { status: 404 });
    }
  } catch (err) {
    console.error(`POST /api/masters/${entity} error:`, err);
    return NextResponse.json(
      { error: "Gagal menambah data master (pastikan tidak duplikat)" },
      { status: 400 }
    );
  }
}

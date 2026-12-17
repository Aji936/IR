import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ entity: string; id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  const { entity, id } = await context.params;
  try {
    const body = await req.json();
    switch (entity) {
      case "materials":
        return NextResponse.json(
          await prisma.masterMaterial.update({
            where: { id },
            data: {
              materialName: String(body.materialName ?? "").trim(),
              grade: String(body.grade ?? "").trim(),
              color: String(body.color ?? "").trim(),
              mixingRatio: String(body.mixingRatio ?? "V : 100%").trim(),
            },
          })
        );
      case "customers":
        return NextResponse.json(
          await prisma.masterCustomer.update({
            where: { id },
            data: {
              name: String(body.name ?? "").trim(),
              code: body.code ? String(body.code).trim() : null,
            },
          })
        );
      case "molds":
        return NextResponse.json(
          await prisma.masterMold.update({
            where: { id },
            data: {
              moldNo: String(body.moldNo ?? "").trim(),
              description: body.description ? String(body.description).trim() : null,
              defaultCavity: Math.max(1, Math.min(16, Number(body.defaultCavity) || 4)),
            },
          })
        );
      case "grades":
        return NextResponse.json(
          await prisma.masterGrade.update({
            where: { id },
            data: {
              gradeName: String(body.gradeName ?? "").trim(),
              resinType: body.resinType ? String(body.resinType).trim() : null,
            },
          })
        );
      case "machines":
        return NextResponse.json(
          await prisma.masterMachine.update({
            where: { id },
            data: {
              machineNo: String(body.machineNo ?? "").trim(),
              tonnage: body.tonnage ? String(body.tonnage).trim() : null,
              location: body.location ? String(body.location).trim() : null,
            },
          })
        );
      case "stamps": {
        const label = String(body.label ?? "").trim();
        const imageUrl = String(body.imageUrl ?? "").trim();
        if (!label || !imageUrl) {
          return NextResponse.json(
            { error: "Label stempel dan gambar stempel wajib diisi." },
            { status: 400 }
          );
        }
        return NextResponse.json(
          await prisma.masterStamp.update({
            where: { id },
            data: {
              label,
              imageUrl,
              category: body.category ? String(body.category).trim() : null,
              isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
            },
          })
        );
      }
      default:
        return NextResponse.json({ error: "Unknown master entity" }, { status: 404 });
    }
  } catch (err) {
    console.error(`PUT /api/masters/${entity}/${id} error:`, err);
    return NextResponse.json({ error: "Gagal mengubah data master" }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ entity: string; id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  const { entity, id } = await context.params;
  try {
    switch (entity) {
      case "materials":
        await prisma.masterMaterial.delete({ where: { id } });
        break;
      case "customers":
        await prisma.masterCustomer.delete({ where: { id } });
        break;
      case "molds":
        await prisma.masterMold.delete({ where: { id } });
        break;
      case "grades":
        await prisma.masterGrade.delete({ where: { id } });
        break;
      case "machines":
        await prisma.masterMachine.delete({ where: { id } });
        break;
      case "stamps":
        await prisma.masterStamp.delete({ where: { id } });
        break;
      default:
        return NextResponse.json({ error: "Unknown master entity" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(`DELETE /api/masters/${entity}/${id} error:`, err);
    return NextResponse.json({ error: "Gagal menghapus data master" }, { status: 400 });
  }
}

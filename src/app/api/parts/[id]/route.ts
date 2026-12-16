import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";
import { extractPartFolderGroup } from "@/lib/partGrouping";
import {
  AppearanceItemDTO,
  MaterialItemDTO,
  MeasurementItemDTO,
  PartRevisionDTO,
} from "@/lib/types";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const part = await prisma.partTemplate.findUnique({
      where: { id },
      include: {
        appearanceItems: { orderBy: { sortOrder: "asc" } },
        materialItems: { orderBy: { sortOrder: "asc" } },
        revisions: { orderBy: { sortOrder: "asc" } },
        measurementItems: { orderBy: { sortOrder: "asc" } },
        _count: { select: { inspections: true } },
      },
    });

    if (!part) {
      return NextResponse.json({ error: "Part template not found" }, { status: 404 });
    }

    return NextResponse.json(part);
  } catch (err) {
    console.error("GET /api/parts/[id] error:", err);
    return NextResponse.json({ error: "Failed to load part template" }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const body = await req.json();

    const existing = await prisma.partTemplate.findUnique({
      where: { id },
      include: {
        appearanceItems: true,
        materialItems: true,
        revisions: true,
        measurementItems: true,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Part template not found" }, { status: 404 });
    }

    const cavityCount = Math.max(1, Math.min(16, Number(body.cavityCount) || 4));
    const appearanceItems: AppearanceItemDTO[] = Array.isArray(body.appearanceItems)
      ? body.appearanceItems
      : [];
    const materialItems: MaterialItemDTO[] = Array.isArray(body.materialItems)
      ? body.materialItems
      : [];
    const revisions: PartRevisionDTO[] = Array.isArray(body.revisions) ? body.revisions : [];
    const measurementItems: MeasurementItemDTO[] = Array.isArray(body.measurementItems)
      ? body.measurementItems
      : [];

    const updated = await prisma.$transaction(async (tx) => {
      await tx.partTemplate.update({
        where: { id },
        data: {
          registerNo: String(body.registerNo ?? existing.registerNo).trim(),
          revisionNo: String(body.revisionNo ?? existing.revisionNo).trim(),
          effectiveDate: String(body.effectiveDate ?? existing.effectiveDate).trim(),
          partName: String(body.partName ?? existing.partName).trim(),
          folderGroup:
            body.folderGroup !== undefined
              ? String(body.folderGroup || "").trim()
                ? String(body.folderGroup).trim().toUpperCase()
                : extractPartFolderGroup(String(body.partName ?? existing.partName).trim())
              : existing.folderGroup ??
                extractPartFolderGroup(String(body.partName ?? existing.partName).trim()),
          partNo: String(body.partNo ?? existing.partNo).trim(),
          gradeMaterial: String(body.gradeMaterial ?? existing.gradeMaterial).trim(),
          color: String(body.color ?? existing.color).trim(),
          modelCustomer: String(body.modelCustomer ?? existing.modelCustomer).trim(),
          moldNo: String(body.moldNo ?? existing.moldNo).trim(),
          cavityCount,
          cavityLabels:
            body.cavityLabels !== undefined
              ? body.cavityLabels
                ? typeof body.cavityLabels === "string"
                  ? body.cavityLabels
                  : JSON.stringify(body.cavityLabels)
                : null
              : existing.cavityLabels,
          hasPartWeight:
            body.hasPartWeight !== undefined ? Boolean(body.hasPartWeight) : existing.hasPartWeight,
          hasBaseAcs:
            body.hasBaseAcs !== undefined ? Boolean(body.hasBaseAcs) : existing.hasBaseAcs,
          defaultRemark:
            body.defaultRemark !== undefined ? body.defaultRemark || null : existing.defaultRemark,
          logoUrl: body.logoUrl !== undefined ? body.logoUrl || null : existing.logoUrl,
          drawingUrl: body.drawingUrl !== undefined ? body.drawingUrl || null : existing.drawingUrl,
          specDrawingUrl:
            body.specDrawingUrl !== undefined
              ? body.specDrawingUrl || null
              : existing.specDrawingUrl,
          docNo: String(body.docNo ?? existing.docNo).trim(),
          docRevisionNo: String(body.docRevisionNo ?? existing.docRevisionNo).trim(),
          docEffectiveDate: String(body.docEffectiveDate ?? existing.docEffectiveDate).trim(),
          engPreparedName: body.engPreparedName ?? null,
          engPreparedSign: body.engPreparedSign ?? null,
          engCheckedName: body.engCheckedName ?? null,
          engCheckedSign: body.engCheckedSign ?? null,
          engApprovedName: body.engApprovedName ?? null,
          engApprovedSign: body.engApprovedSign ?? null,
        },
      });

      // Sync Appearance Items (preserve IDs so historical records stay mapped!)
      const existingAppIds = new Set(existing.appearanceItems.map((i) => i.id));
      const keptAppIds = new Set<string>();
      for (let idx = 0; idx < appearanceItems.length; idx++) {
        const item = appearanceItems[idx];
        if (item.id && existingAppIds.has(item.id)) {
          keptAppIds.add(item.id);
          await tx.appearanceItem.update({
            where: { id: item.id },
            data: {
              sortOrder: idx + 1,
              itemNo: String(item.itemNo || idx + 1),
              item: String(item.item || ""),
              limit: String(item.limit || ""),
            },
          });
        } else {
          await tx.appearanceItem.create({
            data: {
              partId: id,
              sortOrder: idx + 1,
              itemNo: String(item.itemNo || idx + 1),
              item: String(item.item || ""),
              limit: String(item.limit || ""),
            },
          });
        }
      }
      const removedAppIds = [...existingAppIds].filter((x) => !keptAppIds.has(x));
      if (removedAppIds.length > 0) {
        await tx.appearanceItem.deleteMany({ where: { id: { in: removedAppIds } } });
      }

      // Sync Material Items
      const existingMatIds = new Set(existing.materialItems.map((i) => i.id));
      const keptMatIds = new Set<string>();
      for (let idx = 0; idx < materialItems.length; idx++) {
        const item = materialItems[idx];
        if (item.id && existingMatIds.has(item.id)) {
          keptMatIds.add(item.id);
          await tx.materialItem.update({
            where: { id: item.id },
            data: {
              sortOrder: idx + 1,
              itemNo: String(item.itemNo || idx + 1),
              item: String(item.item || ""),
              specification: String(item.specification || ""),
            },
          });
        } else {
          await tx.materialItem.create({
            data: {
              partId: id,
              sortOrder: idx + 1,
              itemNo: String(item.itemNo || idx + 1),
              item: String(item.item || ""),
              specification: String(item.specification || ""),
            },
          });
        }
      }
      const removedMatIds = [...existingMatIds].filter((x) => !keptMatIds.has(x));
      if (removedMatIds.length > 0) {
        await tx.materialItem.deleteMany({ where: { id: { in: removedMatIds } } });
      }

      // Replace Revisions
      await tx.partRevision.deleteMany({ where: { partId: id } });
      if (revisions.length > 0) {
        await tx.partRevision.createMany({
          data: revisions.map((rev, idx) => ({
            partId: id,
            sortOrder: idx + 1,
            revNo: String(rev.revNo || "00"),
            revDate: String(rev.revDate || ""),
            description: String(rev.description || ""),
            by: String(rev.by || ""),
          })),
        });
      }

      // Sync Measurement Items (preserve IDs!)
      const existingMeasIds = new Set(existing.measurementItems.map((i) => i.id));
      const keptMeasIds = new Set<string>();
      for (let idx = 0; idx < measurementItems.length; idx++) {
        const m = measurementItems[idx];
        if (m.id && existingMeasIds.has(m.id)) {
          keptMeasIds.add(m.id);
          await tx.measurementItem.update({
            where: { id: m.id },
            data: {
              sortOrder: idx + 1,
              blockOrder: Number(m.blockOrder) || 1,
              blockName: String(m.blockName || "MEASURE RESULT"),
              itemLabel: String(m.itemLabel || idx + 1),
              itemName: m.itemName ? String(m.itemName) : null,
              symbol: m.symbol ? String(m.symbol) : null,
              itemType: m.itemType === "ATTRIBUTE" ? "ATTRIBUTE" : "NUMERIC",
              basic: String(m.basic ?? ""),
              tolUpper: m.tolUpper ? String(m.tolUpper) : null,
              tolLower: m.tolLower ? String(m.tolLower) : null,
              toleranceMax: String(m.toleranceMax ?? ""),
              toleranceMin: String(m.toleranceMin ?? ""),
              instrumentUse: String(m.instrumentUse ?? "DM"),
              equipmentNo: String(m.equipmentNo ?? ""),
              ...(m.defaultValues !== undefined
                ? {
                    defaultValues:
                      m.defaultValues === null
                        ? null
                        : typeof m.defaultValues === "string"
                          ? m.defaultValues
                          : JSON.stringify(m.defaultValues),
                  }
                : {}),
            },
          });
        } else {
          await tx.measurementItem.create({
            data: {
              partId: id,
              sortOrder: idx + 1,
              blockOrder: Number(m.blockOrder) || 1,
              blockName: String(m.blockName || "MEASURE RESULT"),
              itemLabel: String(m.itemLabel || idx + 1),
              itemName: m.itemName ? String(m.itemName) : null,
              symbol: m.symbol ? String(m.symbol) : null,
              itemType: m.itemType === "ATTRIBUTE" ? "ATTRIBUTE" : "NUMERIC",
              basic: String(m.basic ?? ""),
              tolUpper: m.tolUpper ? String(m.tolUpper) : null,
              tolLower: m.tolLower ? String(m.tolLower) : null,
              toleranceMax: String(m.toleranceMax ?? ""),
              toleranceMin: String(m.toleranceMin ?? ""),
              instrumentUse: String(m.instrumentUse ?? "DM"),
              equipmentNo: String(m.equipmentNo ?? ""),
              defaultValues:
                m.defaultValues !== undefined && m.defaultValues !== null
                  ? typeof m.defaultValues === "string"
                    ? m.defaultValues
                    : JSON.stringify(m.defaultValues)
                  : null,
            },
          });
        }
      }
      const removedMeasIds = [...existingMeasIds].filter((x) => !keptMeasIds.has(x));
      if (removedMeasIds.length > 0) {
        await tx.measurementItem.deleteMany({ where: { id: { in: removedMeasIds } } });
      }

      return tx.partTemplate.findUnique({
        where: { id },
        include: {
          appearanceItems: { orderBy: { sortOrder: "asc" } },
          materialItems: { orderBy: { sortOrder: "asc" } },
          revisions: { orderBy: { sortOrder: "asc" } },
          measurementItems: { orderBy: { sortOrder: "asc" } },
        },
      });
    });

    return NextResponse.json(updated);
  } catch (err) {
    console.error("PUT /api/parts/[id] error:", err);
    return NextResponse.json({ error: "Failed to update part template" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    await prisma.partTemplate.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/parts/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete part template" }, { status: 500 });
  }
}

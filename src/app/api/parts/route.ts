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

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();

    const parts = await prisma.partTemplate.findMany({
      where: q
        ? {
            OR: [
              { partName: { contains: q } },
              { folderGroup: { contains: q } },
              { partNo: { contains: q } },
              { registerNo: { contains: q } },
              { moldNo: { contains: q } },
              { modelCustomer: { contains: q } },
            ],
          }
        : undefined,
      orderBy: [{ partName: "asc" }],
      include: {
        appearanceItems: { orderBy: { sortOrder: "asc" } },
        materialItems: { orderBy: { sortOrder: "asc" } },
        revisions: { orderBy: { sortOrder: "asc" } },
        measurementItems: { orderBy: { sortOrder: "asc" } },
        _count: { select: { inspections: true } },
      },
    });

    return NextResponse.json(parts);
  } catch (err) {
    console.error("GET /api/parts error:", err);
    return NextResponse.json({ error: "Failed to load part templates" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();

    if (!body.partName?.trim() || !body.partNo?.trim() || !body.registerNo?.trim()) {
      return NextResponse.json(
        { error: "Register No., Part Name, and Part No. are required." },
        { status: 400 }
      );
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

    const created = await prisma.partTemplate.create({
      data: {
        registerNo: String(body.registerNo).trim(),
        revisionNo: String(body.revisionNo ?? "00").trim(),
        effectiveDate: String(body.effectiveDate ?? "").trim(),
        partName: String(body.partName).trim(),
        folderGroup:
          body.folderGroup && String(body.folderGroup).trim()
            ? String(body.folderGroup).trim().toUpperCase()
            : extractPartFolderGroup(String(body.partName).trim()),
        partNo: String(body.partNo).trim(),
        gradeMaterial: String(body.gradeMaterial ?? "").trim(),
        color: String(body.color ?? "").trim(),
        modelCustomer: String(body.modelCustomer ?? "").trim(),
        moldNo: String(body.moldNo ?? "").trim(),
        cavityCount,
        cavityLabels: body.cavityLabels
          ? typeof body.cavityLabels === "string"
            ? body.cavityLabels
            : JSON.stringify(body.cavityLabels)
          : null,
        hasPartWeight: Boolean(body.hasPartWeight),
        hasBaseAcs: Boolean(body.hasBaseAcs),
        defaultRemark: body.defaultRemark ? String(body.defaultRemark) : null,
        logoUrl: body.logoUrl || "/images/templates/company-logo-kepi.png",
        drawingUrl: body.drawingUrl || null,
        specDrawingUrl: body.specDrawingUrl || null,
        docNo: String(body.docNo ?? "QP 8.2.4/A1").trim(),
        docRevisionNo: String(body.docRevisionNo ?? "01").trim(),
        docEffectiveDate: String(body.docEffectiveDate ?? "01-sep-04").trim(),
        engPreparedName: body.engPreparedName || null,
        engPreparedSign: body.engPreparedSign || null,
        engCheckedName: body.engCheckedName || null,
        engCheckedSign: body.engCheckedSign || null,
        engApprovedName: body.engApprovedName || null,
        engApprovedSign: body.engApprovedSign || null,
        appearanceItems: {
          create: appearanceItems.map((item, idx) => ({
            sortOrder: idx + 1,
            itemNo: String(item.itemNo || idx + 1),
            item: String(item.item || ""),
            limit: String(item.limit || ""),
          })),
        },
        materialItems: {
          create: materialItems.map((item, idx) => ({
            sortOrder: idx + 1,
            itemNo: String(item.itemNo || idx + 1),
            item: String(item.item || ""),
            specification: String(item.specification || ""),
          })),
        },
        revisions: {
          create: revisions.map((rev, idx) => ({
            sortOrder: idx + 1,
            revNo: String(rev.revNo || "00"),
            revDate: String(rev.revDate || ""),
            description: String(rev.description || ""),
            by: String(rev.by || ""),
          })),
        },
        measurementItems: {
          create: measurementItems.map((m, idx) => ({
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
          })),
        },
      },
      include: {
        appearanceItems: { orderBy: { sortOrder: "asc" } },
        materialItems: { orderBy: { sortOrder: "asc" } },
        revisions: { orderBy: { sortOrder: "asc" } },
        measurementItems: { orderBy: { sortOrder: "asc" } },
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    console.error("POST /api/parts error:", err);
    return NextResponse.json({ error: "Failed to create part template" }, { status: 500 });
  }
}

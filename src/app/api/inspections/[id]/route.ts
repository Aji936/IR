import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeOverallResult, safeJsonParse } from "@/lib/autoJudge";
import { ChecklistResultsMap, MeasurementValuesMap } from "@/lib/types";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const record = await prisma.inspectionRecord.findUnique({
      where: { id },
      include: {
        part: {
          include: {
            appearanceItems: { orderBy: { sortOrder: "asc" } },
            materialItems: { orderBy: { sortOrder: "asc" } },
            revisions: { orderBy: { sortOrder: "asc" } },
            measurementItems: { orderBy: { sortOrder: "asc" } },
          },
        },
      },
    });

    if (!record) {
      return NextResponse.json({ error: "Inspection record not found" }, { status: 404 });
    }

    return NextResponse.json({
      ...record,
      appearanceResults: safeJsonParse<ChecklistResultsMap>(record.appearanceResults, {}),
      materialResults: safeJsonParse<ChecklistResultsMap>(record.materialResults, {}),
      measurementValues: safeJsonParse<MeasurementValuesMap>(record.measurementValues, {}),
    });
  } catch (err) {
    console.error("GET /api/inspections/[id] error:", err);
    return NextResponse.json({ error: "Failed to load inspection record" }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    const existing = await prisma.inspectionRecord.findUnique({
      where: { id },
      include: {
        part: {
          include: {
            appearanceItems: { orderBy: { sortOrder: "asc" } },
            materialItems: { orderBy: { sortOrder: "asc" } },
            measurementItems: { orderBy: { sortOrder: "asc" } },
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Inspection record not found" }, { status: 404 });
    }

    const appearanceResults: ChecklistResultsMap =
      body.appearanceResults ?? safeJsonParse(existing.appearanceResults, {});
    const materialResults: ChecklistResultsMap =
      body.materialResults ?? safeJsonParse(existing.materialResults, {});
    const measurementValues: MeasurementValuesMap =
      body.measurementValues ?? safeJsonParse(existing.measurementValues, {});

    const effectiveCavityCount = Math.max(
      1,
      Math.min(16, Number(body.cavityCount) || existing.cavityCount || existing.part.cavityCount)
    );

    const overallResult = computeOverallResult({
      appearanceItems: existing.part.appearanceItems,
      materialItems: existing.part.materialItems,
      measurementItems: existing.part.measurementItems,
      cavityCount: effectiveCavityCount,
      appearanceResults,
      materialResults,
      measurementValues,
      baseAcsResult:
        body.baseAcsResult !== undefined ? body.baseAcsResult : existing.baseAcsResult,
    });

    const updated = await prisma.inspectionRecord.update({
      where: { id },
      data: {
        modelCustomer:
          body.modelCustomer !== undefined ? body.modelCustomer : existing.modelCustomer,
        moldNo: body.moldNo !== undefined ? body.moldNo : existing.moldNo,
        gradeMaterial:
          body.gradeMaterial !== undefined ? body.gradeMaterial : existing.gradeMaterial,
        cavityCount: effectiveCavityCount,
        partWeight1Cav:
          body.partWeight1Cav !== undefined ? body.partWeight1Cav : existing.partWeight1Cav,
        partWeightAllCav:
          body.partWeightAllCav !== undefined ? body.partWeightAllCav : existing.partWeightAllCav,
        baseAcsResult:
          body.baseAcsResult !== undefined ? body.baseAcsResult : existing.baseAcsResult,
        productionDate: body.productionDate ?? existing.productionDate,
        inspectionDate: body.inspectionDate ?? existing.inspectionDate,
        inspectionTime: body.inspectionTime ?? existing.inspectionTime,
        machineNo: body.machineNo ?? existing.machineNo,
        shift: body.shift ?? existing.shift,
        sampleAs: body.sampleAs ?? existing.sampleAs,
        materialLotNo: body.materialLotNo ?? existing.materialLotNo,
        temperature: body.temperature ?? existing.temperature,
        humidity: body.humidity ?? existing.humidity,
        samplingTime: body.samplingTime ?? existing.samplingTime,
        remark: body.remark !== undefined ? body.remark : existing.remark,
        overallResult,
        inspectedByName:
          body.inspectedByName !== undefined ? body.inspectedByName : existing.inspectedByName,
        inspectedBySign:
          body.inspectedBySign !== undefined ? body.inspectedBySign : existing.inspectedBySign,
        checkedByName:
          body.checkedByName !== undefined ? body.checkedByName : existing.checkedByName,
        checkedBySign:
          body.checkedBySign !== undefined ? body.checkedBySign : existing.checkedBySign,
        approvedByName:
          body.approvedByName !== undefined ? body.approvedByName : existing.approvedByName,
        approvedBySign:
          body.approvedBySign !== undefined ? body.approvedBySign : existing.approvedBySign,
        engPreparedName:
          body.engPreparedName !== undefined ? body.engPreparedName : existing.engPreparedName,
        engPreparedSign:
          body.engPreparedSign !== undefined ? body.engPreparedSign : existing.engPreparedSign,
        engCheckedName:
          body.engCheckedName !== undefined ? body.engCheckedName : existing.engCheckedName,
        engCheckedSign:
          body.engCheckedSign !== undefined ? body.engCheckedSign : existing.engCheckedSign,
        engApprovedName:
          body.engApprovedName !== undefined ? body.engApprovedName : existing.engApprovedName,
        engApprovedSign:
          body.engApprovedSign !== undefined ? body.engApprovedSign : existing.engApprovedSign,
        appearanceResults: JSON.stringify(appearanceResults),
        materialResults: JSON.stringify(materialResults),
        measurementValues: JSON.stringify(measurementValues),
      },
    });

    return NextResponse.json({
      ...updated,
      appearanceResults,
      materialResults,
      measurementValues,
    });
  } catch (err) {
    console.error("PUT /api/inspections/[id] error:", err);
    return NextResponse.json({ error: "Failed to update inspection record" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.inspectionRecord.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/inspections/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete inspection record" }, { status: 500 });
  }
}

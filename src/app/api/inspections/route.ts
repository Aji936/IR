import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeOverallResult, safeJsonParse } from "@/lib/autoJudge";
import { ChecklistResultsMap, MeasurementValuesMap, PartRevisionDTO } from "@/lib/types";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const partId = searchParams.get("partId")?.trim();
    const result = searchParams.get("result")?.trim();
    const date = searchParams.get("date")?.trim();
    const shift = searchParams.get("shift")?.trim();
    const q = searchParams.get("q")?.trim();

    const records = await prisma.inspectionRecord.findMany({
      where: {
        ...(partId ? { partId } : {}),
        ...(result && result !== "ALL" ? { overallResult: result } : {}),
        ...(date ? { inspectionDate: date } : {}),
        ...(shift && shift !== "ALL" ? { shift } : {}),
        ...(q
          ? {
              OR: [
                { machineNo: { contains: q } },
                { materialLotNo: { contains: q } },
                { inspectedByName: { contains: q } },
                { part: { partName: { contains: q } } },
                { part: { partNo: { contains: q } } },
                { part: { registerNo: { contains: q } } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }],
      include: {
        part: {
          select: {
            id: true,
            registerNo: true,
            partName: true,
            partNo: true,
            moldNo: true,
            cavityCount: true,
            modelCustomer: true,
          },
        },
      },
    });

    return NextResponse.json(
      records.map((r) => ({
        ...r,
        revisionEntries: r.revisionEntries
          ? safeJsonParse<PartRevisionDTO[] | null>(r.revisionEntries, null)
          : null,
        appearanceResults: safeJsonParse<ChecklistResultsMap>(r.appearanceResults, {}),
        materialResults: safeJsonParse<ChecklistResultsMap>(r.materialResults, {}),
        measurementValues: safeJsonParse<MeasurementValuesMap>(r.measurementValues, {}),
      }))
    );
  } catch (err) {
    console.error("GET /api/inspections error:", err);
    return NextResponse.json({ error: "Failed to load inspection records" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.partId) {
      return NextResponse.json({ error: "Part template must be selected" }, { status: 400 });
    }

    const part = await prisma.partTemplate.findUnique({
      where: { id: String(body.partId) },
      include: {
        appearanceItems: { orderBy: { sortOrder: "asc" } },
        materialItems: { orderBy: { sortOrder: "asc" } },
        measurementItems: { orderBy: { sortOrder: "asc" } },
      },
    });

    if (!part) {
      return NextResponse.json({ error: "Selected part template not found" }, { status: 404 });
    }

    const appearanceResults: ChecklistResultsMap = body.appearanceResults ?? {};
    const materialResults: ChecklistResultsMap = body.materialResults ?? {};
    const measurementValues: MeasurementValuesMap = body.measurementValues ?? {};

    const effectiveCavityCount = Math.max(
      1,
      Math.min(16, Number(body.cavityCount) || part.cavityCount)
    );

    const overallResult = computeOverallResult({
      appearanceItems: part.appearanceItems,
      materialItems: part.materialItems,
      measurementItems: part.measurementItems,
      cavityCount: effectiveCavityCount,
      appearanceResults,
      materialResults,
      measurementValues,
      baseAcsResult: body.baseAcsResult ?? null,
    });

    const revisionEntries: PartRevisionDTO[] | null = Array.isArray(body.revisionEntries)
      ? body.revisionEntries.map((rv: Partial<PartRevisionDTO>, idx: number) => ({
          sortOrder: idx + 1,
          revNo: String(rv.revNo ?? "").trim(),
          revDate: String(rv.revDate ?? "").trim(),
          description: String(rv.description ?? "").trim(),
          by: String(rv.by ?? "").trim(),
        }))
      : null;

    const created = await prisma.inspectionRecord.create({
      data: {
        partId: part.id,
        modelCustomer: body.modelCustomer ? String(body.modelCustomer) : part.modelCustomer,
        moldNo: body.moldNo ? String(body.moldNo) : part.moldNo,
        gradeMaterial: body.gradeMaterial ? String(body.gradeMaterial) : part.gradeMaterial,
        cavityCount: effectiveCavityCount,
        partWeight1Cav: body.partWeight1Cav ? String(body.partWeight1Cav) : null,
        partWeightAllCav: body.partWeightAllCav ? String(body.partWeightAllCav) : null,
        baseAcsResult: body.baseAcsResult ? String(body.baseAcsResult) : null,
        productionDate: String(body.productionDate ?? ""),
        inspectionDate: String(body.inspectionDate ?? ""),
        inspectionTime: String(body.inspectionTime ?? ""),
        machineNo: String(body.machineNo ?? ""),
        shift: String(body.shift ?? "1"),
        sampleAs: String(body.sampleAs ?? "MASS_PROD"),
        materialLotNo: String(body.materialLotNo ?? ""),
        temperature: String(body.temperature ?? ""),
        humidity: String(body.humidity ?? ""),
        samplingTime: String(body.samplingTime ?? ""),
        remark: body.remark ? String(body.remark) : null,
        overallResult,
        beforeResultStatus: body.beforeResultStatus ? String(body.beforeResultStatus) : null,
        beforeResultSign: body.beforeResultSign || null,
        beforeResultByName: body.beforeResultByName ? String(body.beforeResultByName) : null,
        afterResultStatus: body.afterResultStatus ? String(body.afterResultStatus) : null,
        afterResultSign: body.afterResultSign || null,
        afterResultByName: body.afterResultByName ? String(body.afterResultByName) : null,
        revisionEntries: revisionEntries ? JSON.stringify(revisionEntries) : null,
        inspectedByName: body.inspectedByName || null,
        inspectedBySign: body.inspectedBySign || null,
        checkedByName: body.checkedByName || null,
        checkedBySign: body.checkedBySign || null,
        approvedByName: body.approvedByName || null,
        approvedBySign: body.approvedBySign || null,
        engPreparedName: body.engPreparedName ?? part.engPreparedName ?? null,
        engPreparedSign: body.engPreparedSign ?? part.engPreparedSign ?? null,
        engCheckedName: body.engCheckedName ?? part.engCheckedName ?? null,
        engCheckedSign: body.engCheckedSign ?? part.engCheckedSign ?? null,
        engApprovedName: body.engApprovedName ?? part.engApprovedName ?? null,
        engApprovedSign: body.engApprovedSign ?? part.engApprovedSign ?? null,
        appearanceResults: JSON.stringify(appearanceResults),
        materialResults: JSON.stringify(materialResults),
        measurementValues: JSON.stringify(measurementValues),
      },
    });

    return NextResponse.json(
      {
        ...created,
        revisionEntries,
        appearanceResults,
        materialResults,
        measurementValues,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/inspections error:", err);
    return NextResponse.json({ error: "Failed to save inspection record" }, { status: 500 });
  }
}

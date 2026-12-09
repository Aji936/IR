import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();

async function main() {
  const parts = await prisma.partTemplate.findMany({
    orderBy: [{ partName: "asc" }, { registerNo: "asc" }],
    include: {
      appearanceItems: { orderBy: { sortOrder: "asc" } },
      materialItems: { orderBy: { sortOrder: "asc" } },
      revisions: { orderBy: { sortOrder: "asc" } },
      measurementItems: { orderBy: { sortOrder: "asc" } },
    },
  });

  console.log(`\n=== VERIFIKASI TOTAL ${parts.length} MASTER PART DI DATABASE ===`);
  let missingDrawings = 0;
  for (const p of parts) {
    const drawExists = p.drawingUrl
      ? fs.existsSync(path.resolve(process.cwd(), "public", p.drawingUrl.replace(/^\//, "")))
      : false;
    if (!drawExists) missingDrawings++;
    console.log(
      `- ${p.partName} | ${p.partNo} | Reg:${p.registerNo} | Mold:${p.moldNo} | Grade:${p.gradeMaterial} | Cav:${p.cavityCount} | Meas:${p.measurementItems.length} | Draw:${drawExists ? "OK" : "MISSING"} (${p.drawingUrl ?? "none"})`
    );
  }
  console.log(`Missing drawings: ${missingDrawings}`);

  // Also check if any part has empty measurement items or suspicious date-strings in Basic/Tol
  let suspiciousDates = 0;
  for (const p of parts) {
    for (const m of p.measurementItems) {
      if (/^202\d-\d{2}-\d{2}$/.test(m.basic) || /^202\d-\d{2}-\d{2}$/.test(m.toleranceMax) || /^202\d-\d{2}-\d{2}$/.test(m.toleranceMin)) {
        suspiciousDates++;
        console.log(`  [WARN DATE] ${p.partName} item ${m.itemLabel}: basic=${m.basic} max=${m.toleranceMax} min=${m.toleranceMin}`);
      }
    }
  }
  console.log(`Suspicious un-decoded date values: ${suspiciousDates}`);

  // Save full snapshot of all parts except the 2 manually-coded seed parts (WORM GEAR & HELICAL GEAR SUB-ASSY)
  const batchParts = parts
    .filter((p) => p.registerNo !== "IR.INJ.009.24" && p.registerNo !== "IR.INJ.014.24")
    .map((p) => ({
      registerNo: p.registerNo,
      revisionNo: p.revisionNo,
      effectiveDate: p.effectiveDate,
      partName: p.partName,
      partNo: p.partNo,
      gradeMaterial: p.gradeMaterial,
      color: p.color,
      modelCustomer: p.modelCustomer,
      moldNo: p.moldNo,
      cavityCount: p.cavityCount,
      cavityLabels: p.cavityLabels ? JSON.parse(p.cavityLabels) : [],
      hasPartWeight: p.hasPartWeight,
      hasBaseAcs: p.hasBaseAcs,
      defaultRemark: p.defaultRemark,
      logoUrl: p.logoUrl,
      drawingUrl: p.drawingUrl,
      specDrawingUrl: p.specDrawingUrl,
      docNo: p.docNo,
      docRevisionNo: p.docRevisionNo,
      docEffectiveDate: p.docEffectiveDate,
      engPreparedName: p.engPreparedName || "Eng",
      engCheckedName: p.engCheckedName || "QC",
      engApprovedName: p.engApprovedName || "QA",
      appearanceItems: p.appearanceItems.map((x) => ({
        sortOrder: x.sortOrder,
        itemNo: x.itemNo,
        item: x.item,
        limit: x.limit,
      })),
      materialItems: p.materialItems.map((x) => ({
        sortOrder: x.sortOrder,
        itemNo: x.itemNo,
        item: x.item,
        specification: x.specification,
      })),
      revisions: p.revisions.map((x) => ({
        sortOrder: x.sortOrder,
        revNo: x.revNo,
        revDate: x.revDate,
        description: x.description,
        by: x.by,
      })),
      measurementItems: p.measurementItems.map((x) => ({
        sortOrder: x.sortOrder,
        blockOrder: x.blockOrder,
        blockName: x.blockName,
        itemLabel: x.itemLabel,
        itemName: x.itemName,
        symbol: x.symbol,
        itemType: x.itemType,
        basic: x.basic,
        tolUpper: x.tolUpper,
        tolLower: x.tolLower,
        toleranceMax: x.toleranceMax,
        toleranceMin: x.toleranceMin,
        instrumentUse: x.instrumentUse,
        equipmentNo: x.equipmentNo,
      })),
    }));

  const outJsonPath = path.resolve(process.cwd(), "public", "templates", "batch-imported-parts.json");
  fs.writeFileSync(outJsonPath, JSON.stringify(batchParts, null, 2), "utf-8");
  console.log(`Saved ${batchParts.length} Excel templates to ${outJsonPath}`);

  // Print Master Table counts
  const [custs, molds, grades, mats] = await Promise.all([
    prisma.masterCustomer.count(),
    prisma.masterMold.count(),
    prisma.masterGrade.count(),
    prisma.masterMaterial.count(),
  ]);
  console.log(`Master counts -> Customers:${custs} | Molds:${molds} | Grades:${grades} | Materials:${mats}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

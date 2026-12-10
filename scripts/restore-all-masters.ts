import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();

interface SnapshotPart {
  registerNo: string;
  revisionNo: string;
  effectiveDate: string;
  partName: string;
  partNo: string;
  gradeMaterial: string;
  color: string;
  modelCustomer: string;
  moldNo: string;
  cavityCount: number;
  cavityLabels: string[];
  hasPartWeight: boolean;
  hasBaseAcs: boolean;
  defaultRemark: string | null;
  logoUrl: string;
  drawingUrl: string | null;
  specDrawingUrl: string | null;
  docNo: string;
  docRevisionNo: string;
  docEffectiveDate: string;
  engPreparedName: string;
  engCheckedName: string;
  engApprovedName: string;
  appearanceItems: { sortOrder: number; itemNo: string; item: string; limit: string }[];
  materialItems: { sortOrder: number; itemNo: string; item: string; specification: string }[];
  revisions: { sortOrder: number; revNo: string; revDate: string; description: string; by: string }[];
  measurementItems: {
    sortOrder: number;
    blockOrder: number;
    blockName: string;
    itemLabel: string;
    itemName: string | null;
    symbol: string | null;
    itemType: string;
    basic: string;
    tolUpper: string | null;
    tolLower: string | null;
    toleranceMax: string;
    toleranceMin: string;
    instrumentUse: string;
    equipmentNo: string;
  }[];
}

function norm(s: string): string {
  return s.replace(/\s+/g, " ").trim().toUpperCase();
}

async function main() {
  const batchPath = path.resolve(process.cwd(), "public", "templates", "batch-imported-parts.json");
  if (!fs.existsSync(batchPath)) {
    throw new Error(`Snapshot file not found: ${batchPath}`);
  }
  const batchParts = JSON.parse(fs.readFileSync(batchPath, "utf-8")) as SnapshotPart[];

  // Also include HELICAL GEAR SUB-ASSY (sample part from seed.ts)
  const sampleSecond: SnapshotPart = {
    registerNo: "IR.INJ.014.24",
    revisionNo: "01",
    effectiveDate: "12-Aug-24",
    partName: "HELICAL GEAR SUB-ASSY",
    partNo: "H2G-0240-05",
    gradeMaterial: "PA66-GF30",
    color: "BLACK",
    modelCustomer: "K2SA / HONDA",
    moldNo: "JV-M204",
    cavityCount: 2,
    cavityLabels: ["Cav. 1", "Cav. 2"],
    hasPartWeight: false,
    hasBaseAcs: false,
    defaultRemark: null,
    logoUrl: "/images/templates/company-logo-kepi.png",
    drawingUrl: "/uploads/drawings/helical-gear-h2g-0240-05.png",
    specDrawingUrl: null,
    docNo: "QP 8.2.4/A1",
    docRevisionNo: "01",
    docEffectiveDate: "01-sep-04",
    engPreparedName: "Eng",
    engCheckedName: "QC",
    engApprovedName: "QA",
    appearanceItems: [
      { sortOrder: 1, itemNo: "1", item: "Flashing", limit: "Max 0.08" },
      { sortOrder: 2, itemNo: "2", item: "Silver Streak", limit: "Free" },
      { sortOrder: 3, itemNo: "3", item: "Short Mold", limit: "Free" },
      { sortOrder: 4, itemNo: "4", item: "Burn Mark", limit: "Free" },
      { sortOrder: 5, itemNo: "5", item: "Warpage", limit: "Max 0.10" },
    ],
    materialItems: [
      { sortOrder: 1, itemNo: "1", item: "Material Name", specification: "PA66 + 30% GF" },
      { sortOrder: 2, itemNo: "2", item: "Grade", specification: "CM3001G-30" },
      { sortOrder: 3, itemNo: "3", item: "Color", specification: "BLACK" },
      { sortOrder: 4, itemNo: "4", item: "Material Mixing Ratio", specification: "V : 100%" },
    ],
    revisions: [
      { sortOrder: 1, revNo: "00", revDate: "05-May-24", description: "Initial Release", by: "Eng" },
    ],
    measurementItems: [
      {
        sortOrder: 1,
        blockOrder: 1,
        blockName: "MEASURE RESULT",
        itemLabel: "1",
        itemName: "Outer Diameter",
        symbol: "STAR",
        itemType: "NUMERIC",
        basic: "Ø 38.0",
        tolUpper: "+0.08",
        tolLower: "-0.08",
        toleranceMax: "38.08",
        toleranceMin: "37.92",
        instrumentUse: "DM",
        equipmentNo: "QC 00 DM",
      },
      {
        sortOrder: 2,
        blockOrder: 1,
        blockName: "MEASURE RESULT",
        itemLabel: "2",
        itemName: "Inner Diameter",
        symbol: "STAR",
        itemType: "NUMERIC",
        basic: "Ø 12.0",
        tolUpper: "+0.04",
        tolLower: "0",
        toleranceMax: "12.04",
        toleranceMin: "12.00",
        instrumentUse: "DI",
        equipmentNo: "QC 0 DI",
      },
      {
        sortOrder: 3,
        blockOrder: 1,
        blockName: "MEASURE RESULT",
        itemLabel: "3",
        itemName: "Overall Height",
        symbol: null,
        itemType: "NUMERIC",
        basic: "22.5",
        tolUpper: "+0.06",
        tolLower: "-0.06",
        toleranceMax: "22.56",
        toleranceMin: "22.44",
        instrumentUse: "DM",
        equipmentNo: "QC 00 DM",
      },
      {
        sortOrder: 4,
        blockOrder: 1,
        blockName: "MEASURE RESULT",
        itemLabel: "4 ( Go )",
        itemName: "Bore Plug Gauge Go",
        symbol: null,
        itemType: "ATTRIBUTE",
        basic: "Ø 12.0",
        tolUpper: null,
        tolLower: null,
        toleranceMax: "12.04",
        toleranceMin: "12.00",
        instrumentUse: "PG",
        equipmentNo: "QC 0 PG",
      },
    ],
  };

  const allToRestore: SnapshotPart[] = [...batchParts, sampleSecond];

  const existingParts = await prisma.partTemplate.findMany({
    select: { id: true, partName: true, registerNo: true, moldNo: true, partNo: true },
  });

  let restoredCount = 0;
  let fixedMoldCount = 0;

  for (const tpl of allToRestore) {
    // Upsert supporting Master Data tables cleanly without touching user data
    if (tpl.modelCustomer) {
      await prisma.masterCustomer.upsert({
        where: { name: tpl.modelCustomer },
        update: {},
        create: {
          name: tpl.modelCustomer,
          code: tpl.modelCustomer.replace(/[^A-Z0-9]/gi, "").slice(0, 8) || null,
        },
      });
    }
    if (tpl.moldNo) {
      await prisma.masterMold.upsert({
        where: { moldNo: tpl.moldNo },
        update: { defaultCavity: tpl.cavityCount, description: `${tpl.partName} (${tpl.partNo})` },
        create: {
          moldNo: tpl.moldNo,
          defaultCavity: tpl.cavityCount,
          description: `${tpl.partName} (${tpl.partNo})`,
        },
      });
    }
    if (tpl.gradeMaterial && tpl.gradeMaterial !== "-") {
      const resinType = tpl.gradeMaterial.toLowerCase().includes("mytex")
        ? "PP Compound (Mytex APG25)"
        : tpl.gradeMaterial.includes("PA9T")
          ? "PA9T (Polyamide 9T + 30% GF)"
          : tpl.gradeMaterial.includes("POM") || tpl.gradeMaterial.includes("DELRIN")
            ? "POM (Delrin Homopolymer)"
            : null;
      await prisma.masterGrade.upsert({
        where: { gradeName: tpl.gradeMaterial },
        update: resinType ? { resinType } : {},
        create: { gradeName: tpl.gradeMaterial, resinType },
      });
    }
    const matName = tpl.materialItems.find((x) => x.item === "Material Name")?.specification;
    const matGrade = tpl.materialItems.find((x) => x.item === "Grade")?.specification;
    const matColor = tpl.materialItems.find((x) => x.item === "Color")?.specification;
    if (matName && matGrade) {
      const dupMat = await prisma.masterMaterial.findFirst({
        where: { materialName: matName, grade: matGrade, color: matColor || tpl.color },
      });
      if (!dupMat) {
        await prisma.masterMaterial.create({
          data: {
            materialName: matName,
            grade: matGrade,
            color: matColor || tpl.color,
            mixingRatio: "V : 100%",
          },
        });
      }
    }

    // Match existing by (partName + registerNo + partNo) so we also catch HOUSING GEAR 3991 2nd whose moldNo was emptied
    const matched = existingParts.find(
      (e) =>
        norm(e.partName) === norm(tpl.partName) &&
        norm(e.registerNo) === norm(tpl.registerNo) &&
        norm(e.partNo) === norm(tpl.partNo)
    );

    if (matched) {
      if (!matched.moldNo && tpl.moldNo) {
        await prisma.partTemplate.update({
          where: { id: matched.id },
          data: { moldNo: tpl.moldNo },
        });
        fixedMoldCount++;
      }
      continue;
    }

    await prisma.partTemplate.create({
      data: {
        registerNo: tpl.registerNo,
        revisionNo: tpl.revisionNo,
        effectiveDate: tpl.effectiveDate,
        partName: tpl.partName,
        partNo: tpl.partNo,
        gradeMaterial: tpl.gradeMaterial,
        color: tpl.color,
        modelCustomer: tpl.modelCustomer,
        moldNo: tpl.moldNo,
        cavityCount: tpl.cavityCount,
        cavityLabels: JSON.stringify(tpl.cavityLabels),
        hasPartWeight: tpl.hasPartWeight,
        hasBaseAcs: tpl.hasBaseAcs,
        defaultRemark: tpl.defaultRemark,
        logoUrl: tpl.logoUrl,
        drawingUrl: tpl.drawingUrl,
        specDrawingUrl: tpl.specDrawingUrl,
        docNo: tpl.docNo,
        docRevisionNo: tpl.docRevisionNo,
        docEffectiveDate: tpl.docEffectiveDate,
        engPreparedName: tpl.engPreparedName,
        engCheckedName: tpl.engCheckedName,
        engApprovedName: tpl.engApprovedName,
        appearanceItems: { create: tpl.appearanceItems },
        materialItems: { create: tpl.materialItems },
        revisions: { create: tpl.revisions },
        measurementItems: { create: tpl.measurementItems },
      },
    });
    restoredCount++;
  }

  console.log(`Restored ${restoredCount} deleted Master Part(s), repaired ${fixedMoldCount} mold field(s).`);
}

main()
  .catch((e) => {
    console.error("Restore error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

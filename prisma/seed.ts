import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

const WORM_GEAR_TEMPLATE = {
  registerNo: "IR.INJ.009.24",
  revisionNo: "02",
  effectiveDate: "17-Apr-25",
  partName: "WORM GEAR",
  partNo: "D1D-0100-10",
  gradeMaterial: "DURACON M90-44",
  color: "NC",
  modelCustomer: "TILT MECHA / JKEI",
  moldNo: "JV-K167",
  cavityCount: 4,
  logoUrl: "/images/templates/company-logo-kepi.png",
  drawingUrl: "/images/templates/worm-gear-checkpoint-drawing.png",
  specDrawingUrl: "/images/templates/worm-gear-gear-spec.png",
  docNo: "QP 8.2.4/A1",
  docRevisionNo: "01",
  docEffectiveDate: "01-sep-04",
  engPreparedName: "Eng",
  engCheckedName: "QC",
  engApprovedName: "QA",
  appearanceItems: [
    { sortOrder: 1, itemNo: "1", item: "Flashing", limit: "Max 0.05" },
    { sortOrder: 2, itemNo: "2", item: "Dented", limit: "Free" },
    { sortOrder: 3, itemNo: "3", item: "Gas Burn", limit: "Free" },
    { sortOrder: 4, itemNo: "4", item: "Cracking", limit: "Free" },
    { sortOrder: 5, itemNo: "5", item: "Gate Long", limit: "Max 0.1" },
    { sortOrder: 6, itemNo: "6", item: "Weld Line", limit: "Free" },
    { sortOrder: 7, itemNo: "7", item: "Broken", limit: "Free" },
    { sortOrder: 8, itemNo: "8", item: "Black Spot", limit: "Free" },
    { sortOrder: 9, itemNo: "9", item: "Short Mold", limit: "Free" },
    { sortOrder: 10, itemNo: "10", item: "Shink Mark", limit: "Free" },
  ],
  materialItems: [
    { sortOrder: 1, itemNo: "1", item: "Material Name", specification: "DURACON" },
    { sortOrder: 2, itemNo: "2", item: "Grade", specification: "M90-44" },
    { sortOrder: 3, itemNo: "3", item: "Color", specification: "NATURAL" },
    { sortOrder: 4, itemNo: "4", item: "Material Mixing Ratio", specification: "V : 100%" },
  ],
  revisions: [
    {
      sortOrder: 1,
      revNo: "01",
      revDate: "24-03-25",
      description: "Additional characteristic",
      by: "Eng",
    },
    {
      sortOrder: 2,
      revNo: "02",
      revDate: "17-Apr-25",
      description: "Modification Change Part No (D1D-0100-00 to D1D-0100-10)",
      by: "Eng",
    },
  ],
  measurementItems: [
    {
      sortOrder: 1,
      itemLabel: "1",
      itemName: "Total Length (14.3 ±0.05)",
      symbol: "STAR",
      itemType: "NUMERIC",
      basic: "14.3",
      tolUpper: "+0.05",
      tolLower: "-0.05",
      toleranceMax: "14.35",
      toleranceMin: "14.25",
      instrumentUse: "DM",
      equipmentNo: "QC 00 DM",
    },
    {
      sortOrder: 2,
      itemLabel: "2",
      itemName: "Deff Of center (Runout 0.05 X)",
      symbol: "STAR",
      itemType: "NUMERIC",
      basic: "Deff Of center",
      tolUpper: null,
      tolLower: null,
      toleranceMax: "0.05",
      toleranceMin: "0.00",
      instrumentUse: "DI",
      equipmentNo: "QC 0 DI",
    },
    {
      sortOrder: 3,
      itemLabel: "3",
      itemName: "Tip Circle Dia Ø 5.7 (0 / -0.05)",
      symbol: "STAR",
      itemType: "NUMERIC",
      basic: "Ø 5.7",
      tolUpper: "0",
      tolLower: "-0.05",
      toleranceMax: "5.70",
      toleranceMin: "5.65",
      instrumentUse: "DM",
      equipmentNo: "QC 00 DM",
    },
    {
      sortOrder: 4,
      itemLabel: "4 ( a )",
      itemName: "Rotating Torque (Use PG Ø 1.505)",
      symbol: "WHEEL",
      itemType: "NUMERIC",
      basic: "Rotating Torque ( Use PG Ø 1.505 )",
      tolUpper: null,
      tolLower: null,
      toleranceMax: "-",
      toleranceMin: "29.4 mN.m",
      instrumentUse: "TG",
      equipmentNo: "QC 00 TG",
    },
    {
      sortOrder: 5,
      itemLabel: "4 ( b )",
      itemName: "Insert Force (Use PG Ø 1.505)",
      symbol: "WHEEL",
      itemType: "NUMERIC",
      basic: "Insert Force ( Use PG Ø 1.505 )",
      tolUpper: null,
      tolLower: null,
      toleranceMax: "70 N",
      toleranceMin: "40 N",
      instrumentUse: "PP",
      equipmentNo: "QC 00 PP",
    },
    {
      sortOrder: 6,
      itemLabel: "4 ( c )",
      itemName: "Insert Force (Use PG Ø 1.51)",
      symbol: "WHEEL",
      itemType: "NUMERIC",
      basic: "Insert Force ( Use PG Ø 1.51 )",
      tolUpper: null,
      tolLower: null,
      toleranceMax: "80 N",
      toleranceMin: "-",
      instrumentUse: "PP",
      equipmentNo: "QC 00 PP",
    },
    {
      sortOrder: 7,
      itemLabel: "5 ( Go )",
      itemName: "Inner Bore Ø 1.5 (-0.03/-0.06) Go",
      symbol: null,
      itemType: "ATTRIBUTE",
      basic: "Ø 1.5",
      tolUpper: "-0.03",
      tolLower: "-0.06",
      toleranceMax: "1.47",
      toleranceMin: "1.44",
      instrumentUse: "PG",
      equipmentNo: "QC 0 PG",
    },
    {
      sortOrder: 8,
      itemLabel: "5 ( Stop )",
      itemName: "Inner Bore Ø 1.5 (-0.03/-0.06) Stop",
      symbol: null,
      itemType: "ATTRIBUTE",
      basic: "Ø 1.5",
      tolUpper: "-0.03",
      tolLower: "-0.06",
      toleranceMax: "1.47",
      toleranceMin: "1.44",
      instrumentUse: "PG",
      equipmentNo: "QC 0 PG",
    },
  ],
};

async function main() {
  console.log("Seeding Users, Master Data, and exact Worm Gear.xlsx template...");

  // 0A. SEED DEFAULT USERS & APPROVERS
  const defaultUsers = [
    {
      username: "admin",
      fullName: "Administrator QA-QC",
      password: "admin123",
      role: "Admin",
      position: "QA-QC Admin",
      canInspect: true,
      canCheck: true,
      canApprove: true,
      stampText: "KEPI | QA-QC | ADMIN",
    },
    {
      username: "operator",
      fullName: "Operator Injection",
      password: "user123",
      role: "User",
      position: "QC Inspector",
      canInspect: true,
      canCheck: false,
      canApprove: false,
      stampText: "KEPI | QC | OPERATOR",
    },
    {
      username: "lia",
      fullName: "LIA (QC)",
      password: "qc123",
      role: "User",
      position: "QC Leader",
      canInspect: true,
      canCheck: true,
      canApprove: false,
      stampText: "KEPI | QC | LIA",
    },
    {
      username: "iwan",
      fullName: "IWAN (QA)",
      password: "qa123",
      role: "Admin",
      position: "QA Supervisor",
      canInspect: false,
      canCheck: true,
      canApprove: true,
      stampText: "KEPI | QA | IWAN",
    },
  ];

  for (const u of defaultUsers) {
    await prisma.user.upsert({
      where: { username: u.username },
      update: {
        fullName: u.fullName,
        role: u.role,
        position: u.position,
        canInspect: u.canInspect,
        canCheck: u.canCheck,
        canApprove: u.canApprove,
        stampText: u.stampText,
      },
      create: {
        username: u.username,
        fullName: u.fullName,
        passwordHash: hashPassword(u.password),
        role: u.role,
        position: u.position,
        canInspect: u.canInspect,
        canCheck: u.canCheck,
        canApprove: u.canApprove,
        stampText: u.stampText,
      },
    });
  }

  // 0B. SEED MASTER DATA TABLES
  const customers = [
    { name: "TILT MECHA / JKEI", code: "JKEI" },
    { name: "K2SA / HONDA", code: "HPM" },
    { name: "D1D / DAIHATSU", code: "ADM" },
  ];
  for (const c of customers) {
    await prisma.masterCustomer.upsert({
      where: { name: c.name },
      update: { code: c.code },
      create: c,
    });
  }

  const molds = [
    { moldNo: "JV-K167", description: "Mold Worm Gear D1D-0100-10", defaultCavity: 4 },
    { moldNo: "JV-M204", description: "Mold Helical Gear H2G-0240-05", defaultCavity: 2 },
    { moldNo: "JV-K168", description: "Mold Worm Gear Backup", defaultCavity: 4 },
  ];
  for (const m of molds) {
    await prisma.masterMold.upsert({
      where: { moldNo: m.moldNo },
      update: { description: m.description, defaultCavity: m.defaultCavity },
      create: m,
    });
  }

  const grades = [
    { gradeName: "DURACON M90-44", resinType: "POM (Polyacetal)" },
    { gradeName: "PA66-GF30", resinType: "Polyamide 66 + 30% GF" },
    { gradeName: "POM F20-03", resinType: "POM Copolymer" },
    { gradeName: "PBT-GF15", resinType: "PBT + 15% Glass Fiber" },
  ];
  for (const g of grades) {
    await prisma.masterGrade.upsert({
      where: { gradeName: g.gradeName },
      update: { resinType: g.resinType },
      create: g,
    });
  }

  const machines = [
    { machineNo: "INJ-01", tonnage: "50T", location: "Line A" },
    { machineNo: "INJ-02", tonnage: "80T", location: "Line A" },
    { machineNo: "INJ-05", tonnage: "100T", location: "Line B" },
    { machineNo: "INJ-12", tonnage: "150T", location: "Line B" },
    { machineNo: "INJ-15", tonnage: "180T", location: "Line C" },
  ];
  for (const mc of machines) {
    await prisma.masterMachine.upsert({
      where: { machineNo: mc.machineNo },
      update: { tonnage: mc.tonnage, location: mc.location },
      create: mc,
    });
  }

  const existingMatCount = await prisma.masterMaterial.count();
  if (existingMatCount === 0) {
    await prisma.masterMaterial.createMany({
      data: [
        { materialName: "DURACON", grade: "M90-44", color: "NATURAL", mixingRatio: "V : 100%" },
        { materialName: "PA66 + 30% GF", grade: "CM3001G-30", color: "BLACK", mixingRatio: "V : 100%" },
        { materialName: "IUPITAL", grade: "F20-03", color: "NATURAL", mixingRatio: "V : 100%" },
      ],
    });
  }

  // Export reusable JSON template snapshot
  const templateDir = path.resolve(process.cwd(), "public", "templates");
  fs.mkdirSync(templateDir, { recursive: true });
  fs.writeFileSync(
    path.join(templateDir, "worm-gear-template.json"),
    JSON.stringify(WORM_GEAR_TEMPLATE, null, 2),
    "utf-8"
  );

  // Clean existing seeded WORM GEAR to replace with 100% exact Excel-extracted spec
  await prisma.partTemplate.deleteMany({
    where: { registerNo: "IR.INJ.009.24" },
  });

  // 1. EXACT PART FROM Worm Gear.xlsx: WORM GEAR (D1D-0100-10)
  const wormGear = await prisma.partTemplate.create({
    data: {
      registerNo: WORM_GEAR_TEMPLATE.registerNo,
      revisionNo: WORM_GEAR_TEMPLATE.revisionNo,
      effectiveDate: WORM_GEAR_TEMPLATE.effectiveDate,
      partName: WORM_GEAR_TEMPLATE.partName,
      partNo: WORM_GEAR_TEMPLATE.partNo,
      gradeMaterial: WORM_GEAR_TEMPLATE.gradeMaterial,
      color: WORM_GEAR_TEMPLATE.color,
      modelCustomer: WORM_GEAR_TEMPLATE.modelCustomer,
      moldNo: WORM_GEAR_TEMPLATE.moldNo,
      cavityCount: WORM_GEAR_TEMPLATE.cavityCount,
      cavityLabels: JSON.stringify(["Cav. 1", "Cav. 2", "Cav. 3", "Cav. 4"]),
      hasPartWeight: false,
      hasBaseAcs: false,
      logoUrl: WORM_GEAR_TEMPLATE.logoUrl,
      drawingUrl: WORM_GEAR_TEMPLATE.drawingUrl,
      specDrawingUrl: WORM_GEAR_TEMPLATE.specDrawingUrl,
      docNo: WORM_GEAR_TEMPLATE.docNo,
      docRevisionNo: WORM_GEAR_TEMPLATE.docRevisionNo,
      docEffectiveDate: WORM_GEAR_TEMPLATE.docEffectiveDate,
      engPreparedName: WORM_GEAR_TEMPLATE.engPreparedName,
      engCheckedName: WORM_GEAR_TEMPLATE.engCheckedName,
      engApprovedName: WORM_GEAR_TEMPLATE.engApprovedName,
      appearanceItems: { create: WORM_GEAR_TEMPLATE.appearanceItems },
      materialItems: { create: WORM_GEAR_TEMPLATE.materialItems },
      revisions: { create: WORM_GEAR_TEMPLATE.revisions },
      measurementItems: { create: WORM_GEAR_TEMPLATE.measurementItems },
    },
    include: {
      appearanceItems: true,
      materialItems: true,
      measurementItems: true,
    },
  });

  // 2. Ensure 2nd sample part exists for testing 17+ dynamic switching
  const existingSecond = await prisma.partTemplate.findFirst({
    where: { registerNo: "IR.INJ.014.24" },
  });
  if (!existingSecond) {
    await prisma.partTemplate.create({
      data: {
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
        logoUrl: "/images/templates/company-logo-kepi.png",
        drawingUrl: "/uploads/drawings/helical-gear-h2g-0240-05.png",
        docNo: "QP 8.2.4/A1",
        docRevisionNo: "01",
        docEffectiveDate: "01-sep-04",
        engPreparedName: "Eng",
        engCheckedName: "QC",
        engApprovedName: "QA",
        appearanceItems: {
          create: [
            { sortOrder: 1, itemNo: "1", item: "Flashing", limit: "Max 0.08" },
            { sortOrder: 2, itemNo: "2", item: "Silver Streak", limit: "Free" },
            { sortOrder: 3, itemNo: "3", item: "Short Mold", limit: "Free" },
            { sortOrder: 4, itemNo: "4", item: "Burn Mark", limit: "Free" },
            { sortOrder: 5, itemNo: "5", item: "Warpage", limit: "Max 0.10" },
          ],
        },
        materialItems: {
          create: [
            { sortOrder: 1, itemNo: "1", item: "Material Name", specification: "PA66 + 30% GF" },
            { sortOrder: 2, itemNo: "2", item: "Grade", specification: "CM3001G-30" },
            { sortOrder: 3, itemNo: "3", item: "Color", specification: "BLACK" },
            { sortOrder: 4, itemNo: "4", item: "Material Mixing Ratio", specification: "V : 100%" },
          ],
        },
        revisions: {
          create: [
            { sortOrder: 1, revNo: "00", revDate: "05-May-24", description: "Initial Release", by: "Eng" },
          ],
        },
        measurementItems: {
          create: [
            {
              sortOrder: 1,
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
              itemLabel: "3",
              itemName: "Overall Height",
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
              itemLabel: "4 ( Go )",
              itemName: "Bore Plug Gauge Go",
              itemType: "ATTRIBUTE",
              basic: "Ø 12.0",
              toleranceMax: "12.04",
              toleranceMin: "12.00",
              instrumentUse: "PG",
              equipmentNo: "QC 0 PG",
            },
          ],
        },
      },
    });
  }

  // 3. SEED SAMPLE COMPLETED RECORD FOR EXACT WORM GEAR
  const appResults: Record<string, "OK" | "NG"> = {};
  for (const a of wormGear.appearanceItems) appResults[a.id] = "OK";

  const matResults: Record<string, "OK" | "NG"> = {};
  for (const m of wormGear.materialItems) matResults[m.id] = "OK";

  const mItems = wormGear.measurementItems.sort((a, b) => a.sortOrder - b.sortOrder);
  const sampleGrid: Record<string, { n1: string; n2: string }[]> = {
    "1": [
      { n1: "14.31", n2: "14.30" },
      { n1: "14.29", n2: "14.32" },
      { n1: "14.30", n2: "14.35" }, // D (upper limit)
      { n1: "14.28", n2: "14.31" },
    ],
    "2": [
      { n1: "0.02", n2: "0.02" },
      { n1: "0.03", n2: "0.02" },
      { n1: "0.02", n2: "0.01" },
      { n1: "0.03", n2: "0.02" },
    ],
    "3": [
      { n1: "5.68", n2: "5.67" },
      { n1: "5.69", n2: "5.68" },
      { n1: "5.67", n2: "5.68" },
      { n1: "5.65", n2: "5.68" }, // D (lower limit)
    ],
    "4 ( a )": [
      { n1: "34.5", n2: "33.8" },
      { n1: "35.0", n2: "34.2" },
      { n1: "32.8", n2: "33.4" },
      { n1: "34.0", n2: "33.5" },
    ],
    "4 ( b )": [
      { n1: "52", n2: "54" },
      { n1: "55", n2: "53" },
      { n1: "51", n2: "56" },
      { n1: "54", n2: "52" },
    ],
    "4 ( c )": [
      { n1: "64", n2: "66" },
      { n1: "65", n2: "63" },
      { n1: "67", n2: "65" },
      { n1: "64", n2: "66" },
    ],
    "5 ( Go )": [
      { n1: "OK", n2: "OK" },
      { n1: "OK", n2: "OK" },
      { n1: "OK", n2: "OK" },
      { n1: "OK", n2: "OK" },
    ],
    "5 ( Stop )": [
      { n1: "OK", n2: "OK" },
      { n1: "OK", n2: "OK" },
      { n1: "OK", n2: "OK" },
      { n1: "OK", n2: "OK" },
    ],
  };

  const measurementValues: Record<string, Record<string, { n1: string; n2: string }>> = {};
  for (const mi of mItems) {
    const rows = sampleGrid[mi.itemLabel] ?? [];
    measurementValues[mi.id] = {};
    for (let c = 1; c <= 4; c++) {
      measurementValues[mi.id][String(c)] = rows[c - 1] ?? { n1: "", n2: "" };
    }
  }

  await prisma.inspectionRecord.create({
    data: {
      partId: wormGear.id,
      modelCustomer: wormGear.modelCustomer,
      moldNo: wormGear.moldNo,
      gradeMaterial: wormGear.gradeMaterial,
      cavityCount: wormGear.cavityCount,
      productionDate: "2026-12-07",
      inspectionDate: "2026-12-07",
      inspectionTime: "08:00",
      machineNo: "INJ-12",
      shift: "1",
      sampleAs: "MASS_PROD",
      materialLotNo: "DRM90-250417-A",
      temperature: "24.5 °C",
      humidity: "54 %",
      samplingTime: "07:30",
      remark: "All appearance, material & Cav 1-4 dimensional checks OK per IR.INJ.009.24 Rev.02.",
      overallResult: "OK",
      inspectedByName: "Operator Injection",
      checkedByName: "LIA (QC)",
      approvedByName: "IWAN (QA)",
      engPreparedName: "Eng",
      engCheckedName: "QC",
      engApprovedName: "QA",
      appearanceResults: JSON.stringify(appResults),
      materialResults: JSON.stringify(matResults),
      measurementValues: JSON.stringify(measurementValues),
    },
  });

  // 4. AUTO-IMPORT ALL BATCH EXCEL MASTER PART TEMPLATES (Gear 0840/0870, Helical 0620/0730, Housing Gear 0020/0030/3971/3980/3991/4000)
  const batchJsonPath = path.resolve(process.cwd(), "public", "templates", "batch-imported-parts.json");
  const fallback8Path = path.resolve(process.cwd(), "public", "templates", "imported-8-parts.json");
  const importedJsonPath = fs.existsSync(batchJsonPath) ? batchJsonPath : fallback8Path;
  if (fs.existsSync(importedJsonPath)) {
    const importedParts = JSON.parse(fs.readFileSync(importedJsonPath, "utf-8")) as Array<{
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
    }>;

    for (const tpl of importedParts) {
      // Auto-seed unique Model/Customer
      if (tpl.modelCustomer) {
        await prisma.masterCustomer.upsert({
          where: { name: tpl.modelCustomer },
          update: {},
          create: { name: tpl.modelCustomer, code: tpl.modelCustomer.replace(/[^A-Z0-9]/gi, "").slice(0, 8) || null },
        });
      }
      // Auto-seed unique Mold No.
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
      // Auto-seed unique Grade Material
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
      // Auto-seed unique Material Identification row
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

      // Deduplicate by composite (partName, registerNo, moldNo) so shared registerNo across different parts never collide
      const existing = await prisma.partTemplate.findFirst({
        where: {
          partName: tpl.partName,
          registerNo: tpl.registerNo,
          moldNo: tpl.moldNo,
        },
      });
      if (existing) continue;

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
    }
    console.log(`Synced ${importedParts.length} Excel Master Parts & all Master Data tables!`);
  }

  console.log("Seed complete: WORM GEAR + all Excel Master Templates ready!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import ExcelJS from "exceljs";
import fs from "fs";
import path from "path";

interface ExtractedMeasurement {
  sortOrder: number;
  blockOrder: number;
  blockName: string;
  itemLabel: string;
  itemName: string | null;
  symbol: string | null;
  itemType: "NUMERIC" | "ATTRIBUTE";
  basic: string;
  tolUpper: string | null;
  tolLower: string | null;
  toleranceMax: string;
  toleranceMin: string;
  instrumentUse: string;
  equipmentNo: string;
}

interface ExtractedTemplate {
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
  measurementItems: ExtractedMeasurement[];
}

function getMasterCellText(ws: ExcelJS.Worksheet, row: number, col: number): string {
  const cell = ws.getCell(row, col);
  const master = cell.master || cell;
  const val = master.value;
  if (val === null || val === undefined) return "";
  if (typeof val === "object" && "richText" in val && Array.isArray(val.richText)) {
    return val.richText.map((r) => r.text).join("").replace(/\r?\n/g, " ").trim();
  }
  if (typeof val === "object" && "formula" in val) {
    const res = "result" in val ? val.result : "";
    if (res instanceof Date) return formatDateFromExcel(res, master.numFmt);
    return res !== undefined && res !== null && res !== "" ? String(res).trim() : "";
  }
  if (val instanceof Date) {
    return formatDateFromExcel(val, master.numFmt);
  }
  if (typeof val === "number") {
    const fmt = (master.numFmt || "").trim();
    if (fmt.includes("0.000")) return val.toFixed(3);
    if (fmt.includes("0.00")) return val.toFixed(2);
    if (fmt.includes("0.0")) return val.toFixed(1);
    return String(val);
  }
  return String(val).replace(/\r?\n/g, " ").trim();
}

function formatDateFromExcel(d: Date, numFmt?: string): string {
  const fmt = (numFmt || "").toLowerCase();
  if (fmt === "d.m" || fmt === "d\\.m") {
    return `${d.getUTCDate()}.${d.getUTCMonth() + 1}`;
  }
  if (fmt === "d-mmm" || fmt === "d-mmm-yy" || fmt === "dd-mmm-yy") {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const yy = String(d.getUTCFullYear()).slice(-2);
    // Catch Excel locale date misuse like "2025-09-05" for "5.9"
    if (fmt === "d-mmm") return `${d.getUTCDate()}.${d.getUTCMonth() + 1}`;
    return `${dd}-${months[d.getUTCMonth()]}-${yy}`;
  }
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${day}-${m}-${y}`;
}

/**
 * Fix Indonesian/European Excel locale thousands-separator numbers like 23340 -> 23.340,
 * 530 -> 0.530, 50 -> 0.050, 200 -> 0.200 when compared against Basic dimension.
 */
function normalizeScaledDecimal(rawTol: string, basic: string): string {
  const t = rawTol.trim();
  if (!t || t === "-" || /[°'a-zA-Z><]/.test(t)) return t;
  if (!/^-?\d+$/.test(t)) return t; // already has decimal point or non-integer
  const intVal = Number(t);
  if (intVal === 0) return "0.00";

  // Check if basic is small decimal or radius (e.g. "R0.1", "R0.22", "9XR0.5", "8XR0.5", "General", "Tooth surface", "Ø23.6", "Ø16.0", "6716")
  const bLower = basic.toLowerCase();
  if (bLower.includes("general") || bLower.includes("burr")) {
    if (intVal >= 10 && intVal <= 999) return (intVal / 1000).toFixed(3);
  }
  if (bLower.includes("r0.") || bLower.includes("r 0.")) {
    if (intVal >= 50 && intVal <= 999) return (intVal / 1000).toFixed(3);
  }

  const basicNums = basic.match(/\d+(\.\d+)?/g);
  if (basicNums && basicNums.length > 0) {
    // Pick the dimensional number (last number for "9XR0.5" -> 0.5, first for "Ø23.6" -> 23.6)
    const refStr = bLower.includes("xr") ? basicNums[basicNums.length - 1] : basicNums[0];
    const refNum = Number(refStr);
    if (!Number.isNaN(refNum) && refNum > 0) {
      // If tolerance integer is ~1000x the reference number, divide by 1000
      const ratio = Math.abs(intVal) / refNum;
      if (ratio >= 400 && ratio <= 2500) {
        return (intVal / 1000).toFixed(3);
      }
      // Special case: Basic itself was stored as 6716 or 10248 (1000x scaled)
      if (refNum >= 1000 && Math.abs(intVal) >= 1000 && Math.abs(intVal - refNum) < 200) {
        return (intVal / 1000).toFixed(3);
      }
    }
  }
  return t;
}

function normalizeBasicText(rawBasic: string, tolMax: string): string {
  const b = rawBasic.trim();
  // Catch date-misinterpreted "5.9" (2025-09-05 or 05-09-2025)
  if (/^(202\d-09-05|05-09-202\d)$/.test(b) && tolMax.includes("5.9")) {
    return "> 5.9";
  }
  if (/^\d{4,5}$/.test(b)) {
    const n = Number(b);
    if (n >= 1000) return (n / 1000).toFixed(3);
  }
  return b;
}

function cleanPrefixColon(s: string): string {
  return s.replace(/^:\s*/, "").trim();
}

function parseSheetBlocks(
  ws: ExcelJS.Worksheet,
  isHelical0620: boolean
): {
  cavityLabels: string[];
  measurementItems: ExtractedMeasurement[];
} {
  const merges = (ws as unknown as { _merges: Record<string, { model: { top: number; left: number; bottom: number; right: number } }> })._merges || {};

  // Find all rows where col A (1) has "Item" (measurement table header rows!)
  const itemRows: number[] = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const aText = getMasterCellText(ws, r, 1);
    if (aText.toLowerCase() === "item") {
      // Confirm next row is "Basic"
      const nextA = getMasterCellText(ws, r + 1, 1);
      if (nextA.toLowerCase() === "basic") {
        itemRows.push(r);
      }
    }
  }

  let detectedCavities: string[] = [];
  const allItems: ExtractedMeasurement[] = [];
  let globalSort = 1;

  itemRows.forEach((hdrRow, blockIdx) => {
    const basicRow = hdrRow + 1;
    const tolLowerRow = hdrRow + 2;
    const maxRow = hdrRow + 3;
    const minRow = hdrRow + 4;
    const instRow = hdrRow + 5;
    const eqRow = hdrRow + 6;
    const measStartRow = hdrRow + 7;

    // Detect stage/block label (e.g., BEFORE ANNEAL / AFTER ANNEAL in col C of Helical Gear 0620)
    let blockName = `Block ${blockIdx + 1}`;
    if (isHelical0620) {
      const stageRaw = getMasterCellText(ws, measStartRow, 3);
      if (stageRaw.toUpperCase().includes("BEFORE")) {
        blockName = "BEFORE ANNEAL";
      } else if (stageRaw.toUpperCase().includes("AFTER")) {
        blockName = blockIdx === 1 ? "AFTER ANNEAL — Part 1" : "AFTER ANNEAL — Part 2";
      }
    }

    // Detect cavity labels from first block (scan rows until "Decision")
    if (blockIdx === 0) {
      const cavCol = isHelical0620 ? 5 : 3; // Helical 0620 has stage in C:D and Cav in E:H
      const cavSet: string[] = [];
      for (let r = measStartRow; r <= Math.min(ws.rowCount, measStartRow + 34); r++) {
        const aTxt = getMasterCellText(ws, r, 1).replace(/\s+/g, "").toLowerCase();
        if (aTxt === "decision") break;
        const cTxt = getMasterCellText(ws, r, cavCol);
        if (cTxt && cTxt.toLowerCase().includes("cav") && !cavSet.includes(cTxt)) {
          cavSet.push(cTxt);
        }
      }
      if (cavSet.length > 0) detectedCavities = cavSet;
    }

    // Find all merged item columns on hdrRow starting from col >= 12 (L)
    const rowMerges = Object.values(merges)
      .filter((m) => m.model.top === hdrRow && m.model.left >= 12)
      .sort((a, b) => a.model.left - b.model.left);

    for (const m of rowMerges) {
      const left = m.model.left;
      const right = m.model.right;
      const label = getMasterCellText(ws, hdrRow, left);
      if (!label) continue;

      const rawBasic = getMasterCellText(ws, basicRow, left);
      // Check if split tolUpper/tolLower exist in rightmost 1-2 cols of this item span
      let tolUpper: string | null = null;
      let tolLower: string | null = null;
      const rightCellTop = getMasterCellText(ws, basicRow, right);
      const rightCellBot = getMasterCellText(ws, tolLowerRow, right);
      if (rightCellTop && rightCellTop !== rawBasic) {
        tolUpper = rightCellTop;
      }
      if (rightCellBot && rightCellBot !== rawBasic) {
        tolLower = rightCellBot;
      }
      // Normalize scaled integer tolUpper/tolLower like -15 -> -0.015, -95 -> -0.095, -125 -> -0.125
      if (tolUpper && /^-?\d{2,3}$/.test(tolUpper) && rawBasic.includes(".")) {
        tolUpper = String(Number(tolUpper) / 1000);
      }
      if (tolLower && /^-?\d{2,3}$/.test(tolLower) && rawBasic.includes(".")) {
        tolLower = String(Number(tolLower) / 1000);
      }

      const rawMax = getMasterCellText(ws, maxRow, left);
      const rawMin = getMasterCellText(ws, minRow, left);
      const inst = getMasterCellText(ws, instRow, left) || "DM";
      const eq = getMasterCellText(ws, eqRow, left) || "";

      const basic = normalizeBasicText(rawBasic, rawMax);
      let tolMax = normalizeScaledDecimal(rawMax, basic);
      let tolMin = normalizeScaledDecimal(rawMin, basic);

      // Handle merged OK/NG or "> 4.0 Nm" spanning maxRow..minRow
      const isAttribute =
        tolMax.toUpperCase().includes("OK") ||
        tolMax.toUpperCase().includes("NG") ||
        inst.toUpperCase() === "VISUAL" ||
        (inst.toUpperCase() === "PG" && rawBasic.toLowerCase().includes("test"));

      if (tolMax.startsWith(">") && tolMin === tolMax) {
        // e.g. "> 4.0 Nm" merged across max & min -> min = 4.0 Nm, max = "-"
        tolMin = tolMax.replace(/^>\s*/, "").trim();
        tolMax = "-";
      } else if (tolMax.startsWith(">")) {
        tolMax = "-";
      }

      if (isAttribute) {
        tolMax = "OK / NG";
        tolMin = "-";
      }

      allItems.push({
        sortOrder: globalSort++,
        blockOrder: blockIdx + 1,
        blockName,
        itemLabel: label,
        itemName: basic && basic !== label ? `${basic}` : null,
        symbol: null,
        itemType: isAttribute ? "ATTRIBUTE" : "NUMERIC",
        basic,
        tolUpper,
        tolLower,
        toleranceMax: tolMax || "-",
        toleranceMin: tolMin || "-",
        instrumentUse: inst,
        equipmentNo: eq,
      });
    }
  });

  return { cavityLabels: detectedCavities, measurementItems: allItems };
}

function extractMainDrawings(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  outPrefix: string,
  outDir: string
): { drawingUrl: string | null; specDrawingUrl: string | null } {
  // Collect large images (> 15 KB) sorted by vertical row position
  const largeImgs = ws
    .getImages()
    .map((img) => {
      const media = wb.getImage(Number(img.imageId));
      const buf = media?.buffer ? Buffer.from(media.buffer) : Buffer.alloc(0);
      const r = img.range as unknown as {
        tl?: { col?: number; row?: number; nativeCol?: number; nativeRow?: number };
        ext?: { width?: number; height?: number };
      };
      return {
        buf,
        ext: media?.extension || "png",
        size: buf.length,
        row: r?.tl?.row ?? r?.tl?.nativeRow ?? 0,
        col: r?.tl?.col ?? r?.tl?.nativeCol ?? 0,
        width: r?.ext?.width ?? 0,
      };
    })
    .filter((x) => x.size > 22000 && x.width > 250) // exclude stamps (~20KB width ~237) and small icons/circles!
    .sort((a, b) => a.row - b.row || a.col - b.col);

  let drawingUrl: string | null = null;
  let specDrawingUrl: string | null = null;

  if (largeImgs.length >= 1) {
    const mainFile = `${outPrefix}.${largeImgs[0].ext}`;
    fs.writeFileSync(path.join(outDir, mainFile), largeImgs[0].buf);
    drawingUrl = `/images/templates/${mainFile}`;
  }
  if (largeImgs.length >= 2) {
    // Prefer the wider notes/spec image if multiple extra drawings exist (like Gear 0840 img6 vs img4)
    const rest = largeImgs.slice(1).sort((a, b) => b.size - a.size);
    const specFile = `${outPrefix}-spec.${rest[0].ext}`;
    fs.writeFileSync(path.join(outDir, specFile), rest[0].buf);
    specDrawingUrl = `/images/templates/${specFile}`;
  }

  return { drawingUrl, specDrawingUrl };
}

async function parseWorkbookSheets() {
  const outImgDir = path.resolve(process.cwd(), "public", "images", "templates");
  fs.mkdirSync(outImgDir, { recursive: true });

  const results: ExtractedTemplate[] = [];

  // ============ 1. GEAR 0840 (TL-04, TL-05, TL-06) ============
  {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.resolve(process.cwd(), "Gear 0840 ( Material Thailand ).xlsx"));
    const configs = [
      { sheet: "TL-04", imgPrefix: "gear-0840-tl04" },
      { sheet: "TL-05", imgPrefix: "gear-0840-tl05" },
      { sheet: "TL-06", imgPrefix: "gear-0840-tl06" },
    ];
    for (const cfg of configs) {
      const ws = wb.worksheets.find((w) => w.name.trim() === cfg.sheet);
      if (!ws) throw new Error(`Sheet ${cfg.sheet} not found in Gear 0840`);

      const { drawingUrl, specDrawingUrl } = extractMainDrawings(wb, ws, cfg.imgPrefix, outImgDir);
      const { cavityLabels, measurementItems } = parseSheetBlocks(ws, false);

      const appearanceItems = [
        { sortOrder: 1, itemNo: "1", item: getMasterCellText(ws, 10, 13), limit: getMasterCellText(ws, 10, 23) },
        { sortOrder: 2, itemNo: "2", item: getMasterCellText(ws, 12, 13), limit: getMasterCellText(ws, 12, 23) },
        { sortOrder: 3, itemNo: "3", item: getMasterCellText(ws, 14, 13), limit: getMasterCellText(ws, 14, 23) },
        { sortOrder: 4, itemNo: "4", item: getMasterCellText(ws, 16, 13), limit: getMasterCellText(ws, 16, 23) },
        { sortOrder: 5, itemNo: "5", item: getMasterCellText(ws, 18, 13), limit: getMasterCellText(ws, 18, 23) },
        { sortOrder: 6, itemNo: "6", item: getMasterCellText(ws, 20, 13), limit: getMasterCellText(ws, 20, 23) },
        { sortOrder: 7, itemNo: "7a", item: getMasterCellText(ws, 22, 13), limit: getMasterCellText(ws, 22, 23) },
        { sortOrder: 8, itemNo: "7b", item: getMasterCellText(ws, 24, 13), limit: getMasterCellText(ws, 24, 23) },
      ].filter((x) => x.item);

      const materialItems = [
        { sortOrder: 1, itemNo: "1", item: "Material Name", specification: getMasterCellText(ws, 16, 42) || "PA9T" },
        { sortOrder: 2, itemNo: "2", item: "Grade", specification: getMasterCellText(ws, 18, 42) || "G30 G1300" },
        { sortOrder: 3, itemNo: "3", item: "Color", specification: getMasterCellText(ws, 20, 42) || "NC" },
      ];

      const revisions = [10, 12, 14]
        .map((r, i) => ({
          sortOrder: i + 1,
          revNo: getMasterCellText(ws, r, 55),
          revDate: getMasterCellText(ws, r, 57),
          description: getMasterCellText(ws, r, 61),
          by: getMasterCellText(ws, r, 74),
        }))
        .filter((x) => x.revNo || x.description);

      const remarks = [getMasterCellText(ws, 18, 55), getMasterCellText(ws, 28, 55)]
        .filter(Boolean)
        .join(" | ");

      results.push({
        registerNo: cleanPrefixColon(getMasterCellText(ws, 1, 70)),
        revisionNo: cleanPrefixColon(getMasterCellText(ws, 2, 70)),
        effectiveDate: cleanPrefixColon(getMasterCellText(ws, 3, 70)),
        partName: getMasterCellText(ws, 4, 10),
        partNo: getMasterCellText(ws, 5, 10),
        gradeMaterial: getMasterCellText(ws, 6, 10),
        color: getMasterCellText(ws, 7, 10),
        modelCustomer: getMasterCellText(ws, 4, 34),
        moldNo: getMasterCellText(ws, 4, 57),
        cavityCount: cavityLabels.length || 4,
        cavityLabels,
        hasPartWeight: true,
        hasBaseAcs: true,
        defaultRemark: remarks || null,
        logoUrl: "/images/templates/company-logo-kepi.png",
        drawingUrl,
        specDrawingUrl,
        docNo: "QP 8.2.4/A1",
        docRevisionNo: "01",
        docEffectiveDate: "01-sep-04",
        engPreparedName: "Eng",
        engCheckedName: "QC",
        engApprovedName: "QA",
        appearanceItems,
        materialItems,
        revisions,
        measurementItems,
      });
    }
  }

  // ============ 2. GEAR 0870 (TL-02, TL-03, TL-04, TL-05) ============
  {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.resolve(process.cwd(), "gear 0870 matrial thailand.xlsx"));
    const configs = [
      { sheet: "TL-02", imgPrefix: "gear-0870-tl02" },
      { sheet: "TL-03", imgPrefix: "gear-0870-tl03" },
      { sheet: "TL-04", imgPrefix: "gear-0870-tl04" },
      { sheet: "TL-05", imgPrefix: "gear-0870-tl05" },
    ];
    for (const cfg of configs) {
      const ws = wb.worksheets.find((w) => w.name.trim() === cfg.sheet);
      if (!ws) throw new Error(`Sheet ${cfg.sheet} not found in Gear 0870`);

      const { drawingUrl, specDrawingUrl } = extractMainDrawings(wb, ws, cfg.imgPrefix, outImgDir);
      const { cavityLabels, measurementItems } = parseSheetBlocks(ws, false);

      const appearanceItems = [
        { sortOrder: 1, itemNo: "1", item: getMasterCellText(ws, 10, 57), limit: getMasterCellText(ws, 10, 67) },
        { sortOrder: 2, itemNo: "2", item: getMasterCellText(ws, 11, 57), limit: getMasterCellText(ws, 11, 67) },
        { sortOrder: 3, itemNo: "3", item: getMasterCellText(ws, 12, 57), limit: getMasterCellText(ws, 12, 67) },
        { sortOrder: 4, itemNo: "4", item: getMasterCellText(ws, 13, 57), limit: getMasterCellText(ws, 13, 67) },
        { sortOrder: 5, itemNo: "5", item: getMasterCellText(ws, 14, 57), limit: getMasterCellText(ws, 14, 67) },
        { sortOrder: 6, itemNo: "6", item: getMasterCellText(ws, 15, 57), limit: getMasterCellText(ws, 15, 67) },
        { sortOrder: 7, itemNo: "7a", item: getMasterCellText(ws, 16, 57), limit: getMasterCellText(ws, 16, 67) },
        { sortOrder: 8, itemNo: "7b", item: getMasterCellText(ws, 17, 57), limit: getMasterCellText(ws, 17, 67) },
      ].filter((x) => x.item);

      const materialItems = [
        { sortOrder: 1, itemNo: "1", item: "Material Name", specification: getMasterCellText(ws, 20, 64) || "PA9T-G30" },
        { sortOrder: 2, itemNo: "2", item: "Grade", specification: getMasterCellText(ws, 21, 64) || "G1300" },
        { sortOrder: 3, itemNo: "3", item: "Color", specification: getMasterCellText(ws, 22, 64) || "NC" },
      ];

      const revisions = [27, 28, 29]
        .map((r, i) => ({
          sortOrder: i + 1,
          revNo: getMasterCellText(ws, r, 55),
          revDate: getMasterCellText(ws, r, 57),
          description: getMasterCellText(ws, r, 61),
          by: getMasterCellText(ws, r, 74),
        }))
        .filter((x) => x.revNo || x.description);

      const remarks = [
        getMasterCellText(ws, 36, 55),
        getMasterCellText(ws, 37, 55),
        getMasterCellText(ws, 38, 55),
      ]
        .filter(Boolean)
        .join(" | ");

      results.push({
        registerNo: cleanPrefixColon(getMasterCellText(ws, 1, 70)),
        revisionNo: cleanPrefixColon(getMasterCellText(ws, 2, 70)),
        effectiveDate: cleanPrefixColon(getMasterCellText(ws, 3, 70)),
        partName: getMasterCellText(ws, 4, 10),
        partNo: getMasterCellText(ws, 5, 10),
        gradeMaterial: getMasterCellText(ws, 6, 10),
        color: getMasterCellText(ws, 7, 10),
        modelCustomer: getMasterCellText(ws, 4, 34),
        moldNo: getMasterCellText(ws, 4, 57),
        cavityCount: cavityLabels.length || 8,
        cavityLabels,
        hasPartWeight: true,
        hasBaseAcs: true,
        defaultRemark: remarks || null,
        logoUrl: "/images/templates/company-logo-kepi.png",
        drawingUrl,
        specDrawingUrl,
        docNo: "QP 8.2.4/A1",
        docRevisionNo: "01",
        docEffectiveDate: "01-sep-04",
        engPreparedName: "Eng",
        engCheckedName: "QC",
        engApprovedName: "QA",
        appearanceItems,
        materialItems,
        revisions,
        measurementItems,
      });
    }
  }

  // ============ 3. HELICAL GEAR 0620 (Add point R) ============
  {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.resolve(process.cwd(), "Helical Gear 0620.xlsx"));
    const ws = wb.worksheets.find((w) => w.name.trim() === "Add point R");
    if (!ws) throw new Error("Sheet Add point R not found in Helical Gear 0620");

    const { drawingUrl, specDrawingUrl } = extractMainDrawings(wb, ws, "helical-gear-0620", outImgDir);
    const { cavityLabels, measurementItems } = parseSheetBlocks(ws, true);

    const appearanceItems = [
      {
        sortOrder: 1,
        itemNo: "1",
        item: getMasterCellText(ws, 10, 57) || "Specification refer to Appearance check standard (AS.INJ.012.12)",
        limit: getMasterCellText(ws, 10, 67) || "refer to Appearance check standard",
      },
    ];

    const materialItems = [
      { sortOrder: 1, itemNo: "1", item: "Material Name", specification: getMasterCellText(ws, 23, 64) || "(POM) DELRIN" },
      { sortOrder: 2, itemNo: "2", item: "Grade", specification: getMasterCellText(ws, 24, 64) || "111 PA" },
      { sortOrder: 3, itemNo: "3", item: "Color", specification: getMasterCellText(ws, 25, 64) || "NC" },
    ];

    const revisions = [29, 30, 31]
      .map((r, i) => ({
        sortOrder: i + 1,
        revNo: getMasterCellText(ws, r, 55),
        revDate: getMasterCellText(ws, r, 57),
        description: getMasterCellText(ws, r, 61),
        by: getMasterCellText(ws, r, 74),
      }))
      .filter((x) => x.revNo || x.description);

    const remarks = [
      getMasterCellText(ws, 36, 55),
      getMasterCellText(ws, 37, 55),
      getMasterCellText(ws, 38, 55),
    ]
      .filter(Boolean)
      .join(" | ");

    results.push({
      registerNo: cleanPrefixColon(getMasterCellText(ws, 1, 70)),
      revisionNo: cleanPrefixColon(getMasterCellText(ws, 2, 70)),
      effectiveDate: cleanPrefixColon(getMasterCellText(ws, 3, 70)),
      partName: getMasterCellText(ws, 4, 10),
      partNo: getMasterCellText(ws, 5, 10),
      gradeMaterial: getMasterCellText(ws, 6, 10),
      color: getMasterCellText(ws, 7, 10),
      modelCustomer: getMasterCellText(ws, 4, 34),
      moldNo: getMasterCellText(ws, 4, 57),
      cavityCount: cavityLabels.length || 4,
      cavityLabels,
      hasPartWeight: false,
      hasBaseAcs: false,
      defaultRemark: remarks || null,
      logoUrl: "/images/templates/company-logo-kepi.png",
      drawingUrl,
      specDrawingUrl,
      docNo: "QP 8.2.4/A1",
      docRevisionNo: "01",
      docEffectiveDate: "01-sep-04",
      engPreparedName: "Eng",
      engCheckedName: "QC",
      engApprovedName: "QA",
      appearanceItems,
      materialItems,
      revisions,
      measurementItems,
    });
  }

  const outJsonPath = path.resolve(process.cwd(), "public", "templates", "imported-8-parts.json");
  fs.mkdirSync(path.dirname(outJsonPath), { recursive: true });
  fs.writeFileSync(outJsonPath, JSON.stringify(results, null, 2), "utf-8");

  console.log(`\nExtracted ${results.length} Master Part Templates -> ${outJsonPath}\n`);
  for (const r of results) {
    const blocks = [...new Set(r.measurementItems.map((m) => `${m.blockOrder}:${m.blockName}`))];
    console.log(
      `- ${r.partName} | ${r.partNo} | Reg:${r.registerNo} | Mold:${r.moldNo} | Grade:${r.gradeMaterial} | Cavs(${r.cavityCount}):[${r.cavityLabels.join(",")}] | Blocks:${blocks.join(", ")} | Meas:${r.measurementItems.length} | App:${r.appearanceItems.length} | Draw:${r.drawingUrl} | Spec:${r.specDrawingUrl}`
    );
  }
}

parseWorkbookSheets().catch((err) => {
  console.error(err);
  process.exit(1);
});

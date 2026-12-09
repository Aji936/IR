import ExcelJS from "exceljs";
import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();

export interface ExtractedMeasurement {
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

export interface ExtractedTemplate {
  sourceFile: string;
  sheetName: string;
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

interface RawCellInfo {
  text: string;
  isDate: boolean;
  dateObj: Date | null;
  numFmt: string;
}

function getRawCellInfo(ws: ExcelJS.Worksheet, row: number, col: number): RawCellInfo {
  if (row < 1 || col < 1) return { text: "", isDate: false, dateObj: null, numFmt: "" };
  const cell = ws.getCell(row, col);
  const master = cell.master || cell;
  const val = master.value;
  const numFmt = (master.numFmt || "").trim();

  if (val === null || val === undefined) {
    return { text: "", isDate: false, dateObj: null, numFmt };
  }
  if (typeof val === "object" && "richText" in val && Array.isArray(val.richText)) {
    const text = val.richText.map((r) => r.text).join("").replace(/\r?\n/g, " ").trim();
    return { text, isDate: false, dateObj: null, numFmt };
  }
  if (typeof val === "object" && "formula" in val) {
    const res = "result" in val ? val.result : "";
    if (res instanceof Date) {
      return { text: formatRealDate(res), isDate: true, dateObj: res, numFmt };
    }
    if (typeof res === "number") {
      return { text: formatNumber(res, numFmt), isDate: false, dateObj: null, numFmt };
    }
    return {
      text: res !== undefined && res !== null ? String(res).replace(/\r?\n/g, " ").trim() : "",
      isDate: false,
      dateObj: null,
      numFmt,
    };
  }
  if (val instanceof Date) {
    return { text: formatRealDate(val), isDate: true, dateObj: val, numFmt };
  }
  if (typeof val === "number") {
    return { text: formatNumber(val, numFmt), isDate: false, dateObj: null, numFmt };
  }
  return { text: String(val).replace(/\r?\n/g, " ").trim(), isDate: false, dateObj: null, numFmt };
}

function getMasterCellText(ws: ExcelJS.Worksheet, row: number, col: number): string {
  return getRawCellInfo(ws, row, col).text;
}

function formatNumber(val: number, fmt: string): string {
  if (fmt.includes("0.000")) return val.toFixed(3);
  if (fmt.includes("0.00")) return val.toFixed(2);
  if (fmt.includes("0.0")) return val.toFixed(1);
  // Avoid floating point noise like 19.140000000000001
  const rounded = Math.round(val * 100000) / 100000;
  return String(rounded);
}

function formatRealDate(d: Date): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mmm = months[d.getUTCMonth()] || "Jan";
  const yy = String(d.getUTCFullYear()).slice(-2);
  return `${dd}-${mmm}-${yy}`;
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function cleanPrefixColon(s: string): string {
  return s.replace(/^[:\s]+/, "").trim();
}

function normalizeKeyPart(s: string): string {
  return s.replace(/\s+/g, " ").trim().toUpperCase();
}

function makeCompositeKey(partName: string, registerNo: string, moldNo: string): string {
  return `${normalizeKeyPart(partName)}||${normalizeKeyPart(registerNo)}||${normalizeKeyPart(moldNo)}`;
}

function extractNumericFromBasic(basic: string): number | null {
  const cleaned = basic.replace(/,/g, ".");
  // Handle "2XØ5.5" or "4XØ4.6" or "9XR0.5" -> take the last number
  const nums = cleaned.match(/\d+(\.\d+)?/g);
  if (!nums || nums.length === 0) return null;
  const bLower = cleaned.toLowerCase();
  const chosen = bLower.includes("x") ? nums[nums.length - 1] : nums[0];
  const n = Number(chosen);
  return Number.isNaN(n) ? null : n;
}

function decodeDateAsDecimal(dateObj: Date, refTarget: number | null): string {
  const d = dateObj.getUTCDate();
  const m = dateObj.getUTCMonth() + 1;
  // Candidate 1: d.m (e.g. day=19, month=1 -> 19.1, day=11, month=8 -> 11.8)
  const cand1 = Number(`${d}.${m}`);
  // Candidate 2: d.0m (e.g. day=19, month=5 -> 19.05, day=18, month=6 -> 18.06)
  const cand2 = m < 10 ? Number(`${d}.0${m}`) : cand1;
  // Candidate 3: m.d (fallback in case Excel parsed MM-DD)
  const cand3 = Number(`${m}.${d}`);
  const cand4 = d < 10 ? Number(`${m}.0${d}`) : cand3;

  if (refTarget !== null && !Number.isNaN(refTarget)) {
    const options: { val: number; str: string }[] = [
      { val: cand1, str: m < 10 ? `${d}.${m}` : `${d}.${m}` },
      { val: cand2, str: m < 10 ? `${d}.0${m}` : `${d}.${m}` },
      { val: cand3, str: `${m}.${d}` },
      { val: cand4, str: d < 10 ? `${m}.0${d}` : `${m}.${d}` },
    ];
    options.sort((a, b) => Math.abs(a.val - refTarget) - Math.abs(b.val - refTarget));
    return options[0].str;
  }
  return m < 10 ? `${d}.${m}` : `${d}.${m}`;
}

function normalizeScaledDecimal(rawTol: string, basic: string): string {
  const t = rawTol.trim().replace(/,/g, ".");
  if (!t || t === "-" || /[°'a-zA-Z><]/.test(t)) return t;
  if (!/^-?\d+$/.test(t)) return t;
  const intVal = Number(t);
  if (intVal === 0) return "0.00";

  const bLower = basic.toLowerCase();
  if (bLower.includes("general") || bLower.includes("burr")) {
    if (intVal >= 10 && intVal <= 999) return (intVal / 1000).toFixed(3);
  }
  if (bLower.includes("r0.") || bLower.includes("r 0.")) {
    if (intVal >= 50 && intVal <= 999) return (intVal / 1000).toFixed(3);
  }

  const refNum = extractNumericFromBasic(basic);
  if (refNum !== null && refNum > 0) {
    const ratio = Math.abs(intVal) / refNum;
    if (ratio >= 400 && ratio <= 2500) {
      return (intVal / 1000).toFixed(3);
    }
    if (refNum >= 1000 && Math.abs(intVal) >= 1000 && Math.abs(intVal - refNum) < 500) {
      return (intVal / 1000).toFixed(3);
    }
  }
  return t;
}

function findMergeAt(
  ws: ExcelJS.Worksheet,
  row: number,
  col: number
): { top: number; left: number; bottom: number; right: number } | null {
  const merges =
    (
      ws as unknown as {
        _merges: Record<string, { model: { top: number; left: number; bottom: number; right: number } }>;
      }
    )._merges || {};
  for (const m of Object.values(merges)) {
    const md = m.model;
    if (row >= md.top && row <= md.bottom && col >= md.left && col <= md.right) {
      return md;
    }
  }
  return null;
}

function findHeaderValueByLabel(
  ws: ExcelJS.Worksheet,
  labelRegex: RegExp,
  maxRow = 9
): string {
  for (let r = 1; r <= Math.min(maxRow, ws.rowCount); r++) {
    for (let c = 1; c <= Math.min(82, ws.columnCount || 82); c++) {
      const cell = ws.getCell(r, c);
      if (cell.master && cell.master !== cell) continue;
      const txt = getMasterCellText(ws, r, c);
      if (txt && labelRegex.test(txt)) {
        const mg = findMergeAt(ws, r, c);
        let nextCol = mg ? mg.right + 1 : c + 1;
        let val = getMasterCellText(ws, r, nextCol);
        if (val === ":" || val === "") {
          const mgColon = findMergeAt(ws, r, nextCol);
          nextCol = mgColon ? mgColon.right + 1 : nextCol + 1;
          val = getMasterCellText(ws, r, nextCol);
        }
        return cleanPrefixColon(val);
      }
    }
  }
  return "";
}

function extractMainDrawings(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  outPrefix: string,
  outDir: string
): { drawingUrl: string | null; specDrawingUrl: string | null } {
  const candidates = ws
    .getImages()
    .map((img) => {
      const media = wb.getImage(Number(img.imageId));
      const buf = media?.buffer ? Buffer.from(media.buffer) : Buffer.alloc(0);
      const r = img.range as unknown as {
        tl?: { col?: number; row?: number; nativeCol?: number; nativeRow?: number };
        ext?: { width?: number; height?: number };
      };
      const row = r?.tl?.row ?? r?.tl?.nativeRow ?? 0;
      const col = r?.tl?.col ?? r?.tl?.nativeCol ?? 0;
      const width = r?.ext?.width ?? 0;
      const height = r?.ext?.height ?? 0;
      return {
        buf,
        ext: media?.extension || "png",
        size: buf.length,
        row,
        col,
        width,
        height,
      };
    })
    .filter((x) => {
      if (x.size < 18000) return false;
      // Exclude small icons/circles and top-right Checked/Approved stamps
      if (x.width > 0 && x.width < 320) return false;
      if (x.row <= 6 && x.col >= 55) return false;
      return true;
    })
    // Largest width/size first, or top drawing first
    .sort((a, b) => b.size - a.size);

  let drawingUrl: string | null = null;
  let specDrawingUrl: string | null = null;

  if (candidates.length >= 1) {
    // Pick the primary drawing (if 2 large drawings, sort top-most as main drawing)
    const topOrdered = candidates.slice(0, 2).sort((a, b) => a.row - b.row || a.col - b.col);
    const main = topOrdered[0];
    const mainFile = `${outPrefix}.${main.ext}`;
    fs.writeFileSync(path.join(outDir, mainFile), main.buf);
    drawingUrl = `/images/templates/${mainFile}`;

    if (topOrdered.length >= 2) {
      const spec = topOrdered[1];
      // Avoid saving duplicate identical buffer
      if (Buffer.compare(main.buf, spec.buf) !== 0) {
        const specFile = `${outPrefix}-spec.${spec.ext}`;
        fs.writeFileSync(path.join(outDir, specFile), spec.buf);
        specDrawingUrl = `/images/templates/${specFile}`;
      }
    }
  }

  return { drawingUrl, specDrawingUrl };
}

function findSectionHeader(
  ws: ExcelJS.Worksheet,
  regex: RegExp,
  maxRow = 38
): { row: number; left: number; right: number } | null {
  for (let r = 6; r <= Math.min(maxRow, ws.rowCount); r++) {
    for (let c = 1; c <= Math.min(82, ws.columnCount || 82); c++) {
      const cell = ws.getCell(r, c);
      if (cell.master && cell.master !== cell) continue;
      const txt = getMasterCellText(ws, r, c);
      if (txt && regex.test(txt)) {
        const mg = findMergeAt(ws, r, c);
        return {
          row: r,
          left: mg ? mg.left : c,
          right: mg ? mg.right : c,
        };
      }
    }
  }
  return null;
}

function extractAppearanceItems(
  ws: ExcelJS.Worksheet
): { sortOrder: number; itemNo: string; item: string; limit: string }[] {
  const sec = findSectionHeader(ws, /^APPEARANCE\s+CHECK/i, 36);
  if (!sec) return [];
  const items: { sortOrder: number; itemNo: string; item: string; limit: string }[] = [];

  // Find header row ("No", "Item", "Limit") below sec.row
  let hdrRow = sec.row + 1;
  let itemCol = sec.left + 2;
  let limitCol = sec.left + 12;

  for (let r = sec.row + 1; r <= sec.row + 3; r++) {
    let foundItem = 0;
    let foundLimit = 0;
    for (let c = sec.left; c <= sec.right; c++) {
      const t = getMasterCellText(ws, r, c).toLowerCase();
      if (t === "item" && !foundItem) foundItem = c;
      if (t === "limit" && !foundLimit) foundLimit = c;
    }
    if (foundItem) {
      hdrRow = r;
      itemCol = foundItem;
      if (foundLimit) limitCol = foundLimit;
      break;
    }
  }

  const seenRows = new Set<string>();
  let sort = 1;
  for (let r = hdrRow + 1; r <= Math.min(hdrRow + 16, ws.rowCount); r++) {
    const noText = getMasterCellText(ws, r, sec.left);
    if (/material|part\s*weight|revision|remark|temperature/i.test(noText)) break;
    const itemText = getMasterCellText(ws, r, itemCol);
    const limitText = getMasterCellText(ws, r, limitCol);
    if (/material|part\s*weight|revision|remark/i.test(itemText)) break;
    if (!itemText || itemText.toLowerCase() === "item") continue;
    const dedupKey = `${noText}||${itemText}`;
    if (seenRows.has(dedupKey)) continue;
    seenRows.add(dedupKey);
    items.push({
      sortOrder: sort++,
      itemNo: noText || String(items.length + 1),
      item: itemText,
      limit: limitText || "Free",
    });
  }
  return items;
}

function extractMaterialItems(
  ws: ExcelJS.Worksheet
): { sortOrder: number; itemNo: string; item: string; specification: string }[] {
  let sec = findSectionHeader(ws, /MATERIAL.*IDENTIFICATION/i, 36);
  // Some sheets (Housing Gear 3971 / 4000) omit the title cell "MATERIAL IDENTIFICATION" on R8,
  // but still have "No | Item | Specification | Result" on R9!
  let hdrRow = sec ? sec.row + 1 : 0;
  let leftCol = sec ? sec.left : 0;
  let rightCol = sec ? sec.right : 80;
  let itemCol = 0;
  let specCol = 0;

  if (sec) {
    for (let r = sec.row + 1; r <= sec.row + 3; r++) {
      for (let c = sec.left; c <= sec.right; c++) {
        const t = getMasterCellText(ws, r, c).toLowerCase();
        if (t === "item" && !itemCol) itemCol = c;
        if (t === "specification" && !specCol) specCol = c;
      }
      if (specCol) {
        hdrRow = r;
        break;
      }
    }
  } else {
    for (let r = 7; r <= 30; r++) {
      for (let c = 1; c <= 80; c++) {
        const t = getMasterCellText(ws, r, c).toLowerCase();
        if (t === "specification") {
          hdrRow = r;
          specCol = c;
          // Look left for "Item" and "No"
          for (let lc = c - 1; lc >= Math.max(1, c - 18); lc--) {
            const lt = getMasterCellText(ws, r, lc).toLowerCase();
            if (lt === "item" && !itemCol) itemCol = lc;
            if (lt === "no") {
              leftCol = lc;
              break;
            }
          }
          break;
        }
      }
      if (specCol) break;
    }
  }

  if (!specCol || !hdrRow) return [];
  if (!itemCol) itemCol = leftCol + 2;

  const items: { sortOrder: number; itemNo: string; item: string; specification: string }[] = [];
  const seen = new Set<string>();
  let sort = 1;
  for (let r = hdrRow + 1; r <= Math.min(hdrRow + 10, ws.rowCount); r++) {
    const noText = getMasterCellText(ws, r, leftCol || itemCol - 2);
    const itemText = getMasterCellText(ws, r, itemCol);
    const specText = getMasterCellText(ws, r, specCol);
    if (/revision|remark|temperature|inspected/i.test(noText) || /revision|remark/i.test(itemText)) {
      break;
    }
    if (!itemText || /lot\s*no/i.test(itemText) || itemText.toLowerCase() === "item") continue;
    const key = `${itemText}||${specText}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      sortOrder: sort++,
      itemNo: noText || String(items.length + 1),
      item: itemText,
      specification: specText,
    });
  }
  return items;
}

function extractRevisions(
  ws: ExcelJS.Worksheet
): { sortOrder: number; revNo: string; revDate: string; description: string; by: string }[] {
  const sec = findSectionHeader(ws, /^REVISION$/i, 36);
  if (!sec) return [];
  let hdrRow = sec.row + 1;
  let noCol = sec.left;
  let dateCol = sec.left + 2;
  let descCol = sec.left + 6;
  let byCol = sec.right - 2;

  for (let r = sec.row + 1; r <= sec.row + 3; r++) {
    let foundDesc = 0;
    for (let c = sec.left; c <= sec.right; c++) {
      const t = getMasterCellText(ws, r, c).toLowerCase();
      if (t === "no") noCol = c;
      if (t === "date") dateCol = c;
      if (t === "description") {
        descCol = c;
        foundDesc = c;
      }
      if (t === "by") byCol = c;
    }
    if (foundDesc) {
      hdrRow = r;
      break;
    }
  }

  const revs: { sortOrder: number; revNo: string; revDate: string; description: string; by: string }[] = [];
  const seen = new Set<string>();
  let sort = 1;
  for (let r = hdrRow + 1; r <= Math.min(hdrRow + 10, ws.rowCount); r++) {
    const noText = getMasterCellText(ws, r, noCol);
    const dateText = getMasterCellText(ws, r, dateCol);
    const descText = getMasterCellText(ws, r, descCol);
    const byText = getMasterCellText(ws, r, byCol);
    if (/remark|insp\.|simbol|temperature/i.test(noText) || /remark|insp\./i.test(descText)) break;
    if (!noText && !descText) continue;
    if (noText.toLowerCase() === "no") continue;
    const key = `${noText}||${descText}`;
    if (seen.has(key)) continue;
    seen.add(key);
    revs.push({
      sortOrder: sort++,
      revNo: noText,
      revDate: dateText,
      description: descText,
      by: byText,
    });
  }
  return revs;
}

function extractRemarksAndFeatures(ws: ExcelJS.Worksheet): {
  hasPartWeight: boolean;
  hasBaseAcs: boolean;
  defaultRemark: string | null;
} {
  let hasPartWeight = false;
  let hasBaseAcs = false;
  const remarkLines: string[] = [];

  for (let r = 8; r <= Math.min(41, ws.rowCount); r++) {
    for (let c = 1; c <= Math.min(82, ws.columnCount || 82); c++) {
      const cell = ws.getCell(r, c);
      if (cell.master && cell.master !== cell) continue;
      const t = getMasterCellText(ws, r, c);
      if (!t) continue;
      if (/part\s*weight/i.test(t)) hasPartWeight = true;
      if (/base\s*acs/i.test(t)) hasBaseAcs = true;
      if (
        c >= 50 &&
        (t.startsWith("-") ||
          t.startsWith("*") ||
          /flashing|before\s*aneal|before\s*anneal|spec\s*control/i.test(t)) &&
        !/simbol\s*karakteristik/i.test(t)
      ) {
        if (!remarkLines.includes(t)) remarkLines.push(t);
      }
    }
  }

  return {
    hasPartWeight,
    hasBaseAcs,
    defaultRemark: remarkLines.length > 0 ? remarkLines.join(" | ") : null,
  };
}

function parseSheetBlocks(ws: ExcelJS.Worksheet): {
  cavityLabels: string[];
  measurementItems: ExtractedMeasurement[];
} {
  const merges =
    (
      ws as unknown as {
        _merges: Record<string, { model: { top: number; left: number; bottom: number; right: number } }>;
      }
    )._merges || {};

  // Find all rows where col A (1) has "Item" and next row has "Basic"
  // Stop scanning past row 260 to avoid empty formatted rows in huge sheets
  const maxScanRow = Math.min(ws.rowCount, 260);
  const itemRows: number[] = [];
  for (let r = 10; r <= maxScanRow; r++) {
    const aText = getMasterCellText(ws, r, 1).toLowerCase();
    if (aText === "item") {
      const nextA = getMasterCellText(ws, r + 1, 1).toLowerCase();
      if (nextA === "basic") {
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

    // Detect right edge of "Item" header label in col A..K (or A..F)
    const itemHdrMerge = findMergeAt(ws, hdrRow, 1);
    const labelRight = itemHdrMerge ? itemHdrMerge.right : 11;

    // Detect BEFORE ANNEAL / AFTER ANNEAL stage in col C..D
    let blockName = `Block ${blockIdx + 1}`;
    const stageRaw = getMasterCellText(ws, measStartRow, 3);
    const hasAnnealCol = /before|after/i.test(stageRaw);
    if (hasAnnealCol) {
      if (stageRaw.toUpperCase().includes("BEFORE")) {
        blockName = blockIdx === 0 ? "BEFORE ANNEAL" : `BEFORE ANNEAL — Block ${blockIdx + 1}`;
      } else if (stageRaw.toUpperCase().includes("AFTER")) {
        blockName = `AFTER ANNEAL — Block ${blockIdx + 1}`;
      }
    }

    // Detect cavity labels from first block (scan rows until "Decision")
    if (blockIdx === 0) {
      const cavCol = hasAnnealCol ? 5 : 3;
      const cavSet: string[] = [];
      for (let r = measStartRow; r <= Math.min(ws.rowCount, measStartRow + 34); r++) {
        const aTxt = getMasterCellText(ws, r, 1).replace(/\s+/g, "").toLowerCase();
        if (aTxt === "decision") break;
        const cTxt = getMasterCellText(ws, r, cavCol).replace(/\s+/g, " ").trim();
        if (cTxt && cTxt.toLowerCase().includes("cav") && !cavSet.includes(cTxt)) {
          cavSet.push(cTxt);
        }
      }
      if (cavSet.length > 0) detectedCavities = cavSet;
    }

    // Find all merged item columns on hdrRow starting after labelRight
    const rowMerges = Object.values(merges)
      .filter((m) => m.model.top === hdrRow && m.model.left > labelRight)
      .sort((a, b) => a.model.left - b.model.left);

    for (const m of rowMerges) {
      const left = m.model.left;
      const right = m.model.right;
      const label = getMasterCellText(ws, hdrRow, left);
      if (!label) continue;

      const basicInfo = getRawCellInfo(ws, basicRow, left);
      let tolUpper: string | null = null;
      let tolLower: string | null = null;
      const rightCellTop = getMasterCellText(ws, basicRow, right);
      const rightCellBot = getMasterCellText(ws, tolLowerRow, right);

      if (rightCellTop && rightCellTop !== basicInfo.text) tolUpper = rightCellTop;
      if (rightCellBot && rightCellBot !== basicInfo.text) tolLower = rightCellBot;

      // Some sheets put "*" in the first cell of maxRow/minRow and the actual value in left+1!
      let maxInfo = getRawCellInfo(ws, maxRow, left);
      if ((maxInfo.text === "*" || maxInfo.text === "") && left + 1 <= right) {
        const altMax = getRawCellInfo(ws, maxRow, left + 1);
        if (altMax.text) maxInfo = altMax;
      }
      let minInfo = getRawCellInfo(ws, minRow, left);
      if ((minInfo.text === "*" || minInfo.text === "") && left + 1 <= right) {
        const altMin = getRawCellInfo(ws, minRow, left + 1);
        if (altMin.text) minInfo = altMin;
      }

      // Instrument use: sometimes placed at left+1 or center of merge
      let inst = getMasterCellText(ws, instRow, left);
      if (!inst) {
        for (let c = left + 1; c <= right; c++) {
          const t = getMasterCellText(ws, instRow, c);
          if (t) {
            inst = t;
            break;
          }
        }
      }
      inst = inst || "DM";
      const eq = getMasterCellText(ws, eqRow, left) || "";

      // Decode any Excel date-mangled Basic / Max / Min values intelligently!
      const rawMaxNum = !maxInfo.isDate ? Number(maxInfo.text.replace(/,/g, ".")) : NaN;
      const rawMinNum = !minInfo.isDate ? Number(minInfo.text.replace(/,/g, ".")) : NaN;
      const refMid =
        !Number.isNaN(rawMaxNum) && !Number.isNaN(rawMinNum)
          ? (rawMaxNum + rawMinNum) / 2
          : !Number.isNaN(rawMaxNum)
            ? rawMaxNum
            : !Number.isNaN(rawMinNum)
              ? rawMinNum
              : null;

      let basic = basicInfo.isDate && basicInfo.dateObj
        ? decodeDateAsDecimal(basicInfo.dateObj, refMid)
        : basicInfo.text;

      // Catch scaled 4-5 digit integer Basic like 10237 -> 10.237
      if (/^\d{4,5}$/.test(basic)) {
        const n = Number(basic);
        if (n >= 1000) basic = (n / 1000).toFixed(3);
      }

      const basicNum = extractNumericFromBasic(basic);
      const upperNum = tolUpper !== null && !Number.isNaN(Number(tolUpper)) ? Number(tolUpper) : null;
      const lowerNum = tolLower !== null && !Number.isNaN(Number(tolLower)) ? Number(tolLower) : null;

      let tolMax =
        maxInfo.isDate && maxInfo.dateObj
          ? decodeDateAsDecimal(
              maxInfo.dateObj,
              basicNum !== null && upperNum !== null ? basicNum + upperNum : basicNum
            )
          : maxInfo.text;

      let tolMin =
        minInfo.isDate && minInfo.dateObj
          ? decodeDateAsDecimal(
              minInfo.dateObj,
              basicNum !== null && lowerNum !== null ? basicNum + lowerNum : basicNum
            )
          : minInfo.text;

      // Fix typo in Housing Gear 3991 TL-03 where TolMin accidentally had "MS"
      if (tolMin.toUpperCase() === "MS" && basicNum !== null && lowerNum !== null) {
        tolMin = (basicNum + lowerNum).toFixed(2);
      }

      // Normalize scaled integer tolerances (e.g. 52136 -> 52.136, 13915 -> 13.915)
      tolMax = normalizeScaledDecimal(tolMax, basic);
      tolMin = normalizeScaledDecimal(tolMin, basic);

      // Normalize scaled integer tolUpper/tolLower like -15 -> -0.015
      if (tolUpper && /^-?\d{2,3}$/.test(tolUpper) && basic.includes(".")) {
        tolUpper = String(Number(tolUpper) / 1000);
      }
      if (tolLower && /^-?\d{2,3}$/.test(tolLower) && basic.includes(".")) {
        tolLower = String(Number(tolLower) / 1000);
      }

      const isAttribute =
        tolMax.toUpperCase().includes("OK") ||
        tolMax.toUpperCase().includes("NG") ||
        inst.toUpperCase() === "VISUAL" ||
        (inst.toUpperCase() === "PG" && basic.toLowerCase().includes("test"));

      if (tolMax.startsWith(">") && tolMin === tolMax) {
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
        itemName: basic && basic !== label ? basic : null,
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

async function runBatchImport() {
  const rootDir = process.cwd();
  const outImgDir = path.resolve(rootDir, "public", "images", "templates");
  fs.mkdirSync(outImgDir, { recursive: true });

  // Load existing PartTemplates from DB to skip duplicates by (Part Name, Register No., Mold No.)
  const existingParts = await prisma.partTemplate.findMany({
    select: { partName: true, registerNo: true, moldNo: true },
  });
  const existingKeys = new Set<string>(
    existingParts.map((p) => makeCompositeKey(p.partName, p.registerNo, p.moldNo))
  );
  console.log(`Existing Master Parts in DB: ${existingParts.length}`);

  console.log("Existing DB keys:", existingParts.map((p) => `${p.partName} | ${p.registerNo} | ${p.moldNo}`));

  // Scan all .xlsx files in project root (ignore ~$ temp files)
  const xlsxFiles = fs
    .readdirSync(rootDir)
    .filter((f) => f.toLowerCase().endsWith(".xlsx") && !f.startsWith("~$"))
    .sort();

  console.log(`Found ${xlsxFiles.length} Excel files to scan:\n`, xlsxFiles);

  const importedNow: ExtractedTemplate[] = [];
  const skippedList: { file: string; sheet: string; reason: string }[] = [];

  for (const file of xlsxFiles) {
    console.log(`>> Reading ${file}...`);
    const filePath = path.join(rootDir, file);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(filePath);
    console.log(`   Loaded ${wb.worksheets.length} sheet(s) from ${file}`);

    // Pre-scan sibling sheets for fallback Model/Customer or Mold No if shifted (e.g. Housing Gear 3991 TL-02)
    let fallbackCustomer = "/ DMIA";
    for (const sws of wb.worksheets) {
      const cust = findHeaderValueByLabel(sws, /model\s*\/?\s*customer/i, 8);
      if (cust) {
        fallbackCustomer = cust;
        break;
      }
    }

    for (const ws of wb.worksheets) {
      const sheetTrimmed = ws.name.trim();

      let partName = findHeaderValueByLabel(ws, /^part\s*name/i, 8) || getMasterCellText(ws, 4, 10);
      const partNo = findHeaderValueByLabel(ws, /^part\s*no/i, 8) || getMasterCellText(ws, 5, 10);
      const registerNo = findHeaderValueByLabel(ws, /^register\s*no/i, 5);
      const revisionNo = findHeaderValueByLabel(ws, /^revision\s*no/i, 5) || "00";
      const effectiveDate = findHeaderValueByLabel(ws, /^effective\s*date/i, 5) || "-";
      let gradeMaterial = findHeaderValueByLabel(ws, /^grade\s*material/i, 8) || getMasterCellText(ws, 6, 10);
      let color = findHeaderValueByLabel(ws, /^color$/i, 8) || getMasterCellText(ws, 7, 10);
      let modelCustomer = findHeaderValueByLabel(ws, /model\s*\/?\s*customer/i, 8) || fallbackCustomer;
      let moldNo = findHeaderValueByLabel(ws, /^mold\s*no/i, 8);

      // Extract tables first so we can backfill shifted Grade/Color if needed (e.g. Housing Gear 3991 TL-02)
      const appearanceItems = extractAppearanceItems(ws);
      const materialItems = extractMaterialItems(ws);
      const revisions = extractRevisions(ws);
      const { hasPartWeight, hasBaseAcs, defaultRemark } = extractRemarksAndFeatures(ws);
      const { cavityLabels, measurementItems } = parseSheetBlocks(ws);

      // Skip non-inspection sheets (if no measurement items AND no part name)
      if (!partName && measurementItems.length === 0) {
        skippedList.push({ file, sheet: sheetTrimmed, reason: "Bukan sheet Inspection Record" });
        continue;
      }

      // Clean whitespace in partName
      partName = partName.replace(/\s+/g, " ").trim();
      if (!partName) {
        partName = `${file.replace(/\.xlsx$/i, "").trim()} ${sheetTrimmed}`;
      }

      // Fix shifted Grade/Color (e.g. Housing Gear 3991 TL-02 where J6 has "BK" and J7 is empty)
      const matNameSpec = materialItems.find((m) => /material\s*name/i.test(m.item))?.specification;
      const matGradeSpec = materialItems.find((m) => /^grade$/i.test(m.item))?.specification;
      const matColorSpec = materialItems.find((m) => /^color$/i.test(m.item))?.specification;

      if ((!color || color.toLowerCase() === "appearance check") && /^(BK|NC|BLACK|NATURAL|WHITE|GRAY)$/i.test(gradeMaterial)) {
        color = gradeMaterial;
        gradeMaterial = matNameSpec && matGradeSpec ? `${matNameSpec} / ${matGradeSpec}` : "Mytex / APG25";
      }
      if (!gradeMaterial && matNameSpec) {
        gradeMaterial = matGradeSpec ? `${matNameSpec} / ${matGradeSpec}` : matNameSpec;
      }
      if (!color) color = matColorSpec || "NC";
      if (!modelCustomer) modelCustomer = "/ DMIA";
      if (!moldNo) moldNo = `${partNo || "MOLD"}-${sheetTrimmed}`;

      // Check composite deduplication key: (Part Name, Register No., Mold No.)
      const compKey = makeCompositeKey(partName, registerNo, moldNo);
      if (existingKeys.has(compKey)) {
        skippedList.push({
          file,
          sheet: sheetTrimmed,
          reason: `Sudah ada di DB (${partName} | ${registerNo} | ${moldNo})`,
        });
        continue;
      }

      // Extract Check Point drawing(s) - include partNo so identically named parts (e.g. 3971 vs 3980) never overwrite each other
      const imgPrefix = `${slugify(partName)}-${slugify(partNo || "part")}-${slugify(sheetTrimmed)}`;
      const { drawingUrl, specDrawingUrl } = extractMainDrawings(wb, ws, imgPrefix, outImgDir);

      const tpl: ExtractedTemplate = {
        sourceFile: file,
        sheetName: sheetTrimmed,
        registerNo: registerNo || `IR.${slugify(sheetTrimmed).toUpperCase()}`,
        revisionNo,
        effectiveDate,
        partName,
        partNo: partNo || "-",
        gradeMaterial: gradeMaterial || "-",
        color,
        modelCustomer,
        moldNo,
        cavityCount: cavityLabels.length || 4,
        cavityLabels:
          cavityLabels.length > 0 ? cavityLabels : ["Cav. 1", "Cav. 2", "Cav. 3", "Cav. 4"],
        hasPartWeight,
        hasBaseAcs,
        defaultRemark,
        logoUrl: "/images/templates/company-logo-kepi.png",
        drawingUrl,
        specDrawingUrl,
        docNo: "QP 8.2.4/A1",
        docRevisionNo: "01",
        docEffectiveDate: "01-sep-04",
        engPreparedName: "Eng",
        engCheckedName: "QC",
        engApprovedName: "QA",
        appearanceItems:
          appearanceItems.length > 0
            ? appearanceItems
            : [{ sortOrder: 1, itemNo: "1", item: "Visual Appearance Check", limit: "Refer to ACS" }],
        materialItems:
          materialItems.length > 0
            ? materialItems
            : [
                { sortOrder: 1, itemNo: "1", item: "Material Name", specification: gradeMaterial },
                { sortOrder: 2, itemNo: "2", item: "Color", specification: color },
              ],
        revisions,
        measurementItems,
      };

      // Upsert supporting Master Data tables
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
          update: {
            defaultCavity: tpl.cavityCount,
            description: `${tpl.partName} (${tpl.partNo})`,
          },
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
          : tpl.gradeMaterial.toLowerCase().includes("pa9t")
            ? "PA9T (Polyamide 9T + 30% GF)"
            : tpl.gradeMaterial.toLowerCase().includes("pom") || tpl.gradeMaterial.toLowerCase().includes("delrin")
              ? "POM (Delrin Homopolymer)"
              : null;
        await prisma.masterGrade.upsert({
          where: { gradeName: tpl.gradeMaterial },
          update: resinType ? { resinType } : {},
          create: { gradeName: tpl.gradeMaterial, resinType },
        });
      }
      if (matNameSpec && matGradeSpec) {
        const dupMat = await prisma.masterMaterial.findFirst({
          where: {
            materialName: matNameSpec,
            grade: matGradeSpec,
            color: matColorSpec || tpl.color,
          },
        });
        if (!dupMat) {
          await prisma.masterMaterial.create({
            data: {
              materialName: matNameSpec,
              grade: matGradeSpec,
              color: matColorSpec || tpl.color,
              mixingRatio: "V : 100%",
            },
          });
        }
      }

      // Insert PartTemplate into SQLite via Prisma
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

      existingKeys.add(compKey);
      importedNow.push(tpl);
    }
  }

  // Persist JSON snapshot of batch imported parts so prisma/seed.ts can re-seed idempotently
  const outJsonPath = path.resolve(rootDir, "public", "templates", "batch-imported-parts.json");
  fs.mkdirSync(path.dirname(outJsonPath), { recursive: true });
  // Merge with any previously saved batch JSON (so re-running doesn't lose entries)
  let existingBatchJson: ExtractedTemplate[] = [];
  if (fs.existsSync(outJsonPath)) {
    try {
      existingBatchJson = JSON.parse(fs.readFileSync(outJsonPath, "utf-8"));
    } catch {
      existingBatchJson = [];
    }
  }
  const mergedMap = new Map<string, ExtractedTemplate>();
  for (const item of existingBatchJson) {
    mergedMap.set(makeCompositeKey(item.partName, item.registerNo, item.moldNo), item);
  }
  for (const item of importedNow) {
    mergedMap.set(makeCompositeKey(item.partName, item.registerNo, item.moldNo), item);
  }
  fs.writeFileSync(outJsonPath, JSON.stringify([...mergedMap.values()], null, 2), "utf-8");

  const totalPartsInDb = await prisma.partTemplate.count();

  console.log("=== RINGKASAN SKIP (SUDAH ADA / NON-TEMPLATE) ===");
  for (const s of skippedList) {
    console.log(`  [SKIP] ${s.file} :: ${s.sheet} -> ${s.reason}`);
  }

  console.log(`\n=== RINGKASAN IMPOR BARU (${importedNow.length} MASTER PART) ===`);
  for (const r of importedNow) {
    const blocks = [...new Set(r.measurementItems.map((m) => m.blockOrder))].length;
    console.log(
      `  [NEW] ${r.sourceFile} :: [${r.sheetName}] -> ${r.partName} | PartNo:${r.partNo} | Reg:${r.registerNo} | Mold:${r.moldNo} | Grade:${r.gradeMaterial} | Cav(${r.cavityCount}):[${r.cavityLabels.join(",")}] | Blocks:${blocks} | Items:${r.measurementItems.length} | Draw:${r.drawingUrl ?? "NONE"}`
    );
  }

  console.log(`\nTOTAL MASTER PART DI DATABASE SEKARANG: ${totalPartsInDb}`);
}

runBatchImport()
  .catch((err) => {
    console.error("Batch import error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

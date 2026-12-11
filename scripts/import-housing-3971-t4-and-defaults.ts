import ExcelJS from "exceljs";
import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();

interface CavitySampleValue {
  n1: string;
  n2: string;
}

interface ExtractedMeasurementWithDefaults {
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
  defaultValues: Record<string, CavitySampleValue> | null;
}

interface RawCellInfo {
  text: string;
  isDate: boolean;
  dateObj: Date | null;
  numFmt: string;
}

function formatNumber(val: number, fmt: string): string {
  if (fmt.includes("0.000")) return val.toFixed(3);
  if (fmt.includes("0.00")) return val.toFixed(2);
  if (fmt.includes("0.0")) return val.toFixed(1);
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

function cleanPrefixColon(s: string): string {
  return s.replace(/^[:\s]+/, "").trim();
}

function normalizeKeyPart(s: string): string {
  return s.replace(/\s+/g, " ").trim().toUpperCase();
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function extractNumericFromBasic(basic: string): number | null {
  const cleaned = basic.replace(/,/g, ".");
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
  const cand1 = Number(`${d}.${m}`);
  const cand2 = m < 10 ? Number(`${d}.0${m}`) : cand1;
  const cand3 = Number(`${m}.${d}`);
  const cand4 = d < 10 ? Number(`${m}.0${d}`) : cand3;

  if (refTarget !== null && !Number.isNaN(refTarget)) {
    const options: { val: number; str: string }[] = [
      { val: cand1, str: `${d}.${m}` },
      { val: cand2, str: m < 10 ? `${d}.0${m}` : `${d}.${m}` },
      { val: cand3, str: `${m}.${d}` },
      { val: cand4, str: d < 10 ? `${m}.0${d}` : `${m}.${d}` },
    ];
    options.sort((a, b) => Math.abs(a.val - refTarget) - Math.abs(b.val - refTarget));
    return options[0].str;
  }
  return `${d}.${m}`;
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

function normalizeReadingValue(
  info: RawCellInfo,
  isAttribute: boolean,
  refMid: number | null
): string {
  if (info.isDate && info.dateObj && !isAttribute) {
    return decodeDateAsDecimal(info.dateObj, refMid);
  }
  let raw = info.text.trim();
  if (!raw || raw === "-") return "";
  if (isAttribute) {
    const up = raw.toUpperCase();
    if (up === "OK" || up === "O" || up === "PASS") return "OK";
    if (up === "NG" || up === "X" || up === "FAIL") return "NG";
    return raw;
  }
  // Normalize Indonesian decimal comma like "19,10" or "52,013" -> "19.10" / "52.013"
  if (/^-?\d+,\d+$/.test(raw)) {
    raw = raw.replace(",", ".");
  }
  return raw;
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

function findHeaderValueByLabel(ws: ExcelJS.Worksheet, labelRegex: RegExp, maxRow = 9): string {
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
      if (x.size < 8000) return false;
      if (x.width > 0 && x.width < 320) return false;
      if (x.row <= 6 && x.col >= 55) return false;
      return true;
    })
    .sort((a, b) => b.size - a.size);

  let drawingUrl: string | null = null;
  let specDrawingUrl: string | null = null;

  if (candidates.length >= 1) {
    // Largest image is primary Check Point drawing; second distinct large image is spec drawing
    const main = candidates[0];
    const mainFile = `${outPrefix}.${main.ext}`;
    fs.writeFileSync(path.join(outDir, mainFile), main.buf);
    drawingUrl = `/images/templates/${mainFile}`;

    for (let i = 1; i < candidates.length; i++) {
      const spec = candidates[i];
      if (Buffer.compare(main.buf, spec.buf) !== 0) {
        const specFile = `${outPrefix}-spec.${spec.ext}`;
        fs.writeFileSync(path.join(outDir, specFile), spec.buf);
        specDrawingUrl = `/images/templates/${specFile}`;
        break;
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

function extractAppearanceItems(ws: ExcelJS.Worksheet) {
  const sec = findSectionHeader(ws, /^APPEARANCE\s+CHECK/i, 36);
  if (!sec) return [];
  const items: { sortOrder: number; itemNo: string; item: string; limit: string }[] = [];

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

function extractMaterialItems(ws: ExcelJS.Worksheet) {
  const sec = findSectionHeader(ws, /MATERIAL.*IDENTIFICATION/i, 36);
  let hdrRow = sec ? sec.row + 1 : 0;
  let leftCol = sec ? sec.left : 0;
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

function extractRevisions(ws: ExcelJS.Worksheet) {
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

function extractRemarksAndFeatures(ws: ExcelJS.Worksheet) {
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

function parseSheetBlocksWithDefaults(ws: ExcelJS.Worksheet): {
  cavityLabels: string[];
  measurementItems: ExtractedMeasurementWithDefaults[];
} {
  const merges =
    (
      ws as unknown as {
        _merges: Record<string, { model: { top: number; left: number; bottom: number; right: number } }>;
      }
    )._merges || {};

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
  const allItems: ExtractedMeasurementWithDefaults[] = [];
  let globalSort = 1;

  itemRows.forEach((hdrRow, blockIdx) => {
    const basicRow = hdrRow + 1;
    const tolLowerRow = hdrRow + 2;
    const maxRow = hdrRow + 3;
    const minRow = hdrRow + 4;
    const instRow = hdrRow + 5;
    const eqRow = hdrRow + 6;
    const measStartRow = hdrRow + 7;

    const itemHdrMerge = findMergeAt(ws, hdrRow, 1);
    const labelRight = itemHdrMerge ? itemHdrMerge.right : 11;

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

    // Scan cavity rows in this block (mapping row -> { cavIdx (1-based), sample ('n1'|'n2') })
    const cavCol = hasAnnealCol ? 5 : 3;
    const blockCavLabels: string[] = [];
    const blockRowMap: { row: number; cavIdx: number; sample: "n1" | "n2" }[] = [];

    let currentCavLabel = "";
    let currentCavIdx = 0;
    let rowCountInCav = 0;

    for (let r = measStartRow; r <= Math.min(ws.rowCount, measStartRow + 36); r++) {
      const aTxt = getMasterCellText(ws, r, 1).replace(/\s+/g, "").toLowerCase();
      if (aTxt === "decision" || aTxt.startsWith("docno")) break;

      const cTxt = getMasterCellText(ws, r, cavCol).replace(/\s+/g, " ").trim();
      // Detect sample number ("1" or "2") anywhere between cavCol+1 and labelRight
      let sampleNum = "";
      for (let sc = cavCol + 1; sc <= labelRight; sc++) {
        const st = getMasterCellText(ws, r, sc).trim();
        if (st === "1" || st === "2") {
          sampleNum = st;
          break;
        }
      }

      if (cTxt && cTxt.toLowerCase().includes("cav")) {
        if (cTxt !== currentCavLabel) {
          currentCavLabel = cTxt;
          if (!blockCavLabels.includes(cTxt)) {
            blockCavLabels.push(cTxt);
          }
          currentCavIdx = blockCavLabels.indexOf(cTxt) + 1;
          rowCountInCav = 0;
        }
      } else if (!cTxt && currentCavIdx === 0) {
        // Skip blank spacer rows before first cavity
        continue;
      } else if (!cTxt && !sampleNum) {
        // Probably reached end of table
        continue;
      }

      if (currentCavIdx > 0) {
        rowCountInCav++;
        const sample: "n1" | "n2" =
          sampleNum === "1" ? "n1" : sampleNum === "2" ? "n2" : rowCountInCav === 1 ? "n1" : "n2";
        blockRowMap.push({ row: r, cavIdx: currentCavIdx, sample });
      }
    }

    if (blockIdx === 0 && blockCavLabels.length > 0) {
      detectedCavities = blockCavLabels;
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

      let basic =
        basicInfo.isDate && basicInfo.dateObj
          ? decodeDateAsDecimal(basicInfo.dateObj, refMid)
          : basicInfo.text;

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

      if (tolMin.toUpperCase() === "MS" && basicNum !== null && lowerNum !== null) {
        tolMin = (basicNum + lowerNum).toFixed(2);
      }

      tolMax = normalizeScaledDecimal(tolMax, basic);
      tolMin = normalizeScaledDecimal(tolMin, basic);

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

      // Extract default Cavity readings from Measure Result rows!
      const cavDefaults: Record<string, CavitySampleValue> = {};
      let hasAnyDefault = false;
      for (const rm of blockRowMap) {
        let cellInfo = getRawCellInfo(ws, rm.row, left);
        if (!cellInfo.text) {
          for (let c = left + 1; c <= right; c++) {
            const alt = getRawCellInfo(ws, rm.row, c);
            if (alt.text) {
              cellInfo = alt;
              break;
            }
          }
        }
        const normalizedVal = normalizeReadingValue(cellInfo, isAttribute, refMid ?? basicNum);
        if (normalizedVal) {
          hasAnyDefault = true;
          const cavKey = String(rm.cavIdx);
          if (!cavDefaults[cavKey]) {
            cavDefaults[cavKey] = { n1: "", n2: "" };
          }
          cavDefaults[cavKey][rm.sample] = normalizedVal;
        }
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
        defaultValues: hasAnyDefault ? cavDefaults : null,
      });
    }
  });

  return { cavityLabels: detectedCavities, measurementItems: allItems };
}

async function upsertSupportingMasters(tpl: {
  partName: string;
  partNo: string;
  modelCustomer: string;
  moldNo: string;
  gradeMaterial: string;
  color: string;
  cavityCount: number;
  materialItems: { item: string; specification: string }[];
}) {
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
}

async function importHousing3971T4() {
  const rootDir = process.cwd();
  const outImgDir = path.resolve(rootDir, "public", "images", "templates");
  fs.mkdirSync(outImgDir, { recursive: true });

  const fileName = "Housing Gear 3971 T4.xlsx";
  const filePath = path.resolve(rootDir, fileName);
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  console.log(`\n=== 1. IMPORTING ${fileName} (${wb.worksheets.length} sheets) ===`);

  const summary: {
    sheet: string;
    partName: string;
    partNo: string;
    registerNo: string;
    moldNo: string;
    cavities: string;
    items: number;
    itemsWithDefaults: number;
    drawing: string | null;
    action: string;
  }[] = [];

  for (const ws of wb.worksheets) {
    const rawPartName = findHeaderValueByLabel(ws, /^Part\s*Name/i) || ws.name;
    const cleanedRawName = rawPartName.replace(/\s+/g, " ").trim();
    // Extract ordinal suffix like "3rd", "4th", "5th", "6th", "7th"
    const ordMatch = cleanedRawName.match(/(\d+(?:st|nd|rd|th))/i);
    const ordinal = ordMatch ? ordMatch[1] : ws.name;
    const partName = `HOUSING GEAR 3971 T4 (${ordinal})`;

    const registerNo = findHeaderValueByLabel(ws, /^Register\s*No/i) || "-";
    const revisionNo = findHeaderValueByLabel(ws, /^Revision\s*No/i) || "00";
    const effectiveDate = findHeaderValueByLabel(ws, /^Effective\s*Date/i) || "";
    const partNo = (findHeaderValueByLabel(ws, /^Part\s*No/i) || "AE861413-3971").replace(/-$/, "");
    const gradeMaterial = findHeaderValueByLabel(ws, /^Grade\s*Material/i) || "Mytex / APG25";
    const color = findHeaderValueByLabel(ws, /^Color/i) || getMasterCellText(ws, 7, 10) || "BK";
    const modelCustomer = findHeaderValueByLabel(ws, /^Model\s*\/\s*Customer/i) || "/ DMIA";
    const moldNo = findHeaderValueByLabel(ws, /^Mold\s*No/i) || "";

    const appearanceItems = extractAppearanceItems(ws);
    const materialItems = extractMaterialItems(ws);
    const revisions = extractRevisions(ws);
    const { hasPartWeight, hasBaseAcs, defaultRemark } = extractRemarksAndFeatures(ws);
    const { cavityLabels, measurementItems } = parseSheetBlocksWithDefaults(ws);
    const cavityCount = cavityLabels.length > 0 ? cavityLabels.length : 4;
    const finalCavLabels =
      cavityLabels.length > 0
        ? cavityLabels
        : Array.from({ length: cavityCount }, (_, i) => `Cav. ${i + 1}`);

    const imgSlug = slugify(`housing-gear-3971-t4-${ws.name}`);
    const { drawingUrl, specDrawingUrl } = extractMainDrawings(wb, ws, imgSlug, outImgDir);

    await upsertSupportingMasters({
      partName,
      partNo,
      modelCustomer,
      moldNo,
      gradeMaterial,
      color,
      cavityCount,
      materialItems,
    });

    const existing = await prisma.partTemplate.findFirst({
      where: { partName },
    });

    const measCreateData = measurementItems.map((m) => ({
      sortOrder: m.sortOrder,
      blockOrder: m.blockOrder,
      blockName: m.blockName,
      itemLabel: m.itemLabel,
      itemName: m.itemName,
      symbol: m.symbol,
      itemType: m.itemType,
      basic: m.basic,
      tolUpper: m.tolUpper,
      tolLower: m.tolLower,
      toleranceMax: m.toleranceMax,
      toleranceMin: m.toleranceMin,
      instrumentUse: m.instrumentUse,
      equipmentNo: m.equipmentNo,
      defaultValues: m.defaultValues ? JSON.stringify(m.defaultValues) : null,
    }));

    let action = "CREATED";
    if (existing) {
      action = "UPDATED";
      await prisma.$transaction(async (tx) => {
        await tx.appearanceItem.deleteMany({ where: { partId: existing.id } });
        await tx.materialItem.deleteMany({ where: { partId: existing.id } });
        await tx.partRevision.deleteMany({ where: { partId: existing.id } });
        await tx.measurementItem.deleteMany({ where: { partId: existing.id } });
        await tx.partTemplate.update({
          where: { id: existing.id },
          data: {
            registerNo,
            revisionNo,
            effectiveDate,
            partNo,
            gradeMaterial,
            color,
            modelCustomer,
            moldNo,
            cavityCount,
            cavityLabels: JSON.stringify(finalCavLabels),
            hasPartWeight,
            hasBaseAcs,
            defaultRemark,
            drawingUrl,
            specDrawingUrl,
            appearanceItems: { create: appearanceItems },
            materialItems: { create: materialItems },
            revisions: { create: revisions },
            measurementItems: { create: measCreateData },
          },
        });
      });
    } else {
      await prisma.partTemplate.create({
        data: {
          registerNo,
          revisionNo,
          effectiveDate,
          partName,
          partNo,
          gradeMaterial,
          color,
          modelCustomer,
          moldNo,
          cavityCount,
          cavityLabels: JSON.stringify(finalCavLabels),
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
          appearanceItems: { create: appearanceItems },
          materialItems: { create: materialItems },
          revisions: { create: revisions },
          measurementItems: { create: measCreateData },
        },
      });
    }

    const withDefs = measurementItems.filter((m) => m.defaultValues !== null).length;
    summary.push({
      sheet: ws.name,
      partName,
      partNo,
      registerNo,
      moldNo,
      cavities: finalCavLabels.join(", "),
      items: measurementItems.length,
      itemsWithDefaults: withDefs,
      drawing: drawingUrl,
      action,
    });
  }

  console.table(summary);
}

async function backfillExistingPartsDefaults() {
  console.log("\n=== 2. BACKFILLING DEFAULT CAVITY VALUES FOR ALL OTHER EXCEL MASTER PARTS ===");
  const rootDir = process.cwd();
  const xlsxFiles = fs
    .readdirSync(rootDir)
    .filter(
      (f) =>
        f.toLowerCase().endsWith(".xlsx") &&
        !f.startsWith("~$") &&
        f !== "Housing Gear 3971 T4.xlsx"
    )
    .sort();

  const dbParts = await prisma.partTemplate.findMany({
    include: {
      measurementItems: { orderBy: { sortOrder: "asc" } },
    },
  });

  let updatedPartsCount = 0;
  let updatedItemsCount = 0;

  for (const file of xlsxFiles) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.join(rootDir, file));

    for (const ws of wb.worksheets) {
      const { measurementItems } = parseSheetBlocksWithDefaults(ws);
      const hasAnyDefaults = measurementItems.some((m) => m.defaultValues !== null);
      if (!hasAnyDefaults) continue;

      const regNo = findHeaderValueByLabel(ws, /^Register\s*No/i);
      const moldNo = findHeaderValueByLabel(ws, /^Mold\s*No/i);
      const partName = findHeaderValueByLabel(ws, /^Part\s*Name/i);

      // Find matching PartTemplate in DB (excluding the new 3971 T4 copies)
      const matched = dbParts.find((p) => {
        if (p.partName.includes("3971 T4")) return false;
        const regMatch = regNo && normalizeKeyPart(p.registerNo) === normalizeKeyPart(regNo);
        const moldMatch = moldNo && normalizeKeyPart(p.moldNo) === normalizeKeyPart(moldNo);
        const nameMatch = partName && normalizeKeyPart(p.partName) === normalizeKeyPart(partName);
        return (regMatch && moldMatch) || (regMatch && nameMatch);
      });

      if (!matched) continue;

      let partUpdatedItems = 0;
      for (const extItem of measurementItems) {
        if (!extItem.defaultValues) continue;
        // Match by sortOrder + itemLabel first, then fallback by blockOrder + itemLabel
        const dbItem =
          matched.measurementItems.find(
            (di) =>
              di.sortOrder === extItem.sortOrder &&
              normalizeKeyPart(di.itemLabel) === normalizeKeyPart(extItem.itemLabel)
          ) ??
          matched.measurementItems.find(
            (di) =>
              di.blockOrder === extItem.blockOrder &&
              normalizeKeyPart(di.itemLabel) === normalizeKeyPart(extItem.itemLabel)
          );

        if (dbItem) {
          await prisma.measurementItem.update({
            where: { id: dbItem.id },
            data: { defaultValues: JSON.stringify(extItem.defaultValues) },
          });
          partUpdatedItems++;
          updatedItemsCount++;
        }
      }

      if (partUpdatedItems > 0) {
        updatedPartsCount++;
        console.log(
          `  Updated defaults: "${matched.partName}" (${matched.registerNo} | ${matched.moldNo}) -> ${partUpdatedItems}/${matched.measurementItems.length} items from ${file} [${ws.name}]`
        );
      }
    }
  }

  console.log(
    `Backfill complete: ${updatedPartsCount} existing Master Part(s), ${updatedItemsCount} MeasurementItem(s) populated with default Cavity values.`
  );
}

async function main() {
  await importHousing3971T4();
  await backfillExistingPartsDefaults();

  const totalParts = await prisma.partTemplate.count();
  const itemsWithDefaults = await prisma.measurementItem.count({
    where: { defaultValues: { not: null } },
  });
  console.log(`\nFINAL DB STATE -> Total Master Parts: ${totalParts} | MeasurementItems with defaultValues: ${itemsWithDefaults}`);
}

main()
  .catch((e) => {
    console.error("Import error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

import ExcelJS from "exceljs";
import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();

interface CavitySampleValue {
  n1: string;
  n2: string;
}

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

function extractNumericFromBasic(basic: string): number | null {
  const cleaned = basic.replace(/,/g, ".");
  const nums = cleaned.match(/\d+(\.\d+)?/g);
  if (!nums || nums.length === 0) return null;
  const chosen = cleaned.toLowerCase().includes("x") ? nums[nums.length - 1] : nums[0];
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
    const options = [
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
  const refNum = extractNumericFromBasic(basic);
  if (refNum !== null && refNum > 0) {
    const ratio = Math.abs(intVal) / refNum;
    if (ratio >= 400 && ratio <= 2500) return (intVal / 1000).toFixed(3);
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
  // Fix stray leading dot typo like ".8.01" -> "8.01"
  if (/^\.(\d+\.\d+)$/.test(raw)) {
    raw = raw.slice(1);
  }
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
    if (row >= md.top && row <= md.bottom && col >= md.left && col <= md.right) return md;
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
        return { row: r, left: mg ? mg.left : c, right: mg ? mg.right : c };
      }
    }
  }
  return null;
}

function extractAppearanceItems(ws: ExcelJS.Worksheet) {
  const sec = findSectionHeader(ws, /^APPEARANCE\s+CHECK/i, 36);
  if (!sec) return [];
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

  const items: { sortOrder: number; itemNo: string; item: string; limit: string }[] = [];
  const seen = new Set<string>();
  let sort = 1;
  for (let r = hdrRow + 1; r <= Math.min(hdrRow + 16, ws.rowCount); r++) {
    const noText = getMasterCellText(ws, r, sec.left);
    if (/material|part\s*weight|revision|remark|temperature/i.test(noText)) break;
    const itemText = getMasterCellText(ws, r, itemCol);
    const limitText = getMasterCellText(ws, r, limitCol);
    if (/material|part\s*weight|revision|remark/i.test(itemText)) break;
    if (!itemText || itemText.toLowerCase() === "item") continue;
    const key = `${noText}||${itemText}`;
    if (seen.has(key)) continue;
    seen.add(key);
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
  if (!sec) return [];
  let hdrRow = sec.row + 1;
  let itemCol = sec.left + 2;
  let specCol = 0;

  for (let r = sec.row + 1; r <= sec.row + 3; r++) {
    for (let c = sec.left; c <= sec.right; c++) {
      const t = getMasterCellText(ws, r, c).toLowerCase();
      if (t === "item") itemCol = c;
      if (t === "specification") specCol = c;
    }
    if (specCol) {
      hdrRow = r;
      break;
    }
  }
  if (!specCol) return [];

  const items: { sortOrder: number; itemNo: string; item: string; specification: string }[] = [];
  const seen = new Set<string>();
  let sort = 1;
  for (let r = hdrRow + 1; r <= Math.min(hdrRow + 10, ws.rowCount); r++) {
    const noText = getMasterCellText(ws, r, sec.left);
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
    if (noText.toLowerCase() === "no" || noText === ":00") continue;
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
        (t.startsWith("-") || t.startsWith("*") || /flashing|spec\s*control/i.test(t)) &&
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

  const maxScanRow = Math.min(ws.rowCount, 260);
  const itemRows: number[] = [];
  for (let r = 10; r <= maxScanRow; r++) {
    if (
      getMasterCellText(ws, r, 1).toLowerCase() === "item" &&
      getMasterCellText(ws, r + 1, 1).toLowerCase() === "basic"
    ) {
      itemRows.push(r);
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

    const itemHdrMerge = findMergeAt(ws, hdrRow, 1);
    const labelRight = itemHdrMerge ? itemHdrMerge.right : 11;
    const blockName = `Block ${blockIdx + 1}`;

    const cavCol = 3;
    const blockCavLabels: string[] = [];
    const blockRowMap: { row: number; cavIdx: number; sample: "n1" | "n2" }[] = [];

    let currentCavLabel = "";
    let currentCavIdx = 0;
    let rowCountInCav = 0;

    for (let r = measStartRow; r <= Math.min(ws.rowCount, measStartRow + 36); r++) {
      const aTxt = getMasterCellText(ws, r, 1).replace(/\s+/g, "").toLowerCase();
      if (aTxt === "decision" || aTxt.startsWith("docno")) break;

      const cTxt = getMasterCellText(ws, r, cavCol).replace(/\s+/g, " ").trim();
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
          if (!blockCavLabels.includes(cTxt)) blockCavLabels.push(cTxt);
          currentCavIdx = blockCavLabels.indexOf(cTxt) + 1;
          rowCountInCav = 0;
        }
      } else if (!cTxt && currentCavIdx === 0) {
        continue;
      } else if (!cTxt && !sampleNum) {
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
        const alt = getRawCellInfo(ws, maxRow, left + 1);
        if (alt.text) maxInfo = alt;
      }
      let minInfo = getRawCellInfo(ws, minRow, left);
      if ((minInfo.text === "*" || minInfo.text === "") && left + 1 <= right) {
        const alt = getRawCellInfo(ws, minRow, left + 1);
        if (alt.text) minInfo = alt;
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

      tolMax = normalizeScaledDecimal(tolMax, basic);
      tolMin = normalizeScaledDecimal(tolMin, basic);

      const isAttribute =
        tolMax.toUpperCase().includes("OK") ||
        tolMax.toUpperCase().includes("NG") ||
        inst.toUpperCase() === "VISUAL" ||
        inst.toUpperCase() === "EYES";

      if (isAttribute) {
        tolMax = "OK / NG";
        tolMin = "-";
      }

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
          if (!cavDefaults[cavKey]) cavDefaults[cavKey] = { n1: "", n2: "" };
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

async function main() {
  const rootDir = process.cwd();
  const outImgDir = path.resolve(rootDir, "public", "images", "templates");
  fs.mkdirSync(outImgDir, { recursive: true });

  const filePath = path.resolve(rootDir, "Housing Gear 3971 T4.xlsx");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("No worksheet found in Housing Gear 3971 T4.xlsx");

  console.log(`Reading sheet "${ws.name}" from Housing Gear 3971 T4.xlsx...`);

  // 1. Extract technical drawings -> exact filename housing-gear-3971-t4.png (+ spec)
  const imgCandidates = ws
    .getImages()
    .map((img) => {
      const media = wb.getImage(Number(img.imageId));
      const buf = media?.buffer ? Buffer.from(media.buffer) : Buffer.alloc(0);
      const r = img.range as unknown as {
        tl?: { col?: number; row?: number };
        ext?: { width?: number; height?: number };
      };
      return {
        buf,
        ext: media?.extension || "png",
        size: buf.length,
        row: r?.tl?.row ?? 0,
        col: r?.tl?.col ?? 0,
        width: r?.ext?.width ?? 0,
      };
    })
    .filter((x) => x.size >= 8000 && (x.width === 0 || x.width >= 320) && !(x.row <= 6 && x.col >= 55))
    .sort((a, b) => b.size - a.size);

  let drawingUrl: string | null = null;
  let specDrawingUrl: string | null = null;
  if (imgCandidates.length >= 1) {
    fs.writeFileSync(path.join(outImgDir, "housing-gear-3971-t4.png"), imgCandidates[0].buf);
    drawingUrl = "/images/templates/housing-gear-3971-t4.png";
    for (let i = 1; i < imgCandidates.length; i++) {
      if (Buffer.compare(imgCandidates[0].buf, imgCandidates[i].buf) !== 0) {
        fs.writeFileSync(path.join(outImgDir, "housing-gear-3971-t4-spec.png"), imgCandidates[i].buf);
        specDrawingUrl = "/images/templates/housing-gear-3971-t4-spec.png";
        break;
      }
    }
  }

  // Clean up old stale housing-gear-3971-t4-tl-*.png images
  for (const f of fs.readdirSync(outImgDir)) {
    if (/^housing-gear-3971-t4-tl-\d+/i.test(f)) {
      fs.unlinkSync(path.join(outImgDir, f));
      console.log(`Removed stale image: ${f}`);
    }
  }

  // 2. Extract all metadata & tables
  const partName = "HOUSING GEAR 4th";
  const registerNo = findHeaderValueByLabel(ws, /^Register\s*No/i) || "IR.INJ.001.22";
  const revisionNo = findHeaderValueByLabel(ws, /^Revision\s*No/i) || "03";
  const effectiveDate = findHeaderValueByLabel(ws, /^Effective\s*Date/i) || "18-Nov-25";
  const partNo = (findHeaderValueByLabel(ws, /^Part\s*No/i) || "AE861413-3971").replace(/-$/, "");
  const gradeMaterial = findHeaderValueByLabel(ws, /^Grade\s*Material/i) || "Mytex / APG25";
  const color = findHeaderValueByLabel(ws, /^Color/i) || getMasterCellText(ws, 7, 10) || "BK";
  const modelCustomer = findHeaderValueByLabel(ws, /^Model\s*\/\s*Customer/i) || "/ DMIA";
  const moldNo = findHeaderValueByLabel(ws, /^Mold\s*No/i) || "AS-K208";

  const appearanceItems = extractAppearanceItems(ws);
  const materialItems = extractMaterialItems(ws);
  const revisions = extractRevisions(ws);
  const { hasPartWeight, hasBaseAcs, defaultRemark } = extractRemarksAndFeatures(ws);
  const { cavityLabels, measurementItems } = parseSheetBlocks(ws);
  const cavityCount = cavityLabels.length > 0 ? cavityLabels.length : 4;
  const finalCavLabels =
    cavityLabels.length > 0
      ? cavityLabels
      : Array.from({ length: cavityCount }, (_, i) => `Cav. ${i + 1}`);

  // 3. Upsert supporting Master Data tables cleanly (no duplicates)
  await prisma.masterCustomer.upsert({
    where: { name: modelCustomer },
    update: {},
    create: { name: modelCustomer, code: modelCustomer.replace(/[^A-Z0-9]/gi, "").slice(0, 8) || null },
  });
  await prisma.masterMold.upsert({
    where: { moldNo },
    update: { defaultCavity: cavityCount, description: `${partName} (${partNo})` },
    create: { moldNo, defaultCavity: cavityCount, description: `${partName} (${partNo})` },
  });
  await prisma.masterGrade.upsert({
    where: { gradeName: gradeMaterial },
    update: { resinType: "PP Compound (Mytex APG25)" },
    create: { gradeName: gradeMaterial, resinType: "PP Compound (Mytex APG25)" },
  });
  const matName = materialItems.find((x) => x.item === "Material Name")?.specification || "Mytex";
  const matGrade = materialItems.find((x) => x.item === "Grade")?.specification || "APG25";
  const matColor = materialItems.find((x) => x.item === "Color")?.specification || color;
  const existingMat = await prisma.masterMaterial.findFirst({
    where: { materialName: matName, grade: matGrade, color: matColor },
  });
  if (!existingMat) {
    await prisma.masterMaterial.create({
      data: { materialName: matName, grade: matGrade, color: matColor, mixingRatio: "V : 100%" },
    });
  }

  // 4. Find ALL duplicate HOUSING GEAR 4th records AND stale 3971 T4 (...) imports
  const allParts = await prisma.partTemplate.findMany({
    select: { id: true, partName: true, partNo: true, registerNo: true, moldNo: true },
  });

  const matchingHg4th = allParts.filter((p) => {
    const up = p.partName.replace(/\s+/g, " ").trim().toUpperCase();
    return up.includes("HOUSING GEAR 4TH") || up.includes("HOUSING GEAR 3971 T4 (4TH)");
  });

  // Also remove stale 3971 T4 (3rd/5th/6th/7th) records from prior 5-sheet import since file is now 1 sheet (TL-04)
  const staleOtherT4 = allParts.filter((p) => {
    const up = p.partName.replace(/\s+/g, " ").trim().toUpperCase();
    return up.includes("HOUSING GEAR 3971 T4") && !up.includes("(4TH)");
  });

  console.log("Matched HOUSING GEAR 4th records:", matchingHg4th);
  console.log("Stale other 3971 T4 records to clean:", staleOtherT4);

  // Pick surviving primary record (prefer exact AE861413-3971 / AS-K208 HOUSING GEAR 4th)
  const primary =
    matchingHg4th.find(
      (p) => p.partNo.includes("3971") && p.partName.toUpperCase() === "HOUSING GEAR 4TH"
    ) ?? matchingHg4th[0];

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

  let finalId: string;

  await prisma.$transaction(async (tx) => {
    if (primary) {
      finalId = primary.id;
      // Re-point any inspection records from duplicate 4th records to primary before deleting!
      const duplicateIds = matchingHg4th.filter((p) => p.id !== primary.id).map((p) => p.id);
      if (duplicateIds.length > 0) {
        const moved = await tx.inspectionRecord.updateMany({
          where: { partId: { in: duplicateIds } },
          data: { partId: primary.id },
        });
        console.log(`Re-pointed ${moved.count} inspection record(s) to primary HOUSING GEAR 4th (${primary.id}).`);
        await tx.partTemplate.deleteMany({ where: { id: { in: duplicateIds } } });
        console.log(`Deleted ${duplicateIds.length} duplicate HOUSING GEAR 4th record(s).`);
      }

      // Clean stale 3971 T4 (3rd/5th/6th/7th)
      if (staleOtherT4.length > 0) {
        const staleIds = staleOtherT4.map((p) => p.id);
        await tx.partTemplate.deleteMany({ where: { id: { in: staleIds } } });
        console.log(`Deleted ${staleIds.length} stale 3971 T4 (3rd/5th/6th/7th) record(s).`);
      }

      // Sync primary HOUSING GEAR 4th 100% with Housing Gear 3971 T4.xlsx
      await tx.appearanceItem.deleteMany({ where: { partId: primary.id } });
      await tx.materialItem.deleteMany({ where: { partId: primary.id } });
      await tx.partRevision.deleteMany({ where: { partId: primary.id } });
      await tx.measurementItem.deleteMany({ where: { partId: primary.id } });

      await tx.partTemplate.update({
        where: { id: primary.id },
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
          isActive: true,
          appearanceItems: { create: appearanceItems },
          materialItems: { create: materialItems },
          revisions: { create: revisions },
          measurementItems: { create: measCreateData },
        },
      });
    } else {
      const created = await tx.partTemplate.create({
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
      finalId = created.id;
    }
  });

  // 5. Verification query
  const verifyAll = await prisma.partTemplate.findMany({
    select: { id: true, partName: true, partNo: true, registerNo: true, moldNo: true, drawingUrl: true },
  });
  const verifyHg4th = verifyAll.filter((p) =>
    p.partName.replace(/\s+/g, " ").trim().toUpperCase().includes("HOUSING GEAR 4TH")
  );
  const fullHg4th = await prisma.partTemplate.findUnique({
    where: { id: finalId! },
    include: {
      appearanceItems: { orderBy: { sortOrder: "asc" } },
      materialItems: { orderBy: { sortOrder: "asc" } },
      revisions: { orderBy: { sortOrder: "asc" } },
      measurementItems: { orderBy: { sortOrder: "asc" } },
    },
  });

  const withDefCount = fullHg4th?.measurementItems.filter((m) => Boolean(m.defaultValues)).length ?? 0;

  console.log("\n=== VERIFICATION RESULT ===");
  console.log(`Total Master Parts in DB: ${verifyAll.length}`);
  console.log(`Records matching "HOUSING GEAR 4th": ${verifyHg4th.length}`);
  console.table(verifyHg4th);
  console.log("Synced HOUSING GEAR 4th detail:", {
    id: fullHg4th?.id,
    partName: fullHg4th?.partName,
    partNo: fullHg4th?.partNo,
    registerNo: fullHg4th?.registerNo,
    revisionNo: fullHg4th?.revisionNo,
    effectiveDate: fullHg4th?.effectiveDate,
    gradeMaterial: fullHg4th?.gradeMaterial,
    color: fullHg4th?.color,
    modelCustomer: fullHg4th?.modelCustomer,
    moldNo: fullHg4th?.moldNo,
    cavityCount: fullHg4th?.cavityCount,
    cavityLabels: fullHg4th?.cavityLabels,
    hasPartWeight: fullHg4th?.hasPartWeight,
    drawingUrl: fullHg4th?.drawingUrl,
    specDrawingUrl: fullHg4th?.specDrawingUrl,
    appearanceCount: fullHg4th?.appearanceItems.length,
    materialCount: fullHg4th?.materialItems.length,
    revisionsCount: fullHg4th?.revisions.length,
    measurementCount: fullHg4th?.measurementItems.length,
    itemsWithDefaultValues: withDefCount,
  });
}

main()
  .catch((e) => {
    console.error("Sync error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

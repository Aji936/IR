import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import {
  getCavityLabels,
  groupMeasurementBlocks,
  judgeMeasurementItem,
  judgeSingleReading,
  safeJsonParse,
} from "@/lib/autoJudge";
import { ChecklistResultsMap, MeasurementValuesMap, PartRevisionDTO, ReportSettingDTO } from "@/lib/types";
import { DEFAULT_REPORT_SETTING, sanitizeReportSetting } from "@/lib/reportSettings";

const DOTTED: ExcelJS.Border = { style: "dotted", color: { argb: "FF000000" } };
const THIN: ExcelJS.Border = { style: "thin", color: { argb: "FF000000" } };
const MEDIUM: ExcelJS.Border = { style: "medium", color: { argb: "FF000000" } };

const ALL_DOTTED: Partial<ExcelJS.Borders> = {
  top: DOTTED,
  left: DOTTED,
  bottom: DOTTED,
  right: DOTTED,
};

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE2E8F0" },
};

const SUBHEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFF8FAFC" },
};

const NG_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFEE2E2" },
};

const LIMIT_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFEF3C7" },
};

const OK_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFDCFCE7" },
};

function formatTimeColon(val: string | null | undefined): string {
  if (!val) return "";
  return val.trim().replace(/^(\d{1,2})\.(\d{2})$/, "$1:$2");
}

function calcWrappedRowHeight(
  text: string | null | undefined,
  charsPerLine: number,
  minHeight = 13,
  lineHeight = 9.5
): number {
  const s = (text || "").trim();
  if (!s) return minHeight;
  const lines = s
    .split(/\r?\n/)
    .reduce((acc, seg) => acc + Math.max(1, Math.ceil(seg.length / Math.max(8, charsPerLine))), 0);
  return Math.max(minHeight, Math.min(46, lines * lineHeight + 3.5));
}

function colToLetter(col: number): string {
  let letter = "";
  let n = col;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function resolveLocalImage(urlOrData: string | null | undefined): {
  buffer: Buffer;
  extension: "png" | "jpeg";
} | null {
  if (!urlOrData) return null;

  if (urlOrData.startsWith("data:image/")) {
    const match = urlOrData.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
    if (!match) return null;
    const ext = match[1].toLowerCase() === "png" ? "png" : "jpeg";
    return { buffer: Buffer.from(match[2], "base64"), extension: ext };
  }

  let fullPath = "";
  const publicRoot = path.resolve(process.cwd(), "public");
  if (urlOrData.startsWith("/uploads/") || urlOrData.startsWith("/images/")) {
    fullPath = path.resolve(publicRoot, urlOrData.replace(/^\//, ""));
  } else if (urlOrData.startsWith("/api/files/")) {
    const rel = urlOrData.replace(/^\/api\/files\//, "");
    fullPath = path.resolve(publicRoot, "uploads", rel);
  } else {
    return null;
  }

  if (!fullPath.startsWith(publicRoot + path.sep)) return null;
  if (!fs.existsSync(fullPath)) return null;

  const extLower = path.extname(fullPath).toLowerCase();
  if (extLower !== ".png" && extLower !== ".jpg" && extLower !== ".jpeg") {
    return null;
  }

  return {
    buffer: fs.readFileSync(fullPath),
    extension: extLower === ".png" ? "png" : "jpeg",
  };
}

function applyBoxBorder(
  ws: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  inner: Partial<ExcelJS.Borders> = ALL_DOTTED,
  outer: ExcelJS.Border = THIN
) {
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      const cell = ws.getCell(r, c);
      cell.border = {
        top: r === r1 ? outer : inner.top,
        bottom: r === r2 ? outer : inner.bottom,
        left: c === c1 ? outer : inner.left,
        right: c === c2 ? outer : inner.right,
      };
    }
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const [record, savedSetting] = await Promise.all([
      prisma.inspectionRecord.findUnique({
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
      }),
      prisma.reportSetting.findUnique({ where: { id: "default" } }),
    ]);

    if (!record) {
      return NextResponse.json({ error: "Inspection record not found" }, { status: 404 });
    }

    // Merge saved DB ReportSetting with any live query parameter overrides from Setting Report panel
    const sp = new URL(req.url).searchParams;
    const mergedRaw: Partial<ReportSettingDTO> = {
      ...(savedSetting ? sanitizeReportSetting(savedSetting) : DEFAULT_REPORT_SETTING),
    };
    const numParam = (k: keyof ReportSettingDTO) => {
      const v = sp.get(k);
      if (v !== null && v !== "" && !Number.isNaN(Number(v))) {
        (mergedRaw as Record<string, number>)[k] = Number(v);
      }
    };
    (
      [
        "printScale",
        "marginTop",
        "marginBottom",
        "marginLeft",
        "marginRight",
        "drawingHeightMm",
        "tableFontSize",
        "rowHeightPx",
        "checkedColWidth",
      ] as (keyof ReportSettingDTO)[]
    ).forEach(numParam);
    const reportSetting = sanitizeReportSetting(mergedRaw);
    const mmToIn = (mm: number) => Number((mm / 25.4).toFixed(3));

    const part = record.part;
    const appearanceResults = safeJsonParse<ChecklistResultsMap>(record.appearanceResults, {});
    const materialResults = safeJsonParse<ChecklistResultsMap>(record.materialResults, {});
    const measurementValues = safeJsonParse<MeasurementValuesMap>(record.measurementValues, {});
    const parsedRevisions = record.revisionEntries
      ? safeJsonParse<PartRevisionDTO[] | null>(record.revisionEntries, null)
      : null;
    const effectiveRevisions =
      parsedRevisions && parsedRevisions.length > 0 ? parsedRevisions : part.revisions;

    const activeCavityCount = record.cavityCount ?? part.cavityCount;
    const cavityLabels = getCavityLabels(part.cavityLabels, activeCavityCount);
    const measurementBlocks = groupMeasurementBlocks(part.measurementItems);
    const hasAnnealStage = measurementBlocks.some((b) =>
      b.blockName.toUpperCase().includes("ANNEAL")
    );
    const maxItemsInAnyBlock = Math.max(10, ...measurementBlocks.map((b) => b.items.length));
    const activeModelCustomer = record.modelCustomer || part.modelCustomer;
    const activeMoldNo = record.moldNo || part.moldNo;
    const activeGradeMaterial = record.gradeMaterial || part.gradeMaterial;
    const formattedInspTime = formatTimeColon(record.inspectionTime);
    const formattedSamplingTime = formatTimeColon(record.samplingTime);

    const wb = new ExcelJS.Workbook();
    wb.creator = "QA-QC Inspection Record System";
    wb.created = new Date();

    const ws = wb.addWorksheet("INSPECTION RECORD", {
      views: [{ showGridLines: false }],
      pageSetup: {
        paperSize: 9, // A4
        orientation: "portrait",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 1,
        horizontalCentered: true,
        verticalCentered: true,
        margins: {
          left: mmToIn(reportSetting.marginLeft),
          right: mmToIn(reportSetting.marginRight),
          top: mmToIn(reportSetting.marginTop),
          bottom: mmToIn(reportSetting.marginBottom),
          header: 0.04,
          footer: 0.04,
        },
      },
    });

    // Dynamic grid tuned for A4 Portrait 1-page balance + Spacious Checked by & Approved by columns!
    const totalCols = 3 + maxItemsInAnyBlock;
    const rightTableStart = totalCols - 5;

    // Snug Mold/Machine/Cavity/Shift cols (col 8 label, col 9 value) -> remaining right cols 10..totalCols split evenly for Checked by & Approved by!
    const moldLabelCol = 8;
    const moldValCol = 9;
    const signAreaStart = 10;
    const signAreaSpan = Math.max(2, totalCols - signAreaStart + 1);
    const checkedSpan = Math.max(1, Math.floor(signAreaSpan / 2));
    const signCheckedStart = signAreaStart;
    const signCheckedEnd = signCheckedStart + checkedSpan - 1;
    const signApprovedStart = signCheckedEnd + 1;
    const signApprovedEnd = totalCols;

    // Scale approval column widths from user's Setting Report checkedColWidth (8%..18%, default 12.5%)
    const approvalWidthFactor = reportSetting.checkedColWidth / 12.5;
    const fontPt = Number(Math.max(6.5, Math.min(10, reportSetting.tableFontSize + 0.4)).toFixed(1));
    const dataRowPt = Number(Math.max(12.5, Math.min(24, reportSetting.rowHeightPx * 0.85)).toFixed(1));

    ws.getColumn(1).width = 4.2;
    ws.getColumn(2).width = 7.6;
    ws.getColumn(3).width = 5.6;
    const firstBlockItems = measurementBlocks[0]?.items ?? [];
    for (let c = 4; c <= totalCols; c++) {
      const mItem = firstBlockItems[c - 4];
      const norm = (mItem?.itemLabel ?? "").replace(/\s+/g, "").toLowerCase();
      let w = 8.4;
      if (norm.startsWith("5(") || norm.includes("go") || norm.includes("stop")) {
        w = 6.8;
      } else if (norm.startsWith("4(")) {
        w = 7.6;
      } else if (maxItemsInAnyBlock >= 13) {
        w = 7.2;
      } else if (!mItem) {
        w = 7.4;
      }
      // Keep Mold/Machine/Cavity/Shift cols snug (cols 8 & 9), and give spacious room to Checked by & Approved by cols (10..totalCols)!
      if (c === moldLabelCol) {
        w = Math.min(w, 8.2);
      } else if (c === moldValCol) {
        w = Math.max(7.8, Math.min(w, 9.2));
      } else if (c >= signCheckedStart) {
        w = Number((Math.max(w, 10.5) * approvalWidthFactor).toFixed(1));
        if (w === 9) w = 9.2;
      }
      ws.getColumn(c).width = w;
    }

    const baseFont: Partial<ExcelJS.Font> = { name: "Arial", size: fontPt };

    // ==================== 1. HEADER ATAS (ROWS 1-3) ====================
    ws.getRow(1).height = 16;
    ws.getRow(2).height = 16;
    ws.getRow(3).height = 16;

    // Left Logo Box (Cols 1-3)
    ws.mergeCells(1, 1, 3, 3);
    const logoImg = resolveLocalImage(part.logoUrl || "/images/templates/company-logo-kepi.png");
    if (logoImg) {
      const logoId = wb.addImage({ buffer: logoImg.buffer as never, extension: logoImg.extension });
      ws.addImage(logoId, {
        tl: { col: 0.15, row: 0.12 },
        br: { col: 2.85, row: 2.88 },
      } as unknown as ExcelJS.ImageRange);
    } else {
      const logoCell = ws.getCell(1, 1);
      logoCell.value = "INJECTION & QA-QC";
      logoCell.font = { name: "Arial", size: 9, bold: true };
      logoCell.alignment = { horizontal: "center", vertical: "middle" };
    }

    // Center Title
    const metaLabelCol = totalCols - 3;
    const metaValCol = totalCols - 1;
    ws.mergeCells(1, 4, 3, metaLabelCol - 1);
    const titleCell = ws.getCell(1, 4);
    titleCell.value = "INSPECTION RECORD";
    titleCell.font = { name: "Arial", size: 18, bold: true };
    titleCell.alignment = { horizontal: "center", vertical: "middle" };

    // Right Metadata (3 rows)
    const metaRows: [string, string][] = [
      ["Register No.", part.registerNo],
      ["Revision No.", part.revisionNo],
      ["Effective Date", part.effectiveDate],
    ];
    metaRows.forEach(([label, val], idx) => {
      const r = idx + 1;
      ws.mergeCells(r, metaLabelCol, r, metaValCol - 1);
      ws.mergeCells(r, metaValCol, r, totalCols);
      const lCell = ws.getCell(r, metaLabelCol);
      lCell.value = `${label} :`;
      lCell.font = { ...baseFont, bold: true };
      lCell.fill = SUBHEADER_FILL;
      lCell.alignment = { vertical: "middle", horizontal: "left" };

      const vCell = ws.getCell(r, metaValCol);
      vCell.value = val;
      vCell.font = { ...baseFont, bold: true };
      vCell.alignment = { vertical: "middle", horizontal: "center" };
    });
    applyBoxBorder(ws, 1, 1, 3, totalCols);
    // Solid divider between Logo / Title / Meta
    for (let r = 1; r <= 3; r++) {
      ws.getCell(r, 3).border = { ...ws.getCell(r, 3).border, right: THIN };
      ws.getCell(r, metaLabelCol - 1).border = { ...ws.getCell(r, metaLabelCol - 1).border, right: THIN };
    }

    // ==================== 2. BLOK INFORMASI PART + SPACIOUS CHECKED/APPROVED (ROWS 4-7) ====================
    const infoLeftRows: [string, string][] = [
      ["Part Name", part.partName],
      ["Part No.", part.partNo],
      ["Grade Material", activeGradeMaterial],
      ["Color", part.color],
    ];
    const infoMidRows: [string, string][] = [
      ["Model/Customer", activeModelCustomer],
      ["Production Date", record.productionDate],
      ["Inspection date", record.inspectionDate],
      ["Inspection Time", formattedInspTime],
    ];
    const infoRightRows: [string, string][] = [
      ["Mold No.", activeMoldNo],
      ["Machine No.", record.machineNo],
      ["Cavity", `${activeCavityCount} Cav`],
      ["Shift", record.shift],
    ];

    for (let i = 0; i < 4; i++) {
      const r = 4 + i;
      // Left block: cols 1-2 label, cols 3-4 value
      ws.mergeCells(r, 1, r, 2);
      ws.mergeCells(r, 3, r, 4);
      ws.getCell(r, 1).value = infoLeftRows[i][0];
      ws.getCell(r, 1).font = { ...baseFont, bold: true };
      ws.getCell(r, 1).fill = SUBHEADER_FILL;
      ws.getCell(r, 3).value = infoLeftRows[i][1];
      ws.getCell(r, 3).font = { ...baseFont, bold: i <= 1 };

      // Middle block: col 5 label, cols 6-7 value
      ws.getCell(r, 5).value = infoMidRows[i][0];
      ws.getCell(r, 5).font = { ...baseFont, bold: true };
      ws.getCell(r, 5).fill = SUBHEADER_FILL;
      ws.mergeCells(r, 6, r, 7);
      ws.getCell(r, 6).value = infoMidRows[i][1];
      ws.getCell(r, 6).font = baseFont;

      // Snug Right Info block: col 8 label, col 9 value (leaves cols 10..totalCols wide open for Checked by & Approved by!)
      ws.getCell(r, moldLabelCol).value = infoRightRows[i][0];
      ws.getCell(r, moldLabelCol).font = { ...baseFont, bold: true };
      ws.getCell(r, moldLabelCol).fill = SUBHEADER_FILL;
      ws.getCell(r, moldValCol).value = infoRightRows[i][1];
      ws.getCell(r, moldValCol).font = { ...baseFont, bold: i === 0 };

      for (const colIdx of [1, 3, 5, 6, moldLabelCol, moldValCol]) {
        ws.getCell(r, colIdx).alignment = {
          vertical: "middle",
          horizontal: "left",
          wrapText: true,
        };
      }
      // Give rows 5 & 6 generous height (24pt each = 48pt total) for spacious Checked by & Approved by signatures!
      const minRowH = i === 1 || i === 2 ? Math.max(23, dataRowPt + 7) : Math.max(17, dataRowPt + 2);
      ws.getRow(r).height = Math.max(
        minRowH,
        calcWrappedRowHeight(infoLeftRows[i][1], 18, minRowH, 10),
        calcWrappedRowHeight(infoMidRows[i][1], 18, minRowH, 10)
      );
    }

    // Spacious Merged Checked by & Approved by boxes (2+ cols each, 48pt+ tall signature canvas!)
    if (signCheckedEnd > signCheckedStart) {
      ws.mergeCells(4, signCheckedStart, 4, signCheckedEnd);
      ws.mergeCells(7, signCheckedStart, 7, signCheckedEnd);
    }
    if (signApprovedEnd > signApprovedStart) {
      ws.mergeCells(4, signApprovedStart, 4, signApprovedEnd);
      ws.mergeCells(7, signApprovedStart, 7, signApprovedEnd);
    }
    ws.mergeCells(5, signCheckedStart, 6, signCheckedEnd);
    ws.mergeCells(5, signApprovedStart, 6, signApprovedEnd);

    ws.getCell(4, signCheckedStart).value = "Checked by";
    ws.getCell(4, signCheckedStart).font = { name: "Arial", size: fontPt, bold: true };
    ws.getCell(4, signCheckedStart).fill = HEADER_FILL;
    ws.getCell(4, signCheckedStart).alignment = { horizontal: "center", vertical: "middle" };

    ws.getCell(4, signApprovedStart).value = "Approved by";
    ws.getCell(4, signApprovedStart).font = { name: "Arial", size: fontPt, bold: true };
    ws.getCell(4, signApprovedStart).fill = HEADER_FILL;
    ws.getCell(4, signApprovedStart).alignment = { horizontal: "center", vertical: "middle" };

    ws.getCell(7, signCheckedStart).value = record.checkedByName ?? "";
    ws.getCell(7, signCheckedStart).font = { name: "Arial", size: fontPt - 0.5, bold: true };
    ws.getCell(7, signCheckedStart).alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };

    ws.getCell(7, signApprovedStart).value = record.approvedByName ?? "";
    ws.getCell(7, signApprovedStart).font = { name: "Arial", size: fontPt - 0.5, bold: true };
    ws.getCell(7, signApprovedStart).alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };

    const checkedSignImg = resolveLocalImage(record.checkedBySign);
    if (checkedSignImg) {
      const imgId = wb.addImage({ buffer: checkedSignImg.buffer as never, extension: checkedSignImg.extension });
      ws.addImage(imgId, {
        tl: { col: signCheckedStart - 1 + 0.15, row: 4 + 0.08 },
        br: { col: signCheckedEnd - 0.15, row: 6 - 0.08 },
      } as unknown as ExcelJS.ImageRange);
    }
    const approvedSignImg = resolveLocalImage(record.approvedBySign);
    if (approvedSignImg) {
      const imgId = wb.addImage({ buffer: approvedSignImg.buffer as never, extension: approvedSignImg.extension });
      ws.addImage(imgId, {
        tl: { col: signApprovedStart - 1 + 0.15, row: 4 + 0.08 },
        br: { col: signApprovedEnd - 0.15, row: 6 - 0.08 },
      } as unknown as ExcelJS.ImageRange);
    }

    applyBoxBorder(ws, 4, 1, 7, totalCols);
    for (let r = 4; r <= 7; r++) {
      for (const divCol of [4, 7, moldValCol, signCheckedEnd]) {
        ws.getCell(r, divCol).border = { ...ws.getCell(r, divCol).border, right: THIN };
      }
    }

    // ==================== 3 & 4. MIDDLE SPLIT (EXACT MATCH TO WEB/PDF & WORM GEAR.XLSX) ====================
    const midStartRow = 8;
    let curRightRow = midStartRow;

    const rColNo = rightTableStart;
    const rColItemStart = rightTableStart + 1;
    const rColItemEnd = rightTableStart + 2;
    const rColSpec = rightTableStart + 3;
    const rColOk = totalCols - 1;
    const rColNg = totalCols;

    // 3A. APPEARANCE CHECK
    ws.mergeCells(curRightRow, rColNo, curRightRow, totalCols);
    ws.getCell(curRightRow, rColNo).value = "APPEARANCE CHECK";
    ws.getCell(curRightRow, rColNo).font = { name: "Arial", size: 7.5, bold: true };
    ws.getCell(curRightRow, rColNo).fill = HEADER_FILL;
    ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(curRightRow).height = 13.5;
    curRightRow++;

    ws.getCell(curRightRow, rColNo).value = "No";
    ws.mergeCells(curRightRow, rColItemStart, curRightRow, rColItemEnd);
    ws.getCell(curRightRow, rColItemStart).value = "Item";
    if (rColOk - 1 > rColSpec) ws.mergeCells(curRightRow, rColSpec, curRightRow, rColOk - 1);
    ws.getCell(curRightRow, rColSpec).value = "Limit";
    ws.mergeCells(curRightRow, rColOk, curRightRow, rColNg);
    ws.getCell(curRightRow, rColOk).value = "Result";
    for (let c = rColNo; c <= totalCols; c++) {
      ws.getCell(curRightRow, c).font = { name: "Arial", size: 7, bold: true };
      ws.getCell(curRightRow, c).fill = SUBHEADER_FILL;
      ws.getCell(curRightRow, c).alignment = { horizontal: "center", vertical: "middle" };
    }
    ws.getRow(curRightRow).height = 12.5;
    curRightRow++;

    for (const app of part.appearanceItems) {
      const status = appearanceResults[app.id] ?? "";
      ws.getCell(curRightRow, rColNo).value = app.itemNo;
      ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
      ws.mergeCells(curRightRow, rColItemStart, curRightRow, rColItemEnd);
      ws.getCell(curRightRow, rColItemStart).value = app.item;
      ws.getCell(curRightRow, rColItemStart).alignment = {
        horizontal: "left",
        vertical: "middle",
        wrapText: true,
      };
      if (rColOk - 1 > rColSpec) ws.mergeCells(curRightRow, rColSpec, curRightRow, rColOk - 1);
      ws.getCell(curRightRow, rColSpec).value = app.limit;
      ws.getCell(curRightRow, rColSpec).alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: true,
      };

      ws.getCell(curRightRow, rColOk).value = status === "OK" ? "◯ OK" : "OK";
      ws.getCell(curRightRow, rColOk).alignment = { horizontal: "center", vertical: "middle" };
      ws.getCell(curRightRow, rColNg).value = status === "NG" ? "◯ NG" : "NG";
      ws.getCell(curRightRow, rColNg).alignment = { horizontal: "center", vertical: "middle" };

      for (let c = rColNo; c <= totalCols; c++) {
        ws.getCell(curRightRow, c).font = { name: "Arial", size: 7 };
      }
      ws.getCell(curRightRow, rColOk).font =
        status === "OK"
          ? { name: "Arial", size: 7, bold: true, color: { argb: "FF000000" } }
          : { name: "Arial", size: 6.5, color: { argb: "FF94A3B8" } };
      if (status === "OK") ws.getCell(curRightRow, rColOk).fill = OK_FILL;

      ws.getCell(curRightRow, rColNg).font =
        status === "NG"
          ? { name: "Arial", size: 7, bold: true, color: { argb: "FFB91C1C" } }
          : { name: "Arial", size: 6.5, color: { argb: "FF94A3B8" } };
      if (status === "NG") ws.getCell(curRightRow, rColNg).fill = NG_FILL;

      ws.getRow(curRightRow).height = Math.max(
        13,
        calcWrappedRowHeight(app.item, 18, 13, 9.5),
        calcWrappedRowHeight(app.limit, 12, 13, 9.5)
      );
      curRightRow++;
    }

    if (part.hasBaseAcs) {
      const st = record.baseAcsResult ?? "";
      ws.getCell(curRightRow, rColNo).value = String(part.appearanceItems.length + 1);
      ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
      ws.mergeCells(curRightRow, rColItemStart, curRightRow, rColItemEnd);
      ws.getCell(curRightRow, rColItemStart).value = "Appearence (Other)";
      ws.getCell(curRightRow, rColItemStart).alignment = { horizontal: "left", vertical: "middle" };
      if (rColOk - 1 > rColSpec) ws.mergeCells(curRightRow, rColSpec, curRightRow, rColOk - 1);
      ws.getCell(curRightRow, rColSpec).value = "Base ACS";
      ws.getCell(curRightRow, rColSpec).alignment = { horizontal: "center", vertical: "middle" };
      ws.getCell(curRightRow, rColOk).value = st === "OK" ? "◯ OK" : "OK";
      ws.getCell(curRightRow, rColOk).alignment = { horizontal: "center", vertical: "middle" };
      ws.getCell(curRightRow, rColNg).value = st === "NG" ? "◯ NG" : "NG";
      ws.getCell(curRightRow, rColNg).alignment = { horizontal: "center", vertical: "middle" };
      for (let c = rColNo; c <= totalCols; c++) {
        ws.getCell(curRightRow, c).font = { name: "Arial", size: 7, bold: c === rColItemStart };
      }
      if (st === "OK") ws.getCell(curRightRow, rColOk).fill = OK_FILL;
      if (st === "NG") ws.getCell(curRightRow, rColNg).fill = NG_FILL;
      ws.getRow(curRightRow).height = 12.5;
      curRightRow++;
    }

    // 3B. MATERIAL IDENTIFICATION
    const matStartRow = curRightRow;
    ws.mergeCells(curRightRow, rColNo, curRightRow, totalCols);
    ws.getCell(curRightRow, rColNo).value = "MATERIAL IDENTIFICATION";
    ws.getCell(curRightRow, rColNo).font = { name: "Arial", size: 7.5, bold: true };
    ws.getCell(curRightRow, rColNo).fill = HEADER_FILL;
    ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(curRightRow).height = 13.5;
    curRightRow++;

    ws.getCell(curRightRow, rColNo).value = "No";
    ws.mergeCells(curRightRow, rColItemStart, curRightRow, rColItemEnd);
    ws.getCell(curRightRow, rColItemStart).value = "Item";
    if (rColOk - 1 > rColSpec) ws.mergeCells(curRightRow, rColSpec, curRightRow, rColOk - 1);
    ws.getCell(curRightRow, rColSpec).value = "Specification";
    ws.mergeCells(curRightRow, rColOk, curRightRow, rColNg);
    ws.getCell(curRightRow, rColOk).value = "Result";
    for (let c = rColNo; c <= totalCols; c++) {
      ws.getCell(curRightRow, c).font = { name: "Arial", size: 7, bold: true };
      ws.getCell(curRightRow, c).fill = SUBHEADER_FILL;
      ws.getCell(curRightRow, c).alignment = { horizontal: "center", vertical: "middle" };
    }
    ws.getRow(curRightRow).height = 12.5;
    curRightRow++;

    for (const mat of part.materialItems) {
      const status = materialResults[mat.id] ?? "";
      ws.getCell(curRightRow, rColNo).value = mat.itemNo;
      ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
      ws.mergeCells(curRightRow, rColItemStart, curRightRow, rColItemEnd);
      ws.getCell(curRightRow, rColItemStart).value = mat.item;
      ws.getCell(curRightRow, rColItemStart).alignment = {
        horizontal: "left",
        vertical: "middle",
        wrapText: true,
      };
      if (rColOk - 1 > rColSpec) ws.mergeCells(curRightRow, rColSpec, curRightRow, rColOk - 1);
      ws.getCell(curRightRow, rColSpec).value = mat.specification;
      ws.getCell(curRightRow, rColSpec).alignment = {
        horizontal: "left",
        vertical: "middle",
        wrapText: true,
      };

      ws.getCell(curRightRow, rColOk).value = status === "OK" ? "◯ OK" : "OK";
      ws.getCell(curRightRow, rColOk).alignment = { horizontal: "center", vertical: "middle" };
      ws.getCell(curRightRow, rColNg).value = status === "NG" ? "◯ NG" : "NG";
      ws.getCell(curRightRow, rColNg).alignment = { horizontal: "center", vertical: "middle" };

      for (let c = rColNo; c <= totalCols; c++) {
        ws.getCell(curRightRow, c).font = { name: "Arial", size: 7 };
      }
      ws.getCell(curRightRow, rColOk).font =
        status === "OK"
          ? { name: "Arial", size: 7, bold: true, color: { argb: "FF000000" } }
          : { name: "Arial", size: 6.5, color: { argb: "FF94A3B8" } };
      if (status === "OK") ws.getCell(curRightRow, rColOk).fill = OK_FILL;

      ws.getCell(curRightRow, rColNg).font =
        status === "NG"
          ? { name: "Arial", size: 7, bold: true, color: { argb: "FFB91C1C" } }
          : { name: "Arial", size: 6.5, color: { argb: "FF94A3B8" } };
      if (status === "NG") ws.getCell(curRightRow, rColNg).fill = NG_FILL;

      ws.getRow(curRightRow).height = Math.max(
        13,
        calcWrappedRowHeight(mat.item, 16, 13, 9.5),
        calcWrappedRowHeight(mat.specification, 14, 13, 9.5)
      );
      curRightRow++;
    }

    // Material (Resin) Lot No row
    ws.getCell(curRightRow, rColNo).value = String(part.materialItems.length + 1);
    ws.getCell(curRightRow, rColNo).font = { name: "Arial", size: 7 };
    ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
    ws.mergeCells(curRightRow, rColItemStart, curRightRow, rColSpec);
    ws.getCell(curRightRow, rColItemStart).value = "Material (Resin) Lot No:";
    ws.getCell(curRightRow, rColItemStart).font = { name: "Arial", size: 7, bold: true };
    ws.getCell(curRightRow, rColItemStart).fill = SUBHEADER_FILL;
    ws.getCell(curRightRow, rColItemStart).alignment = { horizontal: "left", vertical: "middle" };
    ws.mergeCells(curRightRow, rColOk, curRightRow, totalCols);
    ws.getCell(curRightRow, rColOk).value = record.materialLotNo;
    ws.getCell(curRightRow, rColOk).font = { name: "Arial", size: 7, bold: true };
    ws.getCell(curRightRow, rColOk).alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(curRightRow).height = 13.5;
    curRightRow++;

    if (part.hasPartWeight) {
      ws.mergeCells(curRightRow, rColNo, curRightRow, rColItemStart);
      ws.getCell(curRightRow, rColNo).value = "Part Weight";
      ws.getCell(curRightRow, rColNo).font = { name: "Arial", size: 7, bold: true };
      ws.getCell(curRightRow, rColNo).fill = SUBHEADER_FILL;
      ws.mergeCells(curRightRow, rColItemEnd, curRightRow, rColSpec);
      ws.getCell(curRightRow, rColItemEnd).value = `1 cav: ${record.partWeight1Cav || "-"}`;
      ws.getCell(curRightRow, rColItemEnd).font = { name: "Arial", size: 7 };
      ws.mergeCells(curRightRow, rColOk, curRightRow, totalCols);
      ws.getCell(curRightRow, rColOk).value = `All/${activeCavityCount}: ${record.partWeightAllCav || "-"}`;
      ws.getCell(curRightRow, rColOk).font = { name: "Arial", size: 7 };
      ws.getRow(curRightRow).height = 13;
      curRightRow++;
    }

    // 3C. REVISION
    const revStartRow = curRightRow;
    ws.mergeCells(curRightRow, rColNo, curRightRow, totalCols);
    ws.getCell(curRightRow, rColNo).value = "REVISION";
    ws.getCell(curRightRow, rColNo).font = { name: "Arial", size: 7.5, bold: true };
    ws.getCell(curRightRow, rColNo).fill = HEADER_FILL;
    ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(curRightRow).height = 13.5;
    curRightRow++;

    ws.getCell(curRightRow, rColNo).value = "No";
    ws.getCell(curRightRow, rColItemStart).value = "Date";
    ws.mergeCells(curRightRow, rColItemEnd, curRightRow, rColOk);
    ws.getCell(curRightRow, rColItemEnd).value = "Description";
    ws.getCell(curRightRow, rColNg).value = "By";
    for (let c = rColNo; c <= totalCols; c++) {
      ws.getCell(curRightRow, c).font = { name: "Arial", size: 7, bold: true };
      ws.getCell(curRightRow, c).fill = SUBHEADER_FILL;
      ws.getCell(curRightRow, c).alignment = { horizontal: "center", vertical: "middle" };
    }
    ws.getRow(curRightRow).height = 12.5;
    curRightRow++;

    const revRows = Math.max(3, effectiveRevisions.length);
    for (let idx = 0; idx < revRows; idx++) {
      const rev = effectiveRevisions[idx];
      ws.getCell(curRightRow, rColNo).value = rev?.revNo ?? "";
      ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
      ws.getCell(curRightRow, rColItemStart).value = rev?.revDate ?? "";
      ws.getCell(curRightRow, rColItemStart).alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: true,
      };
      ws.mergeCells(curRightRow, rColItemEnd, curRightRow, rColOk);
      ws.getCell(curRightRow, rColItemEnd).value = rev?.description ?? "";
      ws.getCell(curRightRow, rColItemEnd).alignment = {
        horizontal: "left",
        vertical: "middle",
        wrapText: true,
      };
      ws.getCell(curRightRow, rColNg).value = rev?.by ?? "";
      ws.getCell(curRightRow, rColNg).alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: true,
      };
      for (let c = rColNo; c <= totalCols; c++) {
        ws.getCell(curRightRow, c).font = { name: "Arial", size: 6.8 };
      }
      ws.getRow(curRightRow).height = Math.max(
        13,
        calcWrappedRowHeight(rev?.description, 22, 13, 9.5)
      );
      curRightRow++;
    }

    // 3D. REMARK BOX (height dynamically tuned from Setting Report drawingHeightMm!)
    const remarkStartRow = curRightRow;
    const minMidRowsForDrawing = Math.max(16, Math.round(reportSetting.drawingHeightMm / 3.4) + 3);
    const midEndRow = Math.max(remarkStartRow + 3, midStartRow + minMidRowsForDrawing);
    for (let r = remarkStartRow; r <= midEndRow; r++) {
      ws.getRow(r).height = Math.max(15, dataRowPt);
    }
    ws.mergeCells(remarkStartRow, rColNo, midEndRow, totalCols);
    ws.getCell(remarkStartRow, rColNo).value = `REMARK: ${record.remark ?? ""}`;
    ws.getCell(remarkStartRow, rColNo).font = { name: "Arial", size: 7 };
    ws.getCell(remarkStartRow, rColNo).alignment = {
      horizontal: "left",
      vertical: "top",
      wrapText: true,
    };

    // 3E. LEFT-CENTER: CHECK POINT HEADER + VERTICAL SAMPLE AS + DUAL CAD DRAWINGS
    const leftEndCol = rightTableStart - 1;
    const envStartRow = midEndRow - 2; // 3 stacked rows at bottom of left block (Temperature, Humidity, Sampling Time)!

    ws.mergeCells(midStartRow, 1, midStartRow, 3);
    ws.getCell(midStartRow, 1).value = "Check point";
    ws.getCell(midStartRow, 1).font = { name: "Arial", size: 8.5, bold: true };
    ws.getCell(midStartRow, 1).alignment = { horizontal: "left", vertical: "middle" };

    // Vertical Sample as box at top-right of Check point (exact match to Worm Gear.xlsx & Web/PDF!)
    const sampleMark = (target: string) => (record.sampleAs === target ? "☑" : "☐");
    ws.mergeCells(midStartRow, leftEndCol - 2, midStartRow + 2, leftEndCol - 2);
    ws.getCell(midStartRow, leftEndCol - 2).value = "Sample as:";
    ws.getCell(midStartRow, leftEndCol - 2).font = { name: "Arial", size: 7.5, bold: true };
    ws.getCell(midStartRow, leftEndCol - 2).alignment = { horizontal: "right", vertical: "top" };

    ws.mergeCells(midStartRow, leftEndCol - 1, midStartRow, leftEndCol);
    ws.getCell(midStartRow, leftEndCol - 1).value = `${sampleMark("START_UP")} Start Up`;
    ws.mergeCells(midStartRow + 1, leftEndCol - 1, midStartRow + 1, leftEndCol);
    ws.getCell(midStartRow + 1, leftEndCol - 1).value = `${sampleMark("MASS_PROD")} Mass Prod.`;
    ws.mergeCells(midStartRow + 2, leftEndCol - 1, midStartRow + 2, leftEndCol);
    ws.getCell(midStartRow + 2, leftEndCol - 1).value = `${sampleMark("END")} End`;
    for (let r = midStartRow; r <= midStartRow + 2; r++) {
      ws.getCell(r, leftEndCol - 1).font = { name: "Arial", size: 7.5, bold: true };
      ws.getCell(r, leftEndCol - 1).alignment = { horizontal: "left", vertical: "middle" };
    }

    // Main drawing canvas region (midStartRow+3 .. envStartRow-1)
    const drawTopRow = midStartRow + 1;
    const drawBotRow = envStartRow - 1;
    const drawingImg = resolveLocalImage(part.drawingUrl);
    const specImg = resolveLocalImage(part.specDrawingUrl);

    if (drawingImg && specImg) {
      const splitRow = Math.floor((drawTopRow + drawBotRow) / 2) + 1;
      const imgId1 = wb.addImage({
        buffer: drawingImg.buffer as never,
        extension: drawingImg.extension,
      });
      ws.addImage(imgId1, {
        tl: { col: 0.15, row: midStartRow + 0.8 },
        br: { col: leftEndCol - 0.2, row: splitRow - 0.1 },
      } as unknown as ExcelJS.ImageRange);

      const imgId2 = wb.addImage({
        buffer: specImg.buffer as never,
        extension: specImg.extension,
      });
      ws.addImage(imgId2, {
        tl: { col: 1.4, row: splitRow + 0.05 },
        br: { col: leftEndCol - 0.15, row: envStartRow - 1 - 0.1 },
      } as unknown as ExcelJS.ImageRange);
    } else if (drawingImg) {
      const imgId = wb.addImage({
        buffer: drawingImg.buffer as never,
        extension: drawingImg.extension,
      });
      ws.addImage(imgId, {
        tl: { col: 0.2, row: midStartRow + 0.8 },
        br: { col: leftEndCol - 0.2, row: envStartRow - 1 - 0.15 },
      } as unknown as ExcelJS.ImageRange);
    }

    // 4. EXACT 3-ROW STACKED ENV BLOCK (Temperature / Humidity / Sampling Time + Inspected by + Digital Stamp Result)
    const envRows: [string, string][] = [
      ["Temperature", record.temperature],
      ["Humidity", record.humidity],
      ["Sampling Time", formattedSamplingTime],
    ];
    envRows.forEach(([label, val], idx) => {
      const r = envStartRow + idx;
      ws.mergeCells(r, 1, r, 2);
      ws.getCell(r, 1).value = label;
      ws.getCell(r, 1).font = { name: "Arial", size: 7.5, bold: true };
      ws.getCell(r, 1).fill = SUBHEADER_FILL;
      ws.getCell(r, 1).alignment = { horizontal: "left", vertical: "middle" };

      ws.getCell(r, 3).value = val;
      ws.getCell(r, 3).font = { name: "Arial", size: 7.5, bold: true };
      ws.getCell(r, 3).alignment = { horizontal: "center", vertical: "middle" };
    });

    // Inspected by (cols 4..inspEndCol, 3 rows merged) + Result BEFORE & AFTER (2 split columns!)
    const inspStartCol = 4;
    const inspEndCol = Math.max(4, Math.min(leftEndCol - 2, 5));
    const resStartCol = inspEndCol + 1;
    const resColsSpan = leftEndCol - resStartCol + 1;
    const beforeEndCol = resStartCol + Math.max(0, Math.floor(resColsSpan / 2) - 1);
    const afterStartCol = Math.min(leftEndCol, beforeEndCol + 1);
    const hasTwoResCols = leftEndCol > resStartCol;

    ws.mergeCells(envStartRow, inspStartCol, envStartRow, inspEndCol);
    ws.getCell(envStartRow, inspStartCol).value = "Inspected by :";
    ws.getCell(envStartRow, inspStartCol).font = { name: "Arial", size: 7, bold: true };
    ws.getCell(envStartRow, inspStartCol).alignment = { horizontal: "left", vertical: "middle" };

    ws.mergeCells(envStartRow + 1, inspStartCol, midEndRow, inspEndCol);
    ws.getCell(envStartRow + 1, inspStartCol).value = record.inspectedByName ?? "";
    ws.getCell(envStartRow + 1, inspStartCol).font = { name: "Arial", size: 7.5, bold: true };
    ws.getCell(envStartRow + 1, inspStartCol).alignment = {
      horizontal: "center",
      vertical: "bottom",
      wrapText: true,
    };

    const inspSignImg = resolveLocalImage(record.inspectedBySign);
    if (inspSignImg) {
      const imgId = wb.addImage({
        buffer: inspSignImg.buffer as never,
        extension: inspSignImg.extension,
      });
      ws.addImage(imgId, {
        tl: { col: inspStartCol - 1 + 0.15, row: envStartRow + 0.15 },
        br: { col: inspEndCol - 0.15, row: midEndRow - 0.45 },
      } as unknown as ExcelJS.ImageRange);
    }

    // Result : Header + BEFORE / AFTER Uploaded Stamp & Signature Images ONLY (ZERO AI-generated stamps)
    const beforeStatus = record.beforeResultStatus || "";
    const afterStatus = record.afterResultStatus || "";
    const beforeLabel = hasAnnealStage ? "BEFORE ANNEAL" : "BEFORE";
    const afterLabel = hasAnnealStage ? "AFTER ANNEAL" : "AFTER";

    // Row 1 of Env Block: Result Header split into BEFORE & AFTER labels
    if (hasTwoResCols) {
      if (beforeEndCol > resStartCol) {
        ws.mergeCells(envStartRow, resStartCol, envStartRow, beforeEndCol);
      }
      ws.getCell(envStartRow, resStartCol).value = `Result (${beforeLabel})`;
      ws.getCell(envStartRow, resStartCol).font = { name: "Arial", size: 6.8, bold: true };
      ws.getCell(envStartRow, resStartCol).fill = SUBHEADER_FILL;
      ws.getCell(envStartRow, resStartCol).alignment = { horizontal: "center", vertical: "middle" };

      if (leftEndCol > afterStartCol) {
        ws.mergeCells(envStartRow, afterStartCol, envStartRow, leftEndCol);
      }
      ws.getCell(envStartRow, afterStartCol).value = `Result (${afterLabel})`;
      ws.getCell(envStartRow, afterStartCol).font = { name: "Arial", size: 6.8, bold: true };
      ws.getCell(envStartRow, afterStartCol).fill = SUBHEADER_FILL;
      ws.getCell(envStartRow, afterStartCol).alignment = { horizontal: "center", vertical: "middle" };

      // Row 2-3: BEFORE Uploaded Stamp Image + optional plain name/status caption
      ws.mergeCells(envStartRow + 1, resStartCol, midEndRow, beforeEndCol);
      const befCell = ws.getCell(envStartRow + 1, resStartCol);
      const befBy = record.beforeResultByName || "";
      const befSignImg = resolveLocalImage(record.beforeResultSign);
      befCell.value = befSignImg ? befBy : [beforeStatus, befBy].filter(Boolean).join("\n");
      befCell.font = {
        name: "Arial",
        size: 7,
        bold: true,
        color: { argb: beforeStatus === "NG" ? "FFB91C1C" : "FF0F172A" },
      };
      befCell.alignment = {
        horizontal: "center",
        vertical: befSignImg ? "bottom" : "middle",
        wrapText: true,
      };

      if (befSignImg) {
        const imgId = wb.addImage({
          buffer: befSignImg.buffer as never,
          extension: befSignImg.extension,
        });
        ws.addImage(imgId, {
          tl: { col: resStartCol - 1 + 0.1, row: envStartRow + 0.06 },
          br: { col: beforeEndCol - 0.1, row: midEndRow - (befBy ? 0.42 : 0.08) },
        } as unknown as ExcelJS.ImageRange);
      }

      // Row 2-3: AFTER Uploaded Stamp Image + optional plain name/status caption
      ws.mergeCells(envStartRow + 1, afterStartCol, midEndRow, leftEndCol);
      const aftCell = ws.getCell(envStartRow + 1, afterStartCol);
      const aftBy = record.afterResultByName || "";
      const aftSignImg = resolveLocalImage(record.afterResultSign);
      aftCell.value = aftSignImg ? aftBy : [afterStatus, aftBy].filter(Boolean).join("\n");
      aftCell.font = {
        name: "Arial",
        size: 7,
        bold: true,
        color: { argb: afterStatus === "NG" ? "FFB91C1C" : "FF0F172A" },
      };
      aftCell.alignment = {
        horizontal: "center",
        vertical: aftSignImg ? "bottom" : "middle",
        wrapText: true,
      };

      if (aftSignImg) {
        const imgId = wb.addImage({
          buffer: aftSignImg.buffer as never,
          extension: aftSignImg.extension,
        });
        ws.addImage(imgId, {
          tl: { col: afterStartCol - 1 + 0.1, row: envStartRow + 0.06 },
          br: { col: leftEndCol - 0.1, row: midEndRow - (aftBy ? 0.42 : 0.08) },
        } as unknown as ExcelJS.ImageRange);
      }
    } else {
      ws.mergeCells(envStartRow, resStartCol, midEndRow, leftEndCol);
      const resCell = ws.getCell(envStartRow, resStartCol);
      resCell.value = beforeStatus || "";
      resCell.font = { name: "Arial", size: 7.5, bold: true };
      resCell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    }

    // Apply clean borders across middle sections
    applyBoxBorder(ws, midStartRow, rColNo, midEndRow, totalCols);
    // Solid section top borders on Right stacked tables
    for (const secRow of [matStartRow, revStartRow, remarkStartRow]) {
      for (let c = rColNo; c <= totalCols; c++) {
        ws.getCell(secRow, c).border = { ...ws.getCell(secRow, c).border, top: THIN };
      }
    }
    // Left drawing outer box border
    for (let r = midStartRow; r < envStartRow; r++) {
      ws.getCell(r, 1).border = { ...ws.getCell(r, 1).border, left: THIN };
      ws.getCell(r, leftEndCol).border = { ...ws.getCell(r, leftEndCol).border, right: THIN };
    }
    for (let c = 1; c <= leftEndCol; c++) {
      ws.getCell(midStartRow, c).border = { ...ws.getCell(midStartRow, c).border, top: THIN };
    }
    // Clean solid borders for Env block + Before/After Result boxes (NO AI double-border stamp)
    applyBoxBorder(ws, envStartRow, 1, midEndRow, leftEndCol);
    for (let r = envStartRow; r <= midEndRow; r++) {
      ws.getCell(r, 3).border = { ...ws.getCell(r, 3).border, right: THIN };
      ws.getCell(r, inspEndCol).border = { ...ws.getCell(r, inspEndCol).border, right: THIN };
      if (hasTwoResCols) {
        ws.getCell(r, beforeEndCol).border = { ...ws.getCell(r, beforeEndCol).border, right: THIN };
      }
    }

    // ==================== 5. TABEL PENGUKURAN BAWAH (MULTI-BLOCK + CUSTOM CAVITIES) ====================
    let curBlockRow = midEndRow + 1;

    for (const block of measurementBlocks) {
      if (measurementBlocks.length > 1) {
        ws.getRow(curBlockRow).height = 14;
        ws.mergeCells(curBlockRow, 1, curBlockRow, totalCols);
        ws.getCell(curBlockRow, 1).value = `${block.blockName} (${block.items.length} Check Points)`;
        ws.getCell(curBlockRow, 1).font = { name: "Arial", size: 7.5, bold: true };
        ws.getCell(curBlockRow, 1).fill = HEADER_FILL;
        ws.getCell(curBlockRow, 1).alignment = { horizontal: "left", vertical: "middle" };
        applyBoxBorder(ws, curBlockRow, 1, curBlockRow, totalCols);
        curBlockRow++;
      }

      const measStartRow = curBlockRow;
      const specHeaders: {
        label: string;
        height: number;
        getter: (m: (typeof block.items)[number]) => string;
        fill?: ExcelJS.Fill;
      }[] = [
        {
          label: "Item",
          height: 14,
          getter: (m) =>
            `${m.symbol === "STAR" ? "★ " : m.symbol === "WHEEL" ? "☸ " : ""}${m.itemLabel.replace(/\s+/g, " ").trim()}`,
          fill: HEADER_FILL,
        },
        {
          label: "Basic",
          height: 22,
          getter: (m) =>
            m.tolUpper || m.tolLower ? `${m.basic}\n(${m.tolUpper ?? ""}/${m.tolLower ?? ""})` : m.basic,
        },
        { label: "Tolerance Max", height: 13.5, getter: (m) => m.toleranceMax },
        { label: "Tolerance Min", height: 13.5, getter: (m) => m.toleranceMin },
        { label: "Instrument Use", height: 13.5, getter: (m) => m.instrumentUse },
        { label: "Equipment No.", height: 13.5, getter: (m) => m.equipmentNo },
      ];

      specHeaders.forEach((sh, idx) => {
        const r = measStartRow + idx;
        ws.getRow(r).height = sh.height;
        ws.mergeCells(r, 1, r, 3);
        ws.getCell(r, 1).value = sh.label;
        ws.getCell(r, 1).font = { name: "Arial", size: 7.5, bold: true };
        ws.getCell(r, 1).fill = sh.fill ?? SUBHEADER_FILL;
        ws.getCell(r, 1).alignment = { horizontal: "center", vertical: "middle" };

        for (let i = 0; i < totalCols - 3; i++) {
          const col = 4 + i;
          const mItem = block.items[i];
          const cell = ws.getCell(r, col);
          cell.value = mItem ? sh.getter(mItem) : "";
          const norm = (mItem?.itemLabel ?? "").replace(/\s+/g, "").toLowerCase();
          const isCompact = norm.startsWith("4(") || norm.startsWith("5(") || block.items.length > 10;
          cell.font = {
            name: "Arial",
            size: idx === 1 ? (isCompact ? 6.0 : 6.8) : isCompact ? 6.6 : 7.5,
            bold: idx === 0,
          };
          if (sh.fill) cell.fill = sh.fill;
          cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        }
      });

      const cavStartRow = measStartRow + specHeaders.length;
      const cavTotalRows = cavityLabels.length * 2;
      const cavEndRow = cavStartRow + cavTotalRows - 1;

      ws.mergeCells(cavStartRow, 1, cavEndRow, 1);
      const mrLabel = ws.getCell(cavStartRow, 1);
      mrLabel.value =
        block.blockName !== "MEASURE RESULT" && block.blockName.includes("ANNEAL")
          ? block.blockName.split("—")[0].trim()
          : "Measure Result";
      mrLabel.font = { name: "Arial", size: 7.2, bold: true };
      mrLabel.fill = SUBHEADER_FILL;
      mrLabel.alignment = { horizontal: "center", vertical: "middle", textRotation: 90, wrapText: true };

      cavityLabels.forEach((cavLabel, cIdx) => {
        const c = cIdx + 1;
        const r1 = cavStartRow + cIdx * 2;
        const r2 = r1 + 1;
        ws.getRow(r1).height = dataRowPt;
        ws.getRow(r2).height = dataRowPt;

        ws.mergeCells(r1, 2, r2, 2);
        const cavCell = ws.getCell(r1, 2);
        cavCell.value = cavLabel;
        cavCell.font = { name: "Arial", size: 7.2, bold: true };
        cavCell.fill = SUBHEADER_FILL;
        cavCell.alignment = { horizontal: "center", vertical: "middle" };

        ws.getCell(r1, 3).value = "n=1";
        ws.getCell(r2, 3).value = "n=2";
        ws.getCell(r1, 3).font = { name: "Arial", size: 7 };
        ws.getCell(r2, 3).font = { name: "Arial", size: 7 };
        ws.getCell(r1, 3).alignment = { horizontal: "center", vertical: "middle" };
        ws.getCell(r2, 3).alignment = { horizontal: "center", vertical: "middle" };

        for (let i = 0; i < totalCols - 3; i++) {
          const col = 4 + i;
          const mItem = block.items[i];
          if (!mItem) continue;
          const reading = measurementValues[mItem.id]?.[String(c)] ?? { n1: "", n2: "" };
          const samples: [number, string][] = [
            [r1, reading.n1 ?? ""],
            [r2, reading.n2 ?? ""],
          ];

          for (const [rowIdx, raw] of samples) {
            const code = judgeSingleReading(raw, mItem);
            const cell = ws.getCell(rowIdx, col);
            cell.value = raw ? `${raw}${code ? ` ${code}` : ""}` : "";
            cell.alignment = { horizontal: "center", vertical: "middle" };
            cell.font = { name: "Arial", size: 7 };
            if (code === "X") {
              cell.font = { name: "Arial", size: 7, bold: true, color: { argb: "FFB91C1C" } };
              cell.fill = NG_FILL;
            } else if (code === "D") {
              cell.font = { name: "Arial", size: 7, bold: true, color: { argb: "FFB45309" } };
              cell.fill = LIMIT_FILL;
            }
          }
        }
      });

      const decRow = cavEndRow + 1;
      ws.getRow(decRow).height = 15;
      ws.mergeCells(decRow, 1, decRow, 3);
      ws.getCell(decRow, 1).value = "D e c i s i o n";
      ws.getCell(decRow, 1).font = { name: "Arial", size: 7.5, bold: true };
      ws.getCell(decRow, 1).fill = HEADER_FILL;
      ws.getCell(decRow, 1).alignment = { horizontal: "center", vertical: "middle" };

      for (let i = 0; i < totalCols - 3; i++) {
        const col = 4 + i;
        const mItem = block.items[i];
        const cell = ws.getCell(decRow, col);
        const dec = mItem ? judgeMeasurementItem(mItem, measurementValues, activeCavityCount) : "";
        cell.value = dec || "";
        cell.alignment = { horizontal: "center", vertical: "middle" };
        cell.font = {
          name: "Arial",
          size: 7.5,
          bold: true,
          color: { argb: dec === "NG" ? "FFB91C1C" : dec === "OK" ? "FF15803D" : "FF64748B" },
        };
        if (dec === "NG") cell.fill = NG_FILL;
        if (dec === "OK") cell.fill = OK_FILL;
      }

      applyBoxBorder(ws, measStartRow, 1, decRow, totalCols);
      for (let c = 1; c <= totalCols; c++) {
        ws.getCell(measStartRow + 5, c).border = { ...ws.getCell(measStartRow + 5, c).border, bottom: THIN };
      }
      for (let r = measStartRow; r <= decRow; r++) {
        ws.getCell(r, 3).border = { ...ws.getCell(r, 3).border, right: THIN };
      }

      curBlockRow = decRow + 1;
    }

    const decRow = curBlockRow - 1;

    // ==================== 6. FOOTER DOKUMEN ====================
    const footStart = decRow + 1;
    const engColStart = totalCols - 2;
    ws.getRow(footStart).height = 13.5;
    ws.getRow(footStart + 1).height = 13;
    ws.getRow(footStart + 2).height = 22;
    ws.getRow(footStart + 3).height = 13;

    ws.mergeCells(footStart, 1, footStart + 1, engColStart - 1);
    ws.getCell(footStart, 1).value = `Doc No : ${part.docNo}     |     Revision No : ${part.docRevisionNo}     |     Effective Date : ${part.docEffectiveDate}`;
    ws.getCell(footStart, 1).font = { name: "Arial", size: 7.5, bold: true };
    ws.getCell(footStart, 1).alignment = { horizontal: "left", vertical: "middle" };

    ws.mergeCells(footStart + 2, 1, footStart + 3, engColStart - 1);
    ws.getCell(footStart + 2, 1).value = `Legend:  "D": limit of spec    "O": between of spec    "X": out of spec`;
    ws.getCell(footStart + 2, 1).font = { name: "Arial", size: 7.5, italic: true };
    ws.getCell(footStart + 2, 1).alignment = { horizontal: "left", vertical: "middle" };

    ws.mergeCells(footStart, engColStart, footStart, totalCols);
    ws.getCell(footStart, engColStart).value = "Engineering Department";
    ws.getCell(footStart, engColStart).font = { name: "Arial", size: 7.5, bold: true };
    ws.getCell(footStart, engColStart).fill = HEADER_FILL;
    ws.getCell(footStart, engColStart).alignment = { horizontal: "center", vertical: "middle" };

    const engRoles = [
      { title: "Prepared", name: record.engPreparedName ?? part.engPreparedName ?? "", sign: record.engPreparedSign ?? part.engPreparedSign },
      { title: "Checked", name: record.engCheckedName ?? part.engCheckedName ?? "", sign: record.engCheckedSign ?? part.engCheckedSign },
      { title: "Approved", name: record.engApprovedName ?? part.engApprovedName ?? "", sign: record.engApprovedSign ?? part.engApprovedSign },
    ];
    engRoles.forEach((role, idx) => {
      const col = engColStart + idx;
      ws.getCell(footStart + 1, col).value = role.title;
      ws.getCell(footStart + 1, col).font = { name: "Arial", size: 7, bold: true };
      ws.getCell(footStart + 1, col).fill = SUBHEADER_FILL;
      ws.getCell(footStart + 1, col).alignment = { horizontal: "center", vertical: "middle" };

      ws.getCell(footStart + 3, col).value = role.name;
      ws.getCell(footStart + 3, col).font = { name: "Arial", size: 7, bold: true };
      ws.getCell(footStart + 3, col).alignment = { horizontal: "center", vertical: "middle" };

      const signImg = resolveLocalImage(role.sign);
      if (signImg) {
        const imgId = wb.addImage({ buffer: signImg.buffer as never, extension: signImg.extension });
        ws.addImage(imgId, {
          tl: { col: col - 1 + 0.1, row: footStart + 1 + 0.1 },
          br: { col: col - 0.1, row: footStart + 2.9 },
        } as unknown as ExcelJS.ImageRange);
      }
    });

    const lastRow = footStart + 3;
    applyBoxBorder(ws, footStart, 1, lastRow, totalCols);
    for (let r = footStart; r <= lastRow; r++) {
      ws.getCell(r, engColStart).border = { ...ws.getCell(r, engColStart).border, left: THIN };
    }

    // Outer medium border around entire 1-page sheet
    for (let c = 1; c <= totalCols; c++) {
      ws.getCell(1, c).border = { ...ws.getCell(1, c).border, top: MEDIUM };
      ws.getCell(lastRow, c).border = { ...ws.getCell(lastRow, c).border, bottom: MEDIUM };
    }
    for (let r = 1; r <= lastRow; r++) {
      ws.getCell(r, 1).border = { ...ws.getCell(r, 1).border, left: MEDIUM };
      ws.getCell(r, totalCols).border = { ...ws.getCell(r, totalCols).border, right: MEDIUM };
    }

    // Lock print area strictly to 1 single A4 Portrait page
    ws.pageSetup.printArea = `A1:${colToLetter(totalCols)}${lastRow}`;

    const buffer = await wb.xlsx.writeBuffer();
    const safeFileName = `IR_${part.registerNo}_${part.partNo}_${record.inspectionDate || "record"}`
      .replace(/[^a-zA-Z0-9._-]/g, "_");

    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${safeFileName}.xlsx"`,
      },
    });
  } catch (err) {
    console.error("Excel export error:", err);
    return NextResponse.json({ error: "Failed to generate Excel file" }, { status: 500 });
  }
}

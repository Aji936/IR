import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import { judgeMeasurementItem, judgeSingleReading, safeJsonParse } from "@/lib/autoJudge";
import { ChecklistResultsMap, MeasurementValuesMap } from "@/lib/types";

const DOTTED: ExcelJS.Border = { style: "dotted", color: { argb: "FF000000" } };
const THIN: ExcelJS.Border = { style: "thin", color: { argb: "FF000000" } };
const MEDIUM: ExcelJS.Border = { style: "medium", color: { argb: "FF000000" } };

const ALL_THIN: Partial<ExcelJS.Borders> = {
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
  fgColor: { argb: "FFF1F5F9" },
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

function resolveLocalImage(urlOrData: string | null | undefined): {
  buffer: Buffer;
  extension: "png" | "jpeg";
} | null {
  if (!urlOrData) return null;

  // Base64 Data URL (e.g. canvas signature)
  if (urlOrData.startsWith("data:image/")) {
    const match = urlOrData.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
    if (!match) return null;
    const ext = match[1].toLowerCase() === "png" ? "png" : "jpeg";
    return { buffer: Buffer.from(match[2], "base64"), extension: ext };
  }

  // Local path (/uploads/..., /images/..., or /api/files/...)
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
  borderStyle: Partial<ExcelJS.Borders> = ALL_THIN
) {
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      const cell = ws.getCell(r, c);
      cell.border = { ...cell.border, ...borderStyle };
    }
  }
}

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

    const part = record.part;
    const appearanceResults = safeJsonParse<ChecklistResultsMap>(record.appearanceResults, {});
    const materialResults = safeJsonParse<ChecklistResultsMap>(record.materialResults, {});
    const measurementValues = safeJsonParse<MeasurementValuesMap>(record.measurementValues, {});

    const wb = new ExcelJS.Workbook();
    wb.creator = "QA-QC Inspection Record System";
    wb.created = new Date();

    const ws = wb.addWorksheet("INSPECTION RECORD", {
      pageSetup: {
        paperSize: 9, // A4
        orientation: "landscape",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 1,
        margins: {
          left: 0.2,
          right: 0.2,
          top: 0.2,
          bottom: 0.2,
          header: 0.1,
          footer: 0.1,
        },
      },
    });

    const activeCavityCount = record.cavityCount ?? part.cavityCount;
    const activeModelCustomer = record.modelCustomer || part.modelCustomer;
    const activeMoldNo = record.moldNo || part.moldNo;
    const activeGradeMaterial = record.gradeMaterial || part.gradeMaterial;

    // Fit all measurement items cleanly in 1 full A4 Landscape frame
    const measCount = Math.max(10, part.measurementItems.length);
    const totalCols = 3 + measCount;
    const rightTableStart = totalCols - 5; // 6 columns for right stacked tables

    // Column widths — compress 4(a), 4(b), 4(c), 5(Go), 5(Stop) for crisp 1-frame layout
    ws.getColumn(1).width = 5.5;
    ws.getColumn(2).width = 8;
    ws.getColumn(3).width = 7.5;
    for (let c = 4; c <= totalCols; c++) {
      const mItem = part.measurementItems[c - 4];
      const norm = (mItem?.itemLabel ?? "").replace(/\s+/g, "").toLowerCase();
      if (norm.startsWith("5(") || norm.includes("go") || norm.includes("stop")) {
        ws.getColumn(c).width = 7.8;
      } else if (norm.startsWith("4(")) {
        ws.getColumn(c).width = 8.6;
      } else {
        ws.getColumn(c).width = 10;
      }
    }

    const baseFont: Partial<ExcelJS.Font> = { name: "Arial", size: 8 };

    // ==================== 1. HEADER ATAS (ROWS 1-3) ====================
    ws.getRow(1).height = 17;
    ws.getRow(2).height = 17;
    ws.getRow(3).height = 17;

    // Left Logo Box (Cols 1-3) — Embed REAL extracted KEPI logo!
    ws.mergeCells(1, 1, 3, 3);
    const logoImg = resolveLocalImage(part.logoUrl || "/images/templates/company-logo-kepi.png");
    if (logoImg) {
      const logoId = wb.addImage({ buffer: logoImg.buffer as never, extension: logoImg.extension });
      ws.addImage(logoId, {
        tl: { col: 0.15, row: 0.15 },
        br: { col: 2.85, row: 2.85 },
      } as unknown as ExcelJS.ImageRange);
    } else {
      const logoCell = ws.getCell(1, 1);
      logoCell.value = "INJECTION & QA-QC\nMANUFACTURING DEPT.";
      logoCell.font = { name: "Arial", size: 9, bold: true, color: { argb: "FF0F172A" } };
      logoCell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    }

    // Center Title (Cols 4 to totalCols - 4)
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
      lCell.value = label;
      lCell.font = { ...baseFont, bold: true };
      lCell.fill = SUBHEADER_FILL;
      lCell.alignment = { vertical: "middle", horizontal: "left" };

      const vCell = ws.getCell(r, metaValCol);
      vCell.value = val;
      vCell.font = { ...baseFont, bold: true };
      vCell.alignment = { vertical: "middle", horizontal: "center" };
    });
    applyBoxBorder(ws, 1, 1, 3, totalCols);

    // ==================== 2. BLOK INFORMASI PART (ROWS 4-7) ====================
    for (let r = 4; r <= 7; r++) ws.getRow(r).height = 17;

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
      ["Inspection Time", record.inspectionTime],
    ];
    const infoRightRows: [string, string][] = [
      ["Mold No.", activeMoldNo],
      ["Machine No.", record.machineNo],
      ["Cavity", `${activeCavityCount} Cavity`],
      ["Shift", record.shift],
    ];

    const signCheckedCol = totalCols - 1;
    const signApprovedCol = totalCols;

    for (let i = 0; i < 4; i++) {
      const r = 4 + i;
      // Left block: Col 1-2 label, Col 3-4 val
      ws.mergeCells(r, 1, r, 2);
      ws.mergeCells(r, 3, r, 4);
      ws.getCell(r, 1).value = infoLeftRows[i][0];
      ws.getCell(r, 1).font = { ...baseFont, bold: true };
      ws.getCell(r, 1).fill = SUBHEADER_FILL;
      ws.getCell(r, 3).value = infoLeftRows[i][1];
      ws.getCell(r, 3).font = { ...baseFont, bold: i === 0 };

      // Mid block: Col 5-6 label, Col 7-8 val
      ws.mergeCells(r, 5, r, 6);
      ws.mergeCells(r, 7, r, 8);
      ws.getCell(r, 5).value = infoMidRows[i][0];
      ws.getCell(r, 5).font = { ...baseFont, bold: true };
      ws.getCell(r, 5).fill = SUBHEADER_FILL;
      ws.getCell(r, 7).value = infoMidRows[i][1];
      ws.getCell(r, 7).font = baseFont;

      // Right info block: Col 9-10 label, Col 11-(signCheckedCol-1) val
      ws.mergeCells(r, 9, r, 10);
      if (signCheckedCol - 1 > 11) {
        ws.mergeCells(r, 11, r, signCheckedCol - 1);
      }
      ws.getCell(r, 9).value = infoRightRows[i][0];
      ws.getCell(r, 9).font = { ...baseFont, bold: true };
      ws.getCell(r, 9).fill = SUBHEADER_FILL;
      ws.getCell(r, 11).value = infoRightRows[i][1];
      ws.getCell(r, 11).font = baseFont;

      for (const colIdx of [1, 3, 5, 7, 9, 11]) {
        ws.getCell(r, colIdx).alignment = { vertical: "middle", horizontal: "left" };
      }
    }

    // Checked by & Approved by boxes
    ws.getCell(4, signCheckedCol).value = "Checked by";
    ws.getCell(4, signCheckedCol).font = { ...baseFont, bold: true };
    ws.getCell(4, signCheckedCol).fill = HEADER_FILL;
    ws.getCell(4, signCheckedCol).alignment = { horizontal: "center", vertical: "middle" };

    ws.getCell(4, signApprovedCol).value = "Approved by";
    ws.getCell(4, signApprovedCol).font = { ...baseFont, bold: true };
    ws.getCell(4, signApprovedCol).fill = HEADER_FILL;
    ws.getCell(4, signApprovedCol).alignment = { horizontal: "center", vertical: "middle" };

    ws.mergeCells(5, signCheckedCol, 6, signCheckedCol);
    ws.mergeCells(5, signApprovedCol, 6, signApprovedCol);

    ws.getCell(7, signCheckedCol).value = record.checkedByName ?? "";
    ws.getCell(7, signCheckedCol).font = { name: "Arial", size: 7.5 };
    ws.getCell(7, signCheckedCol).alignment = { horizontal: "center", vertical: "middle" };

    ws.getCell(7, signApprovedCol).value = record.approvedByName ?? "";
    ws.getCell(7, signApprovedCol).font = { name: "Arial", size: 7.5 };
    ws.getCell(7, signApprovedCol).alignment = { horizontal: "center", vertical: "middle" };

    const checkedSignImg = resolveLocalImage(record.checkedBySign);
    if (checkedSignImg) {
      const imgId = wb.addImage({ buffer: checkedSignImg.buffer as never, extension: checkedSignImg.extension });
      ws.addImage(imgId, {
        tl: { col: signCheckedCol - 1 + 0.1, row: 4 + 0.1 },
        br: { col: signCheckedCol - 0.1, row: 6 - 0.1 },
      } as unknown as ExcelJS.ImageRange);
    }
    const approvedSignImg = resolveLocalImage(record.approvedBySign);
    if (approvedSignImg) {
      const imgId = wb.addImage({ buffer: approvedSignImg.buffer as never, extension: approvedSignImg.extension });
      ws.addImage(imgId, {
        tl: { col: signApprovedCol - 1 + 0.1, row: 4 + 0.1 },
        br: { col: signApprovedCol - 0.1, row: 6 - 0.1 },
      } as unknown as ExcelJS.ImageRange);
    }

    applyBoxBorder(ws, 4, 1, 7, totalCols);

    // ==================== 3. MIDDLE SECTION (CHECK POINT + 4 RIGHT TABLES) ====================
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
    ws.getCell(curRightRow, rColNo).font = { ...baseFont, bold: true };
    ws.getCell(curRightRow, rColNo).fill = HEADER_FILL;
    ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(curRightRow).height = 15;
    curRightRow++;

    ws.getCell(curRightRow, rColNo).value = "No";
    ws.mergeCells(curRightRow, rColItemStart, curRightRow, rColItemEnd);
    ws.getCell(curRightRow, rColItemStart).value = "Item";
    if (rColOk - 1 > rColSpec) {
      ws.mergeCells(curRightRow, rColSpec, curRightRow, rColOk - 1);
    }
    ws.getCell(curRightRow, rColSpec).value = "Limit";
    ws.getCell(curRightRow, rColOk).value = "OK";
    ws.getCell(curRightRow, rColNg).value = "NG";
    for (let c = rColNo; c <= totalCols; c++) {
      ws.getCell(curRightRow, c).font = { name: "Arial", size: 7.5, bold: true };
      ws.getCell(curRightRow, c).fill = SUBHEADER_FILL;
      ws.getCell(curRightRow, c).alignment = { horizontal: "center", vertical: "middle" };
    }
    ws.getRow(curRightRow).height = 14;
    curRightRow++;

    const appRows = part.appearanceItems.length > 0 ? part.appearanceItems : [];
    for (const app of appRows) {
      const status = appearanceResults[app.id] ?? "";
      ws.getCell(curRightRow, rColNo).value = app.itemNo;
      ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
      ws.mergeCells(curRightRow, rColItemStart, curRightRow, rColItemEnd);
      ws.getCell(curRightRow, rColItemStart).value = app.item;
      ws.getCell(curRightRow, rColItemStart).alignment = { horizontal: "left", vertical: "middle" };
      if (rColOk - 1 > rColSpec) {
        ws.mergeCells(curRightRow, rColSpec, curRightRow, rColOk - 1);
      }
      ws.getCell(curRightRow, rColSpec).value = app.limit;
      ws.getCell(curRightRow, rColSpec).alignment = { horizontal: "center", vertical: "middle" };

      ws.getCell(curRightRow, rColOk).value = status === "OK" ? "✓" : "";
      ws.getCell(curRightRow, rColOk).alignment = { horizontal: "center", vertical: "middle" };
      ws.getCell(curRightRow, rColNg).value = status === "NG" ? "X" : "";
      ws.getCell(curRightRow, rColNg).alignment = { horizontal: "center", vertical: "middle" };

      for (let c = rColNo; c <= totalCols; c++) {
        ws.getCell(curRightRow, c).font = { name: "Arial", size: 7.5 };
      }
      if (status === "OK") {
        ws.getCell(curRightRow, rColOk).font = { name: "Arial", size: 8, bold: true, color: { argb: "FF15803D" } };
      }
      if (status === "NG") {
        ws.getCell(curRightRow, rColNg).font = { name: "Arial", size: 8, bold: true, color: { argb: "FFB91C1C" } };
        ws.getCell(curRightRow, rColNg).fill = NG_FILL;
      }
      ws.getRow(curRightRow).height = 14;
      curRightRow++;
    }

    // 3B. MATERIAL IDENTIFICATION
    ws.mergeCells(curRightRow, rColNo, curRightRow, totalCols);
    ws.getCell(curRightRow, rColNo).value = "MATERIAL IDENTIFICATION";
    ws.getCell(curRightRow, rColNo).font = { ...baseFont, bold: true };
    ws.getCell(curRightRow, rColNo).fill = HEADER_FILL;
    ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(curRightRow).height = 15;
    curRightRow++;

    ws.getCell(curRightRow, rColNo).value = "No";
    ws.mergeCells(curRightRow, rColItemStart, curRightRow, rColItemEnd);
    ws.getCell(curRightRow, rColItemStart).value = "Item";
    if (rColOk - 1 > rColSpec) {
      ws.mergeCells(curRightRow, rColSpec, curRightRow, rColOk - 1);
    }
    ws.getCell(curRightRow, rColSpec).value = "Specification";
    ws.getCell(curRightRow, rColOk).value = "OK";
    ws.getCell(curRightRow, rColNg).value = "NG";
    for (let c = rColNo; c <= totalCols; c++) {
      ws.getCell(curRightRow, c).font = { name: "Arial", size: 7.5, bold: true };
      ws.getCell(curRightRow, c).fill = SUBHEADER_FILL;
      ws.getCell(curRightRow, c).alignment = { horizontal: "center", vertical: "middle" };
    }
    ws.getRow(curRightRow).height = 14;
    curRightRow++;

    for (const mat of part.materialItems) {
      const status = materialResults[mat.id] ?? "";
      ws.getCell(curRightRow, rColNo).value = mat.itemNo;
      ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
      ws.mergeCells(curRightRow, rColItemStart, curRightRow, rColItemEnd);
      ws.getCell(curRightRow, rColItemStart).value = mat.item;
      ws.getCell(curRightRow, rColItemStart).alignment = { horizontal: "left", vertical: "middle" };
      if (rColOk - 1 > rColSpec) {
        ws.mergeCells(curRightRow, rColSpec, curRightRow, rColOk - 1);
      }
      ws.getCell(curRightRow, rColSpec).value = mat.specification;
      ws.getCell(curRightRow, rColSpec).alignment = { horizontal: "left", vertical: "middle" };
      ws.getCell(curRightRow, rColOk).value = status === "OK" ? "✓" : "";
      ws.getCell(curRightRow, rColOk).alignment = { horizontal: "center", vertical: "middle" };
      ws.getCell(curRightRow, rColNg).value = status === "NG" ? "X" : "";
      ws.getCell(curRightRow, rColNg).alignment = { horizontal: "center", vertical: "middle" };
      for (let c = rColNo; c <= totalCols; c++) {
        ws.getCell(curRightRow, c).font = { name: "Arial", size: 7.5 };
      }
      if (status === "OK") {
        ws.getCell(curRightRow, rColOk).font = { name: "Arial", size: 8, bold: true, color: { argb: "FF15803D" } };
      }
      if (status === "NG") {
        ws.getCell(curRightRow, rColNg).font = { name: "Arial", size: 8, bold: true, color: { argb: "FFB91C1C" } };
        ws.getCell(curRightRow, rColNg).fill = NG_FILL;
      }
      ws.getRow(curRightRow).height = 14;
      curRightRow++;
    }

    // Material Resin Lot No row
    ws.mergeCells(curRightRow, rColNo, curRightRow, rColItemEnd);
    ws.getCell(curRightRow, rColNo).value = "Material Resin Lot No";
    ws.getCell(curRightRow, rColNo).font = { name: "Arial", size: 7.5, bold: true };
    ws.getCell(curRightRow, rColNo).fill = SUBHEADER_FILL;
    ws.getCell(curRightRow, rColNo).alignment = { horizontal: "left", vertical: "middle" };
    ws.mergeCells(curRightRow, rColSpec, curRightRow, totalCols);
    ws.getCell(curRightRow, rColSpec).value = record.materialLotNo;
    ws.getCell(curRightRow, rColSpec).font = { name: "Arial", size: 8, bold: true };
    ws.getCell(curRightRow, rColSpec).alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(curRightRow).height = 15;
    curRightRow++;

    // 3C. REVISION
    ws.mergeCells(curRightRow, rColNo, curRightRow, totalCols);
    ws.getCell(curRightRow, rColNo).value = "REVISION";
    ws.getCell(curRightRow, rColNo).font = { ...baseFont, bold: true };
    ws.getCell(curRightRow, rColNo).fill = HEADER_FILL;
    ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(curRightRow).height = 15;
    curRightRow++;

    ws.getCell(curRightRow, rColNo).value = "No";
    ws.getCell(curRightRow, rColItemStart).value = "Date";
    ws.mergeCells(curRightRow, rColItemEnd, curRightRow, rColOk);
    ws.getCell(curRightRow, rColItemEnd).value = "Description";
    ws.getCell(curRightRow, rColNg).value = "By";
    for (let c = rColNo; c <= totalCols; c++) {
      ws.getCell(curRightRow, c).font = { name: "Arial", size: 7.5, bold: true };
      ws.getCell(curRightRow, c).fill = SUBHEADER_FILL;
      ws.getCell(curRightRow, c).alignment = { horizontal: "center", vertical: "middle" };
    }
    ws.getRow(curRightRow).height = 14;
    curRightRow++;

    const revRows = Math.max(2, part.revisions.length);
    for (let idx = 0; idx < revRows; idx++) {
      const rev = part.revisions[idx];
      ws.getCell(curRightRow, rColNo).value = rev?.revNo ?? "";
      ws.getCell(curRightRow, rColNo).alignment = { horizontal: "center", vertical: "middle" };
      ws.getCell(curRightRow, rColItemStart).value = rev?.revDate ?? "";
      ws.getCell(curRightRow, rColItemStart).alignment = { horizontal: "center", vertical: "middle" };
      ws.mergeCells(curRightRow, rColItemEnd, curRightRow, rColOk);
      ws.getCell(curRightRow, rColItemEnd).value = rev?.description ?? "";
      ws.getCell(curRightRow, rColItemEnd).alignment = { horizontal: "left", vertical: "middle" };
      ws.getCell(curRightRow, rColNg).value = rev?.by ?? "";
      ws.getCell(curRightRow, rColNg).alignment = { horizontal: "center", vertical: "middle" };
      for (let c = rColNo; c <= totalCols; c++) {
        ws.getCell(curRightRow, c).font = { name: "Arial", size: 7.5 };
      }
      ws.getRow(curRightRow).height = 14;
      curRightRow++;
    }

    // 3D. REMARK BOX
    ws.mergeCells(curRightRow, rColNo, curRightRow + 1, totalCols);
    ws.getCell(curRightRow, rColNo).value = `REMARK: ${record.remark ?? ""}`;
    ws.getCell(curRightRow, rColNo).font = { name: "Arial", size: 7.5 };
    ws.getCell(curRightRow, rColNo).alignment = { horizontal: "left", vertical: "top", wrapText: true };
    ws.getRow(curRightRow).height = 16;
    ws.getRow(curRightRow + 1).height = 16;
    const midEndRow = curRightRow + 1;

    // 3E. LEFT-CENTER CHECK POINT DRAWING BOX
    const sampleMark = (target: string) => (record.sampleAs === target ? "☑" : "☐");
    ws.mergeCells(midStartRow, 1, midStartRow, 3);
    ws.getCell(midStartRow, 1).value = "Check point";
    ws.getCell(midStartRow, 1).font = { ...baseFont, bold: true };
    ws.getCell(midStartRow, 1).fill = HEADER_FILL;
    ws.getCell(midStartRow, 1).alignment = { horizontal: "left", vertical: "middle" };

    ws.mergeCells(midStartRow, 4, midStartRow, rightTableStart - 1);
    ws.getCell(midStartRow, 4).value = `Sample as:   ${sampleMark("START_UP")} Start Up    ${sampleMark("MASS_PROD")} Mass Prod.    ${sampleMark("END")} End`;
    ws.getCell(midStartRow, 4).font = { name: "Arial", size: 8, bold: true };
    ws.getCell(midStartRow, 4).fill = SUBHEADER_FILL;
    ws.getCell(midStartRow, 4).alignment = { horizontal: "right", vertical: "middle" };

    ws.mergeCells(midStartRow + 1, 1, midEndRow, rightTableStart - 1);
    const drawingImg = resolveLocalImage(part.drawingUrl);
    const specImg = resolveLocalImage(part.specDrawingUrl);
    if (drawingImg && specImg) {
      const midSplitRow = Math.floor((midStartRow + 1 + midEndRow) / 2);
      const imgId1 = wb.addImage({
        buffer: drawingImg.buffer as never,
        extension: drawingImg.extension,
      });
      ws.addImage(imgId1, {
        tl: { col: 0.15, row: midStartRow + 0.15 },
        br: { col: rightTableStart - 1 - 0.15, row: midSplitRow },
      } as unknown as ExcelJS.ImageRange);

      const imgId2 = wb.addImage({
        buffer: specImg.buffer as never,
        extension: specImg.extension,
      });
      ws.addImage(imgId2, {
        tl: { col: 1.5, row: midSplitRow + 0.1 },
        br: { col: rightTableStart - 1 - 0.15, row: midEndRow - 0.15 },
      } as unknown as ExcelJS.ImageRange);
    } else if (drawingImg) {
      const imgId = wb.addImage({
        buffer: drawingImg.buffer as never,
        extension: drawingImg.extension,
      });
      ws.addImage(imgId, {
        tl: { col: 0.15, row: midStartRow + 0.15 },
        br: { col: rightTableStart - 1 - 0.15, row: midEndRow - 0.15 },
      } as unknown as ExcelJS.ImageRange);
    } else {
      ws.getCell(midStartRow + 1, 1).value = "(No Check Point Drawing Uploaded)";
      ws.getCell(midStartRow + 1, 1).alignment = { horizontal: "center", vertical: "middle" };
      ws.getCell(midStartRow + 1, 1).font = { name: "Arial", size: 9, italic: true, color: { argb: "FF64748B" } };
    }

    applyBoxBorder(ws, midStartRow, 1, midEndRow, totalCols);

    // ==================== 4. BARIS KONDISI LINGKUNGAN ====================
    const envRow = midEndRow + 1;
    ws.getRow(envRow).height = 28;
    ws.mergeCells(envRow, 1, envRow, 2);
    ws.getCell(envRow, 1).value = "Temperature";
    ws.getCell(envRow, 1).font = { ...baseFont, bold: true };
    ws.getCell(envRow, 1).fill = SUBHEADER_FILL;
    ws.getCell(envRow, 3).value = record.temperature;
    ws.getCell(envRow, 3).font = baseFont;
    ws.getCell(envRow, 3).alignment = { horizontal: "center", vertical: "middle" };

    ws.getCell(envRow, 4).value = "Humidity";
    ws.getCell(envRow, 4).font = { ...baseFont, bold: true };
    ws.getCell(envRow, 4).fill = SUBHEADER_FILL;
    ws.getCell(envRow, 5).value = record.humidity;
    ws.getCell(envRow, 5).font = baseFont;
    ws.getCell(envRow, 5).alignment = { horizontal: "center", vertical: "middle" };

    ws.mergeCells(envRow, 6, envRow, 7);
    ws.getCell(envRow, 6).value = "Sampling Time";
    ws.getCell(envRow, 6).font = { ...baseFont, bold: true };
    ws.getCell(envRow, 6).fill = SUBHEADER_FILL;
    ws.getCell(envRow, 8).value = record.samplingTime;
    ws.getCell(envRow, 8).font = baseFont;
    ws.getCell(envRow, 8).alignment = { horizontal: "center", vertical: "middle" };

    ws.mergeCells(envRow, 9, envRow, 10);
    ws.getCell(envRow, 9).value = "Inspected by :";
    ws.getCell(envRow, 9).font = { ...baseFont, bold: true };
    ws.getCell(envRow, 9).fill = SUBHEADER_FILL;

    const resultLabelCol = totalCols - 1;
    if (resultLabelCol - 1 >= 11) {
      ws.mergeCells(envRow, 11, envRow, resultLabelCol - 1);
    }
    ws.getCell(envRow, 11).value = record.inspectedByName ?? "";
    ws.getCell(envRow, 11).font = { ...baseFont, bold: true };
    ws.getCell(envRow, 11).alignment = { horizontal: "center", vertical: "middle" };

    ws.getCell(envRow, resultLabelCol).value = "Result :";
    ws.getCell(envRow, resultLabelCol).font = { ...baseFont, bold: true };
    ws.getCell(envRow, resultLabelCol).fill = HEADER_FILL;
    ws.getCell(envRow, resultLabelCol).alignment = { horizontal: "center", vertical: "middle" };

    const stampLabel =
      record.overallResult === "OK"
        ? `OK / PASSED\n${record.inspectionDate} • ${record.inspectedByName || "QC"}`
        : record.overallResult === "NG"
          ? `NG / HOLD\n${record.inspectionDate} • ${record.inspectedByName || "QC"}`
          : "PENDING";
    const stampColor =
      record.overallResult === "NG" ? "FFB91C1C" : record.overallResult === "OK" ? "FF1D4ED8" : "FF475569";

    ws.getCell(envRow, totalCols).value = stampLabel;
    ws.getCell(envRow, totalCols).font = {
      name: "Arial",
      size: 7.5,
      bold: true,
      color: { argb: stampColor },
    };
    ws.getCell(envRow, totalCols).fill =
      record.overallResult === "NG" ? NG_FILL : record.overallResult === "OK" ? OK_FILL : SUBHEADER_FILL;
    ws.getCell(envRow, totalCols).alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };

    applyBoxBorder(ws, envRow, 1, envRow, totalCols);
    // Double-border digital stamp frame on Result cell
    const doubleStampBorder: ExcelJS.Border = { style: "double", color: { argb: stampColor } };
    ws.getCell(envRow, totalCols).border = {
      top: doubleStampBorder,
      bottom: doubleStampBorder,
      left: doubleStampBorder,
      right: doubleStampBorder,
    };

    // ==================== 5. TABEL PENGUKURAN BAWAH ====================
    const measStartRow = envRow + 1;
    const specHeaders: { label: string; getter: (m: (typeof part.measurementItems)[number]) => string; fill?: ExcelJS.Fill }[] = [
      {
        label: "Item",
        getter: (m) =>
          `${m.symbol === "STAR" ? "★ " : m.symbol === "WHEEL" ? "☸ " : ""}${m.itemLabel}`,
        fill: HEADER_FILL,
      },
      {
        label: "Basic",
        getter: (m) =>
          m.tolUpper || m.tolLower ? `${m.basic} (${m.tolUpper ?? ""}/${m.tolLower ?? ""})` : m.basic,
      },
      { label: "Tolerance Max", getter: (m) => m.toleranceMax },
      { label: "Tolerance Min", getter: (m) => m.toleranceMin },
      { label: "Instrument Use", getter: (m) => m.instrumentUse },
      { label: "Equipment No.", getter: (m) => m.equipmentNo },
    ];

    specHeaders.forEach((sh, idx) => {
      const r = measStartRow + idx;
      ws.getRow(r).height = 15;
      ws.mergeCells(r, 1, r, 3);
      ws.getCell(r, 1).value = sh.label;
      ws.getCell(r, 1).font = { ...baseFont, bold: true };
      ws.getCell(r, 1).fill = sh.fill ?? SUBHEADER_FILL;
      ws.getCell(r, 1).alignment = { horizontal: "center", vertical: "middle" };

      for (let i = 0; i < totalCols - 3; i++) {
        const col = 4 + i;
        const mItem = part.measurementItems[i];
        const cell = ws.getCell(r, col);
        cell.value = mItem ? sh.getter(mItem) : "";
        cell.font = { ...baseFont, bold: idx === 0 };
        if (sh.fill) cell.fill = sh.fill;
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
    });

    // Measure Result rows per Cavity (n=1, n=2)
    const cavStartRow = measStartRow + specHeaders.length;
    const cavTotalRows = activeCavityCount * 2;
    const cavEndRow = cavStartRow + cavTotalRows - 1;

    ws.mergeCells(cavStartRow, 1, cavEndRow, 1);
    const mrLabel = ws.getCell(cavStartRow, 1);
    mrLabel.value = "Measure Result";
    mrLabel.font = { ...baseFont, bold: true };
    mrLabel.fill = SUBHEADER_FILL;
    mrLabel.alignment = { horizontal: "center", vertical: "middle", textRotation: 90, wrapText: true };

    for (let c = 1; c <= activeCavityCount; c++) {
      const r1 = cavStartRow + (c - 1) * 2;
      const r2 = r1 + 1;
      ws.getRow(r1).height = 15;
      ws.getRow(r2).height = 15;

      ws.mergeCells(r1, 2, r2, 2);
      const cavCell = ws.getCell(r1, 2);
      cavCell.value = `Cav. ${c}`;
      cavCell.font = { ...baseFont, bold: true };
      cavCell.fill = SUBHEADER_FILL;
      cavCell.alignment = { horizontal: "center", vertical: "middle" };

      ws.getCell(r1, 3).value = "n=1";
      ws.getCell(r2, 3).value = "n=2";
      ws.getCell(r1, 3).font = { name: "Arial", size: 7.5 };
      ws.getCell(r2, 3).font = { name: "Arial", size: 7.5 };
      ws.getCell(r1, 3).alignment = { horizontal: "center", vertical: "middle" };
      ws.getCell(r2, 3).alignment = { horizontal: "center", vertical: "middle" };

      for (let i = 0; i < totalCols - 3; i++) {
        const col = 4 + i;
        const mItem = part.measurementItems[i];
        if (!mItem) continue;
        const reading = measurementValues[mItem.id]?.[String(c)] ?? { n1: "", n2: "" };
        const samples: [number, string][] = [
          [r1, reading.n1 ?? ""],
          [r2, reading.n2 ?? ""],
        ];

        for (const [rowIdx, raw] of samples) {
          const code = judgeSingleReading(raw, mItem);
          const cell = ws.getCell(rowIdx, col);
          cell.value = raw ? `${raw}${code ? ` (${code})` : ""}` : "";
          cell.alignment = { horizontal: "center", vertical: "middle" };
          cell.font = { name: "Arial", size: 7.5 };
          if (code === "X") {
            cell.font = { name: "Arial", size: 7.5, bold: true, color: { argb: "FFB91C1C" } };
            cell.fill = NG_FILL;
          } else if (code === "D") {
            cell.font = { name: "Arial", size: 7.5, bold: true, color: { argb: "FFB45309" } };
            cell.fill = LIMIT_FILL;
          }
        }
      }
    }

    // Decision Row
    const decRow = cavEndRow + 1;
    ws.getRow(decRow).height = 17;
    ws.mergeCells(decRow, 1, decRow, 3);
    ws.getCell(decRow, 1).value = "Decision";
    ws.getCell(decRow, 1).font = { ...baseFont, bold: true };
    ws.getCell(decRow, 1).fill = HEADER_FILL;
    ws.getCell(decRow, 1).alignment = { horizontal: "center", vertical: "middle" };

    for (let i = 0; i < totalCols - 3; i++) {
      const col = 4 + i;
      const mItem = part.measurementItems[i];
      const cell = ws.getCell(decRow, col);
      const dec = mItem ? judgeMeasurementItem(mItem, measurementValues, activeCavityCount) : "";
      cell.value = dec || "-";
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.font = {
        name: "Arial",
        size: 8,
        bold: true,
        color: { argb: dec === "NG" ? "FFB91C1C" : dec === "OK" ? "FF15803D" : "FF64748B" },
      };
      if (dec === "NG") cell.fill = NG_FILL;
      if (dec === "OK") cell.fill = OK_FILL;
    }

    applyBoxBorder(ws, measStartRow, 1, decRow, totalCols);

    // ==================== 6. FOOTER DOKUMEN ====================
    const footStart = decRow + 1;
    const engColStart = totalCols - 2; // 3 cols: Prepared, Checked, Approved
    ws.getRow(footStart).height = 15;
    ws.getRow(footStart + 1).height = 15;
    ws.getRow(footStart + 2).height = 24;
    ws.getRow(footStart + 3).height = 14;

    ws.mergeCells(footStart, 1, footStart + 1, engColStart - 1);
    ws.getCell(footStart, 1).value = `Doc No : ${part.docNo}     |     Revision No : ${part.docRevisionNo}     |     Effective Date : ${part.docEffectiveDate}`;
    ws.getCell(footStart, 1).font = { name: "Arial", size: 8, bold: true };
    ws.getCell(footStart, 1).alignment = { horizontal: "left", vertical: "middle" };

    ws.mergeCells(footStart + 2, 1, footStart + 3, engColStart - 1);
    ws.getCell(footStart + 2, 1).value = `Legend:  "D": limit of spec    "O": between of spec    "X": out of spec`;
    ws.getCell(footStart + 2, 1).font = { name: "Arial", size: 8, italic: true };
    ws.getCell(footStart + 2, 1).alignment = { horizontal: "left", vertical: "middle" };

    // Engineering Department right bottom signature block
    ws.mergeCells(footStart, engColStart, footStart, totalCols);
    ws.getCell(footStart, engColStart).value = "Engineering Department";
    ws.getCell(footStart, engColStart).font = { ...baseFont, bold: true };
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
      ws.getCell(footStart + 1, col).font = { name: "Arial", size: 7.5, bold: true };
      ws.getCell(footStart + 1, col).fill = SUBHEADER_FILL;
      ws.getCell(footStart + 1, col).alignment = { horizontal: "center", vertical: "middle" };

      ws.getCell(footStart + 3, col).value = role.name;
      ws.getCell(footStart + 3, col).font = { name: "Arial", size: 7.5 };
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

    applyBoxBorder(ws, footStart, 1, footStart + 3, totalCols);

    // Outer thick border around whole sheet
    const lastRow = footStart + 3;
    for (let c = 1; c <= totalCols; c++) {
      ws.getCell(1, c).border = { ...ws.getCell(1, c).border, top: MEDIUM };
      ws.getCell(lastRow, c).border = { ...ws.getCell(lastRow, c).border, bottom: MEDIUM };
    }
    for (let r = 1; r <= lastRow; r++) {
      ws.getCell(r, 1).border = { ...ws.getCell(r, 1).border, left: MEDIUM };
      ws.getCell(r, totalCols).border = { ...ws.getCell(r, totalCols).border, right: MEDIUM };
    }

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

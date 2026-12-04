import ExcelJS from "exceljs";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";

async function main() {
  const xlsxPath = path.resolve(process.cwd(), "Worm Gear.xlsx");
  const outImgDir = path.resolve(process.cwd(), "public", "images", "templates");
  fs.mkdirSync(outImgDir, { recursive: true });

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(xlsxPath);

  const summary: Record<string, unknown> = {
    file: xlsxPath,
    sheetCount: wb.worksheets.length,
    sheets: [] as unknown[],
    mediaFiles: [] as unknown[],
  };

  for (const ws of wb.worksheets) {
    const cells: unknown[] = [];
    const colWidths: Record<string, number | undefined> = {};
    const rowHeights: Record<number, number | undefined> = {};

    for (let c = 1; c <= ws.columnCount; c++) {
      const col = ws.getColumn(c);
      if (col.width !== undefined) {
        colWidths[col.letter] = Number(col.width.toFixed(2));
      }
    }

    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (row.height !== undefined) {
        rowHeights[rowNumber] = Number(row.height.toFixed(2));
      }
      row.eachCell({ includeEmpty: false }, (cell) => {
        let text = "";
        const val = cell.value;
        if (val === null || val === undefined) {
          text = "";
        } else if (typeof val === "object" && "richText" in val && Array.isArray(val.richText)) {
          text = val.richText.map((r) => r.text).join("");
        } else if (typeof val === "object" && "formula" in val) {
          text = `[FORMULA: ${val.formula}] => ${"result" in val ? String(val.result ?? "") : ""}`;
        } else if (val instanceof Date) {
          text = val.toISOString();
        } else {
          text = String(val);
        }

        const borders: Record<string, string> = {};
        if (cell.border) {
          for (const side of ["top", "bottom", "left", "right"] as const) {
            if (cell.border[side]?.style) {
              borders[side] = cell.border[side]!.style!;
            }
          }
        }

        cells.push({
          address: cell.address,
          row: cell.row,
          col: cell.col,
          value: text,
          font: cell.font
            ? {
                name: cell.font.name,
                size: cell.font.size,
                bold: cell.font.bold,
                italic: cell.font.italic,
              }
            : undefined,
          alignment: cell.alignment
            ? {
                h: cell.alignment.horizontal,
                v: cell.alignment.vertical,
                wrap: cell.alignment.wrapText,
                rot: cell.alignment.textRotation,
              }
            : undefined,
          borders: Object.keys(borders).length ? borders : undefined,
        });
      });
    });

    const mergedCells = Object.keys((ws as unknown as { _merges: Record<string, unknown> })._merges || {});
    const images = ws.getImages().map((img, idx) => {
      const media = wb.getImage(Number(img.imageId));
      const ext = media?.extension || "png";
      const fileName = `worm-gear-sheet-${ws.name.replace(/[^a-zA-Z0-9]/g, "_")}-img${idx + 1}.${ext}`;
      if (media?.buffer) {
        fs.writeFileSync(path.join(outImgDir, fileName), Buffer.from(media.buffer));
      }
      const r = img.range as unknown as {
        tl?: { col?: number; row?: number; nativeCol?: number; nativeRow?: number };
        br?: { col?: number; row?: number; nativeCol?: number; nativeRow?: number };
        ext?: { width?: number; height?: number };
      };
      return {
        index: idx + 1,
        imageId: img.imageId,
        fileName,
        extension: ext,
        sizeBytes: media?.buffer ? Buffer.byteLength(media.buffer) : 0,
        range: {
          tl: r?.tl ? { col: r.tl.col ?? r.tl.nativeCol, row: r.tl.row ?? r.tl.nativeRow } : undefined,
          br: r?.br ? { col: r.br.col ?? r.br.nativeCol, row: r.br.row ?? r.br.nativeRow } : undefined,
          ext: r?.ext,
        },
      };
    });

    (summary.sheets as unknown[]).push({
      name: ws.name,
      rowCount: ws.rowCount,
      columnCount: ws.columnCount,
      pageSetup: ws.pageSetup,
      mergedCells,
      colWidths,
      rowHeights,
      images,
      cells,
    });
  }

  // Also list all zip entries inside Worm Gear.xlsx to catch any shapes/drawings/media not exposed by ExcelJS
  const zipList = execSync(
    `powershell -NoProfile -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::OpenRead('${xlsxPath.replace(/'/g, "''")}'); $z.Entries | Select-Object FullName, Length | ConvertTo-Json"`,
    { encoding: "utf-8" }
  );
  summary.zipEntries = JSON.parse(zipList);

  const scratchOut = path.resolve(
    "C:/Users/Aji/.gemini/antigravity/brain/19a6e600-b4fa-44aa-bdab-a2506612fafa/scratch/worm-gear-analysis.json"
  );
  fs.mkdirSync(path.dirname(scratchOut), { recursive: true });
  fs.writeFileSync(scratchOut, JSON.stringify(summary, null, 2), "utf-8");

  console.log("Analysis written to:", scratchOut);
  console.log("Sheets:", wb.worksheets.map((s) => `${s.name} (${s.rowCount}x${s.columnCount}, images=${s.getImages().length})`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

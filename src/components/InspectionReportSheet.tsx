"use client";

import React from "react";
import { InspectionRecordDTO, PartTemplateDTO } from "@/lib/types";
import { judgeMeasurementItem, judgeSingleReading } from "@/lib/autoJudge";

interface InspectionReportSheetProps {
  record: InspectionRecordDTO;
  part: PartTemplateDTO;
}

function SampleCheckbox({ checked, label }: { checked: boolean; label: string }) {
  return (
    <div className="flex items-center gap-1 text-[8px] font-semibold leading-tight">
      <span
        className={`inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center border border-black text-[7px] leading-none ${
          checked ? "bg-black text-white" : "bg-white text-black"
        }`}
      >
        {checked ? "✓" : ""}
      </span>
      <span>{label}</span>
    </div>
  );
}

export default function InspectionReportSheet({ record, part }: InspectionReportSheetProps) {
  // Exact Worm Gear.xlsx has 14 measurement slots (8 active + 6 empty)
  const displayColCount = Math.max(14, part.measurementItems.length);
  const paddedItems = Array.from({ length: displayColCount }, (_, idx) => {
    return part.measurementItems[idx] ?? null;
  });

  const revRowsCount = Math.max(3, part.revisions.length);
  const logoSrc = part.logoUrl || "/images/templates/company-logo-kepi.png";

  const engPreparedName = record.engPreparedName ?? part.engPreparedName ?? "";
  const engPreparedSign = record.engPreparedSign ?? part.engPreparedSign ?? null;
  const engCheckedName = record.engCheckedName ?? part.engCheckedName ?? "";
  const engCheckedSign = record.engCheckedSign ?? part.engCheckedSign ?? null;
  const engApprovedName = record.engApprovedName ?? part.engApprovedName ?? "";
  const engApprovedSign = record.engApprovedSign ?? part.engApprovedSign ?? null;

  return (
    <div className="ir-sheet mx-auto shadow-xl">
      {/* ==================== 1. HEADER ATAS (R1-R3) ==================== */}
      <table className="w-full table-fixed">
        <colgroup>
          <col style={{ width: "14.8%" }} />
          <col style={{ width: "68.0%" }} />
          <col style={{ width: "7.8%" }} />
          <col style={{ width: "1.2%" }} />
          <col style={{ width: "8.2%" }} />
        </colgroup>
        <tbody>
          <tr>
            {/* Logo Box (A1:L3) */}
            <td rowSpan={3} className="ir-thick-bottom ir-thick-right border-t-0 border-l-0 p-1 text-center">
              <img
                src={logoSrc}
                alt="Company Logo"
                className="mx-auto max-h-[42px] max-w-full object-contain"
              />
            </td>

            {/* Main Title (M1:BO3) */}
            <td rowSpan={3} className="ir-thick-bottom ir-thick-right border-t-0 text-center">
              <div className="text-[22px] font-black tracking-[0.2em] text-black">
                INSPECTION RECORD
              </div>
            </td>

            {/* Metadata Row 1 */}
            <td className="border-t-0 text-[8px] font-semibold">Register No.</td>
            <td className="border-t-0 text-center text-[8px]">:</td>
            <td className="border-t-0 border-r-0 text-center font-mono text-[8.5px] font-bold">
              {part.registerNo}
            </td>
          </tr>
          <tr>
            <td className="text-[8px] font-semibold">Revision No.</td>
            <td className="text-center text-[8px]">:</td>
            <td className="border-r-0 text-center font-mono text-[8.5px] font-bold">
              {part.revisionNo}
            </td>
          </tr>
          <tr>
            <td className="ir-thick-bottom text-[8px] font-semibold">Effective Date</td>
            <td className="ir-thick-bottom text-center text-[8px]">:</td>
            <td className="ir-thick-bottom border-r-0 text-center text-[8.5px] font-bold">
              {part.effectiveDate}
            </td>
          </tr>
        </tbody>
      </table>

      {/* ==================== 2. BLOK INFORMASI PART + CHECKED/APPROVED (R4-R7) ==================== */}
      <table className="w-full table-fixed">
        <colgroup>
          <col style={{ width: "11.1%" }} />
          <col style={{ width: "22.2%" }} />
          <col style={{ width: "10.0%" }} />
          <col style={{ width: "23.4%" }} />
          <col style={{ width: "8.6%" }} />
          <col style={{ width: "7.5%" }} />
          <col style={{ width: "8.6%" }} />
          <col style={{ width: "8.6%" }} />
        </colgroup>
        <tbody className="text-[8px]">
          <tr>
            <td className="border-t-0 border-l-0 font-semibold">Part Name</td>
            <td className="ir-thick-right border-t-0 font-bold">{part.partName}</td>
            <td className="border-t-0 font-semibold">Model/Customer</td>
            <td className="ir-thick-right border-t-0 font-semibold">{part.modelCustomer}</td>
            <td className="border-t-0 font-semibold">Mold No.</td>
            <td className="ir-thick-right border-t-0 font-mono font-bold">{part.moldNo}</td>
            <td className="ir-thick-right border-t-0 text-center text-[7.5px] font-bold">
              Checked by
            </td>
            <td className="border-t-0 border-r-0 text-center text-[7.5px] font-bold">
              Approved by
            </td>
          </tr>
          <tr>
            <td className="border-l-0 font-semibold">Part No.</td>
            <td className="ir-thick-right font-mono font-bold">{part.partNo}</td>
            <td className="font-semibold">Production Date</td>
            <td className="ir-thick-right">{record.productionDate}</td>
            <td className="font-semibold">Machine No.</td>
            <td className="ir-thick-right">{record.machineNo}</td>
            <td rowSpan={2} className="ir-thick-right h-[26px] p-0.5 text-center align-middle">
              {record.checkedBySign ? (
                <img
                  src={record.checkedBySign}
                  alt="Checked sign"
                  className="mx-auto max-h-[24px] max-w-full object-contain"
                />
              ) : null}
            </td>
            <td rowSpan={2} className="h-[26px] border-r-0 p-0.5 text-center align-middle">
              {record.approvedBySign ? (
                <img
                  src={record.approvedBySign}
                  alt="Approved sign"
                  className="mx-auto max-h-[24px] max-w-full object-contain"
                />
              ) : null}
            </td>
          </tr>
          <tr>
            <td className="border-l-0 font-semibold">Grade Material</td>
            <td className="ir-thick-right">{part.gradeMaterial}</td>
            <td className="font-semibold">Inspection date</td>
            <td className="ir-thick-right">{record.inspectionDate}</td>
            <td className="font-semibold">Cavity</td>
            <td className="ir-thick-right">{part.cavityCount} Cavity</td>
          </tr>
          <tr>
            <td className="ir-thick-bottom border-l-0 font-semibold">Color</td>
            <td className="ir-thick-bottom ir-thick-right">{part.color}</td>
            <td className="ir-thick-bottom font-semibold">Inspection Time</td>
            <td className="ir-thick-bottom ir-thick-right">{record.inspectionTime}</td>
            <td className="ir-thick-bottom font-semibold">Shift</td>
            <td className="ir-thick-bottom ir-thick-right">{record.shift}</td>
            <td className="ir-thick-bottom ir-thick-right text-center text-[7px] font-semibold">
              {record.checkedByName || ""}
            </td>
            <td className="ir-thick-bottom border-r-0 text-center text-[7px] font-semibold">
              {record.approvedByName || ""}
            </td>
          </tr>
        </tbody>
      </table>

      {/* ==================== 3 & 4. MIDDLE SPLIT (A8:BG45 LEFT + BH8:CC45 RIGHT) ==================== */}
      <div className="flex w-full border-b-[1.25px] border-black">
        {/* LEFT COLUMN (~72.5% matching A..BG out of A..CC): Check Point Drawing + Env Bar */}
        <div className="flex w-[71%] flex-col border-r-[1.25px] border-black">
          {/* Check Point Header + Vertical Sample As */}
          <div className="flex items-start justify-between px-2 pt-1">
            <span className="text-[8.5px] font-bold">Check point</span>
            <div className="flex items-start gap-2 border border-dotted border-black px-2 py-0.5">
              <span className="text-[8px] font-bold">Sample as:</span>
              <div className="flex flex-col gap-0.5">
                <SampleCheckbox checked={record.sampleAs === "START_UP"} label="Start Up" />
                <SampleCheckbox checked={record.sampleAs === "MASS_PROD"} label="Mass Prod." />
                <SampleCheckbox checked={record.sampleAs === "END"} label="End" />
              </div>
            </div>
          </div>

          {/* Drawing Canvas Area (Primary CAD Drawing + Optional Secondary Gear Spec Image) */}
          <div className="flex flex-1 flex-col items-center justify-center gap-1 px-2 py-1">
            {part.drawingUrl ? (
              <img
                src={part.drawingUrl}
                alt={`Check point drawing ${part.partName}`}
                className={`w-full object-contain ${part.specDrawingUrl ? "max-h-[145px]" : "max-h-[250px]"}`}
              />
            ) : (
              <div className="py-12 text-[9px] italic text-slate-400">
                (No Check Point Drawing Uploaded)
              </div>
            )}

            {part.specDrawingUrl && (
              <div className="flex w-full justify-end">
                <img
                  src={part.specDrawingUrl}
                  alt={`Gear spec ${part.partName}`}
                  className="max-h-[108px] max-w-[82%] object-contain"
                />
              </div>
            )}
          </div>

          {/* EXACT ROWS 43-45: Stacked Temperature / Humidity / Sampling Time + Inspected by + Result */}
          <table className="w-full table-fixed border-t-[1.1px] border-black text-[8px]">
            <colgroup>
              <col style={{ width: "16%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "37%" }} />
              <col style={{ width: "34%" }} />
            </colgroup>
            <tbody>
              <tr>
                <td className="border-t-0 border-l-0 font-semibold">Temperature</td>
                <td className="ir-thick-right border-t-0 text-center font-semibold">
                  {record.temperature}
                </td>
                <td
                  rowSpan={3}
                  className="ir-thick-right border-t-0 border-b-0 align-top"
                >
                  <div className="text-[7.5px] font-semibold">Inspected by :</div>
                  <div className="flex h-[28px] items-center justify-center gap-1.5">
                    {record.inspectedBySign && (
                      <img
                        src={record.inspectedBySign}
                        alt="Inspector sign"
                        className="max-h-[24px] object-contain"
                      />
                    )}
                    <span className="text-[8.5px] font-bold">{record.inspectedByName || ""}</span>
                  </div>
                </td>
                <td rowSpan={3} className="border-t-0 border-r-0 border-b-0 align-top">
                  <div className="text-[7.5px] font-semibold">Result :</div>
                  <div className="flex h-[28px] items-center justify-center gap-3 text-[11px] font-black">
                    <span
                      className={
                        record.overallResult === "OK"
                          ? "ir-circle-mark border-black px-2.5 text-black"
                          : "text-slate-400"
                      }
                    >
                      OK
                    </span>
                    <span>/</span>
                    <span
                      className={
                        record.overallResult === "NG"
                          ? "ir-circle-mark border-red-700 bg-red-50 px-2.5 text-red-700"
                          : "text-slate-400"
                      }
                    >
                      NG
                    </span>
                  </div>
                </td>
              </tr>
              <tr>
                <td className="border-l-0 font-semibold">Humidity</td>
                <td className="ir-thick-right text-center font-semibold">{record.humidity}</td>
              </tr>
              <tr>
                <td className="border-b-0 border-l-0 font-semibold">Sampling Time</td>
                <td className="ir-thick-right border-b-0 text-center font-semibold">
                  {record.samplingTime}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* RIGHT COLUMN (~29% matching BH8:CC45): 4 Stacked Tight Tables */}
        <div className="flex w-[29%] flex-col justify-between text-[7px]">
          {/* 3.1 APPEARANCE CHECK */}
          <table className="w-full table-fixed">
            <colgroup>
              <col style={{ width: "9%" }} />
              <col style={{ width: "43%" }} />
              <col style={{ width: "22%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "13%" }} />
            </colgroup>
            <thead>
              <tr>
                <th
                  colSpan={5}
                  className="border-t-0 border-r-0 border-l-0 bg-slate-100 py-0.5 text-center text-[7.5px] font-bold"
                >
                  APPEARANCE CHECK
                </th>
              </tr>
              <tr className="bg-slate-50 text-[7px]">
                <th className="border-l-0">No</th>
                <th>Item</th>
                <th>Limit</th>
                <th colSpan={2} className="border-r-0">
                  Result
                </th>
              </tr>
            </thead>
            <tbody>
              {part.appearanceItems.map((app) => {
                const key = app.id ?? app.itemNo;
                const status = record.appearanceResults[key] ?? "";
                return (
                  <tr key={key}>
                    <td className="border-l-0 text-center">{app.itemNo}</td>
                    <td className="truncate">{app.item}</td>
                    <td className="text-center">{app.limit}</td>
                    <td className="text-center">
                      <span
                        className={
                          status === "OK" ? "ir-circle-mark text-[6.5px]" : "text-[6.5px] text-slate-500"
                        }
                      >
                        OK
                      </span>
                    </td>
                    <td className="border-r-0 text-center">
                      <span
                        className={
                          status === "NG"
                            ? "ir-circle-mark border-red-700 bg-red-50 text-[6.5px] text-red-700"
                            : "text-[6.5px] text-slate-500"
                        }
                      >
                        NG
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* 3.2 MATERIAL IDENTIFICATION */}
          <table className="w-full table-fixed">
            <colgroup>
              <col style={{ width: "9%" }} />
              <col style={{ width: "33%" }} />
              <col style={{ width: "32%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "13%" }} />
            </colgroup>
            <thead>
              <tr>
                <th
                  colSpan={5}
                  className="ir-solid-top border-r-0 border-l-0 bg-slate-100 py-0.5 text-center text-[7.5px] font-bold"
                >
                  MATERIAL IDENTIFICATION
                </th>
              </tr>
              <tr className="bg-slate-50 text-[7px]">
                <th className="border-l-0">No</th>
                <th>Item</th>
                <th>Specification</th>
                <th colSpan={2} className="border-r-0">
                  Result
                </th>
              </tr>
            </thead>
            <tbody>
              {part.materialItems.map((mat) => {
                const key = mat.id ?? mat.itemNo;
                const status = record.materialResults[key] ?? "";
                return (
                  <tr key={key}>
                    <td className="border-l-0 text-center">{mat.itemNo}</td>
                    <td className="truncate">{mat.item}</td>
                    <td className="truncate">{mat.specification}</td>
                    <td className="text-center">
                      <span
                        className={
                          status === "OK" ? "ir-circle-mark text-[6.5px]" : "text-[6.5px] text-slate-500"
                        }
                      >
                        OK
                      </span>
                    </td>
                    <td className="border-r-0 text-center">
                      <span
                        className={
                          status === "NG"
                            ? "ir-circle-mark border-red-700 bg-red-50 text-[6.5px] text-red-700"
                            : "text-[6.5px] text-slate-500"
                        }
                      >
                        NG
                      </span>
                    </td>
                  </tr>
                );
              })}
              <tr>
                <td className="border-l-0 text-center">{part.materialItems.length + 1}</td>
                <td colSpan={2} className="font-semibold">
                  Material (Resin) Lot No:
                </td>
                <td colSpan={2} className="border-r-0 text-center font-mono text-[6.8px] font-bold">
                  {record.materialLotNo || ""}
                </td>
              </tr>
            </tbody>
          </table>

          {/* 3.3 REVISION */}
          <table className="w-full table-fixed">
            <colgroup>
              <col style={{ width: "10%" }} />
              <col style={{ width: "22%" }} />
              <col style={{ width: "55%" }} />
              <col style={{ width: "13%" }} />
            </colgroup>
            <thead>
              <tr>
                <th
                  colSpan={4}
                  className="ir-solid-top border-r-0 border-l-0 bg-slate-100 py-0.5 text-center text-[7.5px] font-bold"
                >
                  REVISION
                </th>
              </tr>
              <tr className="bg-slate-50 text-[7px]">
                <th className="border-l-0">No</th>
                <th>Date</th>
                <th>Description</th>
                <th className="border-r-0">By</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: revRowsCount }, (_, idx) => {
                const rev = part.revisions[idx];
                return (
                  <tr key={`rev-${idx}`} className="h-[12px]">
                    <td className="border-l-0 text-center">{rev?.revNo ?? ""}</td>
                    <td className="text-center">{rev?.revDate ?? ""}</td>
                    <td className="truncate">{rev?.description ?? ""}</td>
                    <td className="border-r-0 text-center">{rev?.by ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* 3.4 REMARK (BH38:CC45) */}
          <div className="min-h-[36px] flex-1 border-t border-dotted border-black px-1.5 py-1 text-[7px]">
            <span className="font-bold">REMARK: </span>
            <span>{record.remark || ""}</span>
          </div>
        </div>
      </div>

      {/* ==================== 5. TABEL PENGUKURAN BAWAH (14 SLOTS: A46:CC61) ==================== */}
      <table className="w-full table-fixed text-[7px]">
        <colgroup>
          <col style={{ width: "2.8%" }} />
          <col style={{ width: "5.2%" }} />
          <col style={{ width: "2.0%" }} />
          <col style={{ width: "2.4%" }} />
          {paddedItems.map((_, idx) => (
            <col key={`mcol-${idx}`} style={{ width: `${87.6 / paddedItems.length}%` }} />
          ))}
        </colgroup>
        <tbody>
          {/* Row 46: Item + ★ / ☸ Symbols */}
          <tr className="bg-slate-50 font-bold">
            <td colSpan={4} className="ir-thick-right border-t-0 border-l-0 text-center">
              Item
            </td>
            {paddedItems.map((m, idx) => (
              <td
                key={`hdr-${idx}`}
                className={`border-t-0 text-center font-bold ${
                  idx === paddedItems.length - 1 ? "border-r-0" : ""
                }`}
              >
                {m ? (
                  <div className="inline-flex items-center justify-center gap-0.5">
                    {m.symbol === "STAR" && (
                      <img
                        src="/images/templates/symbol-star-critical.png"
                        alt="★"
                        className="h-2.5 w-2.5 object-contain"
                      />
                    )}
                    {m.symbol === "WHEEL" && (
                      <img
                        src="/images/templates/symbol-wheel-special.png"
                        alt="☸"
                        className="h-2.5 w-2.5 object-contain"
                      />
                    )}
                    <span>{m.itemLabel}</span>
                  </div>
                ) : (
                  ""
                )}
              </td>
            ))}
          </tr>

          {/* Row 47-48: Basic (with optional split +Tol / -Tol) */}
          <tr className="h-[24px]">
            <td colSpan={4} className="ir-thick-right border-l-0 text-center font-bold">
              Basic
            </td>
            {paddedItems.map((m, idx) => {
              const isLast = idx === paddedItems.length - 1;
              if (!m) {
                return <td key={`basic-${idx}`} className={isLast ? "border-r-0" : ""} />;
              }
              const hasSplitTol = Boolean(m.tolUpper || m.tolLower);
              return (
                <td
                  key={`basic-${idx}`}
                  className={`p-0.5 text-center leading-tight ${isLast ? "border-r-0" : ""}`}
                >
                  {hasSplitTol ? (
                    <div className="flex items-center justify-center gap-1">
                      <span className="font-mono text-[7.5px] font-semibold">{m.basic}</span>
                      <div className="flex flex-col border-l border-dotted border-black pl-0.5 text-[6px] leading-none">
                        <span>{m.tolUpper || ""}</span>
                        <span className="border-t border-dotted border-black pt-0.5">
                          {m.tolLower || ""}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <span className="text-[6.2px] leading-tight">{m.basic}</span>
                  )}
                </td>
              );
            })}
          </tr>

          {/* Row 49: Tolerance Max */}
          <tr>
            <td colSpan={4} className="ir-thick-right border-l-0 text-center font-bold">
              Tolerance Max
            </td>
            {paddedItems.map((m, idx) => (
              <td
                key={`max-${idx}`}
                className={`text-center font-mono ${
                  idx === paddedItems.length - 1 ? "border-r-0" : ""
                }`}
              >
                {m?.toleranceMax ?? ""}
              </td>
            ))}
          </tr>

          {/* Row 50: Tolerance Min */}
          <tr>
            <td colSpan={4} className="ir-thick-right border-l-0 text-center font-bold">
              Tolerance Min
            </td>
            {paddedItems.map((m, idx) => (
              <td
                key={`min-${idx}`}
                className={`text-center font-mono ${
                  idx === paddedItems.length - 1 ? "border-r-0" : ""
                }`}
              >
                {m?.toleranceMin ?? ""}
              </td>
            ))}
          </tr>

          {/* Row 51: Instrument Use */}
          <tr>
            <td colSpan={4} className="ir-thick-right border-l-0 text-center font-bold">
              Instrument Use
            </td>
            {paddedItems.map((m, idx) => (
              <td
                key={`ins-${idx}`}
                className={`text-center font-semibold ${
                  idx === paddedItems.length - 1 ? "border-r-0" : ""
                }`}
              >
                {m?.instrumentUse ?? ""}
              </td>
            ))}
          </tr>

          {/* Row 52: Equipment No. */}
          <tr>
            <td colSpan={4} className="ir-thick-bottom ir-thick-right border-l-0 text-center font-bold">
              Equipment No.
            </td>
            {paddedItems.map((m, idx) => (
              <td
                key={`eq-${idx}`}
                className={`ir-thick-bottom text-center font-mono text-[6.5px] ${
                  idx === paddedItems.length - 1 ? "border-r-0" : ""
                }`}
              >
                {m?.equipmentNo ?? ""}
              </td>
            ))}
          </tr>

          {/* Rows 53-60: Measure Result per Cavity (n=1, n=2) */}
          {Array.from({ length: part.cavityCount }, (_, cIdx) => cIdx + 1).map((cav) =>
            (["n1", "n2"] as const).map((sampleKey, sIdx) => (
              <tr key={`cav-${cav}-${sampleKey}`}>
                {cav === 1 && sIdx === 0 && (
                  <td
                    rowSpan={part.cavityCount * 2}
                    className="border-l-0 p-0 text-center font-bold"
                  >
                    <div
                      className="mx-auto whitespace-nowrap text-[7px] font-bold tracking-wider"
                      style={{
                        writingMode: "vertical-rl",
                        transform: "rotate(180deg)",
                      }}
                    >
                      Measure Result
                    </div>
                  </td>
                )}
                {sIdx === 0 && (
                  <td rowSpan={2} className="text-center font-bold">
                    Cav. {cav}
                  </td>
                )}
                <td className="text-center text-[6.5px]">n</td>
                <td className="ir-thick-right text-center text-[6.5px] font-semibold">
                  {sIdx + 1}
                </td>

                {paddedItems.map((m, iIdx) => {
                  const isLast = iIdx === paddedItems.length - 1;
                  if (!m) {
                    return (
                      <td
                        key={`empty-${cav}-${sampleKey}-${iIdx}`}
                        className={isLast ? "border-r-0" : ""}
                      />
                    );
                  }
                  const itemKey = m.id ?? m.itemLabel;
                  const raw = record.measurementValues[itemKey]?.[String(cav)]?.[sampleKey] ?? "";
                  const code = judgeSingleReading(raw, m);
                  return (
                    <td
                      key={`val-${cav}-${sampleKey}-${iIdx}`}
                      className={`text-center font-mono ${isLast ? "border-r-0" : ""} ${
                        code === "X"
                          ? "bg-red-100 font-black text-red-700"
                          : code === "D"
                            ? "bg-amber-100 font-bold text-amber-900"
                            : ""
                      }`}
                    >
                      {raw ? (
                        <span className="inline-flex items-center justify-center gap-0.5">
                          <span>{raw}</span>
                          {code && (
                            <span
                              className={`text-[6px] font-extrabold ${
                                code === "X"
                                  ? "text-red-700"
                                  : code === "D"
                                    ? "text-amber-800"
                                    : "text-emerald-800"
                              }`}
                            >
                              {code}
                            </span>
                          )}
                        </span>
                      ) : (
                        ""
                      )}
                    </td>
                  );
                })}
              </tr>
            ))
          )}

          {/* Row 61: Decision */}
          <tr className="bg-slate-50 font-bold">
            <td colSpan={4} className="ir-thick-bottom ir-thick-right border-l-0 text-center tracking-widest">
              D e c i s i o n
            </td>
            {paddedItems.map((m, idx) => {
              const isLast = idx === paddedItems.length - 1;
              const dec = m
                ? judgeMeasurementItem(m, record.measurementValues, part.cavityCount)
                : "";
              return (
                <td
                  key={`dec-${idx}`}
                  className={`ir-thick-bottom text-center font-extrabold ${
                    isLast ? "border-r-0" : ""
                  } ${
                    dec === "NG"
                      ? "bg-red-100 text-red-700"
                      : dec === "OK"
                        ? "text-emerald-800"
                        : ""
                  }`}
                >
                  {dec}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>

      {/* ==================== 6. FOOTER DOKUMEN (R62-R67) ==================== */}
      <div className="flex w-full items-stretch text-[7.5px]">
        {/* Left/Center Document Info & Legend */}
        <div className="flex flex-1 flex-col justify-between px-2 py-1">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-0.5 border-b border-dotted border-black pb-1 font-semibold">
            <span>Doc No : {part.docNo}</span>
            <span>Revision No : {part.docRevisionNo}</span>
            <span>Effective Date : {part.docEffectiveDate}</span>
          </div>
          <div className="pt-1 text-[7.5px]">
            <span className="font-bold">Legend: </span>
            <span>&quot;D&quot;: limit of spec &nbsp;&nbsp; &quot;O&quot;: between of spec &nbsp;&nbsp; </span>
            <span className="font-semibold text-red-700">&quot;X&quot;:out of spec</span>
          </div>
        </div>

        {/* Right Bottom: Engineering Department (BI62:CC67) */}
        <div className="w-[26%] border-l-[1.25px] border-black">
          <table className="h-full w-full table-fixed">
            <thead>
              <tr>
                <th
                  colSpan={3}
                  className="ir-thick-bottom border-t-0 border-r-0 border-l-0 bg-slate-100 py-0.5 text-center text-[7.5px] font-bold"
                >
                  Engineering Department
                </th>
              </tr>
              <tr className="text-[7px]">
                <th className="border-l-0 py-0.5">Prepared</th>
                <th className="py-0.5">Checked</th>
                <th className="border-r-0 py-0.5">Approved</th>
              </tr>
            </thead>
            <tbody>
              <tr className="h-[24px]">
                <td className="border-l-0 p-0.5 text-center">
                  {engPreparedSign ? (
                    <img
                      src={engPreparedSign}
                      alt="Eng Prepared"
                      className="mx-auto max-h-[22px] object-contain"
                    />
                  ) : null}
                </td>
                <td className="p-0.5 text-center">
                  {engCheckedSign ? (
                    <img
                      src={engCheckedSign}
                      alt="Eng Checked"
                      className="mx-auto max-h-[22px] object-contain"
                    />
                  ) : null}
                </td>
                <td className="border-r-0 p-0.5 text-center">
                  {engApprovedSign ? (
                    <img
                      src={engApprovedSign}
                      alt="Eng Approved"
                      className="mx-auto max-h-[22px] object-contain"
                    />
                  ) : null}
                </td>
              </tr>
              <tr className="h-[12px] text-[6.8px] font-semibold">
                <td className="border-b-0 border-l-0 text-center">{engPreparedName}</td>
                <td className="border-b-0 text-center">{engCheckedName}</td>
                <td className="border-r-0 border-b-0 text-center">{engApprovedName}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

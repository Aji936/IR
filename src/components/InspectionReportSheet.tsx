"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import {
  InspectionRecordDTO,
  MeasurementItemDTO,
  PartTemplateDTO,
  ReportSettingDTO,
} from "@/lib/types";
import { DEFAULT_REPORT_SETTING } from "@/lib/reportSettings";
import {
  getCavityLabels,
  groupMeasurementBlocks,
  judgeMeasurementItem,
  judgeSingleReading,
} from "@/lib/autoJudge";

interface InspectionReportSheetProps {
  record: InspectionRecordDTO;
  part: PartTemplateDTO;
  setting?: ReportSettingDTO;
}

function SampleCheckbox({ checked, label }: { checked: boolean; label: string }) {
  return (
    <div className="flex items-center gap-1 text-[7.5px] font-semibold leading-tight">
      <span
        className={`inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center border border-black text-[6.8px] leading-none ${
          checked ? "bg-black text-white" : "bg-white text-black"
        }`}
      >
        {checked ? "✓" : ""}
      </span>
      <span>{label}</span>
    </div>
  );
}

function isCompressedColumn(item: MeasurementItemDTO | null): boolean {
  if (!item) return true;
  const norm = item.itemLabel.replace(/\s+/g, "").toLowerCase();
  return (
    norm.startsWith("4(") ||
    norm.startsWith("5(") ||
    norm.includes("go") ||
    norm.includes("stop")
  );
}

function getColumnWeight(item: MeasurementItemDTO | null): number {
  if (!item) return 0.65;
  const norm = item.itemLabel.replace(/\s+/g, "").toLowerCase();
  if (norm.startsWith("5(") || norm.includes("go") || norm.includes("stop")) return 0.76;
  if (norm.startsWith("4(")) return 0.88;
  return 1.0;
}

function formatTimeColon(val: string | null | undefined): string {
  if (!val) return "";
  return val.trim().replace(/^(\d{1,2})\.(\d{2})$/, "$1:$2");
}

/**
 * Displays ONLY the chosen stamp image proportionally centered inside the Result box
 * (NO user name, NO auto-date, NO extra text labels).
 */
function ResultStampOnlyBox({
  stageLabel,
  signUrl,
  showStageHeader,
}: {
  stageLabel?: string;
  signUrl?: string | null;
  showStageHeader?: boolean;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-1 py-0.5">
      {showStageHeader && stageLabel && (
        <div className="w-full border-b border-dotted border-slate-400 pb-[1px] text-center text-[6px] font-extrabold tracking-wide text-slate-800">
          {stageLabel}
        </div>
      )}
      <div className="flex min-h-[42px] w-full flex-1 items-center justify-center">
        {signUrl ? (
          <img
            src={signUrl}
            alt={stageLabel ? `Stempel ${stageLabel}` : "Stempel Result"}
            className="mx-auto max-h-[40px] max-w-full object-contain"
          />
        ) : (
          <span className="text-[6px] text-transparent">&nbsp;</span>
        )}
      </div>
    </div>
  );
}

export default function InspectionReportSheet({
  record,
  part,
  setting = DEFAULT_REPORT_SETTING,
}: InspectionReportSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [autoFitZoom, setAutoFitZoom] = useState(1);

  const activeCavityCount = record.cavityCount ?? part.cavityCount;
  const cavityLabels = getCavityLabels(part.cavityLabels, activeCavityCount);
  const measurementBlocks = groupMeasurementBlocks(part.measurementItems);
  const hasAnnealStage = measurementBlocks.some((b) =>
    b.blockName.toUpperCase().includes("ANNEAL")
  );

  const activeModelCustomer = record.modelCustomer || part.modelCustomer;
  const activeMoldNo = record.moldNo || part.moldNo;
  const activeGradeMaterial = record.gradeMaterial || part.gradeMaterial;

  const effectiveRevisions =
    record.revisionEntries && record.revisionEntries.length > 0
      ? record.revisionEntries
      : part.revisions;
  const revRowsCount = Math.max(3, effectiveRevisions.length);

  const logoSrc = part.logoUrl || "/images/templates/company-logo-kepi.png";

  const engPreparedName = record.engPreparedName ?? part.engPreparedName ?? "";
  const engPreparedSign = record.engPreparedSign ?? part.engPreparedSign ?? null;
  const engCheckedName = record.engCheckedName ?? part.engCheckedName ?? "";
  const engCheckedSign = record.engCheckedSign ?? part.engCheckedSign ?? null;
  const engApprovedName = record.engApprovedName ?? part.engApprovedName ?? "";
  const engApprovedSign = record.engApprovedSign ?? part.engApprovedSign ?? null;

  // Dynamic printable A4 Portrait dimensions based on user Setting Report margins
  const pageWidthMm = Math.max(160, 210 - setting.marginLeft - setting.marginRight);
  const pageHeightMm = Math.max(240, 297 - setting.marginTop - setting.marginBottom);

  // Dynamic Checked by & Approved by column widths — snug Mold/Machine/Cavity/Shift cols so Checked & Approved are spacious!
  const chkW = setting.checkedColWidth; // default 12.5% each => 25% combined!
  const appW = setting.checkedColWidth;
  const remInfoW = Math.max(55, 100 - chkW - appW);
  const infoCols = {
    leftLbl: (remInfoW * 0.135).toFixed(2),
    leftVal: (remInfoW * 0.255).toFixed(2),
    midLbl: (remInfoW * 0.145).toFixed(2),
    midVal: (remInfoW * 0.225).toFixed(2),
    rightLbl: (remInfoW * 0.115).toFixed(2),
    rightVal: (remInfoW * 0.125).toFixed(2),
  };

  // Dynamic font sizes & row height from Setting Report
  const baseFont = setting.tableFontSize; // default 7.4px
  const smallFont = Number((baseFont * 0.89).toFixed(2));
  const tinyFont = Number((baseFont * 0.8).toFixed(2));
  const rowH = setting.rowHeightPx; // default 17px
  const drawHeightPx = Math.round(setting.drawingHeightMm * 3.7795); // mm -> px at 96dpi

  // Auto-fit check so dense multi-block sheets still fit 100% in 1 A4 Portrait page without spilling
  useLayoutEffect(() => {
    const computeZoom = () => {
      const el = sheetRef.current;
      if (!el) return;
      const targetHeightPx = Math.round(pageHeightMm * 3.76);
      const naturalHeight = el.scrollHeight;
      if (naturalHeight > targetHeightPx + 4) {
        setAutoFitZoom(Math.max(0.45, Number((targetHeightPx / naturalHeight).toFixed(3))));
      } else {
        setAutoFitZoom(1);
      }
    };
    computeZoom();
    window.addEventListener("beforeprint", computeZoom);
    window.addEventListener("resize", computeZoom);
    return () => {
      window.removeEventListener("beforeprint", computeZoom);
      window.removeEventListener("resize", computeZoom);
    };
  }, [
    measurementBlocks.length,
    activeCavityCount,
    effectiveRevisions.length,
    part.id,
    pageHeightMm,
    setting.drawingHeightMm,
    setting.tableFontSize,
    setting.rowHeightPx,
    setting.printScale,
  ]);

  const effectivePrintZoom = Number(
    Math.min(1.2, Math.max(0.42, (setting.printScale / 100) * autoFitZoom)).toFixed(3)
  );

  return (
    <div
      ref={sheetRef}
      style={
        {
          "--ir-page-w": `${pageWidthMm}mm`,
          "--ir-page-h": `${pageHeightMm - 1}mm`,
          "--ir-print-zoom": String(effectivePrintZoom),
          fontSize: `${baseFont}px`,
        } as React.CSSProperties
      }
      className="ir-sheet mx-auto shadow-xl"
    >
      {/* ==================== 1. HEADER ATAS (R1-R3) ==================== */}
      <table className="w-full table-fixed">
        <colgroup>
          <col style={{ width: "16%" }} />
          <col style={{ width: "54%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "1.5%" }} />
          <col style={{ width: "15.5%" }} />
        </colgroup>
        <tbody>
          <tr>
            <td rowSpan={3} className="ir-thick-bottom ir-thick-right border-t-0 border-l-0 p-1 text-center">
              <img
                src={logoSrc}
                alt="Company Logo"
                className="mx-auto max-h-[38px] max-w-full object-contain"
              />
            </td>
            <td rowSpan={3} className="ir-thick-bottom ir-thick-right border-t-0 text-center">
              <div className="text-[17px] font-black tracking-[0.14em] text-black sm:text-[20px]">
                INSPECTION RECORD
              </div>
            </td>
            <td className="border-t-0 font-semibold" style={{ fontSize: `${baseFont}px` }}>
              Register No.
            </td>
            <td className="border-t-0 text-center">:</td>
            <td className="border-t-0 border-r-0 text-center font-mono font-bold">
              {part.registerNo}
            </td>
          </tr>
          <tr>
            <td className="font-semibold">Revision No.</td>
            <td className="text-center">:</td>
            <td className="border-r-0 text-center font-mono font-bold">{part.revisionNo}</td>
          </tr>
          <tr>
            <td className="ir-thick-bottom font-semibold">Effective Date</td>
            <td className="ir-thick-bottom text-center">:</td>
            <td className="ir-thick-bottom border-r-0 text-center font-bold">
              {part.effectiveDate}
            </td>
          </tr>
        </tbody>
      </table>

      {/* ==================== 2. BLOK INFORMASI PART + SPACIOUS CHECKED/APPROVED (R4-R7) ==================== */}
      <table className="w-full table-fixed">
        <colgroup>
          <col style={{ width: `${infoCols.leftLbl}%` }} />
          <col style={{ width: `${infoCols.leftVal}%` }} />
          <col style={{ width: `${infoCols.midLbl}%` }} />
          <col style={{ width: `${infoCols.midVal}%` }} />
          <col style={{ width: `${infoCols.rightLbl}%` }} />
          <col style={{ width: `${infoCols.rightVal}%` }} />
          <col style={{ width: `${chkW}%` }} />
          <col style={{ width: `${appW}%` }} />
        </colgroup>
        <tbody style={{ fontSize: `${baseFont}px` }}>
          <tr style={{ height: `${rowH}px` }}>
            <td className="border-t-0 border-l-0 font-semibold">Part Name</td>
            <td className="ir-thick-right border-t-0 font-bold">{part.partName}</td>
            <td className="border-t-0 font-semibold">Model/Customer</td>
            <td className="ir-thick-right border-t-0 font-semibold">{activeModelCustomer}</td>
            <td className="border-t-0 font-semibold">Mold No.</td>
            <td className="ir-thick-right border-t-0 font-mono font-bold">{activeMoldNo}</td>
            <td className="ir-thick-right border-t-0 bg-slate-50 text-center font-bold">
              Checked by
            </td>
            <td className="border-t-0 border-r-0 bg-slate-50 text-center font-bold">
              Approved by
            </td>
          </tr>
          <tr style={{ height: `${rowH + 3}px` }}>
            <td className="border-l-0 font-semibold">Part No.</td>
            <td className="ir-thick-right font-mono font-bold">{part.partNo}</td>
            <td className="font-semibold">Production Date</td>
            <td className="ir-thick-right">{record.productionDate}</td>
            <td className="font-semibold">Machine No.</td>
            <td className="ir-thick-right font-mono font-semibold">{record.machineNo}</td>
            <td rowSpan={2} className="ir-thick-right p-0.5 text-center align-middle">
              {record.checkedBySign ? (
                <img
                  src={record.checkedBySign}
                  alt="Checked sign"
                  className="mx-auto max-h-[34px] max-w-full object-contain"
                />
              ) : null}
            </td>
            <td rowSpan={2} className="border-r-0 p-0.5 text-center align-middle">
              {record.approvedBySign ? (
                <img
                  src={record.approvedBySign}
                  alt="Approved sign"
                  className="mx-auto max-h-[34px] max-w-full object-contain"
                />
              ) : null}
            </td>
          </tr>
          <tr style={{ height: `${rowH + 3}px` }}>
            <td className="border-l-0 font-semibold">Grade Material</td>
            <td className="ir-thick-right">{activeGradeMaterial}</td>
            <td className="font-semibold">Inspection date</td>
            <td className="ir-thick-right">{record.inspectionDate}</td>
            <td className="font-semibold">Cavity</td>
            <td className="ir-thick-right">{activeCavityCount} Cav</td>
          </tr>
          <tr style={{ height: `${rowH}px` }}>
            <td className="ir-thick-bottom border-l-0 font-semibold">Color</td>
            <td className="ir-thick-bottom ir-thick-right">{part.color}</td>
            <td className="ir-thick-bottom font-semibold">Inspection Time</td>
            <td className="ir-thick-bottom ir-thick-right font-mono">
              {formatTimeColon(record.inspectionTime)}
            </td>
            <td className="ir-thick-bottom font-semibold">Shift</td>
            <td className="ir-thick-bottom ir-thick-right">{record.shift}</td>
            <td
              className="ir-thick-bottom ir-thick-right text-center font-bold"
              style={{ fontSize: `${smallFont}px` }}
            >
              {record.checkedByName || ""}
            </td>
            <td
              className="ir-thick-bottom border-r-0 text-center font-bold"
              style={{ fontSize: `${smallFont}px` }}
            >
              {record.approvedByName || ""}
            </td>
          </tr>
        </tbody>
      </table>

      {/* ==================== 3 & 4. MIDDLE SPLIT (DENSE FULL-STRETCH HEIGHT) ==================== */}
      <div className="flex w-full flex-1 border-b-[1.2px] border-black">
        {/* LEFT (57%): Check Point Technical Drawing + Sample As + Env & Uploaded BEFORE/AFTER Stamp */}
        <div className="flex w-[57%] flex-col border-r-[1.2px] border-black">
          <div className="flex items-start justify-between px-1.5 pt-1">
            <span className="font-bold" style={{ fontSize: `${baseFont + 0.5}px` }}>
              Check point
            </span>
            <div className="flex items-start gap-1.5 border border-dotted border-black px-1.5 py-0.5">
              <span className="text-[7px] font-bold">Sample as:</span>
              <div className="flex flex-col gap-0.5">
                <SampleCheckbox checked={record.sampleAs === "START_UP"} label="Start Up" />
                <SampleCheckbox checked={record.sampleAs === "MASS_PROD"} label="Mass Prod." />
                <SampleCheckbox checked={record.sampleAs === "END"} label="End" />
              </div>
            </div>
          </div>

          <div
            className="flex flex-1 flex-col items-center justify-center gap-1 px-1.5 py-1"
            style={{ minHeight: `${drawHeightPx}px` }}
          >
            {part.drawingUrl ? (
              <img
                src={part.drawingUrl}
                alt={`Check point drawing ${part.partName}`}
                style={{
                  maxHeight: part.specDrawingUrl
                    ? `${Math.round(drawHeightPx * 0.64)}px`
                    : `${drawHeightPx}px`,
                }}
                className="w-full object-contain"
              />
            ) : (
              <div className="py-6 text-[8px] italic text-slate-400">
                (No Check Point Drawing Uploaded)
              </div>
            )}

            {part.specDrawingUrl && (
              <div className="flex w-full justify-end">
                <img
                  src={part.specDrawingUrl}
                  alt={`Gear spec ${part.partName}`}
                  style={{ maxHeight: `${Math.round(drawHeightPx * 0.36)}px` }}
                  className="max-w-[92%] object-contain"
                />
              </div>
            )}
          </div>

          {/* 3-Row Stacked Env Block + Inspected by + Result BEFORE/AFTER (Uploaded User Stamps Only!) */}
          <table
            className="w-full table-fixed border-t-[1.1px] border-black"
            style={{ fontSize: `${smallFont}px` }}
          >
            <colgroup>
              <col style={{ width: "17%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "21%" }} />
              <col style={{ width: "25%" }} />
              <col style={{ width: "25%" }} />
            </colgroup>
            <tbody>
              <tr style={{ height: `${rowH}px` }}>
                <td className="border-t-0 border-l-0 font-semibold">Temperature</td>
                <td className="ir-thick-right border-t-0 text-center font-semibold">
                  {record.temperature}
                </td>
                <td rowSpan={3} className="ir-thick-right border-t-0 border-b-0 align-top">
                  <div className="font-semibold" style={{ fontSize: `${tinyFont}px` }}>
                    Inspected by :
                  </div>
                  <div className="flex min-h-[40px] flex-col items-center justify-center gap-0.5 py-0.5">
                    {record.inspectedBySign && (
                      <img
                        src={record.inspectedBySign}
                        alt="Inspector sign"
                        className="max-h-[28px] max-w-full object-contain"
                      />
                    )}
                    <span className="text-center font-bold">{record.inspectedByName || ""}</span>
                  </div>
                </td>
                <td
                  colSpan={2}
                  className="border-t-0 border-r-0 bg-slate-50 py-0.5 text-center font-bold"
                  style={{ fontSize: `${tinyFont}px` }}
                >
                  {hasAnnealStage
                    ? "Result : (BEFORE / AFTER ANNEAL)"
                    : record.beforeResultSign && record.afterResultSign
                      ? "Result : (BEFORE / AFTER)"
                      : "Result :"}
                </td>
              </tr>
              <tr style={{ height: `${rowH + 3}px` }}>
                <td className="border-l-0 font-semibold">Humidity</td>
                <td className="ir-thick-right text-center font-semibold">{record.humidity}</td>
                {hasAnnealStage || (record.beforeResultSign && record.afterResultSign) ? (
                  <>
                    <td rowSpan={2} className="border-b-0 p-0 align-middle">
                      <ResultStampOnlyBox
                        stageLabel={hasAnnealStage ? "BEFORE ANNEAL" : "BEFORE"}
                        signUrl={record.beforeResultSign}
                        showStageHeader
                      />
                    </td>
                    <td rowSpan={2} className="border-r-0 border-b-0 p-0 align-middle">
                      <ResultStampOnlyBox
                        stageLabel={hasAnnealStage ? "AFTER ANNEAL" : "AFTER"}
                        signUrl={record.afterResultSign}
                        showStageHeader
                      />
                    </td>
                  </>
                ) : (
                  <td colSpan={2} rowSpan={2} className="border-r-0 border-b-0 p-0 align-middle">
                    <ResultStampOnlyBox
                      signUrl={record.beforeResultSign || record.afterResultSign}
                    />
                  </td>
                )}
              </tr>
              <tr style={{ height: `${rowH + 3}px` }}>
                <td className="border-b-0 border-l-0 font-semibold">Sampling Time</td>
                <td className="ir-thick-right border-b-0 text-center font-mono font-semibold">
                  {formatTimeColon(record.samplingTime)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* RIGHT (43%): 4 Stacked Tight Tables */}
        <div
          className="flex w-[43%] flex-col justify-between"
          style={{ fontSize: `${smallFont}px` }}
        >
          {/* APPEARANCE CHECK */}
          <table className="w-full table-fixed">
            <colgroup>
              <col style={{ width: "8%" }} />
              <col style={{ width: "44%" }} />
              <col style={{ width: "22%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "13%" }} />
            </colgroup>
            <thead>
              <tr>
                <th
                  colSpan={5}
                  className="border-t-0 border-r-0 border-l-0 bg-slate-100 py-0.5 text-center font-bold"
                >
                  APPEARANCE CHECK
                </th>
              </tr>
              <tr className="bg-slate-50">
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
                  <tr key={key} style={{ height: `${Math.max(12, rowH - 2)}px` }}>
                    <td className="border-l-0 text-center">{app.itemNo}</td>
                    <td>{app.item}</td>
                    <td className="text-center">{app.limit}</td>
                    <td className="text-center">
                      <span
                        className={status === "OK" ? "ir-circle-mark" : "text-slate-400"}
                        style={{ fontSize: `${tinyFont}px` }}
                      >
                        OK
                      </span>
                    </td>
                    <td className="border-r-0 text-center">
                      <span
                        className={
                          status === "NG"
                            ? "ir-circle-mark border-red-700 bg-red-50 text-red-700"
                            : "text-slate-400"
                        }
                        style={{ fontSize: `${tinyFont}px` }}
                      >
                        NG
                      </span>
                    </td>
                  </tr>
                );
              })}
              {part.hasBaseAcs && (
                <tr className="bg-blue-50/40" style={{ height: `${Math.max(12, rowH - 2)}px` }}>
                  <td className="border-l-0 text-center font-bold">
                    {part.appearanceItems.length + 1}
                  </td>
                  <td className="font-semibold">Appearence (Other)</td>
                  <td className="text-center font-semibold">Base ACS</td>
                  <td className="text-center">
                    <span
                      className={record.baseAcsResult === "OK" ? "ir-circle-mark" : "text-slate-400"}
                      style={{ fontSize: `${tinyFont}px` }}
                    >
                      OK
                    </span>
                  </td>
                  <td className="border-r-0 text-center">
                    <span
                      className={
                        record.baseAcsResult === "NG"
                          ? "ir-circle-mark border-red-700 bg-red-50 text-red-700"
                          : "text-slate-400"
                      }
                      style={{ fontSize: `${tinyFont}px` }}
                    >
                      NG
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* MATERIAL IDENTIFICATION */}
          <table className="w-full table-fixed">
            <colgroup>
              <col style={{ width: "8%" }} />
              <col style={{ width: "33%" }} />
              <col style={{ width: "33%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "13%" }} />
            </colgroup>
            <thead>
              <tr>
                <th
                  colSpan={5}
                  className="ir-solid-top border-r-0 border-l-0 bg-slate-100 py-0.5 text-center font-bold"
                >
                  MATERIAL IDENTIFICATION
                </th>
              </tr>
              <tr className="bg-slate-50">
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
                  <tr key={key} style={{ height: `${Math.max(12, rowH - 2)}px` }}>
                    <td className="border-l-0 text-center">{mat.itemNo}</td>
                    <td>{mat.item}</td>
                    <td>{mat.specification}</td>
                    <td className="text-center">
                      <span
                        className={status === "OK" ? "ir-circle-mark" : "text-slate-400"}
                        style={{ fontSize: `${tinyFont}px` }}
                      >
                        OK
                      </span>
                    </td>
                    <td className="border-r-0 text-center">
                      <span
                        className={
                          status === "NG"
                            ? "ir-circle-mark border-red-700 bg-red-50 text-red-700"
                            : "text-slate-400"
                        }
                        style={{ fontSize: `${tinyFont}px` }}
                      >
                        NG
                      </span>
                    </td>
                  </tr>
                );
              })}
              <tr style={{ height: `${Math.max(13, rowH - 1)}px` }}>
                <td className="border-l-0 text-center">{part.materialItems.length + 1}</td>
                <td colSpan={2} className="font-semibold">
                  Material (Resin) Lot No:
                </td>
                <td colSpan={2} className="border-r-0 text-center font-mono font-bold">
                  {record.materialLotNo || ""}
                </td>
              </tr>
              {part.hasPartWeight && (
                <tr className="bg-slate-50" style={{ height: `${Math.max(13, rowH - 1)}px` }}>
                  <td colSpan={2} className="border-l-0 font-bold">
                    Part Weight
                  </td>
                  <td className="text-center font-mono">
                    1 cav: <strong>{record.partWeight1Cav || "-"}</strong>
                  </td>
                  <td colSpan={2} className="border-r-0 text-center font-mono">
                    All/{activeCavityCount}: <strong>{record.partWeightAllCav || "-"}</strong>
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* REVISION */}
          <table className="w-full table-fixed">
            <colgroup>
              <col style={{ width: "10%" }} />
              <col style={{ width: "22%" }} />
              <col style={{ width: "52%" }} />
              <col style={{ width: "16%" }} />
            </colgroup>
            <thead>
              <tr>
                <th
                  colSpan={4}
                  className="ir-solid-top border-r-0 border-l-0 bg-slate-100 py-0.5 text-center font-bold"
                >
                  REVISION
                </th>
              </tr>
              <tr className="bg-slate-50">
                <th className="border-l-0">No</th>
                <th>Date</th>
                <th>Description</th>
                <th className="border-r-0">By</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: revRowsCount }, (_, idx) => {
                const rev = effectiveRevisions[idx];
                return (
                  <tr key={`rev-${idx}`} style={{ height: `${Math.max(12, rowH - 2)}px` }}>
                    <td className="border-l-0 text-center font-mono">{rev?.revNo ?? ""}</td>
                    <td className="text-center">{rev?.revDate ?? ""}</td>
                    <td>{rev?.description ?? ""}</td>
                    <td className="border-r-0 text-center">{rev?.by ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* REMARK */}
          <div className="min-h-[30px] flex-1 border-t border-dotted border-black px-1.5 py-1 leading-[1.15]">
            <span className="font-bold">REMARK: </span>
            <span>{record.remark || ""}</span>
          </div>
        </div>
      </div>

      {/* ==================== 5. TABEL PENGUKURAN BAWAH ==================== */}
      {measurementBlocks.map((block, bIdx) => {
        const displayColCount = Math.max(8, block.items.length);
        const paddedItems: (MeasurementItemDTO | null)[] = Array.from(
          { length: displayColCount },
          (_, idx) => block.items[idx] ?? null
        );
        const totalWeight = paddedItems.reduce((sum, item) => sum + getColumnWeight(item), 0);
        const measAreaPercent = 85.4;
        const ultraCompact = paddedItems.length >= 12;
        const measFont = ultraCompact
          ? Number((baseFont * 0.72).toFixed(2))
          : Number((baseFont * 0.88).toFixed(2));
        const compactMeasFont = Number((measFont * 0.88).toFixed(2));

        return (
          <table
            key={`mblock-${block.blockOrder}-${bIdx}`}
            className="ir-meas-block w-full table-fixed"
            style={{ fontSize: `${measFont}px` }}
          >
            <colgroup>
              <col style={{ width: "3.2%" }} />
              <col style={{ width: "6.4%" }} />
              <col style={{ width: "2.2%" }} />
              <col style={{ width: "2.8%" }} />
              {paddedItems.map((item, idx) => {
                const pct = (getColumnWeight(item) / totalWeight) * measAreaPercent;
                return <col key={`mcol-${bIdx}-${idx}`} style={{ width: `${pct.toFixed(2)}%` }} />;
              })}
            </colgroup>
            <tbody>
              {measurementBlocks.length > 1 && (
                <tr className="bg-slate-200/80">
                  <td
                    colSpan={4 + paddedItems.length}
                    className="border-t-0 border-r-0 border-l-0 px-1.5 py-0.5 text-left font-black uppercase tracking-wider text-slate-900"
                  >
                    {block.blockName} ({block.items.length} Check Points)
                  </td>
                </tr>
              )}

              <tr className="bg-slate-50 font-bold" style={{ height: `${rowH}px` }}>
                <td colSpan={4} className="ir-thick-right border-t-0 border-l-0 text-center">
                  Item
                </td>
                {paddedItems.map((m, idx) => {
                  const compact = isCompressedColumn(m) || ultraCompact;
                  return (
                    <td
                      key={`hdr-${bIdx}-${idx}`}
                      style={{ fontSize: `${compact ? compactMeasFont : measFont}px` }}
                      className={`border-t-0 text-center font-bold ${
                        idx === paddedItems.length - 1 ? "border-r-0" : ""
                      }`}
                    >
                      {m ? (
                        <div className="inline-flex flex-wrap items-center justify-center gap-0.5">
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
                          <span>{m.itemLabel.replace(/\s+/g, " ").trim()}</span>
                        </div>
                      ) : (
                        ""
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr style={{ height: `${rowH + 5}px` }}>
                <td colSpan={4} className="ir-thick-right border-l-0 text-center font-bold">
                  Basic
                </td>
                {paddedItems.map((m, idx) => {
                  const isLast = idx === paddedItems.length - 1;
                  const compact = isCompressedColumn(m) || ultraCompact;
                  if (!m) {
                    return <td key={`basic-${bIdx}-${idx}`} className={isLast ? "border-r-0" : ""} />;
                  }
                  const hasSplitTol = Boolean(m.tolUpper || m.tolLower);
                  return (
                    <td
                      key={`basic-${bIdx}-${idx}`}
                      style={{ fontSize: `${compact ? compactMeasFont : measFont}px` }}
                      className={`text-center leading-[1.06] ${isLast ? "border-r-0" : ""}`}
                    >
                      {hasSplitTol ? (
                        <div className="flex flex-wrap items-center justify-center gap-0.5">
                          <span className="font-mono font-semibold">{m.basic}</span>
                          <div className="flex flex-col border-l border-dotted border-black pl-0.5 text-[0.78em] leading-none">
                            <span>{m.tolUpper || ""}</span>
                            <span className="border-t border-dotted border-black pt-[1px]">
                              {m.tolLower || ""}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <span className="block">{m.basic}</span>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr style={{ height: `${rowH}px` }}>
                <td colSpan={4} className="ir-thick-right border-l-0 text-center font-bold">
                  Tolerance Max
                </td>
                {paddedItems.map((m, idx) => {
                  const compact = isCompressedColumn(m) || ultraCompact;
                  return (
                    <td
                      key={`max-${bIdx}-${idx}`}
                      style={{ fontSize: `${compact ? compactMeasFont : measFont}px` }}
                      className={`text-center font-mono ${
                        idx === paddedItems.length - 1 ? "border-r-0" : ""
                      }`}
                    >
                      {m?.toleranceMax ?? ""}
                    </td>
                  );
                })}
              </tr>

              <tr style={{ height: `${rowH}px` }}>
                <td colSpan={4} className="ir-thick-right border-l-0 text-center font-bold">
                  Tolerance Min
                </td>
                {paddedItems.map((m, idx) => {
                  const compact = isCompressedColumn(m) || ultraCompact;
                  return (
                    <td
                      key={`min-${bIdx}-${idx}`}
                      style={{ fontSize: `${compact ? compactMeasFont : measFont}px` }}
                      className={`text-center font-mono ${
                        idx === paddedItems.length - 1 ? "border-r-0" : ""
                      }`}
                    >
                      {m?.toleranceMin ?? ""}
                    </td>
                  );
                })}
              </tr>

              <tr style={{ height: `${rowH}px` }}>
                <td colSpan={4} className="ir-thick-right border-l-0 text-center font-bold">
                  Instrument Use
                </td>
                {paddedItems.map((m, idx) => {
                  const compact = isCompressedColumn(m) || ultraCompact;
                  return (
                    <td
                      key={`ins-${bIdx}-${idx}`}
                      style={{ fontSize: `${compact ? compactMeasFont : measFont}px` }}
                      className={`text-center font-semibold ${
                        idx === paddedItems.length - 1 ? "border-r-0" : ""
                      }`}
                    >
                      {m?.instrumentUse ?? ""}
                    </td>
                  );
                })}
              </tr>

              <tr style={{ height: `${rowH}px` }}>
                <td colSpan={4} className="ir-thick-bottom ir-thick-right border-l-0 text-center font-bold">
                  Equipment No.
                </td>
                {paddedItems.map((m, idx) => {
                  const compact = isCompressedColumn(m) || ultraCompact;
                  return (
                    <td
                      key={`eq-${bIdx}-${idx}`}
                      style={{ fontSize: `${Number(((compact ? compactMeasFont : measFont) * 0.92).toFixed(2))}px` }}
                      className={`ir-thick-bottom text-center font-mono ${
                        idx === paddedItems.length - 1 ? "border-r-0" : ""
                      }`}
                    >
                      {m?.equipmentNo ?? ""}
                    </td>
                  );
                })}
              </tr>

              {cavityLabels.map((cavLabel, cIdx) => {
                const cav = cIdx + 1;
                return (["n1", "n2"] as const).map((sampleKey, sIdx) => (
                  <tr
                    key={`cav-${bIdx}-${cav}-${sampleKey}`}
                    style={{ height: `${rowH}px` }}
                  >
                    {cav === 1 && sIdx === 0 && (
                      <td
                        rowSpan={cavityLabels.length * 2}
                        className="border-l-0 p-0 text-center font-bold"
                      >
                        <div
                          className="mx-auto whitespace-nowrap font-bold tracking-wider"
                          style={{
                            writingMode: "vertical-rl",
                            transform: "rotate(180deg)",
                            fontSize: `${tinyFont}px`,
                          }}
                        >
                          {block.blockName !== "MEASURE RESULT" && block.blockName.includes("ANNEAL")
                            ? block.blockName.split("—")[0].trim()
                            : "Measure Result"}
                        </div>
                      </td>
                    )}
                    {sIdx === 0 && (
                      <td rowSpan={2} className="text-center font-bold">
                        {cavLabel}
                      </td>
                    )}
                    <td className="text-center">n</td>
                    <td className="ir-thick-right text-center font-semibold">{sIdx + 1}</td>

                    {paddedItems.map((m, iIdx) => {
                      const isLast = iIdx === paddedItems.length - 1;
                      const compact = isCompressedColumn(m) || ultraCompact;
                      if (!m) {
                        return (
                          <td
                            key={`empty-${bIdx}-${cav}-${sampleKey}-${iIdx}`}
                            className={isLast ? "border-r-0" : ""}
                          />
                        );
                      }
                      const itemKey = m.id ?? m.itemLabel;
                      const raw = record.measurementValues[itemKey]?.[String(cav)]?.[sampleKey] ?? "";
                      const code = judgeSingleReading(raw, m);
                      return (
                        <td
                          key={`val-${bIdx}-${cav}-${sampleKey}-${iIdx}`}
                          style={{ fontSize: `${compact ? compactMeasFont : measFont}px` }}
                          className={`text-center font-mono ${isLast ? "border-r-0" : ""} ${
                            code === "X"
                              ? "bg-red-100 font-black text-red-700"
                              : code === "D"
                                ? "bg-amber-100 font-bold text-amber-900"
                                : ""
                          }`}
                        >
                          {raw ? (
                            <span className="inline-flex flex-wrap items-center justify-center gap-0.5">
                              <span>{raw}</span>
                              {code && (
                                <span
                                  className={`text-[0.82em] font-extrabold ${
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
                ));
              })}

              <tr className="bg-slate-50 font-bold" style={{ height: `${rowH + 1}px` }}>
                <td colSpan={4} className="ir-thick-bottom ir-thick-right border-l-0 text-center tracking-wider">
                  D e c i s i o n
                </td>
                {paddedItems.map((m, idx) => {
                  const isLast = idx === paddedItems.length - 1;
                  const compact = isCompressedColumn(m) || ultraCompact;
                  const dec = m
                    ? judgeMeasurementItem(m, record.measurementValues, activeCavityCount)
                    : "";
                  return (
                    <td
                      key={`dec-${bIdx}-${idx}`}
                      style={{ fontSize: `${compact ? compactMeasFont : measFont}px` }}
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
        );
      })}

      {/* ==================== 6. FOOTER DOKUMEN ==================== */}
      <div className="flex w-full items-stretch" style={{ fontSize: `${smallFont}px` }}>
        <div className="flex flex-1 flex-col justify-between px-2 py-1.5">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-0.5 border-b border-dotted border-black pb-1 font-semibold">
            <span>Doc No : {part.docNo}</span>
            <span>Revision No : {part.docRevisionNo}</span>
            <span>Effective Date : {part.docEffectiveDate}</span>
          </div>
          <div className="pt-1">
            <span className="font-bold">Legend: </span>
            <span>&quot;D&quot;: limit of spec &nbsp; &quot;O&quot;: between of spec &nbsp; </span>
            <span className="font-semibold text-red-700">&quot;X&quot;:out of spec</span>
          </div>
        </div>

        <div className="w-[34%] border-l-[1.2px] border-black">
          <table className="h-full w-full table-fixed">
            <thead>
              <tr>
                <th
                  colSpan={3}
                  className="ir-thick-bottom border-t-0 border-r-0 border-l-0 bg-slate-100 py-0.5 text-center font-bold"
                >
                  Engineering Department
                </th>
              </tr>
              <tr>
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
              <tr className="h-[13px] font-semibold">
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

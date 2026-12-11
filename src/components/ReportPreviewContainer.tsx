"use client";

import React, { useEffect, useState } from "react";
import { InspectionRecordDTO, PartTemplateDTO, ReportSettingDTO } from "@/lib/types";
import {
  DEFAULT_REPORT_SETTING,
  REPORT_SETTING_STORAGE_KEY,
  sanitizeReportSetting,
} from "@/lib/reportSettings";
import ReportToolbar from "./ReportToolbar";
import InspectionReportSheet from "./InspectionReportSheet";

interface ReportPreviewContainerProps {
  record: InspectionRecordDTO;
  part: PartTemplateDTO;
  initialSetting: ReportSettingDTO;
  pdfMode?: boolean;
}

export default function ReportPreviewContainer({
  record,
  part,
  initialSetting,
  pdfMode = false,
}: ReportPreviewContainerProps) {
  const [setting, setSetting] = useState<ReportSettingDTO>(() =>
    sanitizeReportSetting(initialSetting)
  );

  // Sync from localStorage if user previously adjusted locally (skip in server PDF mode)
  useEffect(() => {
    if (pdfMode) return;
    try {
      const cached = localStorage.getItem(REPORT_SETTING_STORAGE_KEY);
      if (cached) {
        const parsed = sanitizeReportSetting(JSON.parse(cached));
        setSetting(parsed);
      }
    } catch {
      // ignore localStorage errors
    }
  }, [pdfMode]);

  const handleApplySetting = async (next: ReportSettingDTO) => {
    const clean = sanitizeReportSetting(next);
    setSetting(clean);
    try {
      localStorage.setItem(REPORT_SETTING_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore
    }
    await fetch("/api/report-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(clean),
    });
  };

  const handleResetSetting = async () => {
    const def = { ...DEFAULT_REPORT_SETTING };
    setSetting(def);
    try {
      localStorage.removeItem(REPORT_SETTING_STORAGE_KEY);
    } catch {
      // ignore
    }
    await fetch("/api/report-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reset: true }),
    });
  };

  const dynamicPageCss = `@page { size: A4 portrait; margin: ${setting.marginTop}mm ${setting.marginRight}mm ${setting.marginBottom}mm ${setting.marginLeft}mm; }`;

  return (
    <div className={pdfMode ? "bg-white" : "min-h-screen bg-slate-200/80"}>
      <style dangerouslySetInnerHTML={{ __html: dynamicPageCss }} />

      {!pdfMode && (
        <ReportToolbar
          recordId={record.id}
          partId={part.id}
          partName={part.partName}
          registerNo={part.registerNo}
          overallResult={record.overallResult}
          setting={setting}
          onApplySetting={handleApplySetting}
          onResetSetting={handleResetSetting}
        />
      )}

      <div className={pdfMode ? "print-container p-0" : "print-container overflow-x-auto px-3 py-4"}>
        <InspectionReportSheet record={record} part={part} setting={setting} />
      </div>
    </div>
  );
}

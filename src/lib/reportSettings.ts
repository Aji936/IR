import { ReportSettingDTO } from "./types";

export const DEFAULT_REPORT_SETTING: ReportSettingDTO = {
  printScale: 100,
  marginTop: 2.5,
  marginBottom: 2.5,
  marginLeft: 2.5,
  marginRight: 2.5,
  drawingHeightMm: 78,
  tableFontSize: 7.4,
  rowHeightPx: 17,
  checkedColWidth: 12.5,
};

export const REPORT_SETTING_STORAGE_KEY = "ir_report_layout_settings_v1";

function clamp(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function sanitizeReportSetting(
  raw?: Partial<ReportSettingDTO> | null
): ReportSettingDTO {
  if (!raw) return { ...DEFAULT_REPORT_SETTING };
  return {
    printScale: Math.round(clamp(Number(raw.printScale), 80, 120, DEFAULT_REPORT_SETTING.printScale)),
    marginTop: Number(clamp(Number(raw.marginTop), 0, 20, DEFAULT_REPORT_SETTING.marginTop).toFixed(1)),
    marginBottom: Number(clamp(Number(raw.marginBottom), 0, 20, DEFAULT_REPORT_SETTING.marginBottom).toFixed(1)),
    marginLeft: Number(clamp(Number(raw.marginLeft), 0, 20, DEFAULT_REPORT_SETTING.marginLeft).toFixed(1)),
    marginRight: Number(clamp(Number(raw.marginRight), 0, 20, DEFAULT_REPORT_SETTING.marginRight).toFixed(1)),
    drawingHeightMm: Math.round(clamp(Number(raw.drawingHeightMm), 35, 145, DEFAULT_REPORT_SETTING.drawingHeightMm)),
    tableFontSize: Number(clamp(Number(raw.tableFontSize), 5.2, 10.5, DEFAULT_REPORT_SETTING.tableFontSize).toFixed(1)),
    rowHeightPx: Math.round(clamp(Number(raw.rowHeightPx), 11, 28, DEFAULT_REPORT_SETTING.rowHeightPx)),
    checkedColWidth: Number(clamp(Number(raw.checkedColWidth), 8, 18, DEFAULT_REPORT_SETTING.checkedColWidth).toFixed(1)),
  };
}

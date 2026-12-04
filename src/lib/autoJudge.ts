import {
  CheckStatus,
  ChecklistResultsMap,
  JudgeCode,
  MeasurementItemDTO,
  MeasurementValuesMap,
} from "./types";

const EPS = 1e-6;

/**
 * Parse a numeric tolerance/measurement string safely.
 * Strips non-numeric prefixes/units like "Ø", "mm", "Max", etc., returning NaN if non-numeric.
 */
export function parseNumberLoose(raw: string | null | undefined): number {
  if (raw === null || raw === undefined) return Number.NaN;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === "-" || trimmed.toLowerCase() === "free") {
    return Number.NaN;
  }
  const normalized = trimmed.replace(",", ".");
  // Direct strict numeric check first
  if (/^[+-]?\d+(\.\d+)?$/.test(normalized)) {
    return Number.parseFloat(normalized);
  }
  // Extract first signed decimal if embedded (e.g. "Max 0.05" or "Ø24.50")
  const match = normalized.match(/[+-]?\d+(\.\d+)?/);
  return match ? Number.parseFloat(match[0]) : Number.NaN;
}

/**
 * Auto-judge a single measurement reading against a MeasurementItem spec.
 * - "O": between of spec (strictly within min..max, or OK for Go/Stop attribute gauge)
 * - "D": limit of spec (exact match on toleranceMin or toleranceMax)
 * - "X": out of spec (outside toleranceMin..toleranceMax, or NG for attribute gauge)
 * - "": empty / unmeasured
 */
export function judgeSingleReading(
  rawValue: string | null | undefined,
  item: Pick<MeasurementItemDTO, "itemType" | "toleranceMin" | "toleranceMax">
): JudgeCode {
  if (rawValue === null || rawValue === undefined) return "";
  const valStr = String(rawValue).trim();
  if (!valStr) return "";

  const upper = valStr.toUpperCase();

  // Attribute / Go-Stop check (PP / PG) or explicit O/D/X/OK/NG entry
  if (item.itemType === "ATTRIBUTE" || ["OK", "NG", "O", "X", "D", "GO", "STOP", "PASS", "FAIL"].includes(upper)) {
    if (upper === "OK" || upper === "O" || upper === "GO" || upper === "PASS") return "O";
    if (upper === "D") return "D";
    if (upper === "NG" || upper === "X" || upper === "STOP" || upper === "FAIL") return "X";
  }

  const num = parseNumberLoose(valStr);
  if (Number.isNaN(num)) return "";

  const min = parseNumberLoose(item.toleranceMin);
  const max = parseNumberLoose(item.toleranceMax);

  const hasMin = !Number.isNaN(min);
  const hasMax = !Number.isNaN(max);

  if (hasMin && hasMax) {
    if (num < min - EPS || num > max + EPS) return "X";
    if (Math.abs(num - min) <= EPS || Math.abs(num - max) <= EPS) return "D";
    return "O";
  }

  if (hasMax && !hasMin) {
    if (num > max + EPS || num < -EPS) return "X";
    if (Math.abs(num - max) <= EPS) return "D";
    return "O";
  }

  if (hasMin && !hasMax) {
    if (num < min - EPS) return "X";
    if (Math.abs(num - min) <= EPS) return "D";
    return "O";
  }

  return "O";
}

/**
 * Determine Decision ("OK" | "NG" | "") for an entire measurement item column across all cavities and n=1, n=2.
 */
export function judgeMeasurementItem(
  item: MeasurementItemDTO,
  values: MeasurementValuesMap,
  cavityCount: number
): CheckStatus {
  const itemKey = item.id ?? item.itemLabel;
  const cavMap = values[itemKey];
  if (!cavMap) return "";

  let hasAnyReading = false;
  let hasNG = false;

  for (let c = 1; c <= cavityCount; c++) {
    const cav = cavMap[String(c)];
    if (!cav) continue;
    for (const raw of [cav.n1, cav.n2]) {
      if (raw && raw.trim() !== "") {
        hasAnyReading = true;
        const code = judgeSingleReading(raw, item);
        if (code === "X") {
          hasNG = true;
        }
      }
    }
  }

  if (!hasAnyReading) return "";
  return hasNG ? "NG" : "OK";
}

/**
 * Compute overall inspection record result across Appearance, Material, and Measurements.
 */
export function computeOverallResult(params: {
  appearanceItems: { id?: string; itemNo: string }[];
  materialItems: { id?: string; itemNo: string }[];
  measurementItems: MeasurementItemDTO[];
  cavityCount: number;
  appearanceResults: ChecklistResultsMap;
  materialResults: ChecklistResultsMap;
  measurementValues: MeasurementValuesMap;
}): "OK" | "NG" | "PENDING" {
  const {
    appearanceItems,
    materialItems,
    measurementItems,
    cavityCount,
    appearanceResults,
    materialResults,
    measurementValues,
  } = params;

  let anyChecked = false;

  for (const item of appearanceItems) {
    const key = item.id ?? item.itemNo;
    const status = appearanceResults[key];
    if (status === "NG") return "NG";
    if (status === "OK") anyChecked = true;
  }

  for (const item of materialItems) {
    const key = item.id ?? item.itemNo;
    const status = materialResults[key];
    if (status === "NG") return "NG";
    if (status === "OK") anyChecked = true;
  }

  for (const item of measurementItems) {
    const decision = judgeMeasurementItem(item, measurementValues, cavityCount);
    if (decision === "NG") return "NG";
    if (decision === "OK") anyChecked = true;
  }

  return anyChecked ? "OK" : "PENDING";
}

/**
 * Utility to safely parse JSON strings stored in SQLite.
 */
export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

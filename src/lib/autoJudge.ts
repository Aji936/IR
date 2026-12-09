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
 * Supports decimal numbers AND degrees-minutes angle notation (e.g. "72°24'" -> 72.4, "-0°12'" -> -0.2).
 */
export function parseNumberLoose(raw: string | null | undefined): number {
  if (raw === null || raw === undefined) return Number.NaN;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === "-" || trimmed.toLowerCase() === "free") {
    return Number.NaN;
  }
  // Degrees-minutes notation: e.g. 72°24', -0°12', 180°
  const angleMatch = trimmed.match(/^([+-]?)(\d+(?:\.\d+)?)°(?:\s*(\d+(?:\.\d+)?)['′]?)?$/);
  if (angleMatch) {
    const sign = angleMatch[1] === "-" ? -1 : 1;
    const deg = Number.parseFloat(angleMatch[2]);
    const min = angleMatch[3] ? Number.parseFloat(angleMatch[3]) : 0;
    return sign * (deg + min / 60);
  }
  const normalized = trimmed.replace(",", ".");
  if (/^[+-]?\d+(\.\d+)?$/.test(normalized)) {
    return Number.parseFloat(normalized);
  }
  const match = normalized.match(/[+-]?\d+(\.\d+)?/);
  return match ? Number.parseFloat(match[0]) : Number.NaN;
}

/**
 * Resolve dynamic cavity label list for a PartTemplate & active cavity count.
 */
export function getCavityLabels(
  rawLabels: string[] | string | null | undefined,
  cavityCount: number
): string[] {
  let parsed: string[] = [];
  if (Array.isArray(rawLabels)) {
    parsed = rawLabels.filter(Boolean);
  } else if (typeof rawLabels === "string" && rawLabels.trim()) {
    try {
      const arr = JSON.parse(rawLabels);
      if (Array.isArray(arr)) parsed = arr.map(String).filter(Boolean);
    } catch {
      parsed = rawLabels
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  const out: string[] = [];
  for (let i = 0; i < cavityCount; i++) {
    out.push(parsed[i] || `Cav. ${i + 1}`);
  }
  return out;
}

/**
 * Group measurement items cleanly by blockOrder & blockName.
 */
export function groupMeasurementBlocks<T extends { blockOrder?: number; blockName?: string }>(
  items: T[]
): { blockOrder: number; blockName: string; items: T[] }[] {
  const map = new Map<string, { blockOrder: number; blockName: string; items: T[] }>();
  for (const item of items) {
    const bOrder = item.blockOrder ?? 1;
    const bName = item.blockName || "MEASURE RESULT";
    const key = `${bOrder}::${bName}`;
    if (!map.has(key)) {
      map.set(key, { blockOrder: bOrder, blockName: bName, items: [] });
    }
    map.get(key)!.items.push(item);
  }
  return [...map.values()].sort((a, b) => a.blockOrder - b.blockOrder);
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
  baseAcsResult?: string | null;
}): "OK" | "NG" | "PENDING" {
  const {
    appearanceItems,
    materialItems,
    measurementItems,
    cavityCount,
    appearanceResults,
    materialResults,
    measurementValues,
    baseAcsResult,
  } = params;

  let anyChecked = false;

  if (baseAcsResult === "NG") return "NG";
  if (baseAcsResult === "OK") anyChecked = true;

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

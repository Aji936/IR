/**
 * Extract the normalized Parent Folder / Group Title from a Part Name
 * by removing trailing tooling / ordinal / mold codes (e.g. 1st, 2nd, 3rd, 4th, TL-04, T4).
 *
 * Examples:
 * - "GEAR (0840) 4th"           -> "GEAR (0840)"
 * - "GEAR (0870) 2nd"           -> "GEAR (0870)"
 * - "HELICAL GEAR 7th"          -> "HELICAL GEAR"
 * - "HELICAL GEAR (0730) 4th"   -> "HELICAL GEAR (0730)"
 * - "HOUSING GEAR 4th"          -> "HOUSING GEAR"
 * - "HOUSING GEAR ( 3991 ) 3rd" -> "HOUSING GEAR (3991)"
 * - "HOUSING GEAR 3991 2nd"     -> "HOUSING GEAR (3991)"
 * - "WORM GEAR"                 -> "WORM GEAR"
 */
export function extractPartFolderGroup(partName: string): string {
  if (!partName) return "LAINNYA";

  // 1. Collapse spaces and trim inner spaces inside parentheses: "( 3991 )" -> "(3991)"
  let clean = partName
    .replace(/\s+/g, " ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .trim();

  // 2. Repeatedly strip trailing tooling / ordinal / mold suffixes
  let prev = "";
  while (clean !== prev) {
    prev = clean;
    clean = clean
      // Parenthesized ordinal at end: "(4th)", "(2nd)"
      .replace(/\s*\(\s*\d+(?:st|nd|rd|th)\s*\)\s*$/i, "")
      // Bare ordinal at end: "1st", "2nd", "3rd", "4th", "5th", "9th"
      .replace(/\s+\d+(?:st|nd|rd|th)\s*$/i, "")
      // Tooling codes at end: "TL-04", "TL04", "T1", "T4", "MOLD 2"
      .replace(/\s+(?:TL[-\s]?\d+|T\d+|MOLD\s*#?\d+)\s*$/i, "")
      .replace(/[-–—/]+$/, "")
      .trim();
  }

  // 3. Normalize trailing bare 4-digit part code into parenthesized form so
  //    "HOUSING GEAR 3991" matches "HOUSING GEAR (3991)"
  clean = clean.replace(/^(.+?)\s+(\d{4})$/, "$1 ($2)");

  return clean.toUpperCase() || partName.trim().toUpperCase();
}

/**
 * Resolve the effective Parent Folder title for a PartTemplate (admin override or auto-extracted).
 */
export function resolvePartFolderGroup(part: {
  partName: string;
  folderGroup?: string | null;
}): string {
  const custom = part.folderGroup?.trim();
  if (custom) {
    return custom.replace(/\s+/g, " ").trim().toUpperCase();
  }
  return extractPartFolderGroup(part.partName);
}

/**
 * Extract a concise tooling badge label from Part Name (e.g. "4th", "2nd", "TL-04", or "1st" / "Std").
 */
export function extractToolingLabel(
  partName: string,
  hasMultipleToolings = true
): string {
  const cleaned = partName.replace(/\s+/g, " ").trim();
  const ordMatch = cleaned.match(/\b(\d+(?:st|nd|rd|th))\b/i);
  if (ordMatch) {
    const num = ordMatch[1].match(/\d+/)?.[0] ?? "";
    const suf = ordMatch[1].slice(num.length).toLowerCase();
    return `${num}${suf}`;
  }
  const tlMatch = cleaned.match(/\b(TL[-\s]?\d+|T\d+)\b/i);
  if (tlMatch) {
    return tlMatch[1].toUpperCase().replace(/\s+/g, "-");
  }
  return hasMultipleToolings ? "1st / Std" : "Standard";
}

/**
 * Numeric sort order for tooling variants within the same parent folder.
 */
export function extractToolingSortRank(partName: string): number {
  const cleaned = partName.replace(/\s+/g, " ").trim();
  const ordMatch = cleaned.match(/\b(\d+)(?:st|nd|rd|th)\b/i);
  if (ordMatch) return Number(ordMatch[1]);
  const tlMatch = cleaned.match(/\b(?:TL[-\s]?|T)(\d+)\b/i);
  if (tlMatch) return Number(tlMatch[1]);
  // Base part without ordinal (e.g. "HOUSING GEAR (0020)" vs "HOUSING GEAR (0020) 2nd") comes first!
  return 1;
}

export interface GroupablePartSummary {
  id: string;
  partName: string;
  folderGroup?: string | null;
  partNo: string;
  registerNo: string;
  moldNo: string;
  gradeMaterial: string;
  modelCustomer: string;
  cavityCount: number;
  drawingUrl: string | null;
  recordCount: number;
  measurementCount: number;
  latestInspectionDate: string | null;
  latestResult: string | null;
}

export interface ParentFolderGroup<T extends GroupablePartSummary = GroupablePartSummary> {
  groupTitle: string;
  parts: T[];
  toolingLabels: string[];
  partNos: string[];
  moldNos: string[];
  totalRecords: number;
  drawingUrl: string | null;
  latestInspectionDate: string | null;
}

/**
 * Group Master Parts into sorted Parent Folder Groups with naturally sorted Tooling items.
 */
export function groupPartsIntoParentFolders<T extends GroupablePartSummary>(
  parts: T[]
): ParentFolderGroup<T>[] {
  const map = new Map<string, T[]>();

  for (const part of parts) {
    const title = resolvePartFolderGroup(part);
    const list = map.get(title);
    if (list) list.push(part);
    else map.set(title, [part]);
  }

  const groups: ParentFolderGroup<T>[] = [];
  for (const [groupTitle, items] of map.entries()) {
    const sortedItems = [...items].sort((a, b) => {
      const rankDiff = extractToolingSortRank(a.partName) - extractToolingSortRank(b.partName);
      if (rankDiff !== 0) return rankDiff;
      const partNoDiff = a.partNo.localeCompare(b.partNo);
      if (partNoDiff !== 0) return partNoDiff;
      return a.moldNo.localeCompare(b.moldNo);
    });

    const multi = sortedItems.length > 1;
    const toolingLabels = sortedItems.map((p) => extractToolingLabel(p.partName, multi));
    const partNos = Array.from(new Set(sortedItems.map((p) => p.partNo).filter(Boolean)));
    const moldNos = Array.from(new Set(sortedItems.map((p) => p.moldNo).filter(Boolean)));
    const totalRecords = sortedItems.reduce((sum, p) => sum + p.recordCount, 0);
    const drawingUrl = sortedItems.find((p) => p.drawingUrl)?.drawingUrl ?? null;

    const latestDates = sortedItems
      .map((p) => p.latestInspectionDate)
      .filter((d): d is string => Boolean(d))
      .sort()
      .reverse();

    groups.push({
      groupTitle,
      parts: sortedItems,
      toolingLabels,
      partNos,
      moldNos,
      totalRecords,
      drawingUrl,
      latestInspectionDate: latestDates[0] ?? null,
    });
  }

  return groups.sort((a, b) => a.groupTitle.localeCompare(b.groupTitle));
}

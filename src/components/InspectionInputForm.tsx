"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Eye,
  Grid,
  History,
  Layers,
  PenTool,
  Plus,
  Ruler,
  Save,
  Smartphone,
  Stamp,
  Thermometer,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  CheckStatus,
  ChecklistResultsMap,
  InspectionRecordDTO,
  MasterBundleDTO,
  MeasurementValuesMap,
  PartRevisionDTO,
  PartTemplateDTO,
  SampleAsType,
  UserDTO,
} from "@/lib/types";
import {
  computeOverallResult,
  getCavityLabels,
  groupMeasurementBlocks,
  judgeMeasurementItem,
  judgeSingleReading,
} from "@/lib/autoJudge";
import DrawingViewer from "./DrawingViewer";
import SignaturePad from "./SignaturePad";

interface InspectionInputFormProps {
  parts: PartTemplateDTO[];
  masters: MasterBundleDTO;
  currentUser?: UserDTO | null;
  initialPartId?: string;
  existingRecord?: InspectionRecordDTO;
}

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const SHIFT_SAMPLING_TIME: Record<string, string> = {
  "1": "07:30",
  "2": "15:30",
  "3": "23:30",
};

function nowTimeColon() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function normalizeTimeColon(val: string | null | undefined): string {
  if (!val) return "";
  return val.trim().replace(/^(\d{1,2})\.(\d{2})$/, "$1:$2");
}

function buildDefaultMeasurementValues(
  part: PartTemplateDTO | undefined
): MeasurementValuesMap {
  if (!part?.measurementItems?.length) return {};
  const result: MeasurementValuesMap = {};
  for (const item of part.measurementItems) {
    if (!item.defaultValues) continue;
    let parsed: Record<string, { n1?: string; n2?: string }> | null = null;
    if (typeof item.defaultValues === "string") {
      try {
        parsed = JSON.parse(item.defaultValues);
      } catch {
        parsed = null;
      }
    } else if (typeof item.defaultValues === "object") {
      parsed = item.defaultValues as Record<string, { n1?: string; n2?: string }>;
    }
    if (!parsed || typeof parsed !== "object") continue;

    const itemKey = item.id ?? item.itemLabel;
    const cavMap: Record<string, { n1: string; n2: string }> = {};
    let hasAny = false;
    for (const [cavKey, sampleVal] of Object.entries(parsed)) {
      if (!sampleVal || typeof sampleVal !== "object") continue;
      const n1 = sampleVal.n1 !== undefined && sampleVal.n1 !== null ? String(sampleVal.n1) : "";
      const n2 = sampleVal.n2 !== undefined && sampleVal.n2 !== null ? String(sampleVal.n2) : "";
      if (n1 || n2) {
        cavMap[String(cavKey)] = { n1, n2 };
        hasAny = true;
      }
    }
    if (hasAny) {
      result[itemKey] = cavMap;
    }
  }
  return result;
}

export default function InspectionInputForm({
  parts,
  masters,
  currentUser,
  initialPartId,
  existingRecord,
}: InspectionInputFormProps) {
  const router = useRouter();
  const isEdit = Boolean(existingRecord);

  const defaultPartId =
    existingRecord?.partId ||
    (initialPartId && parts.some((p) => p.id === initialPartId) ? initialPartId : parts[0]?.id || "");

  const [selectedPartId, setSelectedPartId] = useState(defaultPartId);
  const selectedPart = useMemo(
    () => parts.find((p) => p.id === selectedPartId) ?? parts[0],
    [parts, selectedPartId]
  );

  // Master-driven dropdown selections (auto-populated when part changes, still selectable from master!)
  const [modelCustomer, setModelCustomer] = useState(
    existingRecord?.modelCustomer ?? selectedPart?.modelCustomer ?? ""
  );
  const [moldNo, setMoldNo] = useState(existingRecord?.moldNo ?? selectedPart?.moldNo ?? "");
  const [gradeMaterial, setGradeMaterial] = useState(
    existingRecord?.gradeMaterial ?? selectedPart?.gradeMaterial ?? ""
  );
  const [cavityCount, setCavityCount] = useState<number>(
    existingRecord?.cavityCount ?? selectedPart?.cavityCount ?? 4
  );

  // Daily production & environment info
  const [productionDate, setProductionDate] = useState(
    existingRecord?.productionDate ?? todayISO()
  );
  const [inspectionDate, setInspectionDate] = useState(
    existingRecord?.inspectionDate ?? todayISO()
  );
  const initialShift = existingRecord?.shift ?? "1";
  const [inspectionTime, setInspectionTime] = useState(
    existingRecord?.inspectionTime
      ? normalizeTimeColon(existingRecord.inspectionTime)
      : nowTimeColon()
  );
  const [machineNo, setMachineNo] = useState(
    existingRecord?.machineNo ?? masters.machines[0]?.machineNo ?? ""
  );
  const [shift, setShift] = useState(initialShift);
  const [sampleAs, setSampleAs] = useState<SampleAsType>(
    (existingRecord?.sampleAs as SampleAsType) ?? "MASS_PROD"
  );
  const [materialLotNo, setMaterialLotNo] = useState(existingRecord?.materialLotNo ?? "");
  const [temperature, setTemperature] = useState(existingRecord?.temperature ?? "24.5 °C");
  const [humidity, setHumidity] = useState(existingRecord?.humidity ?? "55 %");
  const [samplingTime, setSamplingTime] = useState(
    existingRecord?.samplingTime
      ? normalizeTimeColon(existingRecord.samplingTime)
      : SHIFT_SAMPLING_TIME[initialShift] ?? "07:30"
  );
  const [partWeight1Cav, setPartWeight1Cav] = useState(existingRecord?.partWeight1Cav ?? "");
  const [partWeightAllCav, setPartWeightAllCav] = useState(existingRecord?.partWeightAllCav ?? "");
  const [baseAcsResult, setBaseAcsResult] = useState<CheckStatus>(
    (existingRecord?.baseAcsResult as CheckStatus) ?? ""
  );
  const [remark, setRemark] = useState(
    existingRecord?.remark ?? selectedPart?.defaultRemark ?? ""
  );

  // Manual Revision History entries (defaults to selected Part's revisions, freely editable/addable/deletable)
  const [revisionEntries, setRevisionEntries] = useState<PartRevisionDTO[]>(() => {
    if (existingRecord?.revisionEntries && existingRecord.revisionEntries.length > 0) {
      return existingRecord.revisionEntries;
    }
    return (selectedPart?.revisions ?? []).map((rv, idx) => ({
      sortOrder: idx + 1,
      revNo: rv.revNo,
      revDate: rv.revDate,
      description: rv.description,
      by: rv.by,
    }));
  });

  // Result Stamp images chosen from Master Stempel (NO user name, NO date, NO text labels!)
  const [beforeResultSign, setBeforeResultSign] = useState<string | null>(
    existingRecord?.beforeResultSign ?? null
  );
  const [afterResultSign, setAfterResultSign] = useState<string | null>(
    existingRecord?.afterResultSign ?? null
  );
  const [showAfterStagePicker, setShowAfterStagePicker] = useState<boolean>(
    Boolean(existingRecord?.afterResultSign)
  );

  // Checklists & Measurements
  const [appearanceResults, setAppearanceResults] = useState<ChecklistResultsMap>(
    existingRecord?.appearanceResults ?? {}
  );
  const [materialResults, setMaterialResults] = useState<ChecklistResultsMap>(
    existingRecord?.materialResults ?? {}
  );
  const [measurementValues, setMeasurementValues] = useState<MeasurementValuesMap>(() =>
    existingRecord?.measurementValues ?? buildDefaultMeasurementValues(selectedPart)
  );

  // UI view state for measurements (multi-block + custom cavity labels)
  const [activeCavity, setActiveCavity] = useState<number>(1);
  const [activeBlockIdx, setActiveBlockIdx] = useState<number>(0);
  const [measureView, setMeasureView] = useState<"cavity" | "matrix">("cavity");

  const cavityLabels = useMemo(
    () => getCavityLabels(selectedPart?.cavityLabels, cavityCount),
    [selectedPart?.cavityLabels, cavityCount]
  );

  const measurementBlocks = useMemo(
    () => groupMeasurementBlocks(selectedPart?.measurementItems ?? []),
    [selectedPart?.measurementItems]
  );

  const currentBlock = measurementBlocks[activeBlockIdx] ?? measurementBlocks[0];

  // Approver lists from Master User
  const inspectorOptions = useMemo(
    () => masters.approvers.filter((u) => u.canInspect),
    [masters.approvers]
  );
  const checkerOptions = useMemo(
    () => masters.approvers.filter((u) => u.canCheck),
    [masters.approvers]
  );
  const approverOptions = useMemo(
    () => masters.approvers.filter((u) => u.canApprove),
    [masters.approvers]
  );

  // Signatures & Approvers
  const [inspectedByName, setInspectedByName] = useState(
    existingRecord?.inspectedByName ?? currentUser?.fullName ?? ""
  );
  const [inspectedBySign, setInspectedBySign] = useState<string | null>(
    existingRecord?.inspectedBySign ?? currentUser?.signatureUrl ?? currentUser?.stampUrl ?? null
  );
  const [checkedByName, setCheckedByName] = useState(existingRecord?.checkedByName ?? "");
  const [checkedBySign, setCheckedBySign] = useState<string | null>(
    existingRecord?.checkedBySign ?? null
  );
  const [approvedByName, setApprovedByName] = useState(existingRecord?.approvedByName ?? "");
  const [approvedBySign, setApprovedBySign] = useState<string | null>(
    existingRecord?.approvedBySign ?? null
  );

  const [showEngSign, setShowEngSign] = useState(false);
  const [engPreparedName, setEngPreparedName] = useState(
    existingRecord?.engPreparedName ?? selectedPart?.engPreparedName ?? ""
  );
  const [engPreparedSign, setEngPreparedSign] = useState<string | null>(
    existingRecord?.engPreparedSign ?? selectedPart?.engPreparedSign ?? null
  );
  const [engCheckedName, setEngCheckedName] = useState(
    existingRecord?.engCheckedName ?? selectedPart?.engCheckedName ?? ""
  );
  const [engCheckedSign, setEngCheckedSign] = useState<string | null>(
    existingRecord?.engCheckedSign ?? selectedPart?.engCheckedSign ?? null
  );
  const [engApprovedName, setEngApprovedName] = useState(
    existingRecord?.engApprovedName ?? selectedPart?.engApprovedName ?? ""
  );
  const [engApprovedSign, setEngApprovedSign] = useState<string | null>(
    existingRecord?.engApprovedSign ?? selectedPart?.engApprovedSign ?? null
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-fill Part defaults when switching Part Name in create mode
  useEffect(() => {
    if (!isEdit && selectedPart) {
      setModelCustomer(selectedPart.modelCustomer);
      setMoldNo(selectedPart.moldNo);
      setGradeMaterial(selectedPart.gradeMaterial);
      setCavityCount(selectedPart.cavityCount);
      setActiveCavity(1);
      setActiveBlockIdx(0);
      setPartWeight1Cav("");
      setPartWeightAllCav("");
      setBaseAcsResult("");
      setRemark(selectedPart.defaultRemark ?? "");
      setRevisionEntries(
        (selectedPart.revisions ?? []).map((rv, idx) => ({
          sortOrder: idx + 1,
          revNo: rv.revNo,
          revDate: rv.revDate,
          description: rv.description,
          by: rv.by,
        }))
      );
      setAppearanceResults({});
      setMaterialResults({});
      setMeasurementValues(buildDefaultMeasurementValues(selectedPart));
      setEngPreparedName(selectedPart.engPreparedName ?? "");
      setEngPreparedSign(selectedPart.engPreparedSign ?? null);
      setEngCheckedName(selectedPart.engCheckedName ?? "");
      setEngCheckedSign(selectedPart.engCheckedSign ?? null);
      setEngApprovedName(selectedPart.engApprovedName ?? "");
      setEngApprovedSign(selectedPart.engApprovedSign ?? null);
    }
  }, [selectedPartId, isEdit, selectedPart]);

  // Clamp activeCavity when cavityCount decreases
  useEffect(() => {
    if (activeCavity > cavityCount) {
      setActiveCavity(1);
    }
  }, [cavityCount, activeCavity]);

  // Deduplicated option lists ensuring current value always appears in <select>
  const customerSelectOptions = useMemo(() => {
    const names = masters.customers.map((c) => c.name);
    if (modelCustomer && !names.includes(modelCustomer)) names.unshift(modelCustomer);
    return names;
  }, [masters.customers, modelCustomer]);

  const moldSelectOptions = useMemo(() => {
    const list = masters.molds.map((m) => m.moldNo);
    if (moldNo && !list.includes(moldNo)) list.unshift(moldNo);
    return list;
  }, [masters.molds, moldNo]);

  const gradeSelectOptions = useMemo(() => {
    const list = masters.grades.map((g) => g.gradeName);
    if (gradeMaterial && !list.includes(gradeMaterial)) list.unshift(gradeMaterial);
    return list;
  }, [masters.grades, gradeMaterial]);

  const machineSelectOptions = useMemo(() => {
    const list = masters.machines.map((m) => ({
      value: m.machineNo,
      label: m.tonnage ? `${m.machineNo} (${m.tonnage})` : m.machineNo,
    }));
    if (machineNo && !list.some((x) => x.value === machineNo)) {
      list.unshift({ value: machineNo, label: machineNo });
    }
    return list;
  }, [masters.machines, machineNo]);

  // Live Auto-Judge calculations using active cavityCount
  const overallResult = useMemo(() => {
    if (!selectedPart) return "PENDING";
    return computeOverallResult({
      appearanceItems: selectedPart.appearanceItems,
      materialItems: selectedPart.materialItems,
      measurementItems: selectedPart.measurementItems,
      cavityCount,
      appearanceResults,
      materialResults,
      measurementValues,
      baseAcsResult,
    });
  }, [selectedPart, cavityCount, appearanceResults, materialResults, measurementValues, baseAcsResult]);

  const judgeStats = useMemo(() => {
    let o = 0;
    let d = 0;
    let x = 0;
    if (!selectedPart) return { o, d, x };
    for (const item of selectedPart.measurementItems) {
      const key = item.id ?? item.itemLabel;
      for (let c = 1; c <= cavityCount; c++) {
        const cav = measurementValues[key]?.[String(c)];
        if (!cav) continue;
        for (const raw of [cav.n1, cav.n2]) {
          const code = judgeSingleReading(raw, item);
          if (code === "O") o++;
          else if (code === "D") d++;
          else if (code === "X") x++;
        }
      }
    }
    return { o, d, x };
  }, [selectedPart, cavityCount, measurementValues]);

  const setReading = (itemKey: string, cav: number, sample: "n1" | "n2", value: string) => {
    setMeasurementValues((prev) => ({
      ...prev,
      [itemKey]: {
        ...(prev[itemKey] ?? {}),
        [String(cav)]: {
          n1: prev[itemKey]?.[String(cav)]?.n1 ?? "",
          n2: prev[itemKey]?.[String(cav)]?.n2 ?? "",
          [sample]: value,
        },
      },
    }));
  };

  const getCavityHealth = (cav: number): "ok" | "limit" | "ng" | "empty" => {
    if (!selectedPart) return "empty";
    let hasAny = false;
    let hasLimit = false;
    for (const item of selectedPart.measurementItems) {
      const key = item.id ?? item.itemLabel;
      const cell = measurementValues[key]?.[String(cav)];
      if (!cell) continue;
      for (const raw of [cell.n1, cell.n2]) {
        if (!raw) continue;
        hasAny = true;
        const code = judgeSingleReading(raw, item);
        if (code === "X") return "ng";
        if (code === "D") hasLimit = true;
      }
    }
    if (!hasAny) return "empty";
    return hasLimit ? "limit" : "ok";
  };

  const setAllAppearanceOK = () => {
    if (!selectedPart) return;
    const next: ChecklistResultsMap = {};
    for (const item of selectedPart.appearanceItems) {
      next[item.id ?? item.itemNo] = "OK";
    }
    setAppearanceResults(next);
  };

  const setAllMaterialOK = () => {
    if (!selectedPart) return;
    const next: ChecklistResultsMap = {};
    for (const item of selectedPart.materialItems) {
      next[item.id ?? item.itemNo] = "OK";
    }
    setMaterialResults(next);
  };

  const handleSelectApprover = (
    userId: string,
    setName: (n: string) => void,
    setSign: (s: string | null) => void,
    preferStamp = false
  ) => {
    const found = masters.approvers.find((u) => u.id === userId);
    if (!found) return;
    setName(found.fullName);
    const asset = preferStamp
      ? found.stampUrl || found.signatureUrl || null
      : found.signatureUrl || found.stampUrl || null;
    if (asset) {
      setSign(asset);
    }
  };

  const hasTemplateDefaults = useMemo(
    () => (selectedPart?.measurementItems ?? []).some((m) => Boolean(m.defaultValues)),
    [selectedPart]
  );

  const hasAnnealStage = useMemo(
    () =>
      measurementBlocks.some((b) => b.blockName.toUpperCase().includes("ANNEAL")),
    [measurementBlocks]
  );

  const addRevisionRow = () => {
    const nextNum = String(revisionEntries.length + 1).padStart(2, "0");
    const today = todayISO();
    setRevisionEntries((prev) => [
      ...prev,
      {
        sortOrder: prev.length + 1,
        revNo: nextNum,
        revDate: today,
        description: "",
        by: currentUser?.fullName || "QA-QC",
      },
    ]);
  };

  const updateRevisionRow = (
    idx: number,
    field: keyof Pick<PartRevisionDTO, "revNo" | "revDate" | "description" | "by">,
    value: string
  ) => {
    setRevisionEntries((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const removeRevisionRow = (idx: number) => {
    setRevisionEntries((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((row, i) => ({ ...row, sortOrder: i + 1 }))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPart) return;
    setError(null);
    setSaving(true);

    try {
      const payload = {
        partId: selectedPart.id,
        modelCustomer,
        moldNo,
        gradeMaterial,
        cavityCount,
        partWeight1Cav: selectedPart.hasPartWeight ? partWeight1Cav : null,
        partWeightAllCav: selectedPart.hasPartWeight ? partWeightAllCav : null,
        baseAcsResult: selectedPart.hasBaseAcs ? baseAcsResult : null,
        productionDate,
        inspectionDate,
        inspectionTime,
        machineNo,
        shift,
        sampleAs,
        materialLotNo,
        temperature,
        humidity,
        samplingTime,
        remark,
        beforeResultStatus: null,
        beforeResultByName: null,
        beforeResultSign: beforeResultSign || null,
        afterResultStatus: null,
        afterResultByName: null,
        afterResultSign: afterResultSign || null,
        revisionEntries: revisionEntries.map((rv, idx) => ({
          sortOrder: idx + 1,
          revNo: rv.revNo,
          revDate: rv.revDate,
          description: rv.description,
          by: rv.by,
        })),
        inspectedByName,
        inspectedBySign,
        checkedByName,
        checkedBySign,
        approvedByName,
        approvedBySign,
        engPreparedName,
        engPreparedSign,
        engCheckedName,
        engCheckedSign,
        engApprovedName,
        engApprovedSign,
        appearanceResults,
        materialResults,
        measurementValues,
      };

      const url = isEdit && existingRecord ? `/api/inspections/${existingRecord.id}` : "/api/inspections";
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menyimpan Inspection Record");
        setSaving(false);
        return;
      }

      router.push(`/inspections/${data.id}`);
      router.refresh();
    } catch {
      setError("Kesalahan jaringan saat menyimpan data.");
      setSaving(false);
    }
  };

  if (!selectedPart) {
    return (
      <div className="mx-auto max-w-xl p-6 text-center">
        <p className="text-slate-600">
          Belum ada Master Part. Silakan hubungi Admin untuk menambahkan Master Part.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="mx-auto max-w-5xl space-y-5 px-3 py-4 sm:px-4 sm:py-6">
      {/* LIVE STICKY AUTO-JUDGE BAR */}
      <div className="sticky top-14 z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-md backdrop-blur">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-bold text-slate-900">
              {selectedPart.partName}
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-700">
              {selectedPart.partNo}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <span>{cavityCount} Cavity</span>
            <span>•</span>
            <span className="font-semibold text-emerald-700">O: {judgeStats.o}</span>
            <span className="font-semibold text-amber-600">D: {judgeStats.d}</span>
            <span className="font-semibold text-red-600">X: {judgeStats.x}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
              overallResult === "NG"
                ? "bg-red-600 text-white"
                : overallResult === "OK"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-200 text-slate-700"
            }`}
          >
            {overallResult === "NG" ? (
              <XCircle className="h-3.5 w-3.5" />
            ) : overallResult === "OK" ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            RESULT: {overallResult}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="hidden items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60 sm:inline-flex"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Menyimpan..." : "Simpan"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {/* CARD 1: PART SELECTION + MASTER SPEC DROPDOWNS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900">
            1. Pilih Part &amp; Spesifikasi Master
          </h2>
        </div>

        <div className="mb-3">
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Part Name (Master Part) *
          </label>
          <select
            value={selectedPartId}
            disabled={isEdit}
            onChange={(e) => setSelectedPartId(e.target.value)}
            className="w-full rounded-xl border-2 border-blue-200 bg-blue-50/40 px-3.5 py-3 text-sm font-bold text-slate-900 focus:border-blue-500 focus:outline-none disabled:opacity-70"
          >
            {parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.partName} — {p.partNo} ({p.registerNo} | Mold {p.moldNo} | {p.cavityCount} Cav)
              </option>
            ))}
          </select>
        </div>

        {/* Dynamic Dropdowns from Admin Master Data */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Model / Customer (Master)
            </label>
            <select
              value={modelCustomer}
              onChange={(e) => setModelCustomer(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {customerSelectOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Mold No. (Master)
            </label>
            <select
              value={moldNo}
              onChange={(e) => {
                const nextMold = e.target.value;
                setMoldNo(nextMold);
                const found = masters.molds.find((m) => m.moldNo === nextMold);
                if (found?.defaultCavity && !isEdit) {
                  setCavityCount(found.defaultCavity);
                }
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {moldSelectOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Grade Material (Master)
            </label>
            <select
              value={gradeMaterial}
              onChange={(e) => setGradeMaterial(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {gradeSelectOptions.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* CARD 2: ZOOMABLE CHECK POINT DRAWING */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <DrawingViewer
          src={selectedPart.drawingUrl}
          specSrc={selectedPart.specDrawingUrl}
          title={`${selectedPart.partName} (${selectedPart.partNo})`}
        />
      </section>

      {/* CARD 3: DATA PRODUKSI & KONDISI LINGKUNGAN (INCLUDING CAVITY & NUMERIC INSPECTION TIME) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <Thermometer className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900">
            2. Data Produksi &amp; Kondisi Lingkungan
          </h2>
        </div>

        {/* Sample As Big Tap Buttons */}
        <div className="mb-4">
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Sample as *</label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: "START_UP", label: "Start Up" },
                { value: "MASS_PROD", label: "Mass Prod." },
                { value: "END", label: "End" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setSampleAs(opt.value)}
                className={`rounded-xl border-2 py-2.5 text-xs font-bold transition sm:text-sm ${
                  sampleAs === opt.value
                    ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Production Date
            </label>
            <input
              type="date"
              value={productionDate}
              onChange={(e) => setProductionDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Inspection Date
            </label>
            <input
              type="date"
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>

          {/* INSPECTION TIME (FORMAT HH:MM IDENTICAL TO SAMPLING TIME) */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Inspection Time
            </label>
            <input
              type="text"
              value={inspectionTime}
              onChange={(e) => setInspectionTime(e.target.value)}
              placeholder="08:00"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm"
            />
          </div>

          {/* MACHINE NO. DROPDOWN FROM MASTER */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Machine No. (Master)
            </label>
            <select
              value={machineNo}
              onChange={(e) => setMachineNo(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm font-bold text-slate-900"
            >
              <option value="">-- Pilih Mesin --</option>
              {machineSelectOptions.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* CAVITY FIELD RIGHT INSIDE DATA PRODUKSI & KONDISI LINGKUNGAN */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Cavity (Jumlah Cavity)
            </label>
            <div className="flex gap-1.5">
              <select
                value={cavityCount}
                onChange={(e) =>
                  setCavityCount(Math.max(1, Math.min(16, Number(e.target.value) || 4)))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
              >
                {[1, 2, 3, 4, 6, 8, 12, 16].map((n) => (
                  <option key={n} value={n}>
                    {n} Cavity
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Shift</label>
            <div className="grid grid-cols-3 gap-1.5">
              {["1", "2", "3"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setShift(s);
                    setSamplingTime(SHIFT_SAMPLING_TIME[s] ?? "07:30");
                  }}
                  className={`rounded-xl border py-2.5 text-sm font-bold ${
                    shift === s
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-300 bg-white text-slate-700"
                  }`}
                >
                  S{s}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Material Resin Lot No.
            </label>
            <input
              value={materialLotNo}
              onChange={(e) => setMaterialLotNo(e.target.value)}
              placeholder="LOT-2026-XXX"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm font-semibold"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Temperature</label>
            <input
              value={temperature}
              onChange={(e) => setTemperature(e.target.value)}
              placeholder="24.5 °C"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Humidity</label>
            <input
              value={humidity}
              onChange={(e) => setHumidity(e.target.value)}
              placeholder="55 %"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>

          <div className="col-span-2 sm:col-span-1">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Sampling Time</label>
            <input
              type="text"
              value={samplingTime}
              onChange={(e) => setSamplingTime(e.target.value)}
              placeholder="07:30"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm"
            />
          </div>
        </div>
      </section>

      {/* CARD 4: APPEARANCE CHECK (1-TAP OK / NG) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">3. Appearance Check</h2>
          </div>
          <button
            type="button"
            onClick={setAllAppearanceOK}
            className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
          >
            ✓ Set Semua OK
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {selectedPart.appearanceItems.map((item) => {
            const key = item.id ?? item.itemNo;
            const val: CheckStatus = appearanceResults[key] ?? "";
            return (
              <div key={key} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-800">
                    <span className="mr-1.5 inline-block w-5 text-slate-400">{item.itemNo}.</span>
                    {item.item}
                  </div>
                  <div className="pl-6 text-xs text-slate-500">Limit: {item.limit}</div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAppearanceResults((prev) => ({ ...prev, [key]: "OK" }))}
                    className={`min-w-14 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition ${
                      val === "OK"
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-emerald-50"
                    }`}
                  >
                    OK
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppearanceResults((prev) => ({ ...prev, [key]: "NG" }))}
                    className={`min-w-14 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition ${
                      val === "NG"
                        ? "border-red-600 bg-red-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-red-50"
                    }`}
                  >
                    NG
                  </button>
                </div>
              </div>
            );
          })}
          {selectedPart.hasBaseAcs && (
            <div className="flex items-center justify-between gap-3 bg-blue-50/40 px-2 py-2.5">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900">
                  Appearence (Other) — Base ACS
                </div>
                <div className="text-xs text-slate-500">Limit: Base ACS</div>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBaseAcsResult("OK")}
                  className={`min-w-14 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition ${
                    baseAcsResult === "OK"
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-emerald-50"
                  }`}
                >
                  OK
                </button>
                <button
                  type="button"
                  onClick={() => setBaseAcsResult("NG")}
                  className={`min-w-14 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition ${
                    baseAcsResult === "NG"
                      ? "border-red-600 bg-red-600 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-red-50"
                  }`}
                >
                  NG
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* OPTIONAL PART WEIGHT CARD (Gear 0840 & Gear 0870) */}
      {selectedPart.hasPartWeight && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <Ruler className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Part Weight (1 Cav &amp; All Cav / {cavityCount})
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Part Weight — 1 Cav (gr)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={partWeight1Cav}
                onChange={(e) => setPartWeight1Cav(e.target.value)}
                placeholder="Contoh: 2.45 g"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm font-bold"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Part Weight — All Cav (/ {cavityCount}) (gr)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={partWeightAllCav}
                onChange={(e) => setPartWeightAllCav(e.target.value)}
                placeholder="Contoh: 9.80 g"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm font-bold"
              />
            </div>
          </div>
        </section>
      )}

      {/* CARD 5: MATERIAL IDENTIFICATION (1-TAP OK / NG) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">4. Material Identification</h2>
          </div>
          <button
            type="button"
            onClick={setAllMaterialOK}
            className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
          >
            ✓ Set Semua OK
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {selectedPart.materialItems.map((item) => {
            const key = item.id ?? item.itemNo;
            const val: CheckStatus = materialResults[key] ?? "";
            return (
              <div key={key} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-800">
                    <span className="mr-1.5 inline-block w-5 text-slate-400">{item.itemNo}.</span>
                    {item.item}
                  </div>
                  <div className="pl-6 text-xs font-medium text-blue-700">
                    Spec: {item.specification}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMaterialResults((prev) => ({ ...prev, [key]: "OK" }))}
                    className={`min-w-14 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition ${
                      val === "OK"
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-emerald-50"
                    }`}
                  >
                    OK
                  </button>
                  <button
                    type="button"
                    onClick={() => setMaterialResults((prev) => ({ ...prev, [key]: "NG" }))}
                    className={`min-w-14 rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition ${
                      val === "NG"
                        ? "border-red-600 bg-red-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-red-50"
                    }`}
                  >
                    NG
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* CARD 6: MEASUREMENT VALUES PER CAVITY (AUTO-JUDGE O / D / X) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Ruler className="h-5 w-5 text-blue-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                5. Pengukuran Dimensi ({cavityCount} Cavity × n=1, n=2)
              </h2>
              <p className="text-[11px] text-slate-500">
                Auto-Judge: <strong className="text-emerald-700">O</strong> = between spec •{" "}
                <strong className="text-amber-600">D</strong> = limit of spec •{" "}
                <strong className="text-red-600">X</strong> = out of spec (NG)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasTemplateDefaults && (
              <div className="inline-flex items-center gap-1.5">
                <span className="rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-700">
                  Data Default Cav. Aktif (Bisa Diedit)
                </span>
                <button
                  type="button"
                  onClick={() => setMeasurementValues(buildDefaultMeasurementValues(selectedPart))}
                  className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-50"
                >
                  Reset Default
                </button>
              </div>
            )}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMeasureView("cavity")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  measureView === "cavity"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Per Cavity
              </button>
              <button
                type="button"
                onClick={() => setMeasureView("matrix")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  measureView === "matrix"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
                Matriks
              </button>
            </div>
          </div>
        </div>

        {/* MULTI-BLOCK / ANNEAL STAGE SELECTOR (when template has >1 measurement block) */}
        {measurementBlocks.length > 1 && (
          <div className="mb-3 flex gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-1.5">
            {measurementBlocks.map((blk, bIdx) => {
              const hasBlockNG = blk.items.some(
                (it) => judgeMeasurementItem(it, measurementValues, cavityCount) === "NG"
              );
              const hasBlockOK = blk.items.some(
                (it) => judgeMeasurementItem(it, measurementValues, cavityCount) === "OK"
              );
              const active = activeBlockIdx === bIdx;
              return (
                <button
                  key={`${blk.blockOrder}-${blk.blockName}`}
                  type="button"
                  onClick={() => setActiveBlockIdx(bIdx)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                    active
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      hasBlockNG ? "bg-red-500" : hasBlockOK ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  />
                  <span>{blk.blockName}</span>
                  <span className="opacity-70">({blk.items.length})</span>
                </button>
              );
            })}
          </div>
        )}

        {measureView === "cavity" ? (
          <div>
            {/* Dynamic Custom Cavity Tabs */}
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
              {cavityLabels.map((cavLabel, idx) => {
                const cav = idx + 1;
                const health = getCavityHealth(cav);
                const dotColor =
                  health === "ng"
                    ? "bg-red-500"
                    : health === "limit"
                      ? "bg-amber-400"
                      : health === "ok"
                        ? "bg-emerald-500"
                        : "bg-slate-300";
                return (
                  <button
                    key={cav}
                    type="button"
                    onClick={() => setActiveCavity(cav)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                      activeCavity === cav
                        ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${dotColor}`} />
                    {cavLabel}
                  </button>
                );
              })}
            </div>

            {/* Cards for each Measurement Item in Active Block & Active Cavity */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {(currentBlock?.items ?? []).map((item) => {
                const key = item.id ?? item.itemLabel;
                const reading = measurementValues[key]?.[String(activeCavity)] ?? {
                  n1: "",
                  n2: "",
                };
                const code1 = judgeSingleReading(reading.n1, item);
                const code2 = judgeSingleReading(reading.n2, item);
                const itemDecision = judgeMeasurementItem(item, measurementValues, cavityCount);
                const isAttr = item.itemType === "ATTRIBUTE";

                return (
                  <div
                    key={key}
                    className={`rounded-xl border-2 p-3.5 transition ${
                      code1 === "X" || code2 === "X"
                        ? "border-red-300 bg-red-50/40"
                        : code1 === "D" || code2 === "D"
                          ? "border-amber-300 bg-amber-50/30"
                          : "border-slate-200 bg-slate-50/50"
                    }`}
                  >
                    <div className="mb-2.5 flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-slate-900 px-1.5 font-mono text-xs font-extrabold text-white">
                            {item.itemLabel}
                          </span>
                          {item.symbol === "STAR" && (
                            <img
                              src="/images/templates/symbol-star-critical.png"
                              alt="Critical"
                              className="h-4 w-4 object-contain"
                            />
                          )}
                          {item.symbol === "WHEEL" && (
                            <img
                              src="/images/templates/symbol-wheel-special.png"
                              alt="Special"
                              className="h-4 w-4 object-contain"
                            />
                          )}
                          <span className="text-sm font-bold text-slate-900">
                            {item.itemName || `Check Point ${item.itemLabel}`}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600">
                          <span>
                            Basic: <strong className="font-mono">{item.basic}</strong>
                          </span>
                          {!isAttr && (
                            <span>
                              Spec:{" "}
                              <strong className="font-mono text-blue-700">
                                {item.toleranceMin} ~ {item.toleranceMax}
                              </strong>
                            </span>
                          )}
                          <span className="rounded bg-slate-200 px-1.5 py-0.2 font-mono text-[10px] font-bold">
                            {item.instrumentUse} ({item.equipmentNo})
                          </span>
                        </div>
                      </div>

                      {itemDecision && (
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                            itemDecision === "NG"
                              ? "bg-red-600 text-white"
                              : "bg-emerald-600 text-white"
                          }`}
                        >
                          {itemDecision}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {(["n1", "n2"] as const).map((sampleKey, sIdx) => {
                        const rawVal = reading[sampleKey];
                        const code = sampleKey === "n1" ? code1 : code2;
                        return (
                          <div key={sampleKey}>
                            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-500">
                              <span>
                                {cavityLabels[activeCavity - 1] ?? `Cav. ${activeCavity}`} — n={sIdx + 1}
                              </span>
                              {code && (
                                <span
                                  className={`rounded px-1.5 py-0.2 font-mono text-[11px] font-extrabold ${
                                    code === "X"
                                      ? "bg-red-600 text-white"
                                      : code === "D"
                                        ? "bg-amber-500 text-white"
                                        : "bg-emerald-600 text-white"
                                  }`}
                                >
                                  {code}
                                </span>
                              )}
                            </div>

                            {isAttr ? (
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setReading(key, activeCavity, sampleKey, "OK")}
                                  className={`rounded-lg border-2 py-2.5 text-xs font-extrabold ${
                                    rawVal === "OK"
                                      ? "border-emerald-600 bg-emerald-600 text-white"
                                      : "border-slate-300 bg-white text-slate-700"
                                  }`}
                                >
                                  OK (O)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReading(key, activeCavity, sampleKey, "NG")}
                                  className={`rounded-lg border-2 py-2.5 text-xs font-extrabold ${
                                    rawVal === "NG"
                                      ? "border-red-600 bg-red-600 text-white"
                                      : "border-slate-300 bg-white text-slate-700"
                                  }`}
                                >
                                  NG (X)
                                </button>
                              </div>
                            ) : (
                              <input
                                type="text"
                                inputMode="decimal"
                                value={rawVal}
                                onChange={(e) =>
                                  setReading(key, activeCavity, sampleKey, e.target.value)
                                }
                                placeholder={item.basic || "0.00"}
                                className={`w-full rounded-xl border-2 bg-white px-3 py-2.5 font-mono text-base font-bold focus:outline-none ${
                                  code === "X"
                                    ? "border-red-500 text-red-700 focus:border-red-600"
                                    : code === "D"
                                      ? "border-amber-400 text-amber-800 focus:border-amber-500"
                                      : code === "O"
                                        ? "border-emerald-400 text-slate-900 focus:border-emerald-600"
                                        : "border-slate-300 text-slate-900 focus:border-blue-500"
                                }`}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* COMPACT FULL MATRIX VIEW (FITS 1 FRAME!) */
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full table-fixed border-collapse text-center text-[11px]">
              <thead>
                <tr className="bg-slate-100 font-bold text-slate-700">
                  <th className="w-12 border border-slate-200 px-1 py-1.5">Cav</th>
                  <th className="w-8 border border-slate-200 px-1 py-1.5">n</th>
                  {(currentBlock?.items ?? []).map((m) => (
                    <th key={m.id ?? m.itemLabel} className="border border-slate-200 px-1 py-1">
                      <div className="font-mono text-[10px] font-extrabold text-slate-900">
                        {m.itemLabel}
                      </div>
                      <div className="truncate text-[9px] font-normal text-slate-500">
                        {m.itemType === "ATTRIBUTE"
                          ? m.basic
                          : `${m.toleranceMin}~${m.toleranceMax}`}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cavityLabels.map((cavLabel, idx) => {
                  const cav = idx + 1;
                  return (["n1", "n2"] as const).map((sampleKey, sIdx) => (
                    <tr key={`${cav}-${sampleKey}`} className="hover:bg-slate-50">
                      {sIdx === 0 && (
                        <td
                          rowSpan={2}
                          className="border border-slate-200 bg-slate-50 px-1 text-[10px] font-bold text-slate-800"
                        >
                          {cavLabel}
                        </td>
                      )}
                      <td className="border border-slate-200 bg-slate-50/50 px-0.5 text-[10px] font-medium text-slate-500">
                        {sIdx + 1}
                      </td>
                      {(currentBlock?.items ?? []).map((item) => {
                        const key = item.id ?? item.itemLabel;
                        const val = measurementValues[key]?.[String(cav)]?.[sampleKey] ?? "";
                        const code = judgeSingleReading(val, item);
                        return (
                          <td
                            key={key}
                            className={`border border-slate-200 p-0.5 ${
                              code === "X"
                                ? "bg-red-100"
                                : code === "D"
                                  ? "bg-amber-100"
                                  : code === "O"
                                    ? "bg-emerald-50/50"
                                    : ""
                            }`}
                          >
                            {item.itemType === "ATTRIBUTE" ? (
                              <select
                                value={val}
                                onChange={(e) => setReading(key, cav, sampleKey, e.target.value)}
                                className="w-full rounded border border-slate-300 bg-white px-0.5 py-0.5 text-center text-[10px] font-bold"
                              >
                                <option value="">-</option>
                                <option value="OK">OK</option>
                                <option value="NG">NG</option>
                              </select>
                            ) : (
                              <input
                                type="text"
                                inputMode="decimal"
                                value={val}
                                onChange={(e) => setReading(key, cav, sampleKey, e.target.value)}
                                className={`w-full rounded border px-0.5 py-0.5 text-center font-mono text-[10px] font-bold ${
                                  code === "X"
                                    ? "border-red-500 text-red-700"
                                    : "border-slate-300 text-slate-900"
                                }`}
                              />
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ));
                })}
                <tr className="bg-slate-100 font-extrabold">
                  <td colSpan={2} className="border border-slate-200 py-1.5 text-[10px]">
                    Decision
                  </td>
                  {(currentBlock?.items ?? []).map((item) => {
                    const dec = judgeMeasurementItem(item, measurementValues, cavityCount);
                    return (
                      <td
                        key={item.id ?? item.itemLabel}
                        className={`border border-slate-200 py-1.5 text-[10px] ${
                          dec === "NG"
                            ? "bg-red-600 text-white"
                            : dec === "OK"
                              ? "bg-emerald-600 text-white"
                              : "text-slate-400"
                        }`}
                      >
                        {dec || "-"}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* CARD 6B: MANUAL REVISION HISTORY (EDITABLE PER RECORD) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-blue-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                6. Revision History (Isi / Edit Manual)
              </h2>
              <p className="text-xs text-slate-500">
                Otomatis terisi dari Master Part. Tambah, ubah, atau hapus baris sesuai revisi terbaru agar langsung tercetak pada tabel REVISION di Report.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={addRevisionRow}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Revision
          </button>
        </div>

        {revisionEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
            Belum ada baris Revision. Klik <strong>+ Tambah Revision</strong> untuk menambahkan secara manual.
          </div>
        ) : (
          <div className="space-y-2.5">
            {revisionEntries.map((rev, idx) => (
              <div
                key={`rev-edit-${idx}`}
                className="grid grid-cols-12 items-end gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
              >
                <div className="col-span-3 sm:col-span-2">
                  <label className="mb-0.5 block text-[10px] font-bold text-slate-500">No</label>
                  <input
                    type="text"
                    value={rev.revNo}
                    onChange={(e) => updateRevisionRow(idx, "revNo", e.target.value)}
                    placeholder="01"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="col-span-5 sm:col-span-3">
                  <label className="mb-0.5 block text-[10px] font-bold text-slate-500">Date</label>
                  <input
                    type="text"
                    value={rev.revDate}
                    onChange={(e) => updateRevisionRow(idx, "revDate", e.target.value)}
                    placeholder="10-Dec-26 / 2026-12-10"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="mb-0.5 block text-[10px] font-bold text-slate-500">By</label>
                  <input
                    type="text"
                    value={rev.by}
                    onChange={(e) => updateRevisionRow(idx, "by", e.target.value)}
                    placeholder="Eng / QA-QC"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="col-span-10 sm:col-span-4">
                  <label className="mb-0.5 block text-[10px] font-bold text-slate-500">
                    Description
                  </label>
                  <input
                    type="text"
                    value={rev.description}
                    onChange={(e) => updateRevisionRow(idx, "description", e.target.value)}
                    placeholder="Keterangan perubahan revisi..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="col-span-2 flex justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => removeRevisionRow(idx)}
                    title="Hapus baris revisi"
                    className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* CARD 6C: MASTER STEMPEL VISUAL PICKER FOR RESULT (IMAGE ONLY — NO USER NAME) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Stamp className="h-5 w-5 text-blue-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                7. Stempel Kolom Result{" "}
                {hasAnnealStage ? "(BEFORE ANNEAL & AFTER ANNEAL)" : "(Hanya Gambar Stempel)"}
              </h2>
              <p className="text-xs text-slate-500">
                Pilih gambar stempel dari Master Stempel. Kotak Result di Report (Web, PDF &amp; Excel) hanya menampilkan gambar stempel tanpa nama user atau teks tambahan.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!hasAnnealStage && (
              <button
                type="button"
                onClick={() => setShowAfterStagePicker((v) => !v)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                  showAfterStagePicker
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {showAfterStagePicker ? "Mode Before & After Aktif" : "+ Pisahkan Before & After"}
              </button>
            )}
            {currentUser?.role === "Admin" && (
              <Link
                href="/admin/masters?tab=stamps"
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100"
              >
                Kelola Master Stempel
              </Link>
            )}
          </div>
        </div>

        {masters.stamps.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/50 p-5 text-center text-xs text-amber-900">
            <p className="font-bold">Belum ada gambar stempel di Master Stempel.</p>
            <p className="mt-1 text-amber-800">
              Admin dapat mengunggah gambar stempel (OK, NG, PASSED, HOLD, dll.) melalui menu{" "}
              <strong>Master Data &rarr; Master Stempel</strong>.
            </p>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 gap-4 ${
              hasAnnealStage || showAfterStagePicker ? "md:grid-cols-2" : ""
            }`}
          >
            {/* PRIMARY / BEFORE RESULT STAMP PICKER */}
            <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/25 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-md bg-blue-700 px-2.5 py-0.5 text-xs font-extrabold text-white">
                  {hasAnnealStage
                    ? "BEFORE ANNEAL"
                    : showAfterStagePicker
                      ? "BEFORE"
                      : "RESULT (UTAMA)"}
                </span>
                {beforeResultSign && (
                  <button
                    type="button"
                    onClick={() => setBeforeResultSign(null)}
                    className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50"
                  >
                    Hapus Stempel
                  </button>
                )}
              </div>

              {/* Preview Box (Exact Stamp-Only Result) */}
              <div className="flex h-20 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white p-2">
                {beforeResultSign ? (
                  <img
                    src={beforeResultSign}
                    alt="Preview Stempel Result"
                    className="max-h-16 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-xs italic text-slate-400">
                    Ketuk salah satu gambar stempel di bawah
                  </span>
                )}
              </div>

              {/* Visual Stamp Grid */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {masters.stamps.map((st) => {
                  const selected = beforeResultSign === st.imageUrl;
                  return (
                    <button
                      key={`bef-st-${st.id}`}
                      type="button"
                      onClick={() => setBeforeResultSign(selected ? null : st.imageUrl)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border-2 p-2 transition ${
                        selected
                          ? "border-blue-600 bg-blue-50 ring-2 ring-blue-500/30"
                          : "border-slate-200 bg-white hover:border-blue-300"
                      }`}
                    >
                      <div className="flex h-12 w-full items-center justify-center rounded-lg bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:10px_10px] p-1">
                        <img
                          src={st.imageUrl}
                          alt={st.label}
                          className="max-h-10 max-w-full object-contain"
                        />
                      </div>
                      <span className="truncate text-[11px] font-extrabold text-slate-800">
                        {st.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AFTER RESULT STAMP PICKER (for Anneal templates or split Before/After mode) */}
            {(hasAnnealStage || showAfterStagePicker) && (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/25 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-emerald-700 px-2.5 py-0.5 text-xs font-extrabold text-white">
                    {hasAnnealStage ? "AFTER ANNEAL" : "AFTER"}
                  </span>
                  {afterResultSign && (
                    <button
                      type="button"
                      onClick={() => setAfterResultSign(null)}
                      className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50"
                    >
                      Hapus Stempel
                    </button>
                  )}
                </div>

                <div className="flex h-20 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white p-2">
                  {afterResultSign ? (
                    <img
                      src={afterResultSign}
                      alt="Preview Stempel After"
                      className="max-h-16 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs italic text-slate-400">
                      Ketuk salah satu gambar stempel di bawah
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {masters.stamps.map((st) => {
                    const selected = afterResultSign === st.imageUrl;
                    return (
                      <button
                        key={`aft-st-${st.id}`}
                        type="button"
                        onClick={() => setAfterResultSign(selected ? null : st.imageUrl)}
                        className={`flex flex-col items-center gap-1.5 rounded-xl border-2 p-2 transition ${
                          selected
                            ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/30"
                            : "border-slate-200 bg-white hover:border-emerald-300"
                        }`}
                      >
                        <div className="flex h-12 w-full items-center justify-center rounded-lg bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:10px_10px] p-1">
                          <img
                            src={st.imageUrl}
                            alt={st.label}
                            className="max-h-10 max-w-full object-contain"
                          />
                        </div>
                        <span className="truncate text-[11px] font-extrabold text-slate-800">
                          {st.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* CARD 7: REMARK & APPROVER DROPDOWNS + DIGITAL SIGNATURES */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <PenTool className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900">
            8. Catatan (Remark) &amp; Approval (Master User + Digital Signature)
          </h2>
        </div>

        <div className="mb-4">
          <label className="mb-1 block text-xs font-semibold text-slate-600">Remark</label>
          <textarea
            rows={2}
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            placeholder="Catatan tambahan hasil inspeksi, kondisi mold, atau tindak lanjut NG..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {/* Inspected by */}
          <div className="space-y-2">
            <div className="flex gap-1.5">
              <select
                defaultValue=""
                onChange={(e) =>
                  handleSelectApprover(e.target.value, setInspectedByName, setInspectedBySign)
                }
                className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-blue-50/50 px-2.5 py-2 text-xs font-bold text-slate-800"
              >
                <option value="">-- Pilih Inspected by (Master) --</option>
                {inspectorOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} {u.position ? `(${u.position})` : ""}
                  </option>
                ))}
              </select>
              {currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    setInspectedByName(currentUser.fullName);
                    if (currentUser.signatureUrl || currentUser.stampUrl) {
                      setInspectedBySign(currentUser.signatureUrl || currentUser.stampUrl || null);
                    }
                  }}
                  title="Isi otomatis dengan TTD akun login"
                  className="shrink-0 rounded-lg border border-blue-300 bg-white px-2 text-[11px] font-bold text-blue-700 hover:bg-blue-50"
                >
                  Saya
                </button>
              )}
            </div>
            <SignaturePad
              label="Inspected by"
              nameValue={inspectedByName}
              signValue={inspectedBySign}
              onNameChange={setInspectedByName}
              onSignChange={setInspectedBySign}
            />
          </div>

          {/* Checked by */}
          <div className="space-y-2">
            <div className="flex gap-1.5">
              <select
                defaultValue=""
                onChange={(e) =>
                  handleSelectApprover(e.target.value, setCheckedByName, setCheckedBySign)
                }
                className="min-w-0 flex-1 rounded-lg border border-purple-200 bg-purple-50/50 px-2.5 py-2 text-xs font-bold text-slate-800"
              >
                <option value="">-- Pilih Checked by (Master) --</option>
                {checkerOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} {u.position ? `(${u.position})` : ""}
                  </option>
                ))}
              </select>
              {currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    setCheckedByName(currentUser.fullName);
                    if (currentUser.signatureUrl || currentUser.stampUrl) {
                      setCheckedBySign(currentUser.signatureUrl || currentUser.stampUrl || null);
                    }
                  }}
                  title="Isi otomatis dengan TTD akun login"
                  className="shrink-0 rounded-lg border border-purple-300 bg-white px-2 text-[11px] font-bold text-purple-700 hover:bg-purple-50"
                >
                  Saya
                </button>
              )}
            </div>
            <SignaturePad
              label="Checked by"
              nameValue={checkedByName}
              signValue={checkedBySign}
              onNameChange={setCheckedByName}
              onSignChange={setCheckedBySign}
            />
          </div>

          {/* Approved by */}
          <div className="space-y-2">
            <div className="flex gap-1.5">
              <select
                defaultValue=""
                onChange={(e) =>
                  handleSelectApprover(e.target.value, setApprovedByName, setApprovedBySign)
                }
                className="min-w-0 flex-1 rounded-lg border border-emerald-200 bg-emerald-50/50 px-2.5 py-2 text-xs font-bold text-slate-800"
              >
                <option value="">-- Pilih Approved by (Master) --</option>
                {approverOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} {u.position ? `(${u.position})` : ""}
                  </option>
                ))}
              </select>
              {currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    setApprovedByName(currentUser.fullName);
                    if (currentUser.signatureUrl || currentUser.stampUrl) {
                      setApprovedBySign(currentUser.signatureUrl || currentUser.stampUrl || null);
                    }
                  }}
                  title="Isi otomatis dengan TTD akun login"
                  className="shrink-0 rounded-lg border border-emerald-300 bg-white px-2 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50"
                >
                  Saya
                </button>
              )}
            </div>
            <SignaturePad
              label="Approved by"
              nameValue={approvedByName}
              signValue={approvedBySign}
              onNameChange={setApprovedByName}
              onSignChange={setApprovedBySign}
            />
          </div>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setShowEngSign((v) => !v)}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            {showEngSign
              ? "− Sembunyikan Tanda Tangan Engineering Department (Footer)"
              : "+ Edit Tanda Tangan Engineering Department (Prepared / Checked / Approved)"}
          </button>

          {showEngSign && (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
              <SignaturePad
                label="Prepared (Eng)"
                nameValue={engPreparedName}
                signValue={engPreparedSign}
                onNameChange={setEngPreparedName}
                onSignChange={setEngPreparedSign}
                compact
              />
              <SignaturePad
                label="Checked (Eng)"
                nameValue={engCheckedName}
                signValue={engCheckedSign}
                onNameChange={setEngCheckedName}
                onSignChange={setEngCheckedSign}
                compact
              />
              <SignaturePad
                label="Approved (Eng)"
                nameValue={engApprovedName}
                signValue={engApprovedSign}
                onNameChange={setEngApprovedName}
                onSignChange={setEngApprovedSign}
                compact
              />
            </div>
          )}
        </div>
      </section>

      {/* SUBMIT FOOTER */}
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 sm:w-auto"
        >
          <Save className="h-5 w-5" />
          {saving ? "Menyimpan Record..." : "Simpan & Buka Report A4 Portrait"}
        </button>
      </div>
    </form>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Eye,
  Grid,
  Layers,
  PenTool,
  Ruler,
  Save,
  Smartphone,
  Thermometer,
  XCircle,
} from "lucide-react";
import {
  CheckStatus,
  ChecklistResultsMap,
  InspectionRecordDTO,
  MeasurementValuesMap,
  PartTemplateDTO,
  SampleAsType,
} from "@/lib/types";
import {
  computeOverallResult,
  judgeMeasurementItem,
  judgeSingleReading,
} from "@/lib/autoJudge";
import DrawingViewer from "./DrawingViewer";
import SignaturePad from "./SignaturePad";

interface InspectionInputFormProps {
  parts: PartTemplateDTO[];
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

function nowTimeHM() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export default function InspectionInputForm({
  parts,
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

  // Daily production & environment info
  const [productionDate, setProductionDate] = useState(
    existingRecord?.productionDate ?? todayISO()
  );
  const [inspectionDate, setInspectionDate] = useState(
    existingRecord?.inspectionDate ?? todayISO()
  );
  const [inspectionTime, setInspectionTime] = useState(
    existingRecord?.inspectionTime ?? nowTimeHM()
  );
  const [machineNo, setMachineNo] = useState(existingRecord?.machineNo ?? "");
  const [shift, setShift] = useState(existingRecord?.shift ?? "1");
  const [sampleAs, setSampleAs] = useState<SampleAsType>(
    (existingRecord?.sampleAs as SampleAsType) ?? "MASS_PROD"
  );
  const [materialLotNo, setMaterialLotNo] = useState(existingRecord?.materialLotNo ?? "");
  const [temperature, setTemperature] = useState(existingRecord?.temperature ?? "24.5 °C");
  const [humidity, setHumidity] = useState(existingRecord?.humidity ?? "55 %");
  const [samplingTime, setSamplingTime] = useState(existingRecord?.samplingTime ?? nowTimeHM());
  const [remark, setRemark] = useState(existingRecord?.remark ?? "");

  // Checklists & Measurements
  const [appearanceResults, setAppearanceResults] = useState<ChecklistResultsMap>(
    existingRecord?.appearanceResults ?? {}
  );
  const [materialResults, setMaterialResults] = useState<ChecklistResultsMap>(
    existingRecord?.materialResults ?? {}
  );
  const [measurementValues, setMeasurementValues] = useState<MeasurementValuesMap>(
    existingRecord?.measurementValues ?? {}
  );

  // UI view state for measurements
  const [activeCavity, setActiveCavity] = useState<number>(1);
  const [measureView, setMeasureView] = useState<"cavity" | "matrix">("cavity");

  // Signatures
  const [inspectedByName, setInspectedByName] = useState(existingRecord?.inspectedByName ?? "");
  const [inspectedBySign, setInspectedBySign] = useState<string | null>(
    existingRecord?.inspectedBySign ?? null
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

  // Reset part-dependent fields when switching part in create mode
  useEffect(() => {
    if (!isEdit && selectedPart) {
      setActiveCavity(1);
      setAppearanceResults({});
      setMaterialResults({});
      setMeasurementValues({});
      setEngPreparedName(selectedPart.engPreparedName ?? "");
      setEngPreparedSign(selectedPart.engPreparedSign ?? null);
      setEngCheckedName(selectedPart.engCheckedName ?? "");
      setEngCheckedSign(selectedPart.engCheckedSign ?? null);
      setEngApprovedName(selectedPart.engApprovedName ?? "");
      setEngApprovedSign(selectedPart.engApprovedSign ?? null);
    }
  }, [selectedPartId, isEdit, selectedPart]);

  // Live Auto-Judge calculations
  const overallResult = useMemo(() => {
    if (!selectedPart) return "PENDING";
    return computeOverallResult({
      appearanceItems: selectedPart.appearanceItems,
      materialItems: selectedPart.materialItems,
      measurementItems: selectedPart.measurementItems,
      cavityCount: selectedPart.cavityCount,
      appearanceResults,
      materialResults,
      measurementValues,
    });
  }, [selectedPart, appearanceResults, materialResults, measurementValues]);

  const judgeStats = useMemo(() => {
    let o = 0;
    let d = 0;
    let x = 0;
    if (!selectedPart) return { o, d, x };
    for (const item of selectedPart.measurementItems) {
      const key = item.id ?? item.itemLabel;
      for (let c = 1; c <= selectedPart.cavityCount; c++) {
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
  }, [selectedPart, measurementValues]);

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPart) return;
    setError(null);
    setSaving(true);

    try {
      const payload = {
        partId: selectedPart.id,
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
          Belum ada Master Part. Silakan buat Master Part terlebih dahulu di menu Admin.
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
            <span>{selectedPart.cavityCount} Cavity</span>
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

      {/* CARD 1: PART SELECTION */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900">1. Pilih Part (Master Template)</h2>
        </div>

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

        {/* Auto-filled Standard Metadata Pills */}
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-4">
          <div>
            <div className="text-[10px] uppercase text-slate-400">Register No.</div>
            <div className="font-mono font-bold text-slate-800">{selectedPart.registerNo}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Mold No.</div>
            <div className="font-mono font-bold text-slate-800">{selectedPart.moldNo}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Material / Color</div>
            <div className="font-semibold text-slate-800">
              {selectedPart.gradeMaterial} ({selectedPart.color})
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Model / Customer</div>
            <div className="font-semibold text-slate-800">{selectedPart.modelCustomer}</div>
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

      {/* CARD 3: DATA HARIAN & KONDISI LINGKUNGAN */}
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
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Inspection Time
            </label>
            <input
              type="time"
              value={inspectionTime}
              onChange={(e) => setInspectionTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Machine No.</label>
            <input
              value={machineNo}
              onChange={(e) => setMachineNo(e.target.value)}
              placeholder="INJ-12 (150T)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Shift</label>
            <div className="grid grid-cols-3 gap-1.5">
              {["1", "2", "3"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setShift(s)}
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
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Sampling Time</label>
            <input
              type="time"
              value={samplingTime}
              onChange={(e) => setSamplingTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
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
              <div
                key={key}
                className="flex items-center justify-between gap-3 py-2.5"
              >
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
                    onClick={() =>
                      setAppearanceResults((prev) => ({ ...prev, [key]: "OK" }))
                    }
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
                    onClick={() =>
                      setAppearanceResults((prev) => ({ ...prev, [key]: "NG" }))
                    }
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
                    onClick={() =>
                      setMaterialResults((prev) => ({ ...prev, [key]: "OK" }))
                    }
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
                    onClick={() =>
                      setMaterialResults((prev) => ({ ...prev, [key]: "NG" }))
                    }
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
                5. Pengukuran Dimensi ({selectedPart.cavityCount} Cavity × n=1, n=2)
              </h2>
              <p className="text-[11px] text-slate-500">
                Auto-Judge: <strong className="text-emerald-700">O</strong> = between spec •{" "}
                <strong className="text-amber-600">D</strong> = limit of spec •{" "}
                <strong className="text-red-600">X</strong> = out of spec (NG)
              </p>
            </div>
          </div>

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

        {measureView === "cavity" ? (
          <div>
            {/* Cavity Tabs */}
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
              {Array.from({ length: selectedPart.cavityCount }, (_, i) => i + 1).map((cav) => {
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
                    className={`inline-flex shrink-0 items-center gap-2 rounded-xl border-2 px-4 py-2 text-sm font-bold transition ${
                      activeCavity === cav
                        ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${dotColor}`} />
                    Cav. {cav}
                  </button>
                );
              })}
            </div>

            {/* Cards for each Measurement Item in Active Cavity */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {selectedPart.measurementItems.map((item) => {
                const key = item.id ?? item.itemLabel;
                const reading = measurementValues[key]?.[String(activeCavity)] ?? {
                  n1: "",
                  n2: "",
                };
                const code1 = judgeSingleReading(reading.n1, item);
                const code2 = judgeSingleReading(reading.n2, item);
                const itemDecision = judgeMeasurementItem(
                  item,
                  measurementValues,
                  selectedPart.cavityCount
                );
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

                    {/* Sample n=1 & n=2 Inputs */}
                    <div className="grid grid-cols-2 gap-2.5">
                      {(["n1", "n2"] as const).map((sampleKey, sIdx) => {
                        const rawVal = reading[sampleKey];
                        const code = sampleKey === "n1" ? code1 : code2;
                        return (
                          <div key={sampleKey}>
                            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-500">
                              <span>
                                Cav.{activeCavity} — n={sIdx + 1}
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
          /* FULL MATRIX DESKTOP VIEW */
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[780px] border-collapse text-center text-xs">
              <thead>
                <tr className="bg-slate-100 font-bold text-slate-700">
                  <th className="border border-slate-200 px-2 py-2">Cavity</th>
                  <th className="border border-slate-200 px-2 py-2">n</th>
                  {selectedPart.measurementItems.map((m) => (
                    <th key={m.id ?? m.itemLabel} className="border border-slate-200 px-2 py-1.5">
                      <div className="font-mono text-xs font-extrabold text-slate-900">
                        {m.itemLabel}
                      </div>
                      <div className="text-[10px] font-normal text-slate-500">
                        {m.itemType === "ATTRIBUTE"
                          ? m.basic
                          : `${m.toleranceMin}~${m.toleranceMax}`}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: selectedPart.cavityCount }, (_, idx) => idx + 1).map((cav) =>
                  (["n1", "n2"] as const).map((sampleKey, sIdx) => (
                    <tr key={`${cav}-${sampleKey}`} className="hover:bg-slate-50">
                      {sIdx === 0 && (
                        <td
                          rowSpan={2}
                          className="border border-slate-200 bg-slate-50 px-2 font-bold text-slate-800"
                        >
                          Cav. {cav}
                        </td>
                      )}
                      <td className="border border-slate-200 bg-slate-50/50 px-1.5 text-[11px] font-medium text-slate-500">
                        n={sIdx + 1}
                      </td>
                      {selectedPart.measurementItems.map((item) => {
                        const key = item.id ?? item.itemLabel;
                        const val = measurementValues[key]?.[String(cav)]?.[sampleKey] ?? "";
                        const code = judgeSingleReading(val, item);
                        return (
                          <td
                            key={key}
                            className={`border border-slate-200 p-1 ${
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
                                className="w-full rounded border border-slate-300 bg-white px-1 py-1 text-center text-xs font-bold"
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
                                className={`w-16 rounded border px-1 py-1 text-center font-mono text-xs font-bold ${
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
                  ))
                )}
                <tr className="bg-slate-100 font-extrabold">
                  <td colSpan={2} className="border border-slate-200 py-2">
                    Decision
                  </td>
                  {selectedPart.measurementItems.map((item) => {
                    const dec = judgeMeasurementItem(
                      item,
                      measurementValues,
                      selectedPart.cavityCount
                    );
                    return (
                      <td
                        key={item.id ?? item.itemLabel}
                        className={`border border-slate-200 py-2 ${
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

      {/* CARD 7: REMARK & DIGITAL SIGNATURES */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <PenTool className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900">
            6. Catatan (Remark) &amp; Digital Signature / Approval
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
          <SignaturePad
            label="Inspected by"
            nameValue={inspectedByName}
            signValue={inspectedBySign}
            onNameChange={setInspectedByName}
            onSignChange={setInspectedBySign}
          />
          <SignaturePad
            label="Checked by"
            nameValue={checkedByName}
            signValue={checkedBySign}
            onNameChange={setCheckedByName}
            onSignChange={setCheckedBySign}
          />
          <SignaturePad
            label="Approved by"
            nameValue={approvedByName}
            signValue={approvedBySign}
            onNameChange={setApprovedByName}
            onSignChange={setApprovedBySign}
          />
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
          {saving ? "Menyimpan Record..." : "Simpan & Buka Report A4 Landscape"}
        </button>
      </div>
    </form>
  );
}

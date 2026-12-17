export type CheckStatus = "OK" | "NG" | "";
export type JudgeCode = "O" | "D" | "X" | "";
export type SampleAsType = "START_UP" | "MASS_PROD" | "END";
export type MeasurementItemType = "NUMERIC" | "ATTRIBUTE";
export type CharacteristicSymbol = "STAR" | "WHEEL" | "";

export interface AppearanceItemDTO {
  id?: string;
  sortOrder: number;
  itemNo: string;
  item: string;
  limit: string;
}

export interface MaterialItemDTO {
  id?: string;
  sortOrder: number;
  itemNo: string;
  item: string;
  specification: string;
}

export interface PartRevisionDTO {
  id?: string;
  sortOrder: number;
  revNo: string;
  revDate: string;
  description: string;
  by: string;
}

export interface MeasurementItemDTO {
  id?: string;
  sortOrder: number;
  blockOrder?: number;
  blockName?: string;
  itemLabel: string;
  itemName?: string | null;
  symbol?: CharacteristicSymbol | string | null;
  itemType: MeasurementItemType | string;
  basic: string;
  tolUpper?: string | null;
  tolLower?: string | null;
  toleranceMax: string;
  toleranceMin: string;
  instrumentUse: string;
  equipmentNo: string;
  defaultValues?: string | Record<string, CavitySampleValue> | null;
}

export interface PartTemplateDTO {
  id: string;
  registerNo: string;
  revisionNo: string;
  effectiveDate: string;
  partName: string;
  folderGroup?: string | null;
  partNo: string;
  gradeMaterial: string;
  color: string;
  modelCustomer: string;
  moldNo: string;
  cavityCount: number;
  cavityLabels?: string[] | string | null;
  hasPartWeight?: boolean;
  hasBaseAcs?: boolean;
  defaultRemark?: string | null;
  logoUrl?: string | null;
  drawingUrl: string | null;
  specDrawingUrl?: string | null;
  docNo: string;
  docRevisionNo: string;
  docEffectiveDate: string;
  engPreparedName: string | null;
  engPreparedSign: string | null;
  engCheckedName: string | null;
  engCheckedSign: string | null;
  engApprovedName: string | null;
  engApprovedSign: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  appearanceItems: AppearanceItemDTO[];
  materialItems: MaterialItemDTO[];
  revisions: PartRevisionDTO[];
  measurementItems: MeasurementItemDTO[];
  _count?: {
    inspections: number;
  };
}

export interface CavitySampleValue {
  n1: string;
  n2: string;
}

export type MeasurementValuesMap = Record<string, Record<string, CavitySampleValue>>;
export type ChecklistResultsMap = Record<string, CheckStatus>;

export interface UserDTO {
  id: string;
  fullName: string;
  username: string;
  role: "Admin" | "User" | string;
  position?: string | null;
  canInspect: boolean;
  canCheck: boolean;
  canApprove: boolean;
  signatureUrl?: string | null;
  stampUrl?: string | null;
  stampText?: string | null;
  isActive: boolean;
}

export interface ReportSettingDTO {
  printScale: number;      // 80 - 120 (%)
  marginTop: number;       // mm
  marginBottom: number;    // mm
  marginLeft: number;      // mm
  marginRight: number;     // mm
  drawingHeightMm: number; // mm (40 - 140)
  tableFontSize: number;   // px (5.5 - 10.5)
  rowHeightPx: number;     // px (12 - 28)
  checkedColWidth: number; // % per Checked/Approved col (8 - 18)
}

export interface MasterMaterialDTO {
  id: string;
  materialName: string;
  grade: string;
  color: string;
  mixingRatio: string;
}

export interface MasterCustomerDTO {
  id: string;
  name: string;
  code?: string | null;
}

export interface MasterMoldDTO {
  id: string;
  moldNo: string;
  description?: string | null;
  defaultCavity: number;
}

export interface MasterGradeDTO {
  id: string;
  gradeName: string;
  resinType?: string | null;
}

export interface MasterMachineDTO {
  id: string;
  machineNo: string;
  tonnage?: string | null;
  location?: string | null;
}

export interface MasterStampDTO {
  id: string;
  label: string;
  imageUrl: string;
  category?: string | null;
  isActive: boolean;
}

export interface MasterBundleDTO {
  materials: MasterMaterialDTO[];
  customers: MasterCustomerDTO[];
  molds: MasterMoldDTO[];
  grades: MasterGradeDTO[];
  machines: MasterMachineDTO[];
  stamps: MasterStampDTO[];
  approvers: UserDTO[];
}

export interface InspectionRecordDTO {
  id: string;
  partId: string;
  part?: PartTemplateDTO;
  modelCustomer?: string | null;
  moldNo?: string | null;
  gradeMaterial?: string | null;
  cavityCount?: number | null;
  partWeight1Cav?: string | null;
  partWeightAllCav?: string | null;
  baseAcsResult?: string | null;
  productionDate: string;
  inspectionDate: string;
  inspectionTime: string;
  machineNo: string;
  shift: string;
  sampleAs: SampleAsType | string;
  materialLotNo: string;
  temperature: string;
  humidity: string;
  samplingTime: string;
  remark: string | null;
  overallResult: "OK" | "NG" | "PENDING" | string;
  beforeResultStatus?: string | null;
  beforeResultSign?: string | null;
  beforeResultByName?: string | null;
  afterResultStatus?: string | null;
  afterResultSign?: string | null;
  afterResultByName?: string | null;
  revisionEntries?: PartRevisionDTO[] | null;
  inspectedByName: string | null;
  inspectedBySign: string | null;
  checkedByName: string | null;
  checkedBySign: string | null;
  approvedByName: string | null;
  approvedBySign: string | null;
  engPreparedName: string | null;
  engPreparedSign: string | null;
  engCheckedName: string | null;
  engCheckedSign: string | null;
  engApprovedName: string | null;
  engApprovedSign: string | null;
  appearanceResults: ChecklistResultsMap;
  materialResults: ChecklistResultsMap;
  measurementValues: MeasurementValuesMap;
  createdAt?: string;
  updatedAt?: string;
}

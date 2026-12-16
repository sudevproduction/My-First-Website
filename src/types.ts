export type Language = 'en' | 'hi';

export type UserRole = 'MD' | 'CEO' | 'OMH' | 'HO' | 'PI' | 'PO' | 'VO' | 'STAFF';

export type AppView =
  | 'login'
  | 'om-dashboard'
  | 'site-dashboard'
  | 'oht-tracker'
  | 'pump-details'
  | 'ho-ra-bills'
  | 'ra-bill-editor'
  | 'site-staff-hrms'
  | 'hrms-attendance'
  | 'salary-leave'
  | 'face-checkin'
  | 'maintenance'
  | 'problem-tracker'
  | 'export-center'
  | 'user-devices'
  | 'pump-operator-form'
  | 'valve-operator-form'
  | 'portal-selector'
  | 'project-site';

export type ProblemCategory =
  | 'OHTs'
  | 'OHMBR'
  | 'IPS'
  | 'Pumps'
  | 'Motors'
  | 'Staff'
  | 'Maintenance'
  | 'SCADA'
  | 'Vehicles';

export type StatusTone = 'success' | 'warning' | 'critical' | 'accent' | 'neutral';

export type AssetCategory = 'IPS' | 'OHMBR' | 'OHT' | 'SUMP' | 'Intake' | 'WTP';

export type EmployeeCategory =
  | 'Plant Incharge'
  | 'Supervisor'
  | 'Pump Operator'
  | 'Valve Operator'
  | 'Electrician'
  | 'Fitter'
  | 'Helper'
  | 'Technician'
  | 'Other Staff';

export interface AssetRecord {
  id: string;
  name: string;
  siteId: string;
  category: AssetCategory;
  location: string;
  zone?: string;
  capacity?: string;
  operatingZones?: string[];
  pumpSummary?: string;
  status: 'Active' | 'Idle' | 'Breakdown' | 'Archived';
  assignedOperatorCode?: string;
  assignedOperatorName?: string;
  assignedOperatorCodes?: string[];
  assignedOperatorNames?: string[];
  meterId?: string;
  createdAt: string;
  archived?: boolean;
}

export interface SiteEmployee {
  id: string;
  username?: string;
  siteId: string;
  name: string;
  category: EmployeeCategory;
  designation?: string;
  mobile?: string;
  dateOfJoining?: string;
  workLocation?: string;
  zone?: string;
  additionalRole?: string;
  additionalAssignments?: string[];
  salaryMonthly?: number | null;
  paymentMode?: 'Bank' | 'Cash';
  bankAccountDetails?: string;
  flags?: string[];
  mustChangePassword?: boolean;
  status: 'Active' | 'Inactive' | 'Archived';
  assignedAssetId?: string;
  dutyNote?: string;
  photoDataUrl?: string;
  createdAt: string;
}

export interface PortalUser {
  id: string;
  username?: string;
  name: string;
  initials: string;
  role: UserRole;
  roleLabel: string;
  designation?: string;
  scopeLabel: string;
  siteId?: string;
  status: 'Active' | 'Inactive';
  mustChangePassword?: boolean;
  defaultPasswordFlag?: boolean;
  photoDataUrl?: string;
  lastLogin: string;
}

export interface DamehdiImportSummary {
  siteId: string;
  siteName: string;
  importedAt: string;
  sourceRows: number;
  uniqueEmployees: number;
  mergedAccounts: string[];
  categoryCounts: {
    plantIncharge: number;
    supervisor: number;
    pumpOperator: number;
    valveOperator: number;
    otherStaff: number;
  };
  infrastructureCounts: {
    intakeWells: number;
    wtps: number;
    mbrs: number;
    sumps: number;
    ipsStations: number;
    ohts: number;
    pumps: number;
  };
  flaggedCounts: {
    defaultPasswordRequired: number;
    missingMobile: number;
    duplicateMobile: number;
    salaryPending: number;
    needsVerification: number;
  };
  duplicateUsernamesResolved: string[];
}

export interface SiteInfo {
  id: string;
  name: string;
  group: 'Rewa' | 'Independent';
  cap: string;
  capMld: number;
  incharge: string;
  staff: number;
  presentToday: number;
  ohtCount: number;
  ohtSubmitted: number;
  ohmbrCount: number;
  ipsCount: number;
  pumpsCount: number;
  motorsCount: number;
  kwh: string;
  kwhNum: number;
  status: 'Running' | 'Pending' | 'Breakdown';
  statusType: StatusTone;
  archived?: boolean;
  subUnits?: { name: string; capacity: string; treatedToday: string; status: string }[];
}

export interface OhtReadingHistory {
  dateShift: string;
  prevKl: number;
  currKl: number | null;
  netFlowKl: number | null;
  submittedBy: string;
  submittedByName?: string;
  photoStatus: 'PHOTO SUBMITTED' | 'PHOTO NOT SUBMITTED';
  photoFilename?: string;
  remarks?: string;
}

export interface OhtRecord {
  id: string;
  siteId: string;
  zone: string;
  operatorCode: string;
  operatorName: string;
  operatorCodes?: string[];
  operatorNames?: string[];
  meterId: string;
  minMaxFlow: string;
  currentReading: number | null;
  prevReading: number;
  lastSubmitted: string;
  photoStatus: 'PHOTO SUBMITTED' | 'PHOTO NOT SUBMITTED';
  photoFilename?: string;
  photoDataUrl?: string;
  history: OhtReadingHistory[];
}

export interface PumpRecord {
  id: string;
  siteId: string;
  station: string;
  parentUnit?: string;
  zone?: string;
  dutyStatus?: 'Working' | 'Standby';
  pumpName: string;
  spec: string;
  meterId: string;
  operatorCode: string;
  operatorName: string;
  operatorCodes?: string[];
  operatorNames?: string[];
  status: 'Running' | 'Idle' | 'Breakdown' | 'Working' | 'Standby';
  runningHoursToday: number;
  idleHoursToday: number;
  energyMeterKwh: number;
  energyUsedToday: number;
  breakdowns30d: number;
  photoStatus: 'PHOTO SUBMITTED' | 'PHOTO NOT SUBMITTED';
  weeklyHours: { date: string; run: number; idle: number }[];
}

export type PumpMetricApprovalStatus = 'Not Submitted' | 'Approved' | 'Pending Approval' | 'Rejected';

export interface MeterReadingSnapshot {
  reading: number;
  photoDataUrl?: string;
  photoFilename?: string;
  submittedAt: string;
  submittedById: string;
  submittedByName: string;
  remarks?: string;
  actionLabel: 'Original Submission' | 'Resubmission Requested' | 'Approved' | 'Rejected';
}

export interface PumpMeterEntry {
  reading: number | null;
  photoDataUrl?: string;
  photoFilename?: string;
  submittedAt?: string;
  submittedById?: string;
  locked: boolean;
  status: PumpMetricApprovalStatus;
  lastReviewedBy?: string;
  lastReviewedAt?: string;
  reviewRemarks?: string;
  pendingRevision?: {
    reading: number;
    photoDataUrl?: string;
    photoFilename?: string;
    submittedAt: string;
    submittedById: string;
    submittedByName: string;
    remarks?: string;
  };
  history: MeterReadingSnapshot[];
}

export interface PumpTimeCorrectionRequest {
  requestedStartTime?: string;
  requestedStopTime?: string;
  reason: string;
  requestedById: string;
  requestedByName: string;
  requestedAt: string;
  status: 'Pending Approval' | 'Approved' | 'Rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewRemarks?: string;
}

export interface PumpDailyOperation {
  id: string;
  date: string;
  siteId: string;
  plantName: string;
  station: string;
  pumpId: string;
  pumpName: string;
  operatorCode: string;
  operatorName: string;
  startTime: string | null;
  startLocked: boolean;
  startSubmittedAt?: string;
  stopTime: string | null;
  stopLocked: boolean;
  stopSubmittedAt?: string;
  isOvernight: boolean;
  runningHoursAuto: number;
  runningDurationLabel: string;
  timeCorrectionRequest?: PumpTimeCorrectionRequest;
  flowMeter: PumpMeterEntry;
  bulkMeter: PumpMeterEntry;
  updatedAt: string;
}

export interface ElectricityDailyLog {
  id: string;
  date: string;
  time: string;
  siteId: string;
  siteName: string;
  operatorCode: string;
  operatorName: string;
  reading: number | null;
  photoDataUrl?: string;
  photoFilename?: string;
  submittedAt?: string;
  locked: boolean;
  status: 'Not Submitted' | 'Approved' | 'Pending Approval';
  pendingCorrection?: {
    reading: number;
    photoDataUrl?: string;
    photoFilename?: string;
    reason: string;
    submittedAt: string;
    submittedById: string;
    submittedByName: string;
  };
  lastReviewedBy?: string;
  lastReviewedAt?: string;
  reviewRemarks?: string;
  history: {
    actionLabel: string;
    reading: number;
    photoFilename?: string;
    photoDataUrl?: string;
    submittedAt: string;
    submittedById: string;
    remarks?: string;
  }[];
}

export interface PumpApprovalAuditEntry {
  id: string;
  date: string;
  siteId: string;
  siteName: string;
  targetType: 'Flow Meter' | 'Bulk Meter' | 'Start/Stop Time' | 'Electricity Reading' | 'Pump Assignment';
  targetId: string;
  targetLabel: string;
  operatorCode: string;
  operatorName: string;
  action: 'Submitted' | 'Resubmitted' | 'Approved' | 'Rejected' | 'Time Reopened' | 'Assigned' | 'Reassigned';
  previousValue?: string;
  newValue?: string;
  remarks?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
}

export interface MaintenanceTicket {
  id: string;
  siteId: string;
  siteName: string;
  equipment: string;
  equipmentId?: string;
  equipmentType?: 'Pump' | 'Electricity Panel' | 'Other';
  categoryTag?: ProblemCategory;
  priority: 'Critical' | 'High' | 'Medium' | 'Low' | 'Normal';
  assignedTech: string;
  status: 'Open' | 'Pending Acknowledgement' | 'In Progress' | 'Resolved' | 'Closed';
  sla: string;
  reportedAt: string;
  reportedDate?: string;
  reportedTime?: string;
  reportedById?: string;
  reportedByName?: string;
  description: string;
  resolutionDate?: string;
  remarks?: string;
}

export interface RaWorkbookCellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSize?: number;
  fontColor?: string;
  fillColor?: string;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'middle' | 'bottom';
  wrapText?: boolean;
  numFmt?: string;
  borderTop?: boolean;
  borderRight?: boolean;
  borderBottom?: boolean;
  borderLeft?: boolean;
}

export interface RaWorkbookCell {
  ref: string;
  row: number;
  col: number;
  value: string | number | boolean | null;
  formula?: string;
  cachedResult?: string | number | boolean | null;
  dataType: 'empty' | 'string' | 'number' | 'boolean' | 'date' | 'formula';
  editable?: boolean;
  style?: RaWorkbookCellStyle;
}

export interface RaWorkbookMerge {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export interface RaWorkbookSheet {
  name: string;
  rowCount: number;
  colCount: number;
  colWidths: number[];
  rowHeights: Record<number, number>;
  merges: RaWorkbookMerge[];
  cells: Record<string, RaWorkbookCell>;
}

export interface RaBillRow {
  rowNum: number;
  itemDesc: string;
  unit: string;
  qty: number;
  rate: number;
  sheet: 'Abstract' | 'Site Works - OHT' | 'Pump & Motor O&M' | 'Summary';
  mandatory?: boolean;
}

export interface RaBillComment {
  author: string;
  role: string;
  text: string;
  version: string;
  timestamp: string;
}

export interface RaBill {
  id: string;
  billNumber: string;
  siteId: string;
  siteName: string;
  namePeriod: string;
  updatedBy: string;
  status: 'Not Started' | 'In Progress' | 'Ready for Review' | 'Completed' | 'Submitted';
  mandatoryFilled: number;
  mandatoryTotal: number;
  editableRange: string;
  editableMode?: 'all-non-formula' | 'ranges';
  hasWorkbook?: boolean;
  sourceFileName?: string;
  uploadedAt?: string;
  uploadedBy?: string;
  sheetNames?: string[];
  workbookSheets?: RaWorkbookSheet[];
  rows: RaBillRow[];
  comments: RaBillComment[];
}

export interface AttendanceRecord {
  id: string;
  siteId: string;
  name: string;
  category: string;
  checkIn: string;
  checkOut: string;
  hours: string;
  status: 'Present' | 'On Duty' | 'Half Day' | 'Paid Leave' | 'Absent' | 'Pending Verification' | 'Compensatory Off';
  statusType: StatusTone;
  method: 'Face' | 'Fingerprint' | 'Manual';
  verification: 'Verified' | 'Pending' | 'Approved' | 'Unverified';
}

export interface SitePayrollSummary {
  siteId: string;
  siteName: string;
  totalStaff: number;
  presentToday: number;
  attendancePct: number;
  netPayable: number;
  status: 'Paid' | 'Pending Approval' | 'On Hold';
  paymentRef: string;
  piSalaryPaid?: boolean;
  piSalaryMonth?: string;
  piSalaryRef?: string;
  piSalaryRemarks?: string;
  piSalaryUpdatedBy?: string;
  piSalaryUpdatedAt?: string;
}

export interface LeaveRequest {
  id: string;
  empId: string;
  empName: string;
  siteId: string;
  leaveType: string;
  dates: string;
  days: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Clarification Requested' | 'Forwarded to HO';
}

export type BiometricLocationType = 'Intake' | 'WTP' | 'Other';
export type BiometricDeviceType = 'Face' | 'Fingerprint';

export interface BiometricDevice {
  id: string;
  deviceName: string;
  siteId: string;
  siteName?: string;
  locationType: BiometricLocationType;
  exactPlace: string;
  siteLocation: string;
  deviceType: BiometricDeviceType;
  manufacturer: string;
  model: string;
  status: 'Not Configured' | 'Online' | 'Offline' | 'Inactive';
  lastSync: string;
  active?: boolean;
}

export interface SystemAuditEntry {
  id: string;
  category:
    | 'Credential'
    | 'Work Reassignment'
    | 'Biometric Device'
    | 'User Archive'
    | 'Site Data Import'
    | 'SCADA'
    | 'Problem Register Export'
    | 'Material Inventory'
    | 'Vehicle & Fuel'
    | 'Site Documents';
  actorId: string;
  actorName: string;
  actorRole: string;
  targetId: string;
  targetName: string;
  siteId?: string;
  action: string;
  oldValue: string;
  newValue: string;
  reason?: string;
  timestamp: string;
}

export interface OhtAssignmentAuditEntry {
  id: string;
  siteId: string;
  siteName: string;
  ohtAssetId: string;
  ohtName: string;
  previousOperatorCode: string | null;
  previousOperatorName: string | null;
  newOperatorCode: string | null;
  newOperatorName: string | null;
  changedById: string;
  changedByName: string;
  changedByRole: string;
  timestamp: string;
  action: 'Assigned' | 'Reassigned' | 'Removed';
}

export interface PortalNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  tone: StatusTone;
  unread: boolean;
  targetView?: AppView;
  audienceRoles?: UserRole[];
  siteId?: string;
  targetUserId?: string;
  dedupeKey?: string;
  ticketId?: string;
  problemCategory?: ProblemCategory | 'Maintenance';
  siteTab?: string;
  projectId?: string;
  projectTab?: ProjectSiteTab;
  ohtId?: string;
  pumpId?: string;
  billId?: string;
}

// ==========================================
// MODULE 1 – SCADA DAILY STATUS & TICKETING
// ==========================================
export type ScadaSolverStatus =
  | 'Reported'
  | 'Handed Over to SCADA Agency'
  | 'Under Progress'
  | 'Resolved';

export type ScadaPiStatus = 'Open' | 'Resolved & Confirmed' | 'Reopened';

export interface ScadaDailyStatus {
  id: string;
  siteId: string;
  siteName: string;
  date: string; // YYYY-MM-DD
  status: 'Working' | 'Not Working';
  submittedAt: string;
  submittedAtIso: string;
  submittedById: string;
  submittedByName: string;
  reason?: string;
  photoDataUrl?: string;
  photoFilename?: string;
  ticketId?: string;
}

export interface ScadaStatusChangeEntry {
  status: string;
  changedAt: string;
  changedById: string;
  changedByName: string;
  changedByRole: string;
  remark?: string;
}

export interface ScadaEscalationEntry {
  id: string;
  escalatedAt: string;
  escalatedById: string;
  escalatedByName: string;
  escalatedByRole: string;
  targetHoId: string;
  targetHoName: string;
  priority: 'Urgent' | 'Critical' | 'High';
  remark: string;
}

export interface ScadaIssueTicket {
  id: string;
  siteId: string;
  siteName: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  createdAtIso: string;
  reason: string;
  photoDataUrl?: string;
  photoFilename?: string;
  raisedById: string;
  raisedByName: string;
  problemSolverStatus: ScadaSolverStatus;
  hoRemarks?: string;
  hoUpdatedAt?: string;
  hoUpdatedBy?: string;
  piStatus: ScadaPiStatus;
  piClosedAt?: string;
  piClosedBy?: string;
  reopenReason?: string;
  resolvedAt?: string;
  statusHistory: ScadaStatusChangeEntry[];
  escalations: ScadaEscalationEntry[];
}

// ==========================================
// MODULE 3 – MATERIAL AVAILABLE REPORT
// ==========================================
export type MaterialCategory =
  | 'Chemicals'
  | 'Consumables'
  | 'Electrical'
  | 'Mechanical'
  | 'Others'
  | 'Pipes & Fittings'
  | 'Safety'
  | 'Spares'
  | 'Stationery'
  | 'Tools'
  | 'Valves';

export interface MaterialItem {
  id: string;
  siteId: string;
  itemCode: string;
  itemName: string;
  category: MaterialCategory;
  unit: string;
  availableQty: number;
  minRequiredQty: number;
  lastUpdatedDate: string; // YYYY-MM-DD
  lastUpdatedAt: string;
  updatedBy: string;
  updatedById: string;
  remarks?: string;
}

export interface MaterialLedgerEntry {
  id: string;
  siteId: string;
  siteName: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: MaterialCategory;
  unit: string;
  type: 'Opening' | 'Received from HO' | 'Used' | 'Adjustment';
  openingQty: number;
  deltaQty: number;
  closingQty: number;
  date: string; // YYYY-MM-DD
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  challanNo?: string;
  reason?: string;
  remarks?: string;
}

// ==========================================
// MODULE 4 – VEHICLES & FUEL CONSUMPTION
// ==========================================
export type VehicleType = 'Car' | 'Jeep' | 'Bike' | 'JCB' | 'Tractor' | 'Other';
export type VehicleFuelType = 'Diesel' | 'Petrol' | 'CNG' | 'Electric';
export type VehicleStatus = 'Active' | 'Under Repair' | 'Returned';

export interface VehicleRecord {
  id: string;
  vehicleId: string;
  siteId: string;
  siteName: string;
  vehicleType: VehicleType;
  regNumber: string;
  makeModel: string;
  fuelType: VehicleFuelType;
  driverName: string;
  assignedDate: string; // YYYY-MM-DD
  status: VehicleStatus;
  remarks?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface FuelLogCorrectionEntry {
  id: string;
  correctedAt: string;
  correctedById: string;
  correctedByName: string;
  correctedByRole: string;
  reason: string;
  oldValues: {
    date: string;
    quantityLitres: number;
    rate: number;
    amount: number;
    odometerReading?: number;
    filledBy: string;
    purposeRemarks: string;
  };
  newValues: {
    date: string;
    quantityLitres: number;
    rate: number;
    amount: number;
    odometerReading?: number;
    filledBy: string;
    purposeRemarks: string;
  };
}

export interface FuelLogEntry {
  id: string;
  siteId: string;
  siteName: string;
  vehicleId: string;
  vehicleReg: string;
  vehicleType: VehicleType;
  date: string; // YYYY-MM-DD
  fuelType: VehicleFuelType;
  quantityLitres: number;
  rate: number;
  amount: number;
  odometerReading?: number;
  kmRun?: number;
  mileageKmPerLitre?: number;
  filledBy: string;
  purposeRemarks: string;
  billPhotoDataUrl?: string;
  billPhotoFilename?: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  correctionHistory: FuelLogCorrectionEntry[];
}

// ==========================================
// SITE DOCUMENTS REPOSITORY
// ==========================================
export type SiteDocumentCategory =
  | 'Work Order'
  | 'Drawing / Map'
  | 'WTP / Lab Report'
  | 'RA Bill / Agreement'
  | 'SCADA / Electrical'
  | 'Statutory / NOC'
  | 'O&M Checklist'
  | 'General';

export interface SiteDocument {
  id: string;
  siteId: string;
  siteName: string;
  title: string;
  category: SiteDocumentCategory;
  fileName: string;
  mimeType: string;
  fileExt: string;
  fileSize: number;
  notes?: string;
  uploadedById: string;
  uploadedByName: string;
  uploadedByRole: string;
  uploadedAt: string;
  uploadedAtIso: string;
}

export type SiteDocumentPreviewPayload =
  | {
      previewType: 'pdf' | 'image';
      mimeType: string;
      fileName: string;
    }
  | {
      previewType: 'text';
      fileName: string;
      mimeType: string;
      textContent: string;
      isCsv: boolean;
      truncated: boolean;
    }
  | {
      previewType: 'excel';
      fileName: string;
      sheets: Array<{
        name: string;
        rows: string[][];
        totalRows: number;
        truncated: boolean;
      }>;
    }
  | {
      previewType: 'download-only';
      fileName: string;
      mimeType: string;
      reason: string;
    };

// ==========================================
// EXECUTIVE PROJECT SITE MODULE (EPC EXECUTION)
// ==========================================
export type ProjectSiteTab =
  | 'Overview & DPR'
  | 'WBS & Milestones'
  | 'BOQ & RA Billing'
  | 'Procurement'
  | 'Material Stock'
  | 'Machinery & Vehicles'
  | 'Manpower'
  | 'Hindrance Register'
  | 'Road & Forest NOC'
  | 'Design & Drawings'
  | 'Correspondences'
  | 'Agreement & O&M'
  | 'QA/QC & Drawings';

export interface ProjectSiteInfo {
  id: string;
  code: string;
  name: string;
  location: string;
  client: string;
  pmcConsultant: string;
  contractNo: string;
  contractValueCr: number;
  billedValueCr: number;
  startDate: string;
  targetCompletionDate: string;
  projectManager: string;
  physicalProgressPct: number;
  financialProgressPct: number;
  status: 'Active Execution' | 'On Track' | 'Attention Required' | 'Completed' | 'Transferred to O&M';
  scopeSummary: string;
  transferredToOm?: boolean;
  transferredOmSiteId?: string;
  transferredOmSiteName?: string;
  transferredAt?: string;
  transferredBy?: string;
  completionCertificateNo?: string;
  handoverRemarks?: string;
}

export interface ProjectWorkPackage {
  id: string;
  wbsCode: string;
  title: string;
  category: 'Civil & Structural' | 'Pipeline & Network' | 'Electro-Mechanical' | 'SCADA & Testing';
  unit: string;
  scopeQty: number;
  completedQty: number;
  weightagePct: number;
  progressPct: number;
  milestoneDate: string;
  status: 'Completed' | 'In Progress' | 'Delayed' | 'Planned';
  engineerInCharge: string;
}

export interface ProjectBoqItem {
  id: string;
  itemNo: string;
  description: string;
  category: string;
  unit: string;
  boqQty: number;
  executedQty: number;
  rateInr: number;
  remarks?: string;
}

export interface ProjectDprEntry {
  id: string;
  date: string;
  weather: 'Clear' | 'Cloudy' | 'Rainy';
  workSummary: string;
  concretePouredCum: number;
  pipeLaidMtr: number;
  manpowerDeployed: number;
  equipmentActive: number;
  hindrances?: string;
  submittedBy: string;
}

export interface ProjectMaterialStock {
  id: string;
  materialCode: string;
  name: string;
  category: string;
  unit: string;
  requiredQty: number;
  receivedQty: number;
  consumedQty: number;
  minBufferQty: number;
  supplier: string;
  lastUpdated: string;
}

export interface ProjectMachineryItem {
  id: string;
  assetCode: string;
  equipmentName: string;
  makeModel: string;
  operatorName: string;
  hoursToday: number;
  fuelLitresToday: number;
  status: 'Working' | 'Standby' | 'Under Maintenance';
  location: string;
}

export interface ProjectManpowerGroup {
  id: string;
  trade: string;
  category: 'Staff & Engineers' | 'Skilled Trade' | 'Unskilled / Gang';
  sanctionedStrength: number;
  presentToday: number;
  contractor: string;
}

export interface ProjectQaSafetyItem {
  id: string;
  refNo: string;
  date: string;
  type: 'Cube Test' | 'Hydro Test' | 'RFI' | 'Safety / TBT' | 'Drawing / GFC';
  title: string;
  locationOrElement: string;
  resultOrStatus: 'Approved' | 'Passed' | 'Open' | 'Issued' | 'Observation';
  inspectorName: string;
  remarks?: string;
}

export type ProjectProcurementStatus =
  | 'Ordered'
  | 'Partially Received'
  | 'Delivered'
  | 'Pending Dispatch'
  | 'Cancelled';

export interface ProjectProcurementItem {
  id: string;
  poNumber: string;
  itemCode: string;
  itemName: string;
  category: string;
  unit: string;
  orderedQty: number;
  receivedQty: number;
  unitRateInr: number;
  totalValueInr: number;
  supplier: string;
  orderDate: string;
  expectedDelivery: string;
  status: ProjectProcurementStatus;
  remarks?: string;
  importBatchId?: string;
}

export interface ProjectProcurementImportBatch {
  id: string;
  fileName: string;
  sheetName: string;
  mode: 'append' | 'replace';
  rowsImported: number;
  totalValueInr: number;
  importedBy: string;
  importedAt: string;
}

export type ProjectHindranceCategory =
  | 'Land / ROW'
  | 'Utility Shifting'
  | 'Forest / Environmental'
  | 'PWD / NHAI / Railway'
  | 'Design / Drawing Delay'
  | 'Local / Village Dispute'
  | 'Monsoon / Force Majeure'
  | 'Client / Authority'
  | 'Other';

export type ProjectHindranceStatus = 'Open' | 'In Progress' | 'Escalated' | 'Resolved';

export interface ProjectHindranceItem {
  id: string;
  refNo: string;
  loggedDate: string;
  title: string;
  category: ProjectHindranceCategory;
  locationOrChainage: string;
  affectedPackage: string;
  responsibility: string;
  reportedTo: string;
  daysLost: number;
  eotImpact: boolean;
  status: ProjectHindranceStatus;
  targetDate?: string;
  resolvedDate?: string;
  remarks?: string;
}

export type ProjectPermissionDepartment =
  | 'PWD Road'
  | 'NHAI / MPRDC'
  | 'Forest Dept'
  | 'Indian Railways'
  | 'PMGSY / Rural Road'
  | 'WRD / Canal'
  | 'Electrical / Discom'
  | 'Other';

export type ProjectPermissionStatus =
  | 'Not Applied'
  | 'Submitted'
  | 'Under Scrutiny'
  | 'Demand Note Raised'
  | 'Approved / NOC Issued'
  | 'Rejected';

export interface ProjectPermissionItem {
  id: string;
  refNo: string;
  department: ProjectPermissionDepartment;
  permissionType: string;
  stretchOrLocation: string;
  lengthOrArea: string;
  applicationDate: string;
  submittedTo: string;
  feePaidInr: number;
  bgOrSecurityInr: number;
  status: ProjectPermissionStatus;
  nocNumber?: string;
  approvalDate?: string;
  validTill?: string;
  remarks?: string;
}

export type ProjectDrawingDiscipline =
  | 'Civil / Structural'
  | 'Hydraulic / Process'
  | 'Pipeline / L-Section'
  | 'Electro-Mechanical'
  | 'SCADA / Instrumentation'
  | 'Architectural';

export type ProjectDrawingChecklistStatus =
  | 'Not Started'
  | 'Under Preparation'
  | 'Submitted to PMC'
  | 'Comments / Resubmit'
  | 'Approved'
  | 'GFC Issued';

export interface ProjectDesignDrawingItem {
  id: string;
  drawingNo: string;
  title: string;
  discipline: ProjectDrawingDiscipline;
  structureOrLocation: string;
  revision: string;
  surveyDone: boolean;
  designCalcDone: boolean;
  pmcSubmitted: boolean;
  pmcApproved: boolean;
  clientApproved: boolean;
  gfcIssued: boolean;
  submissionDate?: string;
  approvalDate?: string;
  status: ProjectDrawingChecklistStatus;
  remarks?: string;
}

export type ProjectCorrespondenceDirection = 'Inward' | 'Outward' | 'E-mail';

export type ProjectCorrespondenceStatus =
  | 'Action Pending'
  | 'Replied'
  | 'Closed'
  | 'For Record';

export type ProjectCorrespondencePageSize = 'A4' | 'Letter' | 'Legal';
export type ProjectCorrespondenceOrientation = 'portrait' | 'landscape';
export type ProjectCorrespondenceTextAlign = 'left' | 'center' | 'right' | 'justify';

export interface ProjectCorrespondenceTable {
  id: string;
  title?: string;
  headers: string[];
  rows: string[][];
}

export interface ProjectCorrespondenceDraftDoc {
  letterhead: string;
  letterSubhead?: string;
  recipientDesignation: string;
  recipientAddress: string;
  salutation: string;
  bodyText: string;
  enclosures?: string;
  signatoryName: string;
  signatoryDesignation: string;
  ccList?: string;
  fontFamily?: 'Times New Roman' | 'Calibri' | 'Arial' | 'Georgia' | 'Mulish';
  fontSizePt?: number;
  pageSize?: ProjectCorrespondencePageSize;
  orientation?: ProjectCorrespondenceOrientation;
  bodyAlign?: ProjectCorrespondenceTextAlign;
  letterheadSpaceMm?: number;
  tables?: ProjectCorrespondenceTable[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface ProjectCorrespondenceItem {
  id: string;
  refNo: string;
  direction: ProjectCorrespondenceDirection;
  date: string;
  party: string;
  fromParty?: string;
  toParty?: string;
  subject: string;
  category: 'Technical' | 'Billing' | 'Hindrance' | 'Permission / NOC' | 'Contract / Extension' | 'General';
  emailLink?: string;
  recipientEmail?: string;
  replyRef?: string;
  letterReference?: string;
  status: ProjectCorrespondenceStatus;
  remarks?: string;
  hasDraft?: boolean;
  draftDoc?: ProjectCorrespondenceDraftDoc;
  hasFinalCopy?: boolean;
  finalPdfFileName?: string;
  finalPdfSizeBytes?: number;
  finalPdfUploadedAt?: string;
  finalPdfUploadedBy?: string;
}

export interface SiteCorrespondenceItem extends ProjectCorrespondenceItem {
  siteId: string;
  siteName?: string;
}

export interface ProjectAgreementDetails {
  agreementNo: string;
  signingDate: string;
  workOrderNo: string;
  workOrderDate: string;
  originalCompletionDate: string;
  revisedCompletionDate?: string;
  defectLiabilityMonths: number;
  omPeriodYears: number;
  pbgAmountInr: number;
  pbgBankAndRef: string;
  pbgValidTill: string;
  carPolicyNo: string;
  carValidTill: string;
  labourLicenseNo: string;
  labourLicenseValidTill: string;
  escalationClause: string;
  remarks?: string;
}

export type ProjectAgreementRecordType =
  | 'Contract Clause'
  | 'Bank Guarantee'
  | 'Insurance Policy'
  | 'EOT / Amendment'
  | 'Statutory License'
  | 'Milestone / Payment Term';

export type ProjectAgreementRecordStatus =
  | 'Active'
  | 'Valid'
  | 'Expiring Soon'
  | 'Approved'
  | 'Pending'
  | 'Expired';

export interface ProjectAgreementRecord {
  id: string;
  refNo: string;
  type: ProjectAgreementRecordType;
  title: string;
  issueDate: string;
  validTill?: string;
  amountInr?: number;
  status: ProjectAgreementRecordStatus;
  remarks?: string;
}

export interface ProjectSiteData {
  info: ProjectSiteInfo;
  workPackages: ProjectWorkPackage[];
  boqItems: ProjectBoqItem[];
  dprs: ProjectDprEntry[];
  materials: ProjectMaterialStock[];
  machinery: ProjectMachineryItem[];
  manpower: ProjectManpowerGroup[];
  qaSafetyItems: ProjectQaSafetyItem[];
  procurementItems?: ProjectProcurementItem[];
  procurementImports?: ProjectProcurementImportBatch[];
  hindrances?: ProjectHindranceItem[];
  permissions?: ProjectPermissionItem[];
  designDrawings?: ProjectDesignDrawingItem[];
  correspondences?: ProjectCorrespondenceItem[];
  agreementDetails?: ProjectAgreementDetails;
  agreementRecords?: ProjectAgreementRecord[];
}




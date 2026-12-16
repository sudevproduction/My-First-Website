import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  INITIAL_ASSETS,
  INITIAL_ASSIGNMENT_AUDIT,
  INITIAL_ATTENDANCE,
  INITIAL_DEVICES,
  INITIAL_ELECTRICITY_LOGS,
  INITIAL_EMPLOYEES,
  INITIAL_LEAVES,
  INITIAL_NOTIFICATIONS,
  INITIAL_OHTS,
  INITIAL_PUMPS,
  INITIAL_PUMP_APPROVAL_AUDIT,
  INITIAL_PUMP_OPERATIONS,
  INITIAL_RA_BILLS,
  INITIAL_SITE_PAYROLL,
  INITIAL_SITES,
  INITIAL_SYSTEM_AUDIT,
  INITIAL_TICKETS,
  INITIAL_USERS,
  buildDefaultAssetsForSite,
  buildDefaultBiometricDevices,
  buildDefaultEmployeesForSite,
  buildDefaultPumpsForSite,
  buildDefaultSiteCorrespondences,
} from '../data/mockData';
import {
  DAMEHDI_IMPORT_AUDIT_ENTRY,
  DAMEHDI_IMPORT_SUMMARY,
  DAMEHDI_IMPORT_VERSION,
  DAMEHDI_SITE_ID,
  buildDamehdiAssets,
  buildDamehdiEmployees,
  buildDamehdiOhts,
  buildDamehdiPayrollSummary,
  buildDamehdiPumps,
} from '../data/damehdiData';
import { INITIAL_PROJECT_SITES_DATA } from '../data/projectSiteData';
import {
  AppView,
  AssetCategory,
  AssetRecord,
  AttendanceRecord,
  BiometricDevice,
  BiometricDeviceType,
  BiometricLocationType,
  DamehdiImportSummary,
  ElectricityDailyLog,
  EmployeeCategory,
  FuelLogEntry,
  Language,
  LeaveRequest,
  MaintenanceTicket,
  MaterialCategory,
  MaterialItem,
  MaterialLedgerEntry,
  OhtAssignmentAuditEntry,
  OhtRecord,
  PortalNotification,
  PortalUser,
  ProblemCategory,
  ProjectCorrespondenceItem,
  ProjectSiteData,
  ProjectSiteTab,
  PumpApprovalAuditEntry,
  PumpDailyOperation,
  PumpRecord,
  RaBill,
  ScadaDailyStatus,
  ScadaIssueTicket,
  ScadaSolverStatus,
  SiteCorrespondenceItem,
  SiteDocument,
  SiteDocumentCategory,
  SiteDocumentPreviewPayload,
  SiteEmployee,
  SiteInfo,
  SitePayrollSummary,
  SystemAuditEntry,
  UserRole,
  VehicleFuelType,
  VehicleRecord,
  VehicleStatus,
  VehicleType,
} from '../types';

interface PersistedState {
  currentUserId: string | null;
  activeView: AppView;
  selectedSiteId: string;
  selectedSiteTab?: string;
  selectedProjectId: string;
  selectedProjectTab?: ProjectSiteTab;
  selectedOhtId: string;
  selectedPumpId: string;
  selectedBillId: string;
  selectedProblemCategory: ProblemCategory | 'Maintenance';
  selectedTicketId?: string;
  lang: Language;
  damehdiImportVersion?: number;
  damehdiImportSummary?: DamehdiImportSummary;
  users: PortalUser[];
  sites: SiteInfo[];
  assets: AssetRecord[];
  employees: SiteEmployee[];
  ohts: OhtRecord[];
  pumps: PumpRecord[];
  pumpOperations: PumpDailyOperation[];
  electricityLogs: ElectricityDailyLog[];
  pumpApprovalLogs: PumpApprovalAuditEntry[];
  tickets: MaintenanceTicket[];
  raBills: RaBill[];
  attendance: AttendanceRecord[];
  payrolls: SitePayrollSummary[];
  leaves: LeaveRequest[];
  devices: BiometricDevice[];
  notifications: PortalNotification[];
  assignmentAuditLog: OhtAssignmentAuditEntry[];
  systemAuditLogs: SystemAuditEntry[];
  scadaStatuses: ScadaDailyStatus[];
  scadaTickets: ScadaIssueTicket[];
  materials: MaterialItem[];
  materialMovements: MaterialLedgerEntry[];
  vehicles: VehicleRecord[];
  fuelLogs: FuelLogEntry[];
  siteDocuments: SiteDocument[];
  siteCorrespondences: SiteCorrespondenceItem[];
  projectSites: ProjectSiteData[];
}

const STORAGE_KEY = 'cmr_om_portal_state_v3';

function applyClientDamehdiSiteData(target: PersistedState): PersistedState {
  if (target.damehdiImportVersion === DAMEHDI_IMPORT_VERSION) {
    return {
      ...target,
      damehdiImportSummary: target.damehdiImportSummary || DAMEHDI_IMPORT_SUMMARY,
    };
  }
  const damehdiEmployees = buildDamehdiEmployees();
  const damehdiAssets = buildDamehdiAssets();
  const damehdiPumps = buildDamehdiPumps();
  const damehdiOhts = buildDamehdiOhts();
  const damehdiPayroll = buildDamehdiPayrollSummary();

  const piRecord = damehdiEmployees.find((e) => e.id === 'PI-01');
  const users = target.users.map((u) =>
    u.id === 'PI-01' && piRecord
      ? {
          ...u,
          username: 'AMIT123',
          name: piRecord.name,
          designation: piRecord.designation || 'Plant Manager',
          mustChangePassword: true,
          defaultPasswordFlag: true,
        }
      : u
  );

  const sites = target.sites.map((s) =>
    s.id === DAMEHDI_SITE_ID
      ? {
          ...s,
          name: 'Damehdi',
          cap: '10.5 MLD',
          capMld: 10.5,
          incharge: piRecord?.name || 'Amit Kumar Singh',
          staff: damehdiEmployees.length,
          presentToday: 0,
          ohtCount: 37,
          ohtSubmitted: 0,
          ohmbrCount: 1,
          ipsCount: 1,
          pumpsCount: damehdiPumps.length,
          motorsCount: damehdiPumps.length,
          subUnits: [
            { name: 'Intake Well (Narmada River)', capacity: '10.5 MLD', treatedToday: '2 Working + 1 Standby', status: 'Running' as const },
            { name: 'Damehdi WTP & Ghuidadar MBR', capacity: '10.5 MLD', treatedToday: '4 WTP Pumps · 2 Sumps', status: 'Running' as const },
            { name: 'IPS Benibari (Zones 2A & 2B)', capacity: '37 OHTs', treatedToday: '2 Working + 2 Standby', status: 'Running' as const },
          ],
        }
      : s
  );

  const assets = [...target.assets.filter((a) => a.siteId !== DAMEHDI_SITE_ID), ...damehdiAssets];
  const employees = [...target.employees.filter((e) => e.siteId !== DAMEHDI_SITE_ID), ...damehdiEmployees];
  const pumps = [...target.pumps.filter((p) => p.siteId !== DAMEHDI_SITE_ID), ...damehdiPumps];
  const ohts = [...target.ohts.filter((o) => o.siteId !== DAMEHDI_SITE_ID), ...damehdiOhts];
  const attendance = target.attendance.filter((a) => a.siteId !== DAMEHDI_SITE_ID);
  const payrolls = target.payrolls.some((p) => p.siteId === DAMEHDI_SITE_ID)
    ? target.payrolls.map((p) => (p.siteId === DAMEHDI_SITE_ID ? damehdiPayroll : p))
    : [damehdiPayroll, ...target.payrolls];
  const systemAuditLogs = target.systemAuditLogs.some((l) => l.id === DAMEHDI_IMPORT_AUDIT_ENTRY.id)
    ? target.systemAuditLogs
    : [DAMEHDI_IMPORT_AUDIT_ENTRY, ...target.systemAuditLogs];

  return {
    ...target,
    damehdiImportVersion: DAMEHDI_IMPORT_VERSION,
    damehdiImportSummary: DAMEHDI_IMPORT_SUMMARY,
    users,
    sites,
    assets,
    employees,
    pumps,
    ohts,
    attendance,
    payrolls,
    systemAuditLogs,
  };
}

function recalculateAggregates(
  sites: SiteInfo[],
  assets: AssetRecord[],
  employees: SiteEmployee[],
  payrolls: SitePayrollSummary[],
  pumps?: PumpRecord[],
  attendance?: AttendanceRecord[]
): { sites: SiteInfo[]; payrolls: SitePayrollSummary[] } {
  const updatedSites = sites.map((site) => {
    const activeAssets = assets.filter((a) => a.siteId === site.id && !a.archived && a.status !== 'Archived');
    const activeEmps = employees.filter((e) => e.siteId === site.id && e.status !== 'Archived');
    const activeOnlyEmps = activeEmps.filter((e) => e.status === 'Active');

    const ipsCount = activeAssets.filter((a) => a.category === 'IPS').length;
    const ohmbrCount = activeAssets.filter((a) => a.category === 'OHMBR').length;
    const ohtCount = activeAssets.filter((a) => a.category === 'OHT').length;
    const staffCount = activeEmps.length;
    const sitePumpCount = pumps ? pumps.filter((p) => p.siteId === site.id).length : 0;

    let presentToday: number;
    if (site.id === DAMEHDI_SITE_ID) {
      const attList = attendance || [];
      presentToday = Math.min(
        staffCount,
        attList.filter(
          (a) => a.siteId === site.id && (a.status === 'Present' || a.status === 'On Duty' || a.status === 'Half Day')
        ).length
      );
    } else {
      presentToday = Math.min(
        staffCount,
        Math.max(0, activeOnlyEmps.length - Math.min(2, Math.floor(activeOnlyEmps.length * 0.06)))
      );
    }

    return {
      ...site,
      ipsCount,
      ohmbrCount,
      ohtCount,
      ohtSubmitted: Math.min(ohtCount, site.ohtSubmitted),
      pumpsCount: sitePumpCount > 0 ? sitePumpCount : site.pumpsCount,
      motorsCount: sitePumpCount > 0 ? sitePumpCount : site.motorsCount,
      staff: staffCount,
      presentToday,
    };
  });

  const updatedPayrolls = updatedSites
    .filter((s) => !s.archived)
    .map((site) => {
      const existing = payrolls.find((p) => p.siteId === site.id);
      const pct = site.staff > 0 ? Number(((site.presentToday / site.staff) * 100).toFixed(1)) : 0;
      if (existing) {
        return {
          ...existing,
          siteName: site.name,
          totalStaff: site.staff,
          presentToday: site.presentToday,
          attendancePct: pct,
        };
      }
      return {
        siteId: site.id,
        siteName: site.name,
        totalStaff: site.staff,
        presentToday: site.presentToday,
        attendancePct: pct,
        netPayable: site.staff * 15200,
        status: 'Pending Approval' as const,
        paymentRef: '—',
      };
    });

  return { sites: updatedSites, payrolls: updatedPayrolls };
}

function getCategoryPrefix(category: EmployeeCategory): { prefix: string; label: string } {
  switch (category) {
    case 'Pump Operator':
      return { prefix: 'PO', label: 'Pump Operator' };
    case 'Valve Operator':
      return { prefix: 'VO', label: 'Valve Operator' };
    case 'Plant Incharge':
      return { prefix: 'PI', label: 'Plant Incharge' };
    case 'Electrician':
      return { prefix: 'ELEC', label: 'Electrician' };
    case 'Fitter':
      return { prefix: 'FIT', label: 'Fitter' };
    case 'Helper':
      return { prefix: 'HELP', label: 'Helper' };
    case 'Technician':
      return { prefix: 'TECH', label: 'Technician' };
    case 'Supervisor':
      return { prefix: 'SUP', label: 'Supervisor' };
    case 'Other Staff':
      return { prefix: 'STF', label: 'Other Staff' };
  }
}

export function computeNextEmployeeCode(
  employees: SiteEmployee[],
  siteId: string,
  category: EmployeeCategory
): { code: string; defaultName: string } {
  const { prefix, label } = getCategoryPrefix(category);
  const siteEmps = employees.filter((e) => e.siteId === siteId && e.id.startsWith(`${prefix}-`));
  let maxNum = 0;
  for (const e of siteEmps) {
    const suffix = parseInt(e.id.slice(prefix.length + 1), 10);
    if (!Number.isNaN(suffix) && suffix > maxNum) maxNum = suffix;
  }
  const nextNum = String(maxNum + 1).padStart(2, '0');
  return {
    code: `${prefix}-${nextNum}`,
    defaultName: `${label} - ${nextNum}`,
  };
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const normalizedRaw = raw.includes('Dhamedi') ? raw.replace(/Dhamedi/g, 'Damehdi') : raw;
      const parsed = JSON.parse(normalizedRaw) as Partial<PersistedState>;
      if (parsed && Array.isArray(parsed.sites) && Array.isArray(parsed.users) && Array.isArray(parsed.assets) && Array.isArray(parsed.employees)) {
        // Migrate OMH-01 / OMH-02 out & ensure MDJSKRAO + CEOSKT exist
        let migratedUsers = parsed.users.filter((u) => u.id !== 'OMH-01' && u.id !== 'OMH-02');
        for (const reqId of ['MDJSKRAO', 'CEOSKT', 'PO-02']) {
          const seedUser = INITIAL_USERS.find((u) => u.id === reqId);
          if (seedUser && !migratedUsers.some((u) => u.id === reqId)) {
            migratedUsers.unshift(seedUser);
          }
        }
        migratedUsers = migratedUsers.map((u) => ({
          ...u,
          username: u.username || u.id,
          designation: u.designation || u.roleLabel,
        }));
        const migratedCurrentUserId =
          parsed.currentUserId === 'OMH-01'
            ? 'MDJSKRAO'
            : parsed.currentUserId === 'OMH-02'
            ? 'CEOSKT'
            : parsed.currentUserId ?? null;

        const migratedDevices: BiometricDevice[] = (parsed.devices ?? INITIAL_DEVICES).map((d) => {
          const siteObj = parsed.sites!.find((s) => s.id === d.siteId);
          const inferredLoc: BiometricLocationType =
            d.locationType ||
            (d.siteLocation?.toLowerCase().includes('intake')
              ? 'Intake'
              : d.siteLocation?.toLowerCase().includes('wtp')
              ? 'WTP'
              : 'Other');
          const inferredType: BiometricDeviceType =
            d.deviceType || (d.model?.toLowerCase().includes('face') ? 'Face' : 'Fingerprint');
          return {
            ...d,
            deviceName: d.deviceName || `${siteObj?.name || d.siteId} ${inferredLoc} Terminal`,
            siteName: d.siteName || siteObj?.name || d.siteId,
            locationType: inferredLoc,
            exactPlace: d.exactPlace || d.siteLocation || `${inferredLoc} Gate`,
            deviceType: inferredType,
            manufacturer: d.manufacturer || (inferredType === 'Face' ? 'eSSL' : 'Mantra'),
            lastSync: d.lastSync || 'Not configured',
            active: d.active ?? true,
          };
        });
        for (const defDev of buildDefaultBiometricDevices(parsed.sites.filter((s) => !s.archived))) {
          if (!migratedDevices.some((d) => d.siteId === defDev.siteId && d.locationType === defDev.locationType)) {
            migratedDevices.push(defDev);
          }
        }
        const mergedAudit = [...(parsed.systemAuditLogs ?? [])];
        for (const arc of INITIAL_SYSTEM_AUDIT) {
          if (!mergedAudit.some((a) => a.id === arc.id)) mergedAudit.push(arc);
        }

        return applyClientDamehdiSiteData({
          currentUserId: migratedCurrentUserId,
          activeView: parsed.activeView ?? 'login',
          selectedSiteId: parsed.selectedSiteId ?? 'SITE-05',
          selectedSiteTab: parsed.selectedSiteTab || 'Overview',
          selectedProjectId:
            parsed.selectedProjectId &&
            (Array.isArray(parsed.projectSites) && parsed.projectSites.length > 0
              ? parsed.projectSites
              : INITIAL_PROJECT_SITES_DATA
            ).some((p) => p.info?.id === parsed.selectedProjectId)
              ? parsed.selectedProjectId
              : 'PRJ-SEHORE-01',
          selectedProjectTab: parsed.selectedProjectTab || 'Overview & DPR',
          selectedOhtId: parsed.selectedOhtId ?? 'OHT-03',
          selectedPumpId: parsed.selectedPumpId ?? 'PMP-KUT-02',
          selectedBillId: parsed.selectedBillId && parsed.selectedBillId !== 'BILL-01' ? parsed.selectedBillId : '',
          selectedProblemCategory: parsed.selectedProblemCategory ?? 'Maintenance',
          selectedTicketId: typeof parsed.selectedTicketId === 'string' ? parsed.selectedTicketId : '',
          lang: parsed.lang ?? 'en',
          damehdiImportVersion: parsed.damehdiImportVersion,
          damehdiImportSummary: parsed.damehdiImportSummary,
          users: migratedUsers,
          sites: parsed.sites,
          assets: parsed.assets,
          employees: parsed.employees.map((e) => ({ ...e, username: e.username || e.id })),
          ohts: parsed.ohts ?? INITIAL_OHTS,
          pumps: parsed.pumps ?? INITIAL_PUMPS,
          pumpOperations: parsed.pumpOperations ?? INITIAL_PUMP_OPERATIONS,
          electricityLogs: parsed.electricityLogs ?? INITIAL_ELECTRICITY_LOGS,
          pumpApprovalLogs: parsed.pumpApprovalLogs ?? INITIAL_PUMP_APPROVAL_AUDIT,
          tickets: parsed.tickets ?? INITIAL_TICKETS,
          raBills: parsed.raBills ?? INITIAL_RA_BILLS,
          attendance: parsed.attendance ?? INITIAL_ATTENDANCE,
          payrolls: parsed.payrolls ?? INITIAL_SITE_PAYROLL,
          leaves: parsed.leaves ?? INITIAL_LEAVES,
          devices: migratedDevices,
          notifications: parsed.notifications ?? INITIAL_NOTIFICATIONS,
          assignmentAuditLog: parsed.assignmentAuditLog ?? INITIAL_ASSIGNMENT_AUDIT,
          systemAuditLogs: mergedAudit,
          scadaStatuses: Array.isArray(parsed.scadaStatuses) ? parsed.scadaStatuses : [],
          scadaTickets: Array.isArray(parsed.scadaTickets) ? parsed.scadaTickets : [],
          materials: Array.isArray(parsed.materials) ? parsed.materials : [],
          materialMovements: Array.isArray(parsed.materialMovements) ? parsed.materialMovements : [],
          vehicles: Array.isArray(parsed.vehicles) ? parsed.vehicles : [],
          fuelLogs: Array.isArray(parsed.fuelLogs) ? parsed.fuelLogs : [],
          siteDocuments: Array.isArray(parsed.siteDocuments) ? parsed.siteDocuments : [],
          siteCorrespondences: Array.isArray(parsed.siteCorrespondences)
            ? parsed.siteCorrespondences
            : buildDefaultSiteCorrespondences(parsed.sites.filter((s) => !s.archived)),
          projectSites: (
            Array.isArray(parsed.projectSites) &&
            parsed.projectSites.some((p) => p.info?.id === 'PRJ-SEHORE-01') &&
            parsed.projectSites.some((p) => p.info?.id === 'PRJ-GWALIOR-02')
              ? parsed.projectSites
              : structuredClone(INITIAL_PROJECT_SITES_DATA)
          ).map((proj) => {
            const seedMatch = INITIAL_PROJECT_SITES_DATA.find((s) => s.info.id === proj.info?.id);
            return {
              ...proj,
              procurementItems: Array.isArray(proj.procurementItems)
                ? proj.procurementItems
                : structuredClone(seedMatch?.procurementItems ?? []),
              procurementImports: Array.isArray(proj.procurementImports) ? proj.procurementImports : [],
              hindrances: Array.isArray(proj.hindrances)
                ? proj.hindrances
                : structuredClone(seedMatch?.hindrances ?? []),
              permissions: Array.isArray(proj.permissions)
                ? proj.permissions
                : structuredClone(seedMatch?.permissions ?? []),
              designDrawings: Array.isArray(proj.designDrawings)
                ? proj.designDrawings
                : structuredClone(seedMatch?.designDrawings ?? []),
              correspondences: Array.isArray(proj.correspondences)
                ? proj.correspondences
                : structuredClone(seedMatch?.correspondences ?? []),
              agreementDetails: proj.agreementDetails
                ? proj.agreementDetails
                : structuredClone(seedMatch?.agreementDetails),
              agreementRecords: Array.isArray(proj.agreementRecords)
                ? proj.agreementRecords
                : structuredClone(seedMatch?.agreementRecords ?? []),
            };
          }),
        });
      }
    }
  } catch {
    // ignore corrupted storage
  }
  const seeded = applyClientDamehdiSiteData({
    currentUserId: null,
    activeView: 'login',
    selectedSiteId: 'SITE-05',
    selectedSiteTab: 'Overview',
    selectedProjectId: 'PRJ-SEHORE-01',
    selectedProjectTab: 'Overview & DPR',
    selectedOhtId: 'OHT-03',
    selectedPumpId: 'PMP-KUT-02',
    selectedBillId: '',
    selectedProblemCategory: 'Maintenance',
    selectedTicketId: '',
    lang: 'en',
    users: INITIAL_USERS,
    sites: INITIAL_SITES,
    assets: INITIAL_ASSETS,
    employees: INITIAL_EMPLOYEES,
    ohts: INITIAL_OHTS,
    pumps: INITIAL_PUMPS,
    pumpOperations: INITIAL_PUMP_OPERATIONS,
    electricityLogs: INITIAL_ELECTRICITY_LOGS,
    pumpApprovalLogs: INITIAL_PUMP_APPROVAL_AUDIT,
    tickets: INITIAL_TICKETS,
    raBills: INITIAL_RA_BILLS,
    attendance: INITIAL_ATTENDANCE,
    payrolls: INITIAL_SITE_PAYROLL,
    leaves: INITIAL_LEAVES,
    devices: INITIAL_DEVICES,
    notifications: INITIAL_NOTIFICATIONS,
    assignmentAuditLog: INITIAL_ASSIGNMENT_AUDIT,
    systemAuditLogs: INITIAL_SYSTEM_AUDIT,
    scadaStatuses: [],
    scadaTickets: [],
    materials: [],
    materialMovements: [],
    vehicles: [],
    fuelLogs: [],
    siteDocuments: [],
    siteCorrespondences: buildDefaultSiteCorrespondences(INITIAL_SITES),
    projectSites: structuredClone(INITIAL_PROJECT_SITES_DATA),
  });
  const agg = recalculateAggregates(seeded.sites, seeded.assets, seeded.employees, seeded.payrolls, seeded.pumps, seeded.attendance);
  return {
    ...seeded,
    sites: agg.sites,
    payrolls: agg.payrolls,
  };
}

interface PortalContextValue {
  state: PersistedState;
  currentUser: PortalUser | null;
  canManageOrgAssets: boolean;
  isOrgAdminRole: (role?: UserRole) => boolean;
  canManageSiteEmployees: (siteId: string) => boolean;
  canAssignValveOperator: (siteId: string) => boolean;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  setLang: (lang: Language) => void;
  navigate: (
    view: AppView,
    opts?: {
      siteId?: string;
      siteTab?: string;
      projectId?: string;
      projectTab?: ProjectSiteTab;
      ohtId?: string;
      pumpId?: string;
      billId?: string;
      problemCategory?: ProblemCategory | 'Maintenance';
      ticketId?: string;
    }
  ) => void;
  clearSelectedTicket: () => void;
  hasDualPortalChoice: (role?: UserRole) => boolean;
  enterOmPortal: () => void;
  enterProjectPortal: (tab?: ProjectSiteTab, projectId?: string) => void;
  openPortalSelector: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  goBack: () => void;
  goForward: () => void;
  loginWithId: (empId: string) => PortalUser;
  authenticateLogin: (
    identifier: string,
    password: string
  ) => Promise<
    | { ok: true; user: PortalUser }
    | { ok: true; requiresPasswordChange: true; challengeToken: string; pendingUser: PortalUser }
    | { ok: false; error: string }
  >;
  completeFirstLoginPasswordChange: (
    challengeToken: string,
    newPassword: string
  ) => Promise<{ ok: true; user: PortalUser } | { ok: false; error: string }>;
  switchRole: (userId: string) => void;
  logout: () => void;
  addSite: (site: { name: string; group: 'Rewa' | 'Independent'; cap: string; capMld: number; incharge: string; staff: number }) => Promise<void>;
  updateSite: (siteId: string, patch: Partial<SiteInfo>) => Promise<void>;
  archiveOrDeleteSite: (siteId: string, mode: 'archive' | 'permanent') => Promise<void>;
  addAsset: (input: { siteId: string; category: AssetCategory; name: string; location: string; assignedOperatorCode?: string; meterId?: string }) => Promise<void>;
  updateAsset: (assetId: string, patch: Partial<AssetRecord>) => Promise<void>;
  archiveOrDeleteAsset: (assetId: string) => Promise<void>;
  assignOhtValveOperator: (siteId: string, ohtAssetId: string, operatorCode: string | null) => Promise<boolean>;
  addSiteEmployee: (input: { siteId: string; category: EmployeeCategory; name?: string; assignedAssetId?: string }) => Promise<void>;
  updateSiteEmployee: (siteId: string, empId: string, patch: Partial<SiteEmployee>) => Promise<void>;
  reassignStaffWork: (payload: { siteId: string; empId: string; targetSiteId?: string; assignedAssetId?: string; dutyNote?: string; category?: EmployeeCategory }) => Promise<{ ok: boolean; error?: string }>;
  archiveOrDeleteSiteEmployee: (siteId: string, empId: string, mode: 'archive' | 'permanent') => Promise<void>;
  submitOhtReading: (ohtId: string, reading: number, shift: 'Morning' | 'Evening', photoSubmitted: boolean, photoFilename?: string, remarks?: string, photoDataUrl?: string) => void;
  submitPumpReading: (pumpId: string, runningHrs: number, energyKwh: number, photoSubmitted: boolean) => void;
  savePumpTime: (pumpId: string, field: 'start' | 'stop', time: string, date?: string) => Promise<boolean>;
  requestPumpTimeCorrection: (pumpId: string, requestedStartTime: string | undefined, requestedStopTime: string | undefined, reason: string, date?: string) => Promise<boolean>;
  submitPumpMeter: (pumpId: string, payload: { meterType: 'flow' | 'bulk'; reading: number; photoDataUrl?: string; photoFilename?: string; remarks?: string; isResubmit?: boolean; date?: string }) => Promise<boolean>;
  submitElectricityReading: (payload: { reading: number; photoDataUrl?: string; photoFilename?: string; date?: string; isCorrectionRequest?: boolean; reason?: string }) => Promise<boolean>;
  submitBreakdownTicket: (payload: { siteId?: string; equipment: string; equipmentId?: string; equipmentType?: 'Pump' | 'Electricity Panel' | 'Other'; categoryTag?: ProblemCategory; priority: MaintenanceTicket['priority']; description: string }) => Promise<MaintenanceTicket | null>;
  assignPumpOperator: (siteId: string, pumpId: string, operatorCode: string) => Promise<boolean>;
  decidePumpApproval: (payload: { targetType: 'flow' | 'bulk' | 'time' | 'electricity'; recordId: string; decision: 'approve' | 'reject' | 'reopen'; remarks?: string }) => Promise<boolean>;
  reportBreakdown: (siteId: string, equipment: string, priority: MaintenanceTicket['priority'], description: string, categoryTag?: ProblemCategory) => void;
  updateTicketStatus: (ticketId: string, status: MaintenanceTicket['status']) => void;
  uploadRaBillWorkbook: (payload: {
    file: File;
    siteId: string;
    namePeriod?: string;
    editableMode?: 'all-non-formula' | 'ranges';
    editableRange?: string;
    billId?: string;
  }) => Promise<{ ok: boolean; bill?: RaBill; error?: string }>;
  loadRaBillDetail: (billId: string) => Promise<{ ok: boolean; status?: number; bill?: RaBill }>;
  updateRaBillWorkbookCell: (
    billId: string,
    sheetName: string,
    cellRef: string,
    value: string | number | boolean | null,
    opts?: { allowFormulaOverride?: boolean }
  ) => Promise<{ ok: boolean; error?: string }>;
  downloadRaBillExcel: (billId: string, fallbackFilename?: string) => Promise<boolean>;
  addRaBillComment: (billId: string, text: string) => Promise<void>;
  updateRaBillStatus: (billId: string, status: RaBill['status']) => Promise<void>;
  updatePayrollStatus: (siteId: string, status: SitePayrollSummary['status'], paymentRef?: string) => void;
  registerPlantInchargeSalary: (siteId: string, paid: boolean, opts?: { month?: string; paymentRef?: string; remarks?: string }) => Promise<void>;
  correctAttendance: (empId: string, status: AttendanceRecord['status'], checkIn: string, checkOut: string, note: string) => void;
  recordFaceCheckIn: (empId: string, mode: 'Check-In' | 'Check-Out', method: 'Face' | 'Manual') => void;
  updateLeaveStatus: (leaveId: string, status: LeaveRequest['status']) => void;
  createLeaveRequest: (req: Omit<LeaveRequest, 'id' | 'status'>) => void;
  createUser: (user: Omit<PortalUser, 'initials' | 'status' | 'lastLogin'> & { password?: string }) => Promise<boolean>;
  editUserCredentials: (payload: { targetId: string; siteId?: string; username?: string; newPassword?: string; name?: string; designation?: string; status?: 'Active' | 'Inactive' }) => Promise<{ ok: boolean; error?: string }>;
  toggleUserStatus: (userId: string) => void;
  addBiometricDevice: (device: Omit<BiometricDevice, 'status' | 'lastSync'>) => Promise<boolean>;
  removeBiometricDevice: (deviceId: string, mode: 'deactivate' | 'remove') => Promise<boolean>;
  testDeviceConnection: (deviceId: string) => void;
  markNotificationsRead: () => void;
  markNotificationRead: (notifId: string) => void;
  resetDemoData: () => void;
  isSupervisorUser: (user?: PortalUser | null) => boolean;
  submitScadaDailyStatus: (
    siteId: string,
    payload: {
      status: 'Working' | 'Not Working';
      reason?: string;
      photoDataUrl?: string;
      photoFilename?: string;
      confirmTicketId?: string;
      reopenTicketId?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  updateScadaSolverStatus: (
    siteId: string,
    ticketId: string,
    payload: { problemSolverStatus: ScadaSolverStatus; remark?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  escalateScadaTicket: (
    siteId: string,
    ticketId: string,
    payload: { targetHoId: string; priority: 'Urgent' | 'Critical' | 'High'; remark: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  addMaterialItem: (
    siteId: string,
    payload: {
      itemCode: string;
      itemName: string;
      category: MaterialCategory;
      unit: string;
      availableQty: number;
      minRequiredQty: number;
      remarks?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  updateMaterialItem: (
    siteId: string,
    itemId: string,
    payload: {
      itemName?: string;
      category?: MaterialCategory;
      unit?: string;
      availableQty?: number;
      minRequiredQty?: number;
      remarks?: string;
      reason?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  useMaterialStock: (
    siteId: string,
    itemId: string,
    payload: { quantity: number; date: string; reason: string; remarks?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  dispatchMaterialToSite: (
    siteId: string,
    payload: {
      targetSiteId: string;
      itemId?: string;
      itemCode?: string;
      itemName?: string;
      category?: MaterialCategory;
      unit?: string;
      quantity: number;
      dispatchDate: string;
      challanNo: string;
      remarks?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  addVehicleRecord: (
    siteId: string,
    payload: {
      vehicleId?: string;
      vehicleType: VehicleType;
      regNumber: string;
      makeModel: string;
      fuelType: VehicleFuelType;
      driverName: string;
      assignedDate: string;
      status: VehicleStatus;
      remarks?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  updateVehicleRecord: (
    siteId: string,
    vehicleId: string,
    payload: {
      targetSiteId?: string;
      status?: VehicleStatus;
      driverName?: string;
      makeModel?: string;
      fuelType?: VehicleFuelType;
      vehicleType?: VehicleType;
      remarks?: string;
      reason?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  addFuelLogEntry: (
    siteId: string,
    payload: {
      vehicleId: string;
      date: string;
      fuelType?: VehicleFuelType;
      quantityLitres: number;
      rate: number;
      amount: number;
      odometerReading?: number;
      filledBy: string;
      purposeRemarks: string;
      billPhotoDataUrl?: string;
      billPhotoFilename?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  correctFuelLogEntry: (
    siteId: string,
    logId: string,
    payload: {
      date: string;
      quantityLitres: number;
      rate: number;
      amount: number;
      odometerReading?: number;
      filledBy: string;
      purposeRemarks: string;
      reason: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  logSiteExport: (payload: {
    siteId: string;
    moduleName: string;
    format: 'Excel' | 'PDF';
    filterSummary: string;
    rowCount: number;
  }) => Promise<void>;
  uploadSiteDocument: (
    siteId: string,
    payload: {
      file: File;
      title?: string;
      category: SiteDocumentCategory;
      notes?: string;
    }
  ) => Promise<{ ok: boolean; document?: SiteDocument; error?: string }>;
  fetchSiteDocumentPreview: (
    siteId: string,
    docId: string
  ) => Promise<{ ok: true; preview: SiteDocumentPreviewPayload } | { ok: false; error: string }>;
  fetchSiteDocumentBlobUrl: (
    siteId: string,
    docId: string
  ) => Promise<{ ok: true; blobUrl: string; mimeType: string } | { ok: false; error: string }>;
  downloadSiteDocument: (doc: SiteDocument) => Promise<{ ok: boolean; error?: string }>;
  deleteSiteDocument: (siteId: string, docId: string) => Promise<{ ok: boolean; error?: string }>;
  updateOwnProfilePhoto: (photoDataUrl: string | null) => Promise<{ ok: boolean; error?: string }>;
  updateProjectSite: (
    payload: Record<string, unknown>,
    successMsg?: string
  ) => Promise<{ ok: boolean; error?: string; projectSites?: ProjectSiteData[] }>;
  uploadProjectCorrespondencePdf: (payload: {
    projectId: string;
    correspondenceId: string;
    file: File;
  }) => Promise<{ ok: boolean; correspondence?: ProjectCorrespondenceItem; error?: string }>;
  fetchProjectCorrespondencePdfBlob: (
    projectId: string,
    correspondenceId: string
  ) => Promise<{ ok: true; blob: Blob; fileName: string } | { ok: false; error: string }>;
  importProjectProcurementExcel: (payload: {
    projectId: string;
    file: File;
    sheetName?: string;
    mode: 'append' | 'replace';
  }) => Promise<{ ok: boolean; rowsImported?: number; error?: string }>;
  saveSiteCorrespondence: (
    siteId: string,
    payload: Record<string, unknown>,
    successMsg?: string
  ) => Promise<{ ok: boolean; correspondence?: SiteCorrespondenceItem; error?: string }>;
  updateSiteCorrespondence: (
    siteId: string,
    correspondenceId: string,
    payload: Record<string, unknown>,
    successMsg?: string
  ) => Promise<{ ok: boolean; correspondence?: SiteCorrespondenceItem; error?: string }>;
  deleteSiteCorrespondence: (
    siteId: string,
    correspondenceId: string,
    successMsg?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  uploadSiteCorrespondencePdf: (payload: {
    siteId: string;
    correspondenceId: string;
    file: File;
  }) => Promise<{ ok: boolean; correspondence?: SiteCorrespondenceItem; error?: string }>;
  fetchSiteCorrespondencePdfBlob: (
    siteId: string,
    correspondenceId: string
  ) => Promise<{ ok: true; blob: Blob; fileName: string } | { ok: false; error: string }>;
}

const PortalContext = createContext<PortalContextValue | null>(null);

const PI_FORBIDDEN_VIEWS: AppView[] = ['om-dashboard', 'ho-ra-bills', 'site-staff-hrms'];

function isOrgAdminRole(role?: UserRole): boolean {
  return role === 'MD' || role === 'CEO' || role === 'OMH' || role === 'HO';
}

function isSupervisorRole(user?: PortalUser | null): boolean {
  if (!user || user.role !== 'STAFF') return false;
  return `${user.designation || ''} ${user.roleLabel || ''}`.toLowerCase().includes('supervisor');
}

interface NavSnapshot {
  view: AppView;
  siteId: string;
  siteTab: string;
  projectId: string;
  projectTab: ProjectSiteTab;
  ohtId: string;
  pumpId: string;
  billId: string;
  problemCategory: ProblemCategory | 'Maintenance';
  selectedTicketId?: string;
}

function areNavSnapshotsEqual(a: NavSnapshot, b: NavSnapshot): boolean {
  return (
    a.view === b.view &&
    a.siteId === b.siteId &&
    a.siteTab === b.siteTab &&
    a.projectId === b.projectId &&
    a.projectTab === b.projectTab &&
    a.ohtId === b.ohtId &&
    a.pumpId === b.pumpId &&
    a.billId === b.billId &&
    a.problemCategory === b.problemCategory &&
    (a.selectedTicketId || '') === (b.selectedTicketId || '')
  );
}

export const PortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const [globalSearch, setGlobalSearch] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const navHistoryRef = useRef<{ entries: NavSnapshot[]; index: number }>({
    entries: [
      {
        view: state.activeView,
        siteId: state.selectedSiteId,
        siteTab: state.selectedSiteTab || 'Overview',
        projectId: state.selectedProjectId || 'PRJ-SEHORE-01',
        projectTab: state.selectedProjectTab || 'Overview & DPR',
        ohtId: state.selectedOhtId,
        pumpId: state.selectedPumpId,
        billId: state.selectedBillId,
        problemCategory: state.selectedProblemCategory,
        selectedTicketId: state.selectedTicketId || '',
      },
    ],
    index: 0,
  });
  const [navHistory, setNavHistory] = useState(navHistoryRef.current);

  const commitNavHistory = (next: { entries: NavSnapshot[]; index: number }) => {
    navHistoryRef.current = next;
    setNavHistory(next);
  };

  const resetNavHistoryTo = (snap: NavSnapshot) => {
    commitNavHistory({ entries: [snap], index: 0 });
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3400);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const currentUser = state.users.find((u) => u.id === state.currentUserId) ?? null;
  const canManageOrgAssets = isOrgAdminRole(currentUser?.role);

  const canManageSiteEmployees = (siteId: string) => {
    if (!currentUser) return false;
    if (isOrgAdminRole(currentUser.role)) return true;
    return currentUser.role === 'PI' && currentUser.siteId === siteId;
  };

  const canAssignValveOperator = (siteId: string) => {
    if (!currentUser) return false;
    if (isOrgAdminRole(currentUser.role)) return true;
    return currentUser.role === 'PI' && currentUser.siteId === siteId;
  };

  // Sync with backend Express database when active user changes or on startup
  const refreshFromBackend = async (userId?: string | null) => {
    try {
      const res = await fetch('/api/state', {
        headers: userId ? { 'x-user-id': userId } : {},
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data && Array.isArray(data.sites) && Array.isArray(data.assets) && Array.isArray(data.employees)) {
        setState((prev) => {
          const incomingUsers: PortalUser[] = Array.isArray(data.users) ? data.users : prev.users;
          const activeUser = prev.currentUserId
            ? prev.users.find((u) => u.id === prev.currentUserId)
            : undefined;
          const mergedUsers =
            activeUser && !incomingUsers.some((u) => u.id === activeUser.id)
              ? [...incomingUsers, activeUser]
              : incomingUsers;
          return {
            ...prev,
            damehdiImportVersion: data.damehdiImportVersion ?? prev.damehdiImportVersion,
            damehdiImportSummary: data.damehdiImportSummary,
            users: mergedUsers,
            sites: data.sites.length > 0 ? data.sites : prev.sites,
          assets: data.assets,
          employees: data.employees,
          ohts: data.ohts ?? prev.ohts,
          pumps: data.pumps ?? prev.pumps,
          pumpOperations: data.pumpOperations ?? prev.pumpOperations,
          electricityLogs: data.electricityLogs ?? prev.electricityLogs,
          pumpApprovalLogs: data.pumpApprovalLogs ?? prev.pumpApprovalLogs,
          tickets: data.tickets ?? prev.tickets,
          raBills: (data.raBills ?? prev.raBills).map((incoming: RaBill) => {
            if (incoming.workbookSheets) return incoming;
            const cached = prev.raBills.find(
              (pb) => pb.id === incoming.id && pb.uploadedAt === incoming.uploadedAt
            );
            return cached?.workbookSheets ? { ...incoming, workbookSheets: cached.workbookSheets } : incoming;
          }),
          attendance: data.attendance ?? prev.attendance,
          payrolls: data.payrolls ?? prev.payrolls,
          leaves: data.leaves ?? prev.leaves,
          devices: data.devices ?? prev.devices,
          notifications: data.notifications ?? prev.notifications,
            assignmentAuditLog: data.assignmentAuditLog ?? prev.assignmentAuditLog,
            systemAuditLogs: data.systemAuditLogs ?? prev.systemAuditLogs,
            scadaStatuses: Array.isArray(data.scadaStatuses) ? data.scadaStatuses : prev.scadaStatuses,
            scadaTickets: Array.isArray(data.scadaTickets) ? data.scadaTickets : prev.scadaTickets,
            materials: Array.isArray(data.materials) ? data.materials : prev.materials,
            materialMovements: Array.isArray(data.materialMovements) ? data.materialMovements : prev.materialMovements,
            vehicles: Array.isArray(data.vehicles) ? data.vehicles : prev.vehicles,
            fuelLogs: Array.isArray(data.fuelLogs) ? data.fuelLogs : prev.fuelLogs,
            siteDocuments: Array.isArray(data.siteDocuments) ? data.siteDocuments : prev.siteDocuments,
            siteCorrespondences: Array.isArray(data.siteCorrespondences)
              ? data.siteCorrespondences
              : prev.siteCorrespondences,
            projectSites:
              Array.isArray(data.projectSites) && data.projectSites.length > 0
                ? data.projectSites
                : prev.projectSites,
          };
        });
      }
    } catch {
      // Graceful offline/build-preview fallback if API unavailable
    }
  };

  useEffect(() => {
    refreshFromBackend(state.currentUserId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncOperationalToBackend = async (next: PersistedState) => {
    if (!next.currentUserId) return;
    try {
      await fetch('/api/state/operational', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': next.currentUserId,
        },
        body: JSON.stringify({
          ohts: next.ohts,
          pumps: next.pumps,
          tickets: next.tickets,
          raBills: next.raBills,
          attendance: next.attendance,
          payrolls: next.payrolls,
          leaves: next.leaves,
          notifications: next.notifications,
        }),
      });
    } catch {
      // ignore offline
    }
  };

  const hasDualPortalChoice = (role?: UserRole): boolean =>
    role === 'MD' || role === 'CEO' || role === 'HO';

  const getDefaultViewForUser = (user: PortalUser): { view: AppView; siteId: string } => {
    switch (user.role) {
      case 'MD':
      case 'CEO':
      case 'HO':
        return { view: 'portal-selector', siteId: 'SITE-05' };
      case 'OMH':
        return { view: 'om-dashboard', siteId: 'SITE-05' };
      case 'PI':
        return { view: 'site-dashboard', siteId: user.siteId || 'SITE-05' };
      case 'PO':
        return { view: 'pump-operator-form', siteId: user.siteId || 'SITE-05' };
      case 'VO':
        return { view: 'valve-operator-form', siteId: user.siteId || 'SITE-05' };
      case 'STAFF':
        return { view: 'hrms-attendance', siteId: user.siteId || 'SITE-01' };
    }
  };

  const VO_ALLOWED_VIEWS: AppView[] = ['valve-operator-form', 'oht-tracker'];
  const PO_ALLOWED_VIEWS: AppView[] = ['face-checkin', 'pump-operator-form'];
  const STAFF_ALLOWED_VIEWS: AppView[] = ['hrms-attendance'];

  const activateAuthenticatedUser = async (authedUser: PortalUser) => {
    const target = getDefaultViewForUser(authedUser);
    setState((prev) => ({
      ...prev,
      users: prev.users.some((u) => u.id === authedUser.id)
        ? prev.users.map((u) => (u.id === authedUser.id ? authedUser : u))
        : [...prev.users, authedUser],
      currentUserId: authedUser.id,
      activeView: target.view,
      selectedSiteId: target.siteId,
      selectedSiteTab: 'Overview',
      selectedProjectId: 'PRJ-SEHORE-01',
      selectedProjectTab: 'Overview & DPR',
      selectedOhtId: '',
      selectedTicketId: '',
    }));
    resetNavHistoryTo({
      view: target.view,
      siteId: target.siteId,
      siteTab: 'Overview',
      projectId: 'PRJ-SEHORE-01',
      projectTab: 'Overview & DPR',
      ohtId: '',
      pumpId: state.selectedPumpId,
      billId: state.selectedBillId,
      problemCategory: state.selectedProblemCategory,
      selectedTicketId: '',
    });
    setGlobalSearch('');
    await refreshFromBackend(authedUser.id);
  };

  const authenticateLogin = async (
    identifier: string,
    password: string
  ): Promise<
    | { ok: true; user: PortalUser }
    | { ok: true; requiresPasswordChange: true; challengeToken: string; pendingUser: PortalUser }
    | { ok: false; error: string }
  > => {
    const cleanId = identifier.trim();
    const cleanPw = password;
    if (!cleanId || !cleanPw) {
      return { ok: false, error: 'Please enter both Username / Employee ID and Password.' };
    }
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanId, password: cleanPw }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Invalid username or password.' };
      }
      if (data.requiresPasswordChange && data.challengeToken && data.pendingUser) {
        return {
          ok: true,
          requiresPasswordChange: true,
          challengeToken: String(data.challengeToken),
          pendingUser: data.pendingUser as PortalUser,
        };
      }
      const authedUser = data.user as PortalUser;
      await activateAuthenticatedUser(authedUser);
      return { ok: true, user: authedUser };
    } catch {
      const user = loginWithId(cleanId);
      return { ok: true, user };
    }
  };

  const completeFirstLoginPasswordChange = async (
    challengeToken: string,
    newPassword: string
  ): Promise<{ ok: true; user: PortalUser } | { ok: false; error: string }> => {
    try {
      const res = await fetch('/api/auth/change-first-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeToken, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Unable to update password.' };
      }
      const authedUser = data.user as PortalUser;
      await activateAuthenticatedUser(authedUser);
      showToast('Password updated. Welcome to the portal.');
      return { ok: true, user: authedUser };
    } catch {
      return { ok: false, error: 'Network error while updating password.' };
    }
  };

  const loginWithId = (rawId: string): PortalUser => {
    const norm = rawId.trim().toUpperCase();
    let user = state.users.find(
      (u) =>
        (u.id.toUpperCase() === norm || (u.username && u.username.toUpperCase() === norm)) &&
        u.status === 'Active'
    );
    let dynamicNewUser: PortalUser | null = null;
    if (!user) {
      // Check active site employees for dynamic login
      const matchedEmp = state.employees.find(
        (e) =>
          (e.id.toUpperCase() === norm || (e.username && e.username.toUpperCase() === norm)) &&
          e.status === 'Active'
      );
      if (matchedEmp) {
        const siteName = state.sites.find((s) => s.id === matchedEmp.siteId)?.name || matchedEmp.siteId;
        const role: UserRole =
          matchedEmp.category === 'Plant Incharge'
            ? 'PI'
            : matchedEmp.category === 'Pump Operator'
            ? 'PO'
            : matchedEmp.category === 'Valve Operator' || matchedEmp.additionalRole === 'Valve Operator'
            ? 'VO'
            : 'STAFF';
        dynamicNewUser = {
          id: matchedEmp.id,
          username: matchedEmp.username || matchedEmp.id,
          name: matchedEmp.name,
          initials: matchedEmp.id.slice(0, 2),
          role,
          roleLabel: matchedEmp.designation || matchedEmp.category,
          designation: matchedEmp.designation || matchedEmp.category,
          scopeLabel: matchedEmp.assignedAssetId ? `${siteName} · ${matchedEmp.assignedAssetId}` : `${siteName} Only`,
          siteId: matchedEmp.siteId,
          status: 'Active',
          lastLogin: 'Just Now',
        };
        user = dynamicNewUser;
      } else if (norm.startsWith('MD')) {
        user = state.users.find((u) => u.role === 'MD') || state.users[0];
      } else if (norm.startsWith('CEO')) {
        user = state.users.find((u) => u.role === 'CEO') || state.users[0];
      } else if (norm.startsWith('HO')) {
        user = state.users.find((u) => u.role === 'HO')!;
      } else if (norm.startsWith('PI')) {
        user = state.users.find((u) => u.role === 'PI')!;
      } else if (norm.startsWith('PO')) {
        user = state.users.find((u) => u.role === 'PO')!;
      } else if (norm.startsWith('VO')) {
        user = state.users.find((u) => u.role === 'VO')!;
      } else {
        user = state.users.find((u) => u.role === 'MD') || state.users.find((u) => u.role === 'OMH') || state.users[0];
      }
    }
    const target = getDefaultViewForUser(user);
    setState((prev) => ({
      ...prev,
      users: dynamicNewUser && !prev.users.some((u) => u.id === dynamicNewUser!.id)
        ? [...prev.users, dynamicNewUser]
        : prev.users,
      currentUserId: user!.id,
      activeView: target.view,
      selectedSiteId: target.siteId,
      selectedSiteTab: 'Overview',
      selectedProjectId: prev.selectedProjectId || 'PRJ-SEHORE-01',
      selectedProjectTab: prev.selectedProjectTab || 'Overview & DPR',
      selectedOhtId: '',
    }));
    resetNavHistoryTo({
      view: target.view,
      siteId: target.siteId,
      siteTab: 'Overview',
      projectId: state.selectedProjectId || 'PRJ-SEHORE-01',
      projectTab: state.selectedProjectTab || 'Overview & DPR',
      ohtId: '',
      pumpId: state.selectedPumpId,
      billId: state.selectedBillId,
      problemCategory: state.selectedProblemCategory,
    });
    setGlobalSearch('');
    refreshFromBackend(user.id);
    return user;
  };

  const switchRole = (userId: string) => {
    const user = state.users.find((u) => u.id === userId);
    if (!user) return;
    const target = getDefaultViewForUser(user);
    const nextOhtId = user.role === 'VO' ? '' : state.selectedOhtId;
    setState((prev) => ({
      ...prev,
      currentUserId: user.id,
      activeView: target.view,
      selectedSiteId: target.siteId,
      selectedSiteTab: 'Overview',
      selectedProjectId: prev.selectedProjectId || 'PRJ-SEHORE-01',
      selectedProjectTab: prev.selectedProjectTab || 'Overview & DPR',
      selectedOhtId: user.role === 'VO' ? '' : prev.selectedOhtId,
    }));
    resetNavHistoryTo({
      view: target.view,
      siteId: target.siteId,
      siteTab: 'Overview',
      projectId: state.selectedProjectId || 'PRJ-SEHORE-01',
      projectTab: state.selectedProjectTab || 'Overview & DPR',
      ohtId: nextOhtId,
      pumpId: state.selectedPumpId,
      billId: state.selectedBillId,
      problemCategory: state.selectedProblemCategory,
    });
    setGlobalSearch('');
    refreshFromBackend(user.id);
    showToast(`Switched active session to ${user.name} (${user.roleLabel})`);
  };

  const logout = () => {
    setState((prev) => ({
      ...prev,
      currentUserId: null,
      activeView: 'login',
      selectedSiteTab: 'Overview',
      selectedProjectId: prev.selectedProjectId || 'PRJ-SEHORE-01',
      selectedProjectTab: prev.selectedProjectTab || 'Overview & DPR',
    }));
    resetNavHistoryTo({
      view: 'login',
      siteId: state.selectedSiteId,
      siteTab: 'Overview',
      projectId: state.selectedProjectId || 'PRJ-SEHORE-01',
      projectTab: state.selectedProjectTab || 'Overview & DPR',
      ohtId: state.selectedOhtId,
      pumpId: state.selectedPumpId,
      billId: state.selectedBillId,
      problemCategory: state.selectedProblemCategory,
    });
    setGlobalSearch('');
    refreshFromBackend(null);
  };

  const navigate = (
    view: AppView,
    opts?: {
      siteId?: string;
      siteTab?: string;
      projectId?: string;
      projectTab?: ProjectSiteTab;
      ohtId?: string;
      pumpId?: string;
      billId?: string;
      problemCategory?: ProblemCategory | 'Maintenance';
      ticketId?: string;
    }
  ) => {
    // Enforce site-scoped role locks on navigation
    if (
      (view === 'portal-selector' || view === 'project-site') &&
      currentUser &&
      !hasDualPortalChoice(currentUser.role)
    ) {
      showToast('Access Denied: Project Site portal is restricted to MD, CEO, and HO Team.');
      return;
    }
    if (
      currentUser &&
      (currentUser.role === 'MD' || currentUser.role === 'CEO' || currentUser.role === 'HO' || currentUser.role === 'PI' || currentUser.role === 'STAFF') &&
      view === 'face-checkin'
    ) {
      showToast('Face Check-In is not required for this role.');
      return;
    }
    if (currentUser && (currentUser.role === 'PI' || currentUser.role === 'PO' || currentUser.role === 'VO' || currentUser.role === 'STAFF')) {
      if (PI_FORBIDDEN_VIEWS.includes(view)) {
        showToast('Access Denied: Restricted to MD / CEO / O&M Head / HO Team.');
        return;
      }
      if (currentUser.role === 'VO' && !VO_ALLOWED_VIEWS.includes(view)) {
        showToast('Access Denied – Valve Operators can only access their assigned OHT.');
        return;
      }
      if (currentUser.role === 'PO' && !PO_ALLOWED_VIEWS.includes(view)) {
        showToast('Access Denied – Pump Operators can only access Face Check-In and Pump Operations.');
        return;
      }
      if (currentUser.role === 'STAFF') {
        const supAllowed = isSupervisorRole(currentUser) && view === 'site-dashboard';
        if (!STAFF_ALLOWED_VIEWS.includes(view) && !supAllowed) {
          showToast('Access Denied – Site Staff can only access their Attendance & Profile view.');
          return;
        }
      }
      if (opts?.siteId && currentUser.siteId && opts.siteId !== currentUser.siteId) {
        showToast('Access Denied: You can only view your assigned site.');
        return;
      }
      if (view === 'ra-bill-editor' && opts?.billId && currentUser.role === 'PI') {
        const targetBill = state.raBills.find((b) => b.id === opts.billId);
        if (targetBill && targetBill.siteId !== currentUser.siteId) {
          showToast('Access Denied: You can only view RA Bills of your assigned site.');
          return;
        }
      }
    }

    const nextSiteId =
      currentUser?.siteId && (currentUser.role === 'PI' || currentUser.role === 'PO' || currentUser.role === 'VO' || currentUser.role === 'STAFF')
        ? currentUser.siteId
        : opts?.siteId ?? state.selectedSiteId;
    const nextSiteTab =
      view === 'site-dashboard'
        ? opts?.siteTab || 'Overview'
        : state.selectedSiteTab || 'Overview';
    const nextProjectId =
      view === 'project-site'
        ? opts?.projectId || state.selectedProjectId || 'PRJ-SEHORE-01'
        : state.selectedProjectId || 'PRJ-SEHORE-01';
    const nextProjectTab: ProjectSiteTab =
      view === 'project-site'
        ? opts?.projectTab || state.selectedProjectTab || 'Overview & DPR'
        : state.selectedProjectTab || 'Overview & DPR';
    const nextOhtId = opts?.ohtId ?? state.selectedOhtId;
    const nextPumpId = opts?.pumpId ?? state.selectedPumpId;
    const nextBillId = opts?.billId ?? state.selectedBillId;
    const nextProblemCategory = opts?.problemCategory ?? state.selectedProblemCategory;
    const nextTicketId = opts?.ticketId ?? '';

    const nextSnap: NavSnapshot = {
      view,
      siteId: nextSiteId,
      siteTab: nextSiteTab,
      projectId: nextProjectId,
      projectTab: nextProjectTab,
      ohtId: nextOhtId,
      pumpId: nextPumpId,
      billId: nextBillId,
      problemCategory: nextProblemCategory,
      selectedTicketId: nextTicketId,
    };

    const curHist = navHistoryRef.current;
    const currentSnap = curHist.entries[curHist.index];
    if (!currentSnap || !areNavSnapshotsEqual(currentSnap, nextSnap)) {
      const sliced = curHist.entries.slice(0, curHist.index + 1);
      const nextEntries = [...sliced, nextSnap].slice(-50);
      commitNavHistory({
        entries: nextEntries,
        index: nextEntries.length - 1,
      });
    }

    setState((prev) => ({
      ...prev,
      activeView: view,
      selectedSiteId: nextSiteId,
      selectedSiteTab: nextSiteTab,
      selectedProjectId: nextProjectId,
      selectedProjectTab: nextProjectTab,
      selectedOhtId: nextOhtId,
      selectedPumpId: nextPumpId,
      selectedBillId: nextBillId,
      selectedProblemCategory: nextProblemCategory,
      selectedTicketId: nextTicketId,
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const clearSelectedTicket = () => {
    setState((prev) => ({
      ...prev,
      selectedTicketId: '',
    }));
  };

  const enterOmPortal = () => {
    if (!currentUser) return;
    if (currentUser.role === 'HO') {
      navigate('ho-ra-bills', { siteId: 'SITE-05' });
    } else {
      navigate('om-dashboard', { siteId: 'SITE-05' });
    }
  };

  const enterProjectPortal = (tab: ProjectSiteTab = 'Overview & DPR', projectId?: string) => {
    if (!hasDualPortalChoice(currentUser?.role)) {
      showToast('Access Denied: Project Site portal is restricted to MD, CEO, and HO Team.');
      return;
    }
    navigate('project-site', {
      projectTab: tab,
      projectId: projectId || state.selectedProjectId || 'PRJ-SEHORE-01',
    });
  };

  const openPortalSelector = () => {
    if (!hasDualPortalChoice(currentUser?.role)) return;
    navigate('portal-selector');
  };

  const canGoBack = navHistory.index > 0;
  const canGoForward = navHistory.index < navHistory.entries.length - 1;

  const applyNavSnapshot = (snap: NavSnapshot) => {
    setState((prev) => ({
      ...prev,
      activeView: snap.view,
      selectedSiteId:
        currentUser?.siteId && (currentUser.role === 'PI' || currentUser.role === 'PO' || currentUser.role === 'VO' || currentUser.role === 'STAFF')
          ? currentUser.siteId
          : snap.siteId,
      selectedSiteTab: snap.siteTab || 'Overview',
      selectedProjectId: snap.projectId || 'PRJ-SEHORE-01',
      selectedProjectTab: snap.projectTab || 'Overview & DPR',
      selectedOhtId: snap.ohtId,
      selectedPumpId: snap.pumpId,
      selectedBillId: snap.billId,
      selectedProblemCategory: snap.problemCategory,
      selectedTicketId: snap.selectedTicketId || '',
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    const cur = navHistoryRef.current;
    if (cur.index <= 0) return;
    const nextIndex = cur.index - 1;
    const snap = cur.entries[nextIndex];
    if (!snap) return;
    commitNavHistory({ entries: cur.entries, index: nextIndex });
    applyNavSnapshot(snap);
  };

  const goForward = () => {
    const cur = navHistoryRef.current;
    if (cur.index >= cur.entries.length - 1) return;
    const nextIndex = cur.index + 1;
    const snap = cur.entries[nextIndex];
    if (!snap) return;
    commitNavHistory({ entries: cur.entries, index: nextIndex });
    applyNavSnapshot(snap);
  };

  const setLang = (lang: Language) => setState((prev) => ({ ...prev, lang }));
  const toggleSidebar = () => setSidebarCollapsed((c) => !c);

  // =========================================================================
  // SITE MANAGEMENT (O&M Head & HO Team ONLY)
  // =========================================================================
  const addSite = async (input: {
    name: string;
    group: 'Rewa' | 'Independent';
    cap: string;
    capMld: number;
    incharge: string;
    staff: number;
  }) => {
    if (!canManageOrgAssets) {
      showToast('Access Denied: Only O&M Head or HO Team can add sites.');
      return;
    }

    try {
      const res = await fetch('/api/sites', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify(input),
      });
      if (res.status === 403) {
        const err = await res.json();
        showToast(err.error || 'Forbidden.');
        return;
      }
      if (res.ok) {
        await refreshFromBackend(currentUser?.id);
        showToast(`Added ${input.name} with 2 IPS, 2 OHMBR, and 30 OHTs.`);
        return;
      }
    } catch {
      // fallback to local calculation
    }

    setState((prev) => {
      const maxNum = prev.sites.reduce((m, s) => Math.max(m, parseInt(s.id.replace('SITE-', ''), 10) || 0), 0);
      const nextNum = maxNum + 1;
      const siteId = `SITE-${String(nextNum).padStart(2, '0')}`;
      const newSite: SiteInfo = {
        id: siteId,
        name: input.name,
        group: input.group,
        cap: input.cap,
        capMld: input.capMld,
        incharge: input.incharge,
        staff: input.staff,
        presentToday: Math.max(0, input.staff - 2),
        ohtCount: 30,
        ohtSubmitted: 0,
        ohmbrCount: 2,
        ipsCount: 2,
        pumpsCount: 8,
        motorsCount: 8,
        kwh: '0 kWh',
        kwhNum: 0,
        status: 'Running',
        statusType: 'success',
      };
      const newAssets = [...prev.assets, ...buildDefaultAssetsForSite(newSite)];
      const newEmps = [...prev.employees, ...buildDefaultEmployeesForSite(newSite, nextNum - 1)];
      const newPumps = [...prev.pumps, ...buildDefaultPumpsForSite(newSite)];
      const newSites = [...prev.sites, newSite];
      const agg = recalculateAggregates(newSites, newAssets, newEmps, prev.payrolls);
      return { ...prev, sites: agg.sites, assets: newAssets, employees: newEmps, pumps: newPumps, payrolls: agg.payrolls };
    });
    showToast(`Added ${input.name} with 2 IPS, 2 OHMBR, and 30 OHTs.`);
  };

  const updateSite = async (siteId: string, patch: Partial<SiteInfo>) => {
    if (!canManageOrgAssets) {
      showToast('Access Denied: Only O&M Head or HO Team can modify sites.');
      return;
    }

    try {
      const res = await fetch(`/api/sites/${siteId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify(patch),
      });
      if (res.status === 403) {
        const err = await res.json();
        showToast(err.error || 'Forbidden.');
        return;
      }
      if (res.ok) {
        await refreshFromBackend(currentUser?.id);
        showToast(`Updated site details for ${siteId}.`);
        return;
      }
    } catch {
      // fallback
    }

    setState((prev) => {
      const sites = prev.sites.map((s) => (s.id === siteId ? { ...s, ...patch } : s));
      const employees = patch.incharge
        ? prev.employees.map((e) => (e.siteId === siteId && e.category === 'Plant Incharge' ? { ...e, name: patch.incharge! } : e))
        : prev.employees;
      const agg = recalculateAggregates(sites, prev.assets, employees, prev.payrolls);
      return { ...prev, sites: agg.sites, employees, payrolls: agg.payrolls };
    });
    showToast(`Updated site details for ${siteId}.`);
  };

  const archiveOrDeleteSite = async (siteId: string, mode: 'archive' | 'permanent') => {
    if (!canManageOrgAssets) {
      showToast('Access Denied: Only O&M Head or HO Team can archive or delete sites.');
      return;
    }

    try {
      const res = await fetch(`/api/sites/${siteId}?mode=${mode}`, {
        method: 'DELETE',
        headers: { 'x-user-id': currentUser?.id || '' },
      });
      if (res.status === 403) {
        const err = await res.json();
        showToast(err.error || 'Forbidden.');
        return;
      }
      if (res.ok) {
        await refreshFromBackend(currentUser?.id);
        showToast(
          mode === 'archive'
            ? `Site ${siteId} archived. Historical readings, photos, and reports preserved.`
            : `Site ${siteId} removed from active registry (historical logs preserved).`
        );
        return;
      }
    } catch {
      // fallback
    }

    setState((prev) => {
      const sites =
        mode === 'archive'
          ? prev.sites.map((s) => (s.id === siteId ? { ...s, archived: true } : s))
          : prev.sites.filter((s) => s.id !== siteId);
      const assets = prev.assets.map((a) => (a.siteId === siteId ? { ...a, archived: true, status: 'Archived' as const } : a));
      const employees = prev.employees.map((e) => (e.siteId === siteId ? { ...e, status: 'Archived' as const } : e));
      const agg = recalculateAggregates(sites, assets, employees, prev.payrolls);
      return { ...prev, sites: agg.sites, assets, employees, payrolls: agg.payrolls };
    });
    showToast(`Site ${siteId} ${mode === 'archive' ? 'archived' : 'removed'} (history preserved).`);
  };

  // =========================================================================
  // ASSET MANAGEMENT (OHT, OHMBR, IPS)
  // =========================================================================
  const addAsset = async (input: {
    siteId: string;
    category: AssetCategory;
    name: string;
    location: string;
    assignedOperatorCode?: string;
    meterId?: string;
  }) => {
    if (!canManageOrgAssets) {
      showToast('Access Denied: Only O&M Head or HO Team can add OHT, OHMBR, or IPS assets.');
      return;
    }

    try {
      const res = await fetch('/api/assets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify(input),
      });
      if (res.status === 403) {
        const err = await res.json();
        showToast(err.error || 'Forbidden.');
        return;
      }
      if (res.ok) {
        await refreshFromBackend(currentUser?.id);
        showToast(`Added ${input.category} asset "${input.name}" to ${input.siteId}.`);
        return;
      }
    } catch {
      // fallback
    }

    setState((prev) => {
      const existingCat = prev.assets.filter((a) => a.siteId === input.siteId && a.category === input.category);
      const numStr = String(existingCat.length + 1).padStart(2, '0');
      const siteShort = input.siteId.replace('SITE-', 'S');
      const assetName = input.name.trim() || `${input.category}-${numStr}`;
      const opEmp = input.assignedOperatorCode
        ? prev.employees.find((e) => e.siteId === input.siteId && e.id === input.assignedOperatorCode)
        : undefined;
      const newAsset: AssetRecord = {
        id: `AST-${siteShort}-${input.category}-${numStr}-${Date.now().toString().slice(-3)}`,
        name: assetName,
        siteId: input.siteId,
        category: input.category,
        location: input.location.trim() || 'Zone A',
        status: 'Active',
        assignedOperatorCode: opEmp?.id || input.assignedOperatorCode,
        assignedOperatorName: opEmp?.name || input.assignedOperatorCode,
        meterId: input.meterId || (input.category === 'OHT' ? `BFM-${siteShort}-${numStr}` : undefined),
        createdAt: new Date().toISOString().slice(0, 10),
        archived: false,
      };
      const assets = [...prev.assets, newAsset];
      const agg = recalculateAggregates(prev.sites, assets, prev.employees, prev.payrolls);
      return { ...prev, assets, sites: agg.sites, payrolls: agg.payrolls };
    });
    showToast(`Added ${input.category} asset "${input.name}".`);
  };

  const updateAsset = async (assetId: string, patch: Partial<AssetRecord>) => {
    const existing = state.assets.find((a) => a.id === assetId);
    if (!existing) return;

    const isAssignOnly =
      patch.assignedOperatorCode !== undefined &&
      patch.name === undefined &&
      patch.location === undefined &&
      patch.status === undefined &&
      patch.meterId === undefined;

    if (!canManageOrgAssets) {
      if (!(currentUser?.role === 'PI' && currentUser.siteId === existing.siteId && isAssignOnly)) {
        showToast('Access Denied: Only O&M Head or HO Team can edit asset definitions.');
        return;
      }
    }

    try {
      const res = await fetch(`/api/assets/${assetId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify(patch),
      });
      if (res.status === 403) {
        const err = await res.json();
        showToast(err.error || 'Forbidden.');
        return;
      }
      if (res.ok) {
        await refreshFromBackend(currentUser?.id);
        showToast(isAssignOnly ? `Operator assigned to ${existing.name}.` : `Updated asset ${existing.name}.`);
        return;
      }
    } catch {
      // fallback
    }

    setState((prev) => {
      const opEmp = patch.assignedOperatorCode
        ? prev.employees.find((e) => e.siteId === existing.siteId && e.id === patch.assignedOperatorCode)
        : undefined;
      const assets = prev.assets.map((a) =>
        a.id === assetId
          ? {
              ...a,
              ...patch,
              assignedOperatorName:
                patch.assignedOperatorCode !== undefined
                  ? opEmp?.name || patch.assignedOperatorCode
                  : a.assignedOperatorName,
            }
          : a
      );
      const agg = recalculateAggregates(prev.sites, assets, prev.employees, prev.payrolls);
      return { ...prev, assets, sites: agg.sites, payrolls: agg.payrolls };
    });
    showToast(`Updated asset ${existing.name}.`);
  };

  const archiveOrDeleteAsset = async (assetId: string) => {
    if (!canManageOrgAssets) {
      showToast('Access Denied: Only O&M Head or HO Team can archive or delete assets.');
      return;
    }

    try {
      const res = await fetch(`/api/assets/${assetId}`, {
        method: 'DELETE',
        headers: { 'x-user-id': currentUser?.id || '' },
      });
      if (res.status === 403) {
        const err = await res.json();
        showToast(err.error || 'Forbidden.');
        return;
      }
      if (res.ok) {
        await refreshFromBackend(currentUser?.id);
        showToast('Asset archived. Historical readings, photos, and reports preserved.');
        return;
      }
    } catch {
      // fallback
    }

    setState((prev) => {
      const assets = prev.assets.map((a) => (a.id === assetId ? { ...a, archived: true, status: 'Archived' as const } : a));
      const agg = recalculateAggregates(prev.sites, assets, prev.employees, prev.payrolls);
      return { ...prev, assets, sites: agg.sites, payrolls: agg.payrolls };
    });
    showToast('Asset archived (historical records preserved).');
  };

  // =========================================================================
  // OHT VALVE OPERATOR ASSIGNMENT (Plant Incharge for own site + HO/OMH)
  // Enforces strict 1-to-1 OHT <-> Valve Operator mapping + Audit + Alerts
  // =========================================================================
  const assignOhtValveOperator = async (
    siteId: string,
    ohtAssetId: string,
    operatorCode: string | null
  ): Promise<boolean> => {
    if (!canAssignValveOperator(siteId)) {
      showToast('Access Denied: Only Plant Incharge (own site) or HO Team can assign Valve Operators.');
      return false;
    }

    try {
      const res = await fetch('/api/oht-assignments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify({ siteId, ohtAssetId, operatorCode }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Invalid operator assignment request.' }));
        showToast(err.error || 'Failed to update OHT Valve Operator assignment.');
        return false;
      }
      await refreshFromBackend(currentUser?.id);
      showToast(operatorCode ? 'Operator assigned successfully' : 'Valve operator assignment removed');
      return true;
    } catch {
      // Offline/preview fallback if server not reachable
    }

    const targetOht = state.assets.find(
      (a) =>
        a.siteId === siteId &&
        a.category === 'OHT' &&
        !a.archived &&
        a.status !== 'Archived' &&
        (a.id === ohtAssetId || a.name === ohtAssetId)
    );
    if (!targetOht) {
      showToast('Invalid OHT selection for this site.');
      return false;
    }

    let nextOpCode: string | undefined;
    let nextOpName: string | undefined;
    if (operatorCode) {
      const emp = state.employees.find(
        (e) => e.siteId === siteId && e.id === operatorCode && e.category === 'Valve Operator' && e.status === 'Active'
      );
      if (!emp) {
        showToast('Invalid action: Selected employee is not an active Valve Operator of this site.');
        return false;
      }
      nextOpCode = emp.id;
      nextOpName = emp.name;
    }

    const prevOpCode = targetOht.assignedOperatorCode || null;
    const prevOpName = targetOht.assignedOperatorName || null;
    const siteName = state.sites.find((s) => s.id === siteId)?.name || siteId;
    const nowStamp = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    setState((prev) => {
      const assets = prev.assets.map((a) => {
        if (a.siteId === siteId && a.category === 'OHT' && !a.archived) {
          if (a.id === targetOht.id) {
            return { ...a, assignedOperatorCode: nextOpCode, assignedOperatorName: nextOpName };
          }
          if (nextOpCode && a.assignedOperatorCode === nextOpCode) {
            return { ...a, assignedOperatorCode: undefined, assignedOperatorName: undefined };
          }
        }
        return a;
      });

      const employees = prev.employees.map((e) => {
        if (e.siteId === siteId && e.category === 'Valve Operator') {
          if (nextOpCode && e.id === nextOpCode) {
            return { ...e, assignedAssetId: targetOht.name };
          }
          if (e.assignedAssetId === targetOht.name) {
            return { ...e, assignedAssetId: undefined };
          }
        }
        return e;
      });

      const ohts = prev.ohts.map((o) => {
        if (o.siteId === siteId && o.id === targetOht.name) {
          return {
            ...o,
            operatorCode: nextOpCode || 'Unassigned',
            operatorName: nextOpName || 'Unassigned',
          };
        }
        if (nextOpCode && o.siteId === siteId && o.operatorCode === nextOpCode && o.id !== targetOht.name) {
          return { ...o, operatorCode: 'Unassigned', operatorName: 'Unassigned' };
        }
        return o;
      });

      const users = prev.users.map((u) => {
        if (u.role === 'VO' && u.siteId === siteId) {
          if (nextOpCode && u.id === nextOpCode) {
            return { ...u, scopeLabel: `${siteName} · ${targetOht.name}` };
          }
          if (prevOpCode && u.id === prevOpCode) {
            return { ...u, scopeLabel: `${siteName} · Unassigned` };
          }
        }
        return u;
      });

      const action: OhtAssignmentAuditEntry['action'] = !nextOpCode
        ? 'Removed'
        : prevOpCode
        ? 'Reassigned'
        : 'Assigned';

      const auditEntry: OhtAssignmentAuditEntry = {
        id: `AUD-${Date.now().toString().slice(-6)}`,
        siteId,
        siteName,
        ohtAssetId: targetOht.id,
        ohtName: targetOht.name,
        previousOperatorCode: prevOpCode,
        previousOperatorName: prevOpName,
        newOperatorCode: nextOpCode || null,
        newOperatorName: nextOpName || null,
        changedById: currentUser?.id || 'SYSTEM',
        changedByName: currentUser?.name || 'System',
        changedByRole: currentUser?.roleLabel || 'Admin',
        timestamp: nowStamp,
        action,
      };

      const notif: PortalNotification = {
        id: `N-ASG-${Date.now().toString().slice(-6)}`,
        title: `OHT Assignment ${action} · ${targetOht.name} (${siteName})`,
        detail: `${prevOpCode ? `${prevOpCode} (${prevOpName || prevOpCode})` : 'Unassigned'} → ${
          nextOpCode ? `${nextOpCode} (${nextOpName || nextOpCode})` : 'Unassigned'
        } by ${currentUser?.name || 'System'}`,
        time: 'Just Now',
        tone: nextOpCode ? 'accent' : 'warning',
        unread: true,
        targetView: 'oht-tracker',
        audienceRoles: ['MD', 'CEO', 'OMH', 'HO', 'PI'],
        siteId,
      };

      return {
        ...prev,
        assets,
        employees,
        ohts,
        users,
        assignmentAuditLog: [auditEntry, ...prev.assignmentAuditLog],
        notifications: [notif, ...prev.notifications],
      };
    });

    showToast(nextOpCode ? 'Operator assigned successfully' : 'Valve operator assignment removed');
    return true;
  };

  // =========================================================================
  // SITE-WISE EMPLOYEE MANAGEMENT (OMH, HO, and site-scoped PI)
  // =========================================================================
  const addSiteEmployee = async (input: {
    siteId: string;
    category: EmployeeCategory;
    name?: string;
    assignedAssetId?: string;
  }) => {
    if (!canManageSiteEmployees(input.siteId)) {
      showToast('Access Denied: You can only manage employees within your assigned site.');
      return;
    }
    if (currentUser?.role === 'PI' && input.category === 'Plant Incharge') {
      showToast('Access Denied: Plant Incharge cannot create Plant Incharge designations.');
      return;
    }

    try {
      const res = await fetch('/api/employees', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify(input),
      });
      if (res.status === 403) {
        const err = await res.json();
        showToast(err.error || 'Forbidden.');
        return;
      }
      if (res.ok) {
        const data = await res.json();
        await refreshFromBackend(currentUser?.id);
        showToast(`Added ${data.employee?.id || ''} (${data.employee?.name || input.category}) to site register.`);
        return;
      }
    } catch {
      // fallback
    }

    setState((prev) => {
      const { code, defaultName } = computeNextEmployeeCode(prev.employees, input.siteId, input.category);
      const newEmp: SiteEmployee = {
        id: code,
        siteId: input.siteId,
        name: input.name?.trim() || defaultName,
        category: input.category,
        status: 'Active',
        assignedAssetId: input.assignedAssetId,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      const employees = [...prev.employees, newEmp];
      const agg = recalculateAggregates(prev.sites, prev.assets, employees, prev.payrolls);
      return { ...prev, employees, sites: agg.sites, payrolls: agg.payrolls };
    });
    showToast('Added employee to site register.');
  };

  const updateSiteEmployee = async (siteId: string, empId: string, patch: Partial<SiteEmployee>) => {
    if (!canManageSiteEmployees(siteId)) {
      showToast('Access Denied: You can only edit employees within your assigned site.');
      return;
    }
    const existing = state.employees.find((e) => e.siteId === siteId && e.id === empId);
    if (currentUser?.role === 'PI' && existing?.category === 'Plant Incharge') {
      showToast('Access Denied: Plant Incharge cannot modify Plant Incharge records.');
      return;
    }

    try {
      const res = await fetch(`/api/employees/${siteId}/${empId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify(patch),
      });
      if (res.status === 403) {
        const err = await res.json();
        showToast(err.error || 'Forbidden.');
        return;
      }
      if (res.ok) {
        await refreshFromBackend(currentUser?.id);
        showToast(`Updated ${empId} details.`);
        return;
      }
    } catch {
      // fallback
    }

    setState((prev) => {
      const employees = prev.employees.map((e) => (e.siteId === siteId && e.id === empId ? { ...e, ...patch } : e));
      const agg = recalculateAggregates(prev.sites, prev.assets, employees, prev.payrolls);
      return { ...prev, employees, sites: agg.sites, payrolls: agg.payrolls };
    });
    showToast(`Updated ${empId} details.`);
  };

  const archiveOrDeleteSiteEmployee = async (siteId: string, empId: string, mode: 'archive' | 'permanent') => {
    if (!canManageSiteEmployees(siteId)) {
      showToast('Access Denied: You can only remove employees within your assigned site.');
      return;
    }
    const existing = state.employees.find((e) => e.siteId === siteId && e.id === empId);
    if (currentUser?.role === 'PI' && existing?.category === 'Plant Incharge') {
      showToast('Access Denied: Plant Incharge cannot remove Plant Incharge records.');
      return;
    }

    try {
      const res = await fetch(`/api/employees/${siteId}/${empId}?mode=${mode}`, {
        method: 'DELETE',
        headers: { 'x-user-id': currentUser?.id || '' },
      });
      if (res.status === 403) {
        const err = await res.json();
        showToast(err.error || 'Forbidden.');
        return;
      }
      if (res.ok) {
        await refreshFromBackend(currentUser?.id);
        showToast(`${empId} ${mode === 'archive' ? 'deactivated' : 'removed'} from site register.`);
        return;
      }
    } catch {
      // fallback
    }

    setState((prev) => {
      const employees =
        mode === 'permanent'
          ? prev.employees.filter((e) => !(e.siteId === siteId && e.id === empId))
          : prev.employees.map((e) => (e.siteId === siteId && e.id === empId ? { ...e, status: 'Inactive' as const } : e));
      const agg = recalculateAggregates(prev.sites, prev.assets, employees, prev.payrolls);
      return { ...prev, employees, sites: agg.sites, payrolls: agg.payrolls };
    });
    showToast(`${empId} ${mode === 'archive' ? 'deactivated' : 'removed'}.`);
  };

  // =========================================================================
  // OPERATIONAL WORKFLOWS
  // =========================================================================
  const submitOhtReading = async (
    ohtId: string,
    reading: number,
    shift: 'Morning' | 'Evening',
    photoSubmitted: boolean,
    photoFilename?: string,
    remarks?: string,
    photoDataUrl?: string
  ) => {
    const activeUserId = currentUser?.id || '';
    const activeUserName = currentUser?.name;

    if (currentUser?.role === 'VO') {
      try {
        const res = await fetch(`/api/ohts/${encodeURIComponent(ohtId)}/readings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': activeUserId,
          },
          body: JSON.stringify({
            reading,
            shift,
            photoSubmitted,
            photoFilename,
            remarks,
            photoDataUrl,
          }),
        });
        if (res.status === 403) {
          const err = await res.json().catch(() => ({ error: 'Access Denied – You are not assigned to this OHT' }));
          showToast(err.error || 'Access Denied – You are not assigned to this OHT');
          return;
        }
        if (res.ok) {
          await refreshFromBackend(activeUserId);
          showToast(`Reading & ${photoSubmitted ? 'photo ' : ''}submitted for ${ohtId}!`);
          return;
        }
      } catch {
        // Offline fallback below checks client assignment
      }
      const uid = currentUser.id.toUpperCase();
      const assigned = state.assets.find(
        (a) =>
          a.siteId === currentUser.siteId &&
          (a.category === 'OHT' || a.category === 'SUMP' || a.category === 'OHMBR') &&
          !a.archived &&
          a.status !== 'Archived' &&
          (a.assignedOperatorCode?.toUpperCase() === uid ||
            a.assignedOperatorCodes?.some((c) => c.toUpperCase() === uid))
      );
      if (!assigned || (assigned.name !== ohtId && assigned.id !== ohtId)) {
        showToast('Access Denied – You are not assigned to this OHT');
        return;
      }
    }

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setState((prev) => {
      const ohts = prev.ohts.map((o) => {
        if (o.id !== ohtId) return o;
        const netFlow = Number((reading - o.prevReading).toFixed(1));
        const newHist = {
          dateShift: `09 Dec · ${shift}`,
          prevKl: o.prevReading,
          currKl: reading,
          netFlowKl: netFlow,
          submittedBy: activeUserId || o.operatorCode,
          submittedByName: activeUserName || o.operatorName,
          photoStatus: photoSubmitted ? ('PHOTO SUBMITTED' as const) : ('PHOTO NOT SUBMITTED' as const),
          photoFilename: photoSubmitted ? photoFilename || `IMG_${o.meterId}_09DEC.jpg` : undefined,
          remarks,
        };
        return {
          ...o,
          currentReading: reading,
          lastSubmitted: `09 Dec, ${nowTime}`,
          photoStatus: newHist.photoStatus,
          photoFilename: newHist.photoFilename,
          photoDataUrl: photoDataUrl || o.photoDataUrl,
          history: [newHist, ...o.history],
        };
      });
      const next = { ...prev, ohts };
      syncOperationalToBackend(next);
      return next;
    });
    showToast(`Reading & ${photoSubmitted ? 'photo ' : ''}submitted for ${ohtId}!`);
  };

  const submitPumpReading = (
    pumpId: string,
    runningHrs: number,
    energyKwh: number,
    photoSubmitted: boolean
  ) => {
    setState((prev) => {
      const next = {
        ...prev,
        pumps: prev.pumps.map((p) => {
          if (p.id !== pumpId) return p;
          const idle = Math.max(0, Number((24 - runningHrs).toFixed(1)));
          const deltaKwh = Math.max(0, energyKwh - p.energyMeterKwh);
          const updatedWeekly = p.weeklyHours.map((w, idx) =>
            idx === p.weeklyHours.length - 1 ? { ...w, run: runningHrs, idle } : w
          );
          return {
            ...p,
            runningHoursToday: runningHrs,
            idleHoursToday: idle,
            energyMeterKwh: energyKwh,
            energyUsedToday: deltaKwh > 0 ? p.energyUsedToday + deltaKwh : p.energyUsedToday,
            photoStatus: photoSubmitted ? ('PHOTO SUBMITTED' as const) : p.photoStatus,
            weeklyHours: updatedWeekly,
          };
        }),
      };
      syncOperationalToBackend(next);
      return next;
    });
    showToast('Pump running hours & energy meter reading saved.');
  };

  const savePumpTime = async (
    pumpId: string,
    field: 'start' | 'stop',
    time: string,
    date?: string
  ): Promise<boolean> => {
    try {
      const res = await fetch(`/api/pump-operations/${encodeURIComponent(pumpId)}/time`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify({ field, time, date }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Could not save pump time entry.');
        return false;
      }
      await refreshFromBackend(currentUser?.id);
      showToast(`${field === 'start' ? 'Start Time' : 'Stop Time'} saved & permanently locked.`);
      return true;
    } catch {
      showToast('Network error saving pump time.');
      return false;
    }
  };

  const requestPumpTimeCorrection = async (
    pumpId: string,
    requestedStartTime: string | undefined,
    requestedStopTime: string | undefined,
    reason: string,
    date?: string
  ): Promise<boolean> => {
    try {
      const res = await fetch(`/api/pump-operations/${encodeURIComponent(pumpId)}/time-correction`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify({ requestedStartTime, requestedStopTime, reason, date }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Failed to submit time correction request.');
        return false;
      }
      await refreshFromBackend(currentUser?.id);
      showToast('Time correction request submitted for Plant Incharge approval.');
      return true;
    } catch {
      showToast('Network error submitting time correction request.');
      return false;
    }
  };

  const submitPumpMeter = async (
    pumpId: string,
    payload: {
      meterType: 'flow' | 'bulk';
      reading: number;
      photoDataUrl?: string;
      photoFilename?: string;
      remarks?: string;
      isResubmit?: boolean;
      date?: string;
    }
  ): Promise<boolean> => {
    try {
      const res = await fetch(`/api/pump-operations/${encodeURIComponent(pumpId)}/meter`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Failed to submit meter reading.');
        return false;
      }
      await refreshFromBackend(currentUser?.id);
      showToast(
        payload.isResubmit
          ? `${payload.meterType === 'flow' ? 'Flow Meter' : 'Bulk Meter'} resubmitted (PENDING APPROVAL). Official record kept intact.`
          : `${payload.meterType === 'flow' ? 'Flow Meter' : 'Bulk Meter'} reading & photo saved and locked.`
      );
      return true;
    } catch {
      showToast('Network error submitting meter reading.');
      return false;
    }
  };

  const submitElectricityReading = async (payload: {
    reading: number;
    photoDataUrl?: string;
    photoFilename?: string;
    date?: string;
    isCorrectionRequest?: boolean;
    reason?: string;
  }): Promise<boolean> => {
    try {
      const res = await fetch('/api/electricity-readings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Failed to submit electricity reading.');
        return false;
      }
      await refreshFromBackend(currentUser?.id);
      showToast(
        payload.isCorrectionRequest
          ? 'Electricity correction request sent for Plant Incharge approval.'
          : 'Energy Meter reading & panel photo permanently saved and locked.'
      );
      return true;
    } catch {
      showToast('Network error saving electricity reading.');
      return false;
    }
  };

  const submitBreakdownTicket = async (payload: {
    siteId?: string;
    equipment: string;
    equipmentId?: string;
    equipmentType?: 'Pump' | 'Electricity Panel' | 'Other';
    categoryTag?: ProblemCategory;
    priority: MaintenanceTicket['priority'];
    description: string;
  }): Promise<MaintenanceTicket | null> => {
    try {
      const res = await fetch('/api/breakdowns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Failed to submit breakdown ticket.');
        return null;
      }
      await refreshFromBackend(currentUser?.id);
      showToast(`Breakdown Ticket ${data.ticket?.id || ''} created (${payload.priority}).`);
      return data.ticket || null;
    } catch {
      showToast('Network error creating breakdown ticket.');
      return null;
    }
  };

  const assignPumpOperator = async (siteId: string, pumpId: string, operatorCode: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/pump-assignments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify({ siteId, pumpId, operatorCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Failed to assign pump operator.');
        return false;
      }
      await refreshFromBackend(currentUser?.id);
      showToast(operatorCode ? `Pump assigned to ${operatorCode}.` : 'Pump assignment cleared.');
      return true;
    } catch {
      showToast('Network error assigning pump.');
      return false;
    }
  };

  const decidePumpApproval = async (payload: {
    targetType: 'flow' | 'bulk' | 'time' | 'electricity';
    recordId: string;
    decision: 'approve' | 'reject' | 'reopen';
    remarks?: string;
  }): Promise<boolean> => {
    try {
      const res = await fetch('/api/pump-approvals/decision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || '',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Could not process approval decision.');
        return false;
      }
      await refreshFromBackend(currentUser?.id);
      showToast(
        payload.decision === 'approve'
          ? 'Approved and updated official record.'
          : payload.decision === 'reopen'
          ? 'Time entry reopened for operator correction.'
          : 'Request rejected with remarks. Official record preserved.'
      );
      return true;
    } catch {
      showToast('Network error processing approval.');
      return false;
    }
  };

  const reportBreakdown = (
    siteId: string,
    equipment: string,
    priority: MaintenanceTicket['priority'],
    description: string,
    categoryTag?: ProblemCategory
  ) => {
    void submitBreakdownTicket({ siteId, equipment, priority, description, categoryTag });
  };

  const updateTicketStatus = (ticketId: string, status: MaintenanceTicket['status']) => {
    setState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) =>
        t.id === ticketId
          ? { ...t, status, sla: status === 'Resolved' || status === 'Closed' ? 'Closed on time' : t.sla }
          : t
      ),
    }));
    fetch(`/api/breakdowns/${encodeURIComponent(ticketId)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': currentUser?.id || '',
      },
      body: JSON.stringify({ status }),
    })
      .then(() => refreshFromBackend(currentUser?.id))
      .catch(() => {});
    showToast(`Ticket ${ticketId} marked as ${status}.`);
  };

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('Could not read Excel file.'));
      reader.readAsDataURL(file);
    });

  const mergeRaBillIntoState = (updatedBill: RaBill, selectIt = false) => {
    setState((prev) => {
      const exists = prev.raBills.some((b) => b.id === updatedBill.id);
      const raBills = exists
        ? prev.raBills.map((b) => (b.id === updatedBill.id ? updatedBill : b))
        : [updatedBill, ...prev.raBills];
      return {
        ...prev,
        raBills,
        selectedBillId: selectIt ? updatedBill.id : prev.selectedBillId,
      };
    });
  };

  const uploadRaBillWorkbook: PortalContextValue['uploadRaBillWorkbook'] = async ({
    file,
    siteId,
    namePeriod,
    editableMode,
    editableRange,
    billId,
  }) => {
    if (!currentUser) {
      return { ok: false, error: 'Authentication required.' };
    }
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      const msg = 'Please select a valid .xlsx or .xls Excel file.';
      showToast(msg);
      return { ok: false, error: msg };
    }
    try {
      const fileDataBase64 = await readFileAsBase64(file);
      const res = await fetch('/api/ra-bills/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify({
          siteId,
          namePeriod,
          editableMode: editableMode || 'all-non-formula',
          editableRange,
          fileName: file.name,
          fileDataBase64,
          billId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.bill) {
        const msg = data?.error || 'Failed to upload Excel workbook.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      mergeRaBillIntoState(data.bill, true);
      showToast(
        `${billId ? 'Replaced' : 'Uploaded'} "${file.name}" (${data.bill.sheetNames?.length || 0} sheets).`
      );
      return { ok: true, bill: data.bill };
    } catch {
      const msg = 'Network or file-read error while uploading Excel workbook.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const loadRaBillDetail: PortalContextValue['loadRaBillDetail'] = async (billId) => {
    if (!currentUser?.id || !billId) return { ok: false };
    try {
      const res = await fetch(`/api/ra-bills/${encodeURIComponent(billId)}`, {
        headers: { 'x-user-id': currentUser.id },
      });
      if (!res.ok) {
        return { ok: false, status: res.status };
      }
      const data = await res.json().catch(() => ({}));
      if (data?.bill) {
        mergeRaBillIntoState(data.bill, false);
        return { ok: true, status: 200, bill: data.bill };
      }
      return { ok: false, status: res.status };
    } catch {
      return { ok: false };
    }
  };

  const updateRaBillWorkbookCell: PortalContextValue['updateRaBillWorkbookCell'] = async (
    billId,
    sheetName,
    cellRef,
    value,
    opts
  ) => {
    if (!currentUser?.id) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(`/api/ra-bills/${encodeURIComponent(billId)}/cells`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify({
          edits: [{ sheetName, cellRef, value }],
          ...(opts?.allowFormulaOverride ? { allowFormulaOverride: true } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.bill) {
        const msg = data?.error || 'Could not update cell.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      mergeRaBillIntoState(data.bill, false);
      return { ok: true };
    } catch {
      const msg = 'Network error while saving cell edit.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const downloadRaBillExcel: PortalContextValue['downloadRaBillExcel'] = async (
    billId,
    fallbackFilename
  ) => {
    if (!currentUser?.id) return false;
    try {
      const res = await fetch(`/api/ra-bills/${encodeURIComponent(billId)}/download`, {
        headers: { 'x-user-id': currentUser.id },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err?.error || 'Failed to download Excel file.');
        return false;
      }
      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const match = /filename="([^"]+)"/i.exec(cd);
      const filename = match?.[1] || fallbackFilename || `${billId}.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${filename}`);
      await refreshFromBackend(currentUser.id);
      return true;
    } catch {
      showToast('Network error while downloading Excel file.');
      return false;
    }
  };

  const addRaBillComment = async (billId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !currentUser?.id) return;
    try {
      const res = await fetch(`/api/ra-bills/${encodeURIComponent(billId)}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.bill) {
        showToast(data?.error || 'Could not post comment.');
        return;
      }
      mergeRaBillIntoState(data.bill, false);
      showToast('Comment posted to RA Bill version history.');
    } catch {
      showToast('Network error while posting comment.');
    }
  };

  const updateRaBillStatus = async (billId: string, status: RaBill['status']) => {
    if (!currentUser?.id) return;
    try {
      const res = await fetch(`/api/ra-bills/${encodeURIComponent(billId)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.bill) {
        showToast(data?.error || 'Could not update RA Bill status.');
        return;
      }
      mergeRaBillIntoState(data.bill, false);
      showToast(`RA Bill status updated to "${status}".`);
    } catch {
      showToast('Network error while updating RA Bill status.');
    }
  };

  const updatePayrollStatus = (
    siteId: string,
    status: SitePayrollSummary['status'],
    paymentRef?: string
  ) => {
    setState((prev) => {
      const next = {
        ...prev,
        payrolls: prev.payrolls.map((p) =>
          p.siteId === siteId ? { ...p, status, paymentRef: paymentRef ?? p.paymentRef } : p
        ),
      };
      syncOperationalToBackend(next);
      return next;
    });
    showToast(`Payroll for ${siteId} updated to ${status}.`);
  };

  const registerPlantInchargeSalary = async (
    siteId: string,
    paid: boolean,
    opts?: { month?: string; paymentRef?: string; remarks?: string }
  ) => {
    if (!currentUser || (!isOrgAdminRole(currentUser.role) && currentUser.role !== 'PI')) {
      showToast('Access Denied: Only Plant Incharge, HO Team, O&M Head, CEO, or MD can register PI salary status.');
      return;
    }
    if (currentUser.role === 'PI' && currentUser.siteId && currentUser.siteId !== siteId) {
      showToast('Access Denied: You can only register salary status for your assigned site.');
      return;
    }
    const nowStamp = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const siteName = state.sites.find((s) => s.id === siteId)?.name || siteId;
    setState((prev) => ({
      ...prev,
      payrolls: prev.payrolls.map((p) =>
        p.siteId === siteId
          ? {
              ...p,
              piSalaryPaid: paid,
              piSalaryMonth: opts?.month?.trim() || p.piSalaryMonth || 'Nov 2026',
              piSalaryRef: opts?.paymentRef !== undefined ? opts.paymentRef.trim() || '—' : p.piSalaryRef || '—',
              piSalaryRemarks: opts?.remarks !== undefined ? opts.remarks.trim() : p.piSalaryRemarks,
              piSalaryUpdatedBy: `${currentUser.name} (${currentUser.roleLabel})`,
              piSalaryUpdatedAt: nowStamp,
            }
          : p
      ),
    }));
    try {
      await fetch(`/api/payrolls/${encodeURIComponent(siteId)}/pi-salary`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify({
          paid,
          month: opts?.month,
          paymentRef: opts?.paymentRef,
          remarks: opts?.remarks,
        }),
      });
    } catch {
      // optimistic local state remains persisted
    }
    showToast(`Plant Incharge salary (${siteName}) marked as ${paid ? 'Paid' : 'Not Paid'}.`);
  };

  const correctAttendance = (
    empId: string,
    status: AttendanceRecord['status'],
    checkIn: string,
    checkOut: string,
    note: string
  ) => {
    const toneMap: Record<AttendanceRecord['status'], AttendanceRecord['statusType']> = {
      Present: 'success',
      'On Duty': 'accent',
      'Paid Leave': 'accent',
      'Compensatory Off': 'accent',
      'Half Day': 'warning',
      'Pending Verification': 'warning',
      Absent: 'critical',
    };
    setState((prev) => {
      const next = {
        ...prev,
        attendance: prev.attendance.map((r) =>
          r.id === empId
            ? {
                ...r,
                status,
                statusType: toneMap[status],
                checkIn: checkIn || r.checkIn,
                checkOut: checkOut || r.checkOut,
                method: 'Manual' as const,
                verification: 'Verified' as const,
              }
            : r
        ),
      };
      syncOperationalToBackend(next);
      return next;
    });
    showToast(`Attendance corrected for ${empId} (${note || 'Audit logged'}).`);
  };

  const recordFaceCheckIn = (
    empId: string,
    mode: 'Check-In' | 'Check-Out',
    method: 'Face' | 'Manual'
  ) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setState((prev) => {
      const next = {
        ...prev,
        attendance: prev.attendance.map((r) => {
          if (r.id !== empId) return r;
          return mode === 'Check-In'
            ? {
                ...r,
                checkIn: nowTime,
                status: method === 'Face' ? ('Present' as const) : ('Pending Verification' as const),
                statusType: method === 'Face' ? ('success' as const) : ('warning' as const),
                method,
                verification: method === 'Face' ? ('Verified' as const) : ('Pending' as const),
              }
            : {
                ...r,
                checkOut: nowTime,
                hours: '8h 15m',
                verification: method === 'Face' ? ('Verified' as const) : ('Pending' as const),
              };
        }),
      };
      syncOperationalToBackend(next);
      return next;
    });
    showToast(`${mode} logged for ${empId} via ${method === 'Face' ? 'Face Liveness' : 'Manual Fallback'}.`);
  };

  const updateLeaveStatus = (leaveId: string, status: LeaveRequest['status']) => {
    setState((prev) => {
      const next = {
        ...prev,
        leaves: prev.leaves.map((l) => (l.id === leaveId ? { ...l, status } : l)),
      };
      syncOperationalToBackend(next);
      return next;
    });
    showToast(`Leave request ${leaveId} updated: ${status}`);
  };

  const createLeaveRequest = (req: Omit<LeaveRequest, 'id' | 'status'>) => {
    const id = `LV-${103 + state.leaves.length}`;
    setState((prev) => {
      const next = {
        ...prev,
        leaves: [{ ...req, id, status: 'Pending' as const }, ...prev.leaves],
      };
      syncOperationalToBackend(next);
      return next;
    });
    showToast(`Leave application ${id} submitted for approval.`);
  };

  const createUser = async (u: Omit<PortalUser, 'initials' | 'status' | 'lastLogin'> & { password?: string }): Promise<boolean> => {
    if (!isOrgAdminRole(currentUser?.role)) {
      showToast('Access Denied: Only MD, CEO, O&M Head, or HO Team can create portal users.');
      return false;
    }
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser!.id,
        },
        body: JSON.stringify(u),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Could not create user.');
        return false;
      }
      await refreshFromBackend(currentUser?.id);
      showToast(`User ${u.username || u.id} (${u.name}) created.`);
      return true;
    } catch {
      const parts = u.name.trim().split(/\s+/);
      const initials = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : u.id.slice(0, 2);
      const newUser: PortalUser = {
        ...u,
        username: u.username || u.id,
        initials,
        status: 'Active',
        lastLogin: 'Never (Newly Created)',
      };
      setState((prev) => ({
        ...prev,
        users: [newUser, ...prev.users],
      }));
      showToast(`User ${u.id} (${u.name}) created.`);
      return true;
    }
  };

  const editUserCredentials = async (payload: {
    targetId: string;
    siteId?: string;
    username?: string;
    newPassword?: string;
    name?: string;
    designation?: string;
    status?: 'Active' | 'Inactive';
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(payload.targetId)}/credentials`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Credential update denied.');
        return { ok: false, error: data?.error || 'Credential update denied.' };
      }
      await refreshFromBackend(currentUser.id);
      showToast(`Updated credentials/details for ${payload.name || payload.targetId}.`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while updating credentials.' };
    }
  };

  const reassignStaffWork = async (payload: {
    siteId: string;
    empId: string;
    targetSiteId?: string;
    assignedAssetId?: string;
    dutyNote?: string;
    category?: EmployeeCategory;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(
        `/api/employees/${encodeURIComponent(payload.siteId)}/${encodeURIComponent(payload.empId)}/reassign`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': currentUser.id,
          },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Work reassignment failed.');
        return { ok: false, error: data?.error || 'Work reassignment failed.' };
      }
      await refreshFromBackend(currentUser.id);
      showToast(`Work reassigned for ${payload.empId} and logged in audit trail.`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while reassigning work.' };
    }
  };

  const toggleUserStatus = (userId: string) => {
    if (!isOrgAdminRole(currentUser?.role)) {
      showToast('Access Denied: Only MD, CEO, O&M Head, or HO Team can modify permissions.');
      return;
    }
    fetch(`/api/users/${encodeURIComponent(userId)}/toggle`, {
      method: 'PATCH',
      headers: { 'x-user-id': currentUser!.id },
    })
      .then(async (res) => {
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          showToast(d?.error || 'Cannot modify user status.');
          return;
        }
        await refreshFromBackend(currentUser?.id);
        showToast(`Updated status for user ${userId}.`);
      })
      .catch(() => {});
  };

  const addBiometricDevice = async (d: Omit<BiometricDevice, 'status' | 'lastSync'>): Promise<boolean> => {
    if (!isOrgAdminRole(currentUser?.role)) {
      showToast('Access Denied: Only MD, CEO, O&M Head, or HO Team can add biometric devices.');
      return false;
    }
    const newDev: BiometricDevice = {
      ...d,
      status: 'Not Configured',
      lastSync: 'Not configured',
      active: true,
    };
    try {
      const res = await fetch('/api/devices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser!.id,
        },
        body: JSON.stringify(newDev),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Could not add biometric device.');
        return false;
      }
      await refreshFromBackend(currentUser?.id);
      showToast(`Registered biometric device ${data.device?.id || d.id}.`);
      return true;
    } catch {
      setState((prev) => ({
        ...prev,
        devices: [newDev, ...prev.devices],
      }));
      showToast(`Registered biometric device ${d.id}.`);
      return true;
    }
  };

  const removeBiometricDevice = async (deviceId: string, mode: 'deactivate' | 'remove'): Promise<boolean> => {
    if (!isOrgAdminRole(currentUser?.role)) {
      showToast('Access Denied: Only MD, CEO, O&M Head, or HO Team can modify biometric devices.');
      return false;
    }
    try {
      const res = await fetch(`/api/devices/${encodeURIComponent(deviceId)}?mode=${mode}`, {
        method: 'DELETE',
        headers: { 'x-user-id': currentUser!.id },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        showToast(d?.error || 'Could not update biometric device.');
        return false;
      }
      await refreshFromBackend(currentUser?.id);
      showToast(mode === 'remove' ? `Removed biometric device ${deviceId}.` : `Deactivated biometric device ${deviceId}.`);
      return true;
    } catch {
      return false;
    }
  };

  const testDeviceConnection = (deviceId: string) => {
    showToast(`${deviceId}: Hardware SDK integration not configured.`);
  };

  const markNotificationsRead = () => {
    setState((prev) => {
      const next = {
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, unread: false })),
      };
      syncOperationalToBackend(next);
      return next;
    });
  };

  const markNotificationRead = (notifId: string) => {
    setState((prev) => {
      const target = prev.notifications.find((n) => n.id === notifId);
      if (!target || !target.unread) return prev;
      const next = {
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === notifId ? { ...n, unread: false } : n)),
      };
      syncOperationalToBackend(next);
      return next;
    });
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    fetch('/api/state/reset', { method: 'POST' })
      .then(() => refreshFromBackend(state.currentUserId))
      .catch(() => {});
    const seeded = applyClientDamehdiSiteData({
      currentUserId: state.currentUserId,
      activeView: state.activeView,
      selectedSiteId: currentUser?.siteId || 'SITE-05',
      selectedSiteTab: 'Overview',
      selectedProjectId: 'PRJ-SEHORE-01',
      selectedProjectTab: 'Overview & DPR',
      selectedOhtId: 'OHT-03',
      selectedPumpId: 'PMP-KUT-02',
      selectedBillId: '',
      selectedProblemCategory: 'Maintenance',
      selectedTicketId: '',
      lang: state.lang,
      users: INITIAL_USERS,
      sites: INITIAL_SITES,
      assets: INITIAL_ASSETS,
      employees: INITIAL_EMPLOYEES,
      ohts: INITIAL_OHTS,
      pumps: INITIAL_PUMPS,
      pumpOperations: INITIAL_PUMP_OPERATIONS,
      electricityLogs: INITIAL_ELECTRICITY_LOGS,
      pumpApprovalLogs: INITIAL_PUMP_APPROVAL_AUDIT,
      tickets: INITIAL_TICKETS,
      raBills: INITIAL_RA_BILLS,
      attendance: INITIAL_ATTENDANCE,
      payrolls: INITIAL_SITE_PAYROLL,
      leaves: INITIAL_LEAVES,
      devices: INITIAL_DEVICES,
      notifications: INITIAL_NOTIFICATIONS,
      assignmentAuditLog: INITIAL_ASSIGNMENT_AUDIT,
      systemAuditLogs: INITIAL_SYSTEM_AUDIT,
      scadaStatuses: [],
      scadaTickets: [],
      materials: [],
      materialMovements: [],
      vehicles: [],
      fuelLogs: [],
      siteDocuments: [],
      siteCorrespondences: buildDefaultSiteCorrespondences(INITIAL_SITES),
      projectSites: structuredClone(INITIAL_PROJECT_SITES_DATA),
    });
    const agg = recalculateAggregates(seeded.sites, seeded.assets, seeded.employees, seeded.payrolls, seeded.pumps, seeded.attendance);
    setState({
      ...seeded,
      sites: agg.sites,
      payrolls: agg.payrolls,
    });
    showToast('Demonstration data restored to default baseline.');
  };

  const apiPostJson = async (
    url: string,
    method: 'POST' | 'PUT' | 'PATCH',
    body: unknown,
    successMsg?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Request failed.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      await refreshFromBackend(currentUser.id);
      if (successMsg) showToast(successMsg);
      return { ok: true };
    } catch {
      const msg = 'Network error while saving record.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const submitScadaDailyStatus: PortalContextValue['submitScadaDailyStatus'] = async (siteId, payload) =>
    apiPostJson(
      `/api/sites/${encodeURIComponent(siteId)}/scada/status`,
      'POST',
      payload,
      payload.confirmTicketId
        ? 'SCADA verified Working — ticket closed.'
        : payload.reopenTicketId
        ? 'SCADA ticket reopened.'
        : payload.status === 'Working'
        ? 'Daily SCADA status submitted: Working.'
        : 'SCADA marked Not Working — issue ticket raised.'
    );

  const updateScadaSolverStatus: PortalContextValue['updateScadaSolverStatus'] = async (siteId, ticketId, payload) =>
    apiPostJson(
      `/api/sites/${encodeURIComponent(siteId)}/scada/tickets/${encodeURIComponent(ticketId)}/solver-status`,
      'PATCH',
      payload,
      `SCADA ticket ${ticketId} updated to "${payload.problemSolverStatus}".`
    );

  const escalateScadaTicket: PortalContextValue['escalateScadaTicket'] = async (siteId, ticketId, payload) =>
    apiPostJson(
      `/api/sites/${encodeURIComponent(siteId)}/scada/tickets/${encodeURIComponent(ticketId)}/escalate`,
      'POST',
      payload,
      `Urgent SCADA escalation sent for ${ticketId}.`
    );

  const addMaterialItem: PortalContextValue['addMaterialItem'] = async (siteId, payload) =>
    apiPostJson(
      `/api/sites/${encodeURIComponent(siteId)}/materials`,
      'POST',
      payload,
      `Added material item ${payload.itemName} (${payload.itemCode}).`
    );

  const updateMaterialItem: PortalContextValue['updateMaterialItem'] = async (siteId, itemId, payload) =>
    apiPostJson(
      `/api/sites/${encodeURIComponent(siteId)}/materials/${encodeURIComponent(itemId)}`,
      'PUT',
      payload,
      'Material register entry updated.'
    );

  const useMaterialStock: PortalContextValue['useMaterialStock'] = async (siteId, itemId, payload) =>
    apiPostJson(
      `/api/sites/${encodeURIComponent(siteId)}/materials/${encodeURIComponent(itemId)}/use`,
      'POST',
      payload,
      'Material consumption recorded.'
    );

  const dispatchMaterialToSite: PortalContextValue['dispatchMaterialToSite'] = async (siteId, payload) =>
    apiPostJson(
      `/api/sites/${encodeURIComponent(siteId)}/materials/dispatch`,
      'POST',
      payload,
      `Dispatched ${payload.quantity} units (Challan: ${payload.challanNo}).`
    );

  const addVehicleRecord: PortalContextValue['addVehicleRecord'] = async (siteId, payload) =>
    apiPostJson(
      `/api/sites/${encodeURIComponent(siteId)}/vehicles`,
      'POST',
      payload,
      `Vehicle ${payload.regNumber} assigned to site.`
    );

  const updateVehicleRecord: PortalContextValue['updateVehicleRecord'] = async (siteId, vehicleId, payload) =>
    apiPostJson(
      `/api/sites/${encodeURIComponent(siteId)}/vehicles/${encodeURIComponent(vehicleId)}`,
      'PATCH',
      payload,
      payload.targetSiteId && payload.targetSiteId !== siteId
        ? 'Vehicle transferred to target site.'
        : 'Vehicle status updated.'
    );

  const addFuelLogEntry: PortalContextValue['addFuelLogEntry'] = async (siteId, payload) =>
    apiPostJson(
      `/api/sites/${encodeURIComponent(siteId)}/fuel-logs`,
      'POST',
      payload,
      `Fuel entry logged (${payload.quantityLitres} L).`
    );

  const correctFuelLogEntry: PortalContextValue['correctFuelLogEntry'] = async (siteId, logId, payload) =>
    apiPostJson(
      `/api/sites/${encodeURIComponent(siteId)}/fuel-logs/${encodeURIComponent(logId)}/correct`,
      'PATCH',
      payload,
      'Audited fuel log correction saved.'
    );

  const logSiteExport: PortalContextValue['logSiteExport'] = async (payload) => {
    if (!currentUser) return;
    try {
      const res = await fetch('/api/exports/log', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await refreshFromBackend(currentUser.id);
      }
    } catch {
      // ignore offline
    }
  };

  const uploadSiteDocument: PortalContextValue['uploadSiteDocument'] = async (siteId, payload) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    if (payload.file.size <= 0) {
      const msg = 'Document file cannot be empty.';
      showToast(msg);
      return { ok: false, error: msg };
    }
    try {
      const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/documents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'x-user-id': currentUser.id,
          'x-doc-filename': encodeURIComponent(payload.file.name),
          'x-doc-title': encodeURIComponent(payload.title || ''),
          'x-doc-category': encodeURIComponent(payload.category),
          'x-doc-notes': encodeURIComponent(payload.notes || ''),
        },
        body: payload.file,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Failed to upload document.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      await refreshFromBackend(currentUser.id);
      showToast(`Document "${data.document?.title || payload.file.name}" uploaded.`);
      return { ok: true, document: data.document as SiteDocument };
    } catch {
      const msg = 'Network error while uploading document.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const fetchSiteDocumentPreview: PortalContextValue['fetchSiteDocumentPreview'] = async (siteId, docId) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(
        `/api/sites/${encodeURIComponent(siteId)}/documents/${encodeURIComponent(docId)}/preview`,
        {
          headers: { 'x-user-id': currentUser.id },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.preview) {
        return { ok: false, error: data?.error || 'Unable to load document preview.' };
      }
      return { ok: true, preview: data.preview as SiteDocumentPreviewPayload };
    } catch {
      return { ok: false, error: 'Network error while loading document preview.' };
    }
  };

  const fetchSiteDocumentBlobUrl: PortalContextValue['fetchSiteDocumentBlobUrl'] = async (siteId, docId) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(
        `/api/sites/${encodeURIComponent(siteId)}/documents/${encodeURIComponent(docId)}/file`,
        {
          headers: { 'x-user-id': currentUser.id },
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: false, error: data?.error || 'Unable to open document.' };
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      return { ok: true, blobUrl, mimeType: blob.type || 'application/octet-stream' };
    } catch {
      return { ok: false, error: 'Network error while opening document.' };
    }
  };

  const downloadSiteDocument: PortalContextValue['downloadSiteDocument'] = async (doc) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(
        `/api/sites/${encodeURIComponent(doc.siteId)}/documents/${encodeURIComponent(doc.id)}/file?download=1`,
        {
          headers: { 'x-user-id': currentUser.id },
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const msg = data?.error || 'Failed to download document.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = doc.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      await refreshFromBackend(currentUser.id);
      showToast(`Downloaded "${doc.fileName}".`);
      return { ok: true };
    } catch {
      const msg = 'Network error while downloading document.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const deleteSiteDocument: PortalContextValue['deleteSiteDocument'] = async (siteId, docId) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(
        `/api/sites/${encodeURIComponent(siteId)}/documents/${encodeURIComponent(docId)}`,
        {
          method: 'DELETE',
          headers: { 'x-user-id': currentUser.id },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Failed to delete document.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      await refreshFromBackend(currentUser.id);
      showToast('Site document removed.');
      return { ok: true };
    } catch {
      const msg = 'Network error while deleting document.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const updateOwnProfilePhoto = async (
    photoDataUrl: string | null
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) {
      return { ok: false, error: 'Authentication required.' };
    }
    try {
      const res = await fetch('/api/users/me/photo', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify({ photoDataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Failed to update profile photo.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      const nextPhoto: string | undefined = data.photoDataUrl || undefined;
      const upperId = currentUser.id.toUpperCase();
      const upperUsername = currentUser.username ? currentUser.username.toUpperCase() : '';
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          const match =
            u.id.toUpperCase() === upperId ||
            (upperUsername && u.username && u.username.toUpperCase() === upperUsername);
          return match ? { ...u, photoDataUrl: nextPhoto } : u;
        }),
        employees: prev.employees.map((e) => {
          const idMatch =
            e.id.toUpperCase() === upperId ||
            (upperUsername && e.username && e.username.toUpperCase() === upperUsername);
          const siteMatch = !currentUser.siteId || e.siteId === currentUser.siteId;
          return idMatch && siteMatch ? { ...e, photoDataUrl: nextPhoto } : e;
        }),
      }));
      showToast(nextPhoto ? 'Profile photo updated.' : 'Profile photo removed.');
      return { ok: true };
    } catch {
      const msg = 'Network error while updating profile photo.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const updateProjectSite = async (
    payload: Record<string, unknown>,
    successMsg?: string
  ): Promise<{ ok: boolean; error?: string; projectSites?: ProjectSiteData[] }> => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    const finalPayload = {
      projectId: state.selectedProjectId || 'PRJ-SEHORE-01',
      ...payload,
    };
    try {
      const res = await fetch('/api/project-site', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify(finalPayload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Failed to update Project Site record.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      const nextProjectSites = Array.isArray(data.projectSites)
        ? (data.projectSites as ProjectSiteData[])
        : undefined;
      if (nextProjectSites) {
        setState((prev) => ({
          ...prev,
          projectSites: nextProjectSites,
          ...(Array.isArray(data.sites) ? { sites: data.sites as SiteInfo[] } : {}),
          ...(Array.isArray(data.assets) ? { assets: data.assets as AssetRecord[] } : {}),
          ...(Array.isArray(data.pumps) ? { pumps: data.pumps as PumpRecord[] } : {}),
          ...(Array.isArray(data.payrolls) ? { payrolls: data.payrolls as SitePayrollSummary[] } : {}),
          ...(Array.isArray(data.devices) ? { devices: data.devices as BiometricDevice[] } : {}),
          ...(Array.isArray(data.notifications) ? { notifications: data.notifications as PortalNotification[] } : {}),
          ...(Array.isArray(data.systemAuditLogs) ? { systemAuditLogs: data.systemAuditLogs as SystemAuditEntry[] } : {}),
        }));
      }
      if (successMsg) showToast(successMsg);
      return { ok: true, projectSites: nextProjectSites };
    } catch {
      const msg = 'Network error while updating Project Site.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const uploadProjectCorrespondencePdf: PortalContextValue['uploadProjectCorrespondencePdf'] = async ({
    projectId,
    correspondenceId,
    file,
  }) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    if (file.size <= 0) {
      const msg = 'Uploaded PDF file cannot be empty.';
      showToast(msg);
      return { ok: false, error: msg };
    }
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      const fileDataBase64 = btoa(binary);

      const res = await fetch('/api/project-site/correspondence-file', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify({
          projectId,
          correspondenceId,
          fileName: file.name,
          fileDataBase64,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Failed to upload signed PDF.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      if (Array.isArray(data.projectSites)) {
        setState((prev) => ({ ...prev, projectSites: data.projectSites as ProjectSiteData[] }));
      }
      showToast(`Signed PDF uploaded for ${data.correspondence?.refNo || correspondenceId}. Opening viewer...`);
      return {
        ok: true,
        correspondence: data.correspondence as ProjectCorrespondenceItem | undefined,
      };
    } catch {
      const msg = 'Network error while uploading signed PDF.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const fetchProjectCorrespondencePdfBlob: PortalContextValue['fetchProjectCorrespondencePdfBlob'] = async (
    projectId,
    correspondenceId
  ) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(
        `/api/project-site/correspondence-file/${encodeURIComponent(projectId)}/${encodeURIComponent(correspondenceId)}`,
        {
          headers: { 'x-user-id': currentUser.id },
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: false, error: data?.error || 'Unable to load correspondence PDF.' };
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const fileNameMatch = disposition.match(/filename\*?=UTF-8''([^;]+)|filename="([^"]+)"/i);
      const fileName = decodeURIComponent(fileNameMatch?.[1] || fileNameMatch?.[2] || `${correspondenceId}.pdf`);
      return { ok: true, blob, fileName };
    } catch {
      return { ok: false, error: 'Network error while loading correspondence PDF.' };
    }
  };

  const importProjectProcurementExcel: PortalContextValue['importProjectProcurementExcel'] = async ({
    projectId,
    file,
    sheetName,
    mode,
  }) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      const fileDataBase64 = btoa(binary);

      const res = await fetch('/api/project-site/procurement-import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify({
          projectId,
          fileName: file.name,
          sheetName,
          mode,
          fileDataBase64,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Failed to import procurement spreadsheet.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      if (Array.isArray(data.projectSites)) {
        setState((prev) => ({ ...prev, projectSites: data.projectSites as ProjectSiteData[] }));
      }
      const rowsCount = Number(data.batch?.rowsImported) || 0;
      showToast(`Imported ${rowsCount} procurement rows from "${file.name}".`);
      return { ok: true, rowsImported: rowsCount };
    } catch {
      const msg = 'Network error while importing procurement Excel file.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const saveSiteCorrespondence: PortalContextValue['saveSiteCorrespondence'] = async (
    siteId,
    payload,
    successMsg
  ) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(`/api/sites/${encodeURIComponent(siteId)}/correspondences`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Failed to save site correspondence.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      if (Array.isArray(data.siteCorrespondences)) {
        setState((prev) => ({
          ...prev,
          siteCorrespondences: data.siteCorrespondences as SiteCorrespondenceItem[],
        }));
      }
      if (successMsg) showToast(successMsg);
      return { ok: true, correspondence: data.correspondence as SiteCorrespondenceItem | undefined };
    } catch {
      const msg = 'Network error while saving site correspondence.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const updateSiteCorrespondence: PortalContextValue['updateSiteCorrespondence'] = async (
    siteId,
    correspondenceId,
    payload,
    successMsg
  ) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(
        `/api/sites/${encodeURIComponent(siteId)}/correspondences/${encodeURIComponent(correspondenceId)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': currentUser.id,
          },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Failed to update site correspondence.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      if (Array.isArray(data.siteCorrespondences)) {
        setState((prev) => ({
          ...prev,
          siteCorrespondences: data.siteCorrespondences as SiteCorrespondenceItem[],
        }));
      }
      if (successMsg) showToast(successMsg);
      return { ok: true, correspondence: data.correspondence as SiteCorrespondenceItem | undefined };
    } catch {
      const msg = 'Network error while updating site correspondence.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const deleteSiteCorrespondence: PortalContextValue['deleteSiteCorrespondence'] = async (
    siteId,
    correspondenceId,
    successMsg
  ) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(
        `/api/sites/${encodeURIComponent(siteId)}/correspondences/${encodeURIComponent(correspondenceId)}`,
        {
          method: 'DELETE',
          headers: { 'x-user-id': currentUser.id },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Failed to delete site correspondence.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      if (Array.isArray(data.siteCorrespondences)) {
        setState((prev) => ({
          ...prev,
          siteCorrespondences: data.siteCorrespondences as SiteCorrespondenceItem[],
        }));
      }
      if (successMsg) showToast(successMsg);
      return { ok: true };
    } catch {
      const msg = 'Network error while deleting site correspondence.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const uploadSiteCorrespondencePdf: PortalContextValue['uploadSiteCorrespondencePdf'] = async ({
    siteId,
    correspondenceId,
    file,
  }) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    if (file.size <= 0) {
      const msg = 'Uploaded PDF file cannot be empty.';
      showToast(msg);
      return { ok: false, error: msg };
    }
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      const fileDataBase64 = btoa(binary);

      const res = await fetch(
        `/api/sites/${encodeURIComponent(siteId)}/correspondences/${encodeURIComponent(correspondenceId)}/file`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': currentUser.id,
          },
          body: JSON.stringify({
            fileName: file.name,
            fileDataBase64,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || 'Failed to upload signed PDF.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      if (Array.isArray(data.siteCorrespondences)) {
        setState((prev) => ({
          ...prev,
          siteCorrespondences: data.siteCorrespondences as SiteCorrespondenceItem[],
        }));
      }
      showToast(`Signed PDF uploaded for ${data.correspondence?.refNo || correspondenceId}. Opening viewer...`);
      return {
        ok: true,
        correspondence: data.correspondence as SiteCorrespondenceItem | undefined,
      };
    } catch {
      const msg = 'Network error while uploading signed PDF.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const fetchSiteCorrespondencePdfBlob: PortalContextValue['fetchSiteCorrespondencePdfBlob'] = async (
    siteId,
    correspondenceId
  ) => {
    if (!currentUser) return { ok: false, error: 'Authentication required.' };
    try {
      const res = await fetch(
        `/api/sites/${encodeURIComponent(siteId)}/correspondences/${encodeURIComponent(correspondenceId)}/file`,
        {
          headers: { 'x-user-id': currentUser.id },
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: false, error: data?.error || 'Unable to load correspondence PDF.' };
      }
      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const fileNameMatch = disposition.match(/filename\*?=UTF-8''([^;]+)|filename="([^"]+)"/i);
      const fileName = decodeURIComponent(fileNameMatch?.[1] || fileNameMatch?.[2] || `${correspondenceId}.pdf`);
      return { ok: true, blob, fileName };
    } catch {
      return { ok: false, error: 'Network error while loading correspondence PDF.' };
    }
  };

  return (
    <PortalContext.Provider
      value={{
        state,
        currentUser,
        canManageOrgAssets,
        isOrgAdminRole,
        canManageSiteEmployees,
        canAssignValveOperator,
        globalSearch,
        setGlobalSearch,
        sidebarCollapsed,
        toggleSidebar,
        toastMessage,
        showToast,
        setLang,
        navigate,
        clearSelectedTicket,
        hasDualPortalChoice,
        enterOmPortal,
        enterProjectPortal,
        openPortalSelector,
        canGoBack,
        canGoForward,
        goBack,
        goForward,
        loginWithId,
        authenticateLogin,
        completeFirstLoginPasswordChange,
        switchRole,
        logout,
        addSite,
        updateSite,
        archiveOrDeleteSite,
        addAsset,
        updateAsset,
        archiveOrDeleteAsset,
        assignOhtValveOperator,
        addSiteEmployee,
        updateSiteEmployee,
        reassignStaffWork,
        archiveOrDeleteSiteEmployee,
        submitOhtReading,
        submitPumpReading,
        savePumpTime,
        requestPumpTimeCorrection,
        submitPumpMeter,
        submitElectricityReading,
        submitBreakdownTicket,
        assignPumpOperator,
        decidePumpApproval,
        reportBreakdown,
        updateTicketStatus,
        uploadRaBillWorkbook,
        loadRaBillDetail,
        updateRaBillWorkbookCell,
        downloadRaBillExcel,
        addRaBillComment,
        updateRaBillStatus,
        updatePayrollStatus,
        registerPlantInchargeSalary,
        correctAttendance,
        recordFaceCheckIn,
        updateLeaveStatus,
        createLeaveRequest,
        createUser,
        editUserCredentials,
        toggleUserStatus,
        addBiometricDevice,
        removeBiometricDevice,
        testDeviceConnection,
        markNotificationsRead,
        markNotificationRead,
        resetDemoData,
        isSupervisorUser: isSupervisorRole,
        submitScadaDailyStatus,
        updateScadaSolverStatus,
        escalateScadaTicket,
        addMaterialItem,
        updateMaterialItem,
        useMaterialStock,
        dispatchMaterialToSite,
        addVehicleRecord,
        updateVehicleRecord,
        addFuelLogEntry,
        correctFuelLogEntry,
        logSiteExport,
        uploadSiteDocument,
        fetchSiteDocumentPreview,
        fetchSiteDocumentBlobUrl,
        downloadSiteDocument,
        deleteSiteDocument,
        updateOwnProfilePhoto,
        updateProjectSite,
        uploadProjectCorrespondencePdf,
        fetchProjectCorrespondencePdfBlob,
        importProjectProcurementExcel,
        saveSiteCorrespondence,
        updateSiteCorrespondence,
        deleteSiteCorrespondence,
        uploadSiteCorrespondencePdf,
        fetchSiteCorrespondencePdfBlob,
      }}
    >
      {children}
    </PortalContext.Provider>
  );
};

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}

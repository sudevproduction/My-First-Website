import React, { useMemo, useState } from 'react';
import { ProblemTrackerBar } from '../components/ProblemTrackerBar';
import { PumpMonitoringSection } from '../components/PumpMonitoringSection';
import { SiteCorrespondencesSection } from '../components/SiteCorrespondencesSection';
import { SiteDocumentsOverviewCard, SiteDocumentsTabSection } from '../components/SiteDocumentsSection';
import { SiteMaterialSection } from '../components/SiteMaterialSection';
import { SiteProblemRegisterSection } from '../components/SiteProblemRegisterSection';
import { SiteScadaOverviewCard, SiteScadaSection } from '../components/SiteScadaSection';
import { SiteVehiclesSection } from '../components/SiteVehiclesSection';
import { mapSiteEmployeeToTarget, StaffActionModal, StaffActionMode, StaffActionTarget } from '../components/StaffActionModals';
import { computeNextEmployeeCode, usePortal } from '../context/PortalContext';
import { TODAY_ISO } from '../data/mockData';
import { AssetCategory, AssetRecord, EmployeeCategory, SiteEmployee } from '../types';
import { downloadExcel } from '../utils/exportUtils';

const SITE_TABS = [
  'Overview',
  'OHT Management',
  'OHMBR Management',
  'IPS Management',
  'Pump Management',
  'Motor Management',
  'Employee Management',
  'Electricity Consumption',
  'Daily Reports',
  'Photo Gallery',
  'Maintenance',
  'Analytics',
  'Attendance & Salary',
  'RA Bill Management',
  'Documents',
  'Correspondences',
  'SCADA Status',
  'Problem Register',
  'Material Available',
  'Vehicles',
] as const;

type SiteTab = (typeof SITE_TABS)[number];

const ALL_EMP_CATEGORIES: EmployeeCategory[] = [
  'Plant Incharge',
  'Supervisor',
  'Pump Operator',
  'Valve Operator',
  'Electrician',
  'Fitter',
  'Helper',
  'Technician',
  'Other Staff',
];

const PI_ALLOWED_EMP_CATEGORIES: EmployeeCategory[] = [
  'Supervisor',
  'Pump Operator',
  'Valve Operator',
  'Electrician',
  'Fitter',
  'Helper',
  'Technician',
  'Other Staff',
];

export const SiteDashboardView: React.FC = () => {
  const {
    state,
    currentUser,
    canManageOrgAssets,
    canManageSiteEmployees,
    canAssignValveOperator,
    globalSearch,
    navigate,
    showToast,
    addAsset,
    updateAsset,
    archiveOrDeleteAsset,
    assignOhtValveOperator,
    addSiteEmployee,
    updateSiteEmployee,
    archiveOrDeleteSiteEmployee,
    isSupervisorUser,
    uploadRaBillWorkbook,
    downloadRaBillExcel,
  } = usePortal();

  const activeTab: SiteTab = (state.selectedSiteTab as SiteTab) || 'Overview';
  const setActiveTab = (tab: SiteTab) => {
    navigate('site-dashboard', { siteId: effectiveSiteId, siteTab: tab });
  };
  const [raUploadFile, setRaUploadFile] = useState<File | null>(null);
  const [raUploadName, setRaUploadName] = useState('');
  const [raUploading, setRaUploading] = useState(false);

  // OHT Valve Operator Assignment Dialog & Bulk Toggle (PI own site + HO/OMH)
  const [bulkAssignMode, setBulkAssignMode] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignSiteId, setAssignSiteId] = useState('');
  const [assignOhtAssetId, setAssignOhtAssetId] = useState('');
  const [assignOhtReadOnly, setAssignOhtReadOnly] = useState(true);
  const [assignOperatorCode, setAssignOperatorCode] = useState('');
  const [assignConfirmStep, setAssignConfirmStep] = useState<'change' | 'remove' | null>(null);

  // Asset Modals (OMH & HO ONLY)
  const [addAssetCat, setAddAssetCat] = useState<AssetCategory | null>(null);
  const [newAssetName, setNewAssetName] = useState('');
  const [newAssetLocation, setNewAssetLocation] = useState('');
  const [newAssetMeterId, setNewAssetMeterId] = useState('');
  const [newAssetOpCode, setNewAssetOpCode] = useState('');

  const [editingAsset, setEditingAsset] = useState<AssetRecord | null>(null);
  const [editAssetName, setEditAssetName] = useState('');
  const [editAssetLocation, setEditAssetLocation] = useState('');
  const [editAssetStatus, setEditAssetStatus] = useState<AssetRecord['status']>('Active');
  const [editAssetMeterId, setEditAssetMeterId] = useState('');
  const [editAssetOpCode, setEditAssetOpCode] = useState('');

  const [confirmDeleteAsset, setConfirmDeleteAsset] = useState<AssetRecord | null>(null);

  // Employee Modals (OMH, HO, and site-scoped PI)
  const [empCatFilter, setEmpCatFilter] = useState<'All' | EmployeeCategory>('All');
  const [empDesignationFilter, setEmpDesignationFilter] = useState<string>('All');
  const [empLocationFilter, setEmpLocationFilter] = useState<string>('All');
  const [showAddEmpModal, setShowAddEmpModal] = useState(false);
  const [addEmpCat, setAddEmpCat] = useState<EmployeeCategory>('Pump Operator');
  const [addEmpName, setAddEmpName] = useState('');
  const [addEmpAssetId, setAddEmpAssetId] = useState('');

  const [editingEmp, setEditingEmp] = useState<SiteEmployee | null>(null);
  const [editEmpName, setEditEmpName] = useState('');
  const [editEmpStatus, setEditEmpStatus] = useState<SiteEmployee['status']>('Active');
  const [editEmpAssetId, setEditEmpAssetId] = useState('');
  const [editEmpDesignation, setEditEmpDesignation] = useState('');
  const [editEmpMobile, setEditEmpMobile] = useState('');
  const [editEmpDoj, setEditEmpDoj] = useState('');
  const [editEmpWorkLocation, setEditEmpWorkLocation] = useState('');
  const [editEmpZone, setEditEmpZone] = useState('');
  const [editEmpSalary, setEditEmpSalary] = useState('');
  const [editEmpPaymentMode, setEditEmpPaymentMode] = useState<'' | 'Bank' | 'Cash'>('');

  const [confirmEmpDelete, setConfirmEmpDelete] = useState<SiteEmployee | null>(null);
  const [photoStatusFilter, setPhotoStatusFilter] = useState<'All' | 'Photo Submitted' | 'Photo Not Submitted'>('All');
  const [ohtZoneFilter, setOhtZoneFilter] = useState<string>('All');
  const [pumpStationFilter, setPumpStationFilter] = useState<string>('All');
  const [pumpStatusFilter, setPumpStatusFilter] = useState<string>('All');
  const [showImportSummary, setShowImportSummary] = useState<boolean>(false);
  const [staffModalState, setStaffModalState] = useState<{ target: StaffActionTarget; mode: StaffActionMode } | null>(null);

  // Enforce assigned site for PI / PO / VO / STAFF (including Site Supervisors)
  const effectiveSiteId =
    currentUser?.siteId &&
    (currentUser.role === 'PI' ||
      currentUser.role === 'PO' ||
      currentUser.role === 'VO' ||
      currentUser.role === 'STAFF')
      ? currentUser.siteId
      : state.selectedSiteId;

  const isSupOnly = isSupervisorUser(currentUser);
  const canAccessNewModules = Boolean(
    currentUser && ['MD', 'CEO', 'OMH', 'HO', 'PI'].includes(currentUser.role)
  );
  const visibleTabs: readonly SiteTab[] = isSupOnly
    ? (['Vehicles'] as const)
    : canAccessNewModules
    ? SITE_TABS
    : SITE_TABS.filter(
        (t) =>
          t !== 'Documents' &&
          t !== 'Correspondences' &&
          t !== 'SCADA Status' &&
          t !== 'Problem Register' &&
          t !== 'Material Available' &&
          t !== 'Vehicles'
      );
  const effectiveActiveTab: SiteTab = isSupOnly
    ? 'Vehicles'
    : visibleTabs.includes(activeTab)
    ? activeTab
    : 'Overview';

  const site =
    state.sites.find((s) => s.id === effectiveSiteId && !s.archived) ||
    state.sites.find((s) => !s.archived) ||
    state.sites[0];

  const canEditSiteStaff = canManageSiteEmployees(site.id);
  const canAssignHere = canAssignValveOperator(site.id);
  const canViewSalaries = Boolean(
    currentUser &&
      (['MD', 'CEO', 'OMH', 'HO'].includes(currentUser.role) ||
        (currentUser.role === 'PI' && currentUser.siteId === site.id))
  );

  // Dynamic Assets for this site
  const siteAssets = useMemo(
    () => state.assets.filter((a) => a.siteId === site.id && !a.archived && a.status !== 'Archived'),
    [state.assets, site.id]
  );

  const siteOhtAssets = useMemo(() => siteAssets.filter((a) => a.category === 'OHT'), [siteAssets]);
  const siteOhmbrAssets = useMemo(() => siteAssets.filter((a) => a.category === 'OHMBR'), [siteAssets]);
  const siteSumpAssets = useMemo(() => siteAssets.filter((a) => a.category === 'SUMP'), [siteAssets]);
  const siteIpsAssets = useMemo(() => siteAssets.filter((a) => a.category === 'IPS'), [siteAssets]);
  const siteIntakeAssets = useMemo(() => siteAssets.filter((a) => a.category === 'Intake'), [siteAssets]);
  const siteWtpAssets = useMemo(() => siteAssets.filter((a) => a.category === 'WTP'), [siteAssets]);

  // Dynamic Employees for this site
  const siteEmployees = useMemo(
    () => state.employees.filter((e) => e.siteId === site.id && e.status !== 'Archived'),
    [state.employees, site.id]
  );

  const activePumpOperators = useMemo(
    () => siteEmployees.filter((e) => e.category === 'Pump Operator' && e.status === 'Active'),
    [siteEmployees]
  );

  const activeValveOperators = useMemo(
    () =>
      siteEmployees.filter(
        (e) =>
          (e.category === 'Valve Operator' || e.additionalRole === 'Valve Operator') &&
          e.status === 'Active'
      ),
    [siteEmployees]
  );

  const empCategoryCounts = useMemo(() => {
    const counts: Record<EmployeeCategory, number> = {
      'Plant Incharge': 0,
      Supervisor: 0,
      'Pump Operator': 0,
      'Valve Operator': 0,
      Electrician: 0,
      Fitter: 0,
      Helper: 0,
      Technician: 0,
      'Other Staff': 0,
    };
    for (const emp of siteEmployees) {
      counts[emp.category] = (counts[emp.category] || 0) + 1;
    }
    return counts;
  }, [siteEmployees]);

  const empDesignations = useMemo(
    () => Array.from(new Set(siteEmployees.map((e) => e.designation || e.category).filter(Boolean))).sort(),
    [siteEmployees]
  );

  const empWorkLocations = useMemo(
    () => Array.from(new Set(siteEmployees.map((e) => e.workLocation || site.name).filter(Boolean))).sort(),
    [siteEmployees, site.name]
  );

  const empZones = useMemo(
    () => Array.from(new Set(siteEmployees.map((e) => e.zone).filter((z): z is string => Boolean(z)))).sort(),
    [siteEmployees]
  );

  const empDutyTargets = useMemo(
    () => Array.from(new Set(siteEmployees.map((e) => e.assignedAssetId || 'Site Duty'))).sort(),
    [siteEmployees]
  );

  const validEmpLocationKeys = useMemo(() => {
    const keys = new Set<string>();
    empWorkLocations.forEach((l) => keys.add(`loc:${l}`));
    empZones.forEach((z) => keys.add(`zone:${z}`));
    empDutyTargets.forEach((d) => keys.add(`duty:${d}`));
    return keys;
  }, [empWorkLocations, empZones, empDutyTargets]);

  const effectiveEmpDesignation = empDesignations.includes(empDesignationFilter)
    ? empDesignationFilter
    : 'All';
  const effectiveEmpLocation = validEmpLocationKeys.has(empLocationFilter) ? empLocationFilter : 'All';

  const filteredEmployees = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return siteEmployees.filter((e) => {
      const mc = empCatFilter === 'All' || e.category === empCatFilter;
      const md =
        effectiveEmpDesignation === 'All' || (e.designation || e.category) === effectiveEmpDesignation;
      let ml = true;
      if (effectiveEmpLocation.startsWith('loc:')) {
        ml = (e.workLocation || site.name) === effectiveEmpLocation.slice(4);
      } else if (effectiveEmpLocation.startsWith('zone:')) {
        ml = (e.zone || '') === effectiveEmpLocation.slice(5);
      } else if (effectiveEmpLocation.startsWith('duty:')) {
        ml = (e.assignedAssetId || 'Site Duty') === effectiveEmpLocation.slice(5);
      }
      const mq =
        !q ||
        e.id.toLowerCase().includes(q) ||
        (e.username || '').toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.designation || '').toLowerCase().includes(q) ||
        (e.mobile || '').toLowerCase().includes(q) ||
        (e.workLocation || '').toLowerCase().includes(q) ||
        (e.zone || '').toLowerCase().includes(q) ||
        (e.assignedAssetId || '').toLowerCase().includes(q) ||
        (e.flags || []).some((f) => f.toLowerCase().includes(q));
      return mc && md && ml && mq;
    });
  }, [siteEmployees, empCatFilter, effectiveEmpDesignation, effectiveEmpLocation, site.name, globalSearch]);

  // Live OHT readings merged with full OHT register
  const siteOhtReadings = useMemo(() => {
    const readingMap = new Map(
      state.ohts.filter((o) => o.siteId === site.id).map((o) => [o.id, o])
    );
    return siteOhtAssets.map((asset, idx) => {
      const rec = readingMap.get(asset.name);
      const opCodes =
        asset.assignedOperatorCodes && asset.assignedOperatorCodes.length > 0
          ? asset.assignedOperatorCodes
          : asset.assignedOperatorCode
          ? [asset.assignedOperatorCode]
          : [];
      const opNames =
        asset.assignedOperatorNames && asset.assignedOperatorNames.length > 0
          ? asset.assignedOperatorNames
          : asset.assignedOperatorName
          ? [asset.assignedOperatorName]
          : [];
      const operatorCode = opCodes.length > 1 ? opCodes.join(' & ') : opCodes[0] || 'Unassigned';
      const operatorName = opNames.length > 1 ? opNames.join(' & ') : opNames[0] || 'Unassigned';
      const multiPairs =
        opCodes.length > 1
          ? opCodes.map((code, i) => `${code} · ${opNames[i] || code}`).join(' & ')
          : '';
      if (rec) {
        return {
          asset,
          id: asset.name,
          zone: asset.location,
          operatorCode,
          operatorName,
          multiPairs,
          meterId: asset.meterId || rec.meterId,
          currentReading: rec.currentReading,
          lastSubmitted: rec.lastSubmitted,
          photoStatus: rec.photoStatus,
          photoFilename: rec.photoFilename,
        };
      }
      const isSubmitted = idx < site.ohtSubmitted;
      return {
        asset,
        id: asset.name,
        zone: asset.location,
        operatorCode,
        operatorName,
        multiPairs,
        meterId: asset.meterId || `BFM-${site.id.slice(-2)}-${String(idx + 1).padStart(2, '0')}`,
        currentReading: isSubmitted ? Number((11200 + idx * 145.4).toFixed(1)) : null,
        lastSubmitted: isSubmitted ? '09 Dec, 06:40 AM' : '08 Dec, 06:15 PM',
        photoStatus: (isSubmitted ? 'PHOTO SUBMITTED' : 'PHOTO NOT SUBMITTED') as
          | 'PHOTO SUBMITTED'
          | 'PHOTO NOT SUBMITTED',
        photoFilename: isSubmitted ? `IMG_${asset.meterId || asset.name}_09DEC.jpg` : undefined,
      };
    });
  }, [siteOhtAssets, state.ohts, site.id, site.ohtSubmitted]);

  const ohtZones = useMemo(
    () => Array.from(new Set(siteOhtReadings.map((o) => o.zone).filter(Boolean))),
    [siteOhtReadings]
  );

  const filteredOhts = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return siteOhtReadings.filter((o) => {
      if (photoStatusFilter === 'Photo Submitted' && o.photoStatus !== 'PHOTO SUBMITTED') return false;
      if (photoStatusFilter === 'Photo Not Submitted' && o.photoStatus !== 'PHOTO NOT SUBMITTED') return false;
      if (ohtZoneFilter !== 'All' && o.zone !== ohtZoneFilter) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.asset.id.toLowerCase().includes(q) ||
        o.zone.toLowerCase().includes(q) ||
        o.operatorCode.toLowerCase().includes(q) ||
        o.operatorName.toLowerCase().includes(q) ||
        o.meterId.toLowerCase().includes(q)
      );
    });
  }, [siteOhtReadings, globalSearch, photoStatusFilter, ohtZoneFilter]);

  const sitePumps = useMemo(() => {
    const existing = state.pumps.filter((p) => p.siteId === site.id);
    if (existing.length > 0) return existing;
    return state.pumps.slice(0, 2);
  }, [state.pumps, site.id]);

  const pumpStations = useMemo(
    () => Array.from(new Set(sitePumps.map((p) => p.station).filter(Boolean))),
    [sitePumps]
  );

  const pumpStatuses = useMemo(
    () => Array.from(new Set(sitePumps.map((p) => p.status).filter(Boolean))),
    [sitePumps]
  );

  const effectivePumpStation = pumpStations.includes(pumpStationFilter) ? pumpStationFilter : 'All';
  const effectivePumpStatus = pumpStatuses.includes(pumpStatusFilter as (typeof pumpStatuses)[number])
    ? pumpStatusFilter
    : 'All';

  const filteredSitePumps = useMemo(
    () =>
      sitePumps.filter((p) => {
        if (effectivePumpStation !== 'All' && p.station !== effectivePumpStation) return false;
        if (effectivePumpStatus !== 'All' && p.status !== effectivePumpStatus) return false;
        return true;
      }),
    [sitePumps, effectivePumpStation, effectivePumpStatus]
  );

  const siteTickets = useMemo(
    () => state.tickets.filter((t) => t.siteId === site.id),
    [state.tickets, site.id]
  );

  const siteBills = useMemo(
    () => state.raBills.filter((b) => b.siteId === site.id),
    [state.raBills, site.id]
  );

  const canGoBackAllSites = canManageOrgAssets;
  const nextEmpPreview = computeNextEmployeeCode(state.employees, site.id, addEmpCat);
  const siteAuditLog = useMemo(
    () => state.assignmentAuditLog.filter((entry) => entry.siteId === site.id),
    [state.assignmentAuditLog, site.id]
  );

  const siteElectricityLogs = useMemo(
    () => state.electricityLogs.filter((el) => el.siteId === site.id),
    [state.electricityLogs, site.id]
  );

  const sitePendingPumpApprovals = useMemo(() => {
    let count = 0;
    for (const op of state.pumpOperations) {
      if (op.siteId !== site.id) continue;
      if (op.flowMeter.status === 'Pending Approval') count += 1;
      if (op.bulkMeter.status === 'Pending Approval') count += 1;
      if (op.timeCorrectionRequest?.status === 'Pending Approval') count += 1;
    }
    for (const el of siteElectricityLogs) {
      if (el.status === 'Pending Approval') count += 1;
    }
    return count;
  }, [state.pumpOperations, siteElectricityLogs, site.id]);

  const openAssignDialogForAsset = (asset: AssetRecord, forceConfirm?: 'remove') => {
    setAssignSiteId(asset.siteId);
    setAssignOhtAssetId(asset.id);
    setAssignOhtReadOnly(true);
    setAssignOperatorCode(forceConfirm === 'remove' ? '' : asset.assignedOperatorCode || '');
    setAssignConfirmStep(forceConfirm || null);
    setAssignModalOpen(true);
  };

  const openHoOrOperatorAssignDialog = (preselectedOpCode?: string) => {
    const firstOht =
      siteOhtAssets.find((a) => preselectedOpCode && a.assignedOperatorCode === preselectedOpCode) ||
      siteOhtAssets.find((a) => !a.assignedOperatorCode) ||
      siteOhtAssets[0];
    setAssignSiteId(site.id);
    setAssignOhtAssetId(firstOht?.id || '');
    setAssignOhtReadOnly(false);
    setAssignOperatorCode(preselectedOpCode ?? firstOht?.assignedOperatorCode ?? '');
    setAssignConfirmStep(null);
    setAssignModalOpen(true);
  };

  const handleSaveAssignmentDialog = async () => {
    if (!assignSiteId || !assignOhtAssetId) return;
    const targetAsset = state.assets.find((a) => a.id === assignOhtAssetId);
    const existingCode = targetAsset?.assignedOperatorCode || '';

    if (assignConfirmStep !== 'remove' && existingCode && !assignOperatorCode) {
      setAssignConfirmStep('remove');
      return;
    }
    if (
      assignConfirmStep !== 'change' &&
      existingCode &&
      assignOperatorCode &&
      existingCode !== assignOperatorCode
    ) {
      setAssignConfirmStep('change');
      return;
    }

    const ok = await assignOhtValveOperator(assignSiteId, assignOhtAssetId, assignOperatorCode || null);
    if (ok) {
      setAssignModalOpen(false);
      setAssignConfirmStep(null);
    }
  };

  const openAddAssetModal = (cat: AssetCategory) => {
    const existingCount = siteAssets.filter((a) => a.category === cat).length;
    const nextNum = String(existingCount + 1).padStart(2, '0');
    setAddAssetCat(cat);
    setNewAssetName(`${cat}-${nextNum}`);
    setNewAssetLocation(cat === 'OHT' ? 'Zone A' : cat === 'IPS' ? 'Primary Intake Sump' : 'WTP Clear Water Campus');
    setNewAssetMeterId(cat === 'OHT' ? `BFM-${site.id.slice(-2)}-${nextNum}` : cat === 'IPS' ? `EM-${site.id.slice(-2)}-${nextNum}` : '');
    setNewAssetOpCode(
      cat === 'OHT'
        ? activeValveOperators[0]?.id || 'VO-01'
        : cat === 'IPS'
        ? activePumpOperators[0]?.id || 'PO-01'
        : ''
    );
  };

  const handleAddAssetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addAssetCat) return;
    await addAsset({
      siteId: site.id,
      category: addAssetCat,
      name: newAssetName.trim(),
      location: newAssetLocation.trim() || 'Zone A',
      meterId: newAssetMeterId.trim() || undefined,
      assignedOperatorCode: newAssetOpCode || undefined,
    });
    setAddAssetCat(null);
  };

  const openEditAssetModal = (asset: AssetRecord) => {
    setEditingAsset(asset);
    setEditAssetName(asset.name);
    setEditAssetLocation(asset.location);
    setEditAssetStatus(asset.status);
    setEditAssetMeterId(asset.meterId || '');
    setEditAssetOpCode(asset.assignedOperatorCode || '');
  };

  const handleEditAssetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    await updateAsset(editingAsset.id, {
      name: editAssetName.trim() || editingAsset.name,
      location: editAssetLocation.trim() || editingAsset.location,
      status: editAssetStatus,
      meterId: editAssetMeterId.trim() || undefined,
      assignedOperatorCode: editAssetOpCode || undefined,
    });
    setEditingAsset(null);
  };

  const handleConfirmDeleteAsset = async () => {
    if (!confirmDeleteAsset) return;
    await archiveOrDeleteAsset(confirmDeleteAsset.id);
    setConfirmDeleteAsset(null);
  };

  const handleAddEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await addSiteEmployee({
      siteId: site.id,
      category: addEmpCat,
      name: addEmpName.trim() || nextEmpPreview.defaultName,
      assignedAssetId: addEmpAssetId || undefined,
    });
    setAddEmpName('');
    setAddEmpAssetId('');
    setShowAddEmpModal(false);
  };

  const openEditEmployeeModal = (emp: SiteEmployee) => {
    setEditingEmp(emp);
    setEditEmpName(emp.name);
    setEditEmpStatus(emp.status);
    setEditEmpAssetId(emp.assignedAssetId || '');
    setEditEmpDesignation(emp.designation || emp.category);
    setEditEmpMobile(emp.mobile || '');
    setEditEmpDoj(emp.dateOfJoining || '');
    setEditEmpWorkLocation(emp.workLocation || '');
    setEditEmpZone(emp.zone || '');
    setEditEmpSalary(emp.salaryMonthly !== null && emp.salaryMonthly !== undefined ? String(emp.salaryMonthly) : '');
    setEditEmpPaymentMode(emp.paymentMode === 'Bank' || emp.paymentMode === 'Cash' ? emp.paymentMode : '');
  };

  const handleEditEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmp) return;
    const parsedSal = editEmpSalary.trim() === '' ? null : Number(editEmpSalary.trim());
    await updateSiteEmployee(site.id, editingEmp.id, {
      name: editEmpName.trim() || editingEmp.name,
      status: editEmpStatus,
      assignedAssetId: editEmpAssetId || undefined,
      designation: editEmpDesignation.trim() || undefined,
      mobile: editEmpMobile.trim(),
      dateOfJoining: editEmpDoj.trim(),
      workLocation: editEmpWorkLocation.trim() || undefined,
      zone: editEmpZone.trim() || undefined,
      ...(canViewSalaries
        ? {
            salaryMonthly: parsedSal !== null && Number.isFinite(parsedSal) ? parsedSal : null,
            paymentMode: editEmpPaymentMode || undefined,
          }
        : {}),
    });
    setEditingEmp(null);
  };

  const handleExportSiteOhts = () => {
    downloadExcel(
      `${site.name.replace(/[^a-z0-9]/gi, '_')}_OHT_Readings`,
      ['Asset ID', 'OHT Name', 'Location / Zone', 'Operator', 'Flow Meter ID', 'Current Reading (kL)', 'Last Submitted', 'Photo Status'],
      filteredOhts.map((o) => [
        o.asset.id,
        o.id,
        o.zone,
        `${o.operatorCode} · ${o.operatorName}`,
        o.meterId,
        o.currentReading !== null ? `${o.currentReading} kL` : 'Pending',
        o.lastSubmitted,
        o.photoStatus,
      ]),
      {
        reportTitle: `${site.name} — OHT Bulk Flow Readings`,
        siteScope: `${site.name} (${site.id})`,
        dateRange: '09 Dec 2026',
        generatedBy: currentUser?.name || site.incharge,
      }
    );
    showToast(`Exported ${site.name}_OHT_Readings.xls`);
  };

  return (
    <main className="p-6 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
      {/* Breadcrumb + Back to All Sites */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-light-on-surface-variant mb-1">
            {canGoBackAllSites ? (
              <button
                type="button"
                onClick={() => navigate('om-dashboard')}
                className="hover:text-light-primary"
              >
                Dashboard
              </button>
            ) : (
              <span>Dashboard</span>
            )}
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span className="font-bold text-light-primary">{site.name}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-headline text-2xl font-semibold text-light-on-surface">
              {state.lang === 'hi'
                ? `${site.name} — साइट डैशबोर्ड`
                : `${site.name} — Site Dashboard`}
            </h1>
            <span
              className={`px-2.5 py-1 rounded-full font-bold text-xs ${
                site.statusType === 'success'
                  ? 'bg-success-container text-on-success-container'
                  : site.statusType === 'warning'
                  ? 'bg-warning-container text-on-warning-container'
                  : 'bg-critical-container text-on-critical-container'
              }`}
            >
              Plant {site.status}
            </span>
          </div>

          <p className="text-sm text-light-on-surface-variant mt-1">
            Site ID: <span className="font-mono font-semibold text-light-on-surface">{site.id}</span> ·{' '}
            {site.group === 'Rewa' ? 'Rewa Location Group' : 'Independent Site'} · Plant Incharge:{' '}
            <strong className="text-light-on-surface">{site.incharge}</strong> · Plant Capacity:{' '}
            <span className="font-mono font-semibold text-light-primary">{site.cap}</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {canGoBackAllSites && (
            <button
              type="button"
              onClick={() => navigate('om-dashboard')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
              <span className="font-bold text-sm">Back to All Sites</span>
            </button>
          )}
        </div>
      </div>

      {/* Site Dashboard Module Tabs */}
      <div className="border-b border-light-outline-variant overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max" role="tablist" aria-label="Site Dashboard Modules">
          {visibleTabs.map((tab) => {
            const active = effectiveActiveTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab)}
                className={`px-3.5 py-2.5 font-bold text-xs whitespace-nowrap transition-colors ${
                  active
                    ? 'border-b-2 border-accent text-accent'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB: OVERVIEW */}
      {effectiveActiveTab === 'Overview' && (
        <>
          {/* Plant Unit Cards (3 capacities kept separate for Kuthuliya) */}
          <section className={`grid grid-cols-1 ${site.subUnits ? 'md:grid-cols-3' : 'md:grid-cols-1'} gap-4`}>
            {(
              site.subUnits || [
                {
                  name: `${site.name} WTP Main Plant`,
                  capacity: site.cap,
                  treatedToday: `${(site.capMld * 0.94).toFixed(1)} MLD Treated Today`,
                  status: site.status,
                },
              ]
            ).map((unit) => (
              <article
                key={unit.name}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex items-center justify-between"
              >
                <div>
                  <p className="font-bold text-xs text-light-on-surface-variant">{unit.name}</p>
                  <p className="font-headline text-2xl font-semibold text-light-primary tabular-nums mt-1">
                    {unit.capacity}
                  </p>
                  <p className="text-xs text-success mt-0.5">{unit.treatedToday}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-bold text-xs">
                  {unit.status}
                </span>
              </article>
            ))}
          </section>

          {/* Site Asset & Operations Strip */}
          <section
            className={`grid grid-cols-2 sm:grid-cols-3 ${
              siteIntakeAssets.length > 0 || siteWtpAssets.length > 0 ? 'lg:grid-cols-7' : 'lg:grid-cols-6'
            } gap-4`}
          >
            <button
              type="button"
              onClick={() => setActiveTab('OHT Management')}
              className="text-left rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 hover:border-accent transition-colors"
            >
              <p className="font-bold text-xs text-light-on-surface-variant">OHTs</p>
              <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">
                {siteOhtAssets.length}
              </p>
              <p className="text-xs text-success">{site.ohtSubmitted} Submitted</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('OHMBR Management')}
              className="text-left rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 hover:border-accent transition-colors"
            >
              <p className="font-bold text-xs text-light-on-surface-variant">
                {siteSumpAssets.length > 0 ? 'OHMBR & Sumps' : 'OHMBRs'}
              </p>
              <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">
                {siteSumpAssets.length > 0
                  ? `${siteOhmbrAssets.length} / ${siteSumpAssets.length}`
                  : siteOhmbrAssets.length}
              </p>
              <p className="text-xs text-light-on-surface-variant truncate">
                {siteSumpAssets.length > 0
                  ? `${siteOhmbrAssets.map((a) => a.name).join(', ')} · ${siteSumpAssets.length} Sumps`
                  : siteOhmbrAssets.map((a) => a.name).join(', ') || 'None'}
              </p>
            </button>
            {siteIntakeAssets.length > 0 || siteWtpAssets.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('IPS Management')}
                  className="text-left rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 hover:border-accent transition-colors"
                >
                  <p className="font-bold text-xs text-light-on-surface-variant">Intake &amp; WTP</p>
                  <div className="mt-1.5 flex flex-col gap-1">
                    {[...siteIntakeAssets, ...siteWtpAssets].map((unit) => (
                      <p key={unit.id} className="text-xs font-semibold text-light-on-surface leading-snug">
                        {unit.name}{' '}
                        <span className="font-normal text-light-on-surface-variant">· {unit.location}</span>
                      </p>
                    ))}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('IPS Management')}
                  className="text-left rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 hover:border-accent transition-colors"
                >
                  <p className="font-bold text-xs text-light-on-surface-variant">IPS</p>
                  <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">
                    {siteIpsAssets.length}
                  </p>
                  <div className="mt-0.5 flex flex-col gap-0.5">
                    {siteIpsAssets.length > 0 ? (
                      siteIpsAssets.map((ips) => (
                        <p key={ips.id} className="text-xs text-light-on-surface-variant leading-snug">
                          <span className="font-semibold text-light-on-surface">{ips.name}</span> · {ips.location}
                        </p>
                      ))
                    ) : (
                      <p className="text-xs text-light-on-surface-variant">None</p>
                    )}
                  </div>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('IPS Management')}
                className="text-left rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 hover:border-accent transition-colors"
              >
                <p className="font-bold text-xs text-light-on-surface-variant">IPS Stations</p>
                <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">
                  {siteIpsAssets.length}
                </p>
                <p className="text-xs text-light-on-surface-variant truncate">
                  {siteIpsAssets.map((a) => `${a.name} (${a.location})`).join(', ') || 'None'}
                </p>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('Pump Management')}
              className="text-left rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 hover:border-accent transition-colors"
            >
              <p className="font-bold text-xs text-light-on-surface-variant">Pumps / Motors</p>
              <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">
                {sitePumps.length} / {site.motorsCount}
              </p>
              <p className={`text-xs font-semibold ${sitePendingPumpApprovals > 0 ? 'text-amber-700' : 'text-success'}`}>
                {sitePendingPumpApprovals > 0 ? `${sitePendingPumpApprovals} Pending Approval` : 'All Operational'}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('Employee Management')}
              className="text-left rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 hover:border-accent transition-colors"
            >
              <p className="font-bold text-xs text-light-on-surface-variant">Site Staff</p>
              <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">
                {siteEmployees.length}
              </p>
              <p className="text-xs text-light-on-surface-variant">{site.presentToday} Present Today</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('Electricity Consumption')}
              className="text-left rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 hover:border-accent transition-colors"
            >
              <p className="font-bold text-xs text-light-on-surface-variant">Electricity</p>
              <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">
                {site.kwh}
              </p>
              <p className="text-xs text-light-on-surface-variant">
                {siteElectricityLogs.filter((e) => e.date === TODAY_ISO).length} Operator Log(s) Today
              </p>
            </button>
          </section>

          {site.id === 'SITE-01' && state.damehdiImportSummary && canViewSalaries && (
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
              <div className="px-4 py-3 bg-light-surface-container-low border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-headline text-sm font-semibold text-light-primary">
                    Damehdi Site Data Import Summary — {state.damehdiImportSummary.uniqueEmployees} Unique Accounts ({state.damehdiImportSummary.sourceRows} Source Rows)
                  </h2>
                  <p className="text-[11px] text-light-on-surface-variant">
                    Verified real infrastructure &amp; employee register
                    {state.damehdiImportSummary.mergedAccounts.length > 0
                      ? ` · Merged record: ${state.damehdiImportSummary.mergedAccounts.join('; ')}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowImportSummary((s) => !s)}
                  className="px-3 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest text-xs font-bold text-light-primary"
                >
                  {showImportSummary ? 'Hide Summary' : 'View Summary'}
                </button>
              </div>
              {showImportSummary && (
                <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="rounded border border-light-outline-variant p-3 bg-light-surface-container-low/50">
                    <p className="font-bold text-light-primary mb-1.5">Staff Accounts ({state.damehdiImportSummary.uniqueEmployees} Unique)</p>
                    <ul className="space-y-0.5 text-light-on-surface-variant">
                      <li>Plant Incharge: <strong className="text-light-on-surface">{state.damehdiImportSummary.categoryCounts.plantIncharge}</strong> (AMIT123)</li>
                      <li>Supervisor: <strong className="text-light-on-surface">{state.damehdiImportSummary.categoryCounts.supervisor}</strong></li>
                      <li>Pump Operator: <strong className="text-light-on-surface">{state.damehdiImportSummary.categoryCounts.pumpOperator}</strong></li>
                      <li>Valve Operator: <strong className="text-light-on-surface">{state.damehdiImportSummary.categoryCounts.valveOperator}</strong></li>
                      <li>Other Staff: <strong className="text-light-on-surface">{state.damehdiImportSummary.categoryCounts.otherStaff}</strong></li>
                    </ul>
                  </div>
                  <div className="rounded border border-light-outline-variant p-3 bg-light-surface-container-low/50">
                    <p className="font-bold text-light-primary mb-1.5">Infrastructure &amp; Pumps ({state.damehdiImportSummary.infrastructureCounts.pumps} Pumps)</p>
                    <ul className="space-y-0.5 text-light-on-surface-variant">
                      <li>Intake Well (Narmada River): <strong className="text-light-on-surface">2 Working + 1 Standby</strong></li>
                      <li>WTP (Damehdi Village, 10.5 MLD): <strong className="text-light-on-surface">2 Working + 2 Standby</strong></li>
                      <li>MBR (Ghuidadar Village): <strong className="text-light-on-surface">{state.damehdiImportSummary.infrastructureCounts.mbrs}</strong></li>
                      <li>Sumps (Bijora &amp; Sanchara): <strong className="text-light-on-surface">{state.damehdiImportSummary.infrastructureCounts.sumps} (1W+1S each)</strong></li>
                      <li>IPS (Benibari · IPS-2A &amp; IPS-2B): <strong className="text-light-on-surface">2 Working + 2 Standby</strong></li>
                      <li>OHTs across 4 zones: <strong className="text-light-on-surface">{state.damehdiImportSummary.infrastructureCounts.ohts}</strong></li>
                    </ul>
                  </div>
                  <div className="rounded border border-light-outline-variant p-3 bg-light-surface-container-low/50">
                    <p className="font-bold text-light-primary mb-1.5">Verification &amp; Security Flags</p>
                    <ul className="space-y-0.5 text-light-on-surface-variant">
                      <li>Default password – change required: <strong className="text-amber-700">{state.damehdiImportSummary.flaggedCounts.defaultPasswordRequired}</strong></li>
                      <li>Duplicate mobile – verify: <strong className="text-amber-700">{state.damehdiImportSummary.flaggedCounts.duplicateMobile}</strong> (BAJR123/BAJR123B, JIYA123/OMPR123, GOUR123/DURG123)</li>
                      <li>Salary pending: <strong className="text-amber-700">{state.damehdiImportSummary.flaggedCounts.salaryPending}</strong> (RAMK123)</li>
                      <li>Needs verification: <strong className="text-amber-700">{state.damehdiImportSummary.flaggedCounts.needsVerification}</strong> (OMPR123)</li>
                    </ul>
                  </div>
                </div>
              )}
            </section>
          )}

          {sitePendingPumpApprovals > 0 && (
            <section className="rounded-md bg-amber-50 border border-amber-300 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-amber-900">
                <span className="material-symbols-outlined text-[20px]">pending_actions</span>
                <p className="text-xs font-bold">
                  {sitePendingPumpApprovals} pending pump/meter/electricity resubmission approval(s) awaiting review for {site.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('Pump Management')}
                className="px-3 py-1.5 rounded bg-amber-700 text-white text-xs font-bold"
              >
                Review &amp; Approve →
              </button>
            </section>
          )}

          {canAccessNewModules && (
            <SiteDocumentsOverviewCard
              site={site}
              onOpenFullTab={() => setActiveTab('Documents')}
            />
          )}

          {/* Site Problem & Maintenance Tracker Strip */}
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div>
                <h2 className="font-headline text-sm font-semibold text-light-on-surface">
                  Site Problem &amp; Maintenance Trackers — {site.name}
                </h2>
                <p className="text-[11px] text-light-on-surface-variant">
                  Green = 0 open problems · Red = open problems requiring action (click any tracker to view site-scoped tickets)
                </p>
              </div>
            </div>
            <ProblemTrackerBar siteId={site.id} />
          </section>

          {/* OHT Bulk Flow Readings & Photo Verification Table */}
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
            <div className="p-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3 bg-light-surface-container-low">
              <div>
                <h2 className="font-headline text-base font-semibold text-light-on-surface">
                  Today&apos;s OHT Bulk Flow Readings &amp; Photo Tracker ({filteredOhts.length} OHTs)
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  Showing morning shift submissions for {site.name} (click any OHT row for Photo Tracker)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {ohtZones.length > 1 && (
                  <label className="text-xs font-semibold text-light-on-surface-variant flex items-center gap-1.5">
                    <span>Zone:</span>
                    <select
                      aria-label="Filter OHT readings by Zone"
                      value={ohtZoneFilter}
                      onChange={(e) => setOhtZoneFilter(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs font-bold text-light-on-surface"
                    >
                      <option value="All">All Zones ({siteOhtReadings.length})</option>
                      {ohtZones.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="text-xs font-semibold text-light-on-surface-variant flex items-center gap-1.5">
                  <span>Photo Status:</span>
                  <select
                    aria-label="Filter OHT readings by Photo Status"
                    value={photoStatusFilter}
                    onChange={(e) =>
                      setPhotoStatusFilter(
                        e.target.value as 'All' | 'Photo Submitted' | 'Photo Not Submitted'
                      )
                    }
                    className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs font-bold text-light-on-surface"
                  >
                    <option value="All">All</option>
                    <option value="Photo Submitted">Photo Submitted</option>
                    <option value="Photo Not Submitted">Photo Not Submitted</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={handleExportSiteOhts}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
                  <span className="font-bold text-xs">Download Excel</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[460px]">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0">
                  <tr>
                    <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">OHT ID</th>
                    <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Assigned Valve Operator</th>
                    <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Flow Meter ID</th>
                    <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Current Reading</th>
                    <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Last Submitted</th>
                    <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Photo Status</th>
                    {canAssignHere && (
                      <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Assignment</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredOhts.map((o) => (
                    <tr
                      key={o.asset.id}
                      onClick={() => navigate('oht-tracker', { siteId: site.id, ohtId: o.id })}
                      className="cursor-pointer hover:bg-light-surface-container-low transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-[13px] font-semibold text-light-on-surface">
                        {o.id} ({o.zone})
                      </td>
                      <td className="px-4 py-3 text-sm text-light-on-surface">
                        {o.multiPairs ? (
                          <span className="font-medium text-light-on-surface">{o.multiPairs}</span>
                        ) : o.asset.assignedOperatorCode ? (
                          <span>
                            <span className="font-mono font-semibold text-light-primary">{o.operatorCode}</span> · {o.operatorName}
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-critical-container text-on-critical-container text-xs font-bold">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[13px] text-light-on-surface-variant">
                        {o.meterId}
                      </td>
                      <td className="px-4 py-3 font-mono text-[13px] tabular-nums text-light-on-surface">
                        {o.currentReading !== null ? `${o.currentReading.toLocaleString('en-IN')} kL` : 'Pending'}
                      </td>
                      <td className="px-4 py-3 text-xs text-light-on-surface-variant tabular-nums">
                        {o.lastSubmitted}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${
                            o.photoStatus === 'PHOTO SUBMITTED'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-critical-container text-on-critical-container'
                          }`}
                        >
                          {o.photoStatus}
                        </span>
                      </td>
                      {canAssignHere && (
                        <td
                          className="px-4 py-3 text-xs font-bold whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {o.asset.assignedOperatorCode ? (
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => openAssignDialogForAsset(o.asset)}
                                className="text-accent hover:underline"
                              >
                                Change Operator
                              </button>
                              <button
                                type="button"
                                onClick={() => openAssignDialogForAsset(o.asset, 'remove')}
                                className="text-critical hover:underline"
                              >
                                Remove Assignment
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openAssignDialogForAsset(o.asset)}
                              className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-xs font-bold"
                            >
                              Assign Valve Operator
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {canAccessNewModules && (
            <SiteScadaOverviewCard
              site={site}
              onOpenFullTab={() => setActiveTab('SCADA Status')}
            />
          )}
        </>
      )}

      {/* TAB: OHT MANAGEMENT */}
      {activeTab === 'OHT Management' && (
        <div className="flex flex-col gap-6">
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-lg font-semibold">
                  OHT &amp; Bulk Flow Meter Register ({siteOhtAssets.length} Active OHTs)
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  {canManageOrgAssets
                    ? 'Add, rename, assign valve operators (1-to-1 per OHT), or archive OHT assets (historical readings preserved)'
                    : canAssignHere
                    ? 'Assign, change, or remove Valve Operators (VO-XX) for OHTs of your site'
                    : 'Select any OHT to inspect shift readings and photo evidence'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {ohtZones.length > 1 && (
                  <select
                    aria-label="Filter OHT Register by Zone"
                    value={ohtZoneFilter}
                    onChange={(e) => setOhtZoneFilter(e.target.value)}
                    className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-2 text-xs font-bold text-light-on-surface"
                  >
                    <option value="All">All Zones ({siteOhtAssets.length})</option>
                    {ohtZones.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                )}
                {canAssignHere && (
                  <>
                    <button
                      type="button"
                      onClick={() => openHoOrOperatorAssignDialog()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-accent bg-accent-container text-on-accent-container text-xs font-bold"
                    >
                      <span className="material-symbols-outlined text-[16px]">person_add</span>
                      <span>Assign Valve Operator</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkAssignMode((m) => !m)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded border text-xs font-bold ${
                        bulkAssignMode
                          ? 'bg-light-primary text-light-on-primary border-light-primary'
                          : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">table_rows</span>
                      <span>{bulkAssignMode ? 'Card View' : 'Bulk Assignment View'}</span>
                    </button>
                  </>
                )}
                {canManageOrgAssets && (
                  <button
                    type="button"
                    onClick={() => openAddAssetModal('OHT')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-accent text-on-accent text-xs font-bold"
                  >
                    <span className="material-symbols-outlined text-[16px]">add</span>
                    <span>Add New OHT</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate('oht-tracker', { siteId: site.id, ohtId: siteOhtReadings[0]?.id })}
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold"
                >
                  Open Full OHT Photo Tracker
                </button>
              </div>
            </div>

            {bulkAssignMode && canAssignHere ? (
              <div className="overflow-x-auto border border-light-outline-variant rounded">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">OHT Name &amp; ID</th>
                      <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Location</th>
                      <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Flow Meter</th>
                      <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Assigned Valve Operator</th>
                      <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Quick Assign</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredOhts.map((o) => (
                      <tr key={o.asset.id} className="hover:bg-light-surface-container-low">
                        <td className="px-4 py-2.5 font-mono text-xs font-bold text-light-primary">
                          {o.id} <span className="font-normal text-light-on-surface-variant">({o.asset.id})</span>
                        </td>
                        <td className="px-4 py-2.5 text-xs">{o.zone}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-light-on-surface-variant">{o.meterId}</td>
                        <td className="px-4 py-2.5 text-xs">
                          {o.multiPairs ? (
                            <span className="font-semibold text-light-primary">{o.multiPairs}</span>
                          ) : o.asset.assignedOperatorCode ? (
                            <span className="font-semibold">
                              <span className="font-mono text-light-primary">{o.operatorCode}</span> · {o.operatorName}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-critical-container text-on-critical-container text-[11px] font-bold">
                              Unassigned
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <select
                            aria-label={`Bulk assign Valve Operator for ${o.id}`}
                            value={o.asset.assignedOperatorCode || ''}
                            onChange={(e) => assignOhtValveOperator(site.id, o.asset.id, e.target.value || null)}
                            className="rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1 text-xs font-mono"
                          >
                            <option value="">Unassigned</option>
                            {activeValveOperators.map((vo) => (
                              <option key={vo.id} value={vo.id}>
                                {vo.id} · {vo.name}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredOhts.map((o) => (
                  <div
                    key={o.asset.id}
                    className="rounded border border-light-outline-variant p-4 hover:border-accent flex flex-col gap-2.5 bg-light-surface-container-lowest"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigate('oht-tracker', { siteId: site.id, ohtId: o.id })}
                        className="text-left"
                      >
                        <p className="font-mono font-bold text-sm text-light-primary hover:underline">
                          {o.id} · {o.zone}
                        </p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant">
                          Asset ID: {o.asset.id} · Added {o.asset.createdAt}
                        </p>
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                          o.photoStatus === 'PHOTO SUBMITTED'
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-critical-container text-on-critical-container'
                        }`}
                      >
                        {o.photoStatus}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-light-on-surface-variant">
                      <span>
                        Meter: <span className="font-mono">{o.meterId}</span>
                      </span>
                      <span className="font-mono text-sm font-bold text-light-on-surface tabular-nums">
                        {o.currentReading !== null ? `${o.currentReading.toLocaleString('en-IN')} kL` : 'Awaiting Reading'}
                      </span>
                    </div>

                    {/* Assigned Valve Operator Status & Assignment Buttons (PI own site + HO/OMH ONLY) */}
                    <div className="pt-2 border-t border-light-outline-variant flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[11px] font-bold text-light-on-surface-variant">
                          Assigned Valve Operator:
                        </span>
                        {o.multiPairs ? (
                          <span className="font-mono text-xs font-semibold text-light-on-surface text-right">
                            {o.multiPairs}
                          </span>
                        ) : o.asset.assignedOperatorCode ? (
                          <span className="font-mono text-xs font-semibold text-light-on-surface">
                            {o.operatorCode} · {o.operatorName}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-critical-container text-on-critical-container text-[11px] font-bold">
                            Unassigned
                          </span>
                        )}
                      </div>

                      {canAssignHere && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                          <button
                            type="button"
                            onClick={() => openAssignDialogForAsset(o.asset)}
                            className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-bold"
                          >
                            {o.asset.assignedOperatorCode ? 'Change Operator' : 'Assign Valve Operator'}
                          </button>
                          {o.asset.assignedOperatorCode && (
                            <button
                              type="button"
                              onClick={() => openAssignDialogForAsset(o.asset, 'remove')}
                              className="text-critical hover:underline text-[11px]"
                            >
                              Remove Assignment
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* OMH & HO ONLY: Edit / Archive Asset */}
                    {canManageOrgAssets && (
                      <div className="flex items-center justify-end gap-3 pt-1 border-t border-light-outline-variant/60 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => openEditAssetModal(o.asset)}
                          className="text-accent hover:underline"
                        >
                          Edit OHT
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAsset(o.asset)}
                          className="text-critical hover:underline"
                        >
                          Archive / Delete
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* OHT Valve Operator Assignment Audit Log */}
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
            <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <div>
                <h3 className="font-headline text-base font-semibold">
                  OHT Valve Operator Assignment Audit Log ({siteAuditLog.length})
                </h3>
                <p className="text-xs text-light-on-surface-variant">
                  Every assignment, change, and removal is logged with operator details and timestamp
                </p>
              </div>
            </div>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Date &amp; Time</th>
                    <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">OHT</th>
                    <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Previous Operator</th>
                    <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">New Operator</th>
                    <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Action</th>
                    <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Changed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant text-xs">
                  {siteAuditLog.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-4 text-center text-light-on-surface-variant">
                        No recent operator assignment changes recorded for {site.name}.
                      </td>
                    </tr>
                  ) : (
                    siteAuditLog.map((entry) => (
                      <tr key={entry.id} className="hover:bg-light-surface-container-low">
                        <td className="px-4 py-2.5 font-mono text-light-on-surface-variant whitespace-nowrap">
                          {entry.timestamp}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-light-primary">
                          {entry.ohtName}
                        </td>
                        <td className="px-4 py-2.5">
                          {entry.previousOperatorCode
                            ? `${entry.previousOperatorCode} · ${entry.previousOperatorName}`
                            : 'Unassigned'}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">
                          {entry.newOperatorCode
                            ? `${entry.newOperatorCode} · ${entry.newOperatorName}`
                            : 'Unassigned'}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              entry.action === 'Removed'
                                ? 'bg-warning-container text-on-warning-container'
                                : 'bg-accent-container text-on-accent-container'
                            }`}
                          >
                            {entry.action}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          {entry.changedByName} <span className="text-light-on-surface-variant">({entry.changedByRole})</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB: OHMBR MANAGEMENT */}
      {activeTab === 'OHMBR Management' && (
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-lg font-semibold">
                OHMBR Balancing Reservoirs ({siteOhmbrAssets.length} Active)
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Overhead Master Balancing Reservoirs for {site.name} ({site.id})
              </p>
            </div>
            {canManageOrgAssets && (
              <button
                type="button"
                onClick={() => openAddAssetModal('OHMBR')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-accent text-on-accent text-xs font-bold"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>Add New OHMBR</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {siteOhmbrAssets.map((asset, idx) => (
              <article
                key={asset.id}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-headline text-base font-semibold">
                      {asset.name} ({asset.location})
                    </h3>
                    <p className="font-mono text-[11px] text-light-on-surface-variant">
                      Asset ID: {asset.id} · Created {asset.createdAt}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      asset.status === 'Active'
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {asset.status}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <p className="text-light-on-surface-variant">Capacity</p>
                    <p className="font-mono font-bold text-sm tabular-nums">{idx === 0 ? '2,400 kL' : '1,800 kL'}</p>
                  </div>
                  <div>
                    <p className="text-light-on-surface-variant">Current Level</p>
                    <p className="font-mono font-bold text-sm text-accent tabular-nums">
                      {idx === 0 ? '82% (4.9m)' : '76% (4.4m)'}
                    </p>
                  </div>
                  <div>
                    <p className="text-light-on-surface-variant">Residual Cl₂</p>
                    <p className="font-mono font-bold text-sm text-success tabular-nums">0.42 mg/L</p>
                  </div>
                </div>
                {canManageOrgAssets && (
                  <div className="flex items-center justify-end gap-3 pt-2 border-t border-light-outline-variant text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => openEditAssetModal(asset)}
                      className="text-accent hover:underline"
                    >
                      Edit OHMBR
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAsset(asset)}
                      className="text-critical hover:underline"
                    >
                      Archive / Delete
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>

          {siteSumpAssets.length > 0 && (
            <div className="pt-4 border-t border-light-outline-variant flex flex-col gap-3">
              <div>
                <h3 className="font-headline text-base font-semibold">
                  Sump Registers ({siteSumpAssets.length} Sumps — Separate from OHT Register)
                </h3>
                <p className="text-xs text-light-on-surface-variant">
                  Intermediate balancing &amp; boosting sumps registered under MBR/Sump infrastructure
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {siteSumpAssets.map((sump) => (
                  <article
                    key={sump.id}
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-headline text-base font-semibold">
                          {sump.name} ({sump.location})
                        </h4>
                        <p className="font-mono text-[11px] text-light-on-surface-variant">
                          Asset ID: {sump.id} · Meter: {sump.meterId || '—'} · 1 Working + 1 Standby Pump
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-xs font-bold">
                        {sump.status}
                      </span>
                    </div>
                    <div className="text-xs text-light-on-surface-variant">
                      Assigned Operator:{' '}
                      <strong className="font-mono text-light-primary">
                        {sump.assignedOperatorCode || 'Unassigned'}
                      </strong>
                      {sump.assignedOperatorName ? ` · ${sump.assignedOperatorName}` : ''}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB: IPS MANAGEMENT */}
      {activeTab === 'IPS Management' && (
        <section className="flex flex-col gap-4">
          {(siteIntakeAssets.length > 0 || siteWtpAssets.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {[...siteIntakeAssets, ...siteWtpAssets].map((unit) => {
                const unitPumps = sitePumps.filter(
                  (p) => p.station === unit.name || (p.parentUnit || '').startsWith(unit.name)
                );
                const workingCount = unitPumps.filter((p) => p.dutyStatus === 'Working').length;
                const standbyCount = unitPumps.filter((p) => p.dutyStatus === 'Standby').length;
                return (
                  <article
                    key={unit.id}
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-headline text-base font-semibold">
                          {unit.name} ({unit.location})
                        </h3>
                        <p className="font-mono text-[11px] text-light-on-surface-variant">
                          Asset ID: {unit.id} · Category: {unit.category} · Capacity: {site.cap}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-xs font-bold">
                        {unit.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div>
                        <p className="text-light-on-surface-variant">Pumps Configured</p>
                        <p className="font-mono font-bold text-sm tabular-nums">{unitPumps.length} Total</p>
                      </div>
                      <div>
                        <p className="text-light-on-surface-variant">Working / Standby</p>
                        <p className="font-mono font-bold text-sm text-light-primary">
                          {workingCount}W + {standbyCount}S
                        </p>
                      </div>
                      <div>
                        <p className="text-light-on-surface-variant">Operators</p>
                        <p className="font-mono font-semibold text-xs truncate">
                          {unit.assignedOperatorCodes?.join(', ') || unit.assignedOperatorCode || '—'}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-lg font-semibold">
                Intermediate Pumping Stations — IPS ({siteIpsAssets.length} Active)
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Intake &amp; booster IPS stations for {site.name} ({site.id})
              </p>
            </div>
            {canManageOrgAssets && (
              <button
                type="button"
                onClick={() => openAddAssetModal('IPS')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-accent text-on-accent text-xs font-bold"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>Add New IPS</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {siteIpsAssets.map((asset, idx) => (
              <article
                key={asset.id}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-headline text-base font-semibold">
                      {asset.name} ({asset.location})
                    </h3>
                    <p className="font-mono text-[11px] text-light-on-surface-variant">
                      Asset ID: {asset.id} · Meter: {asset.meterId || 'EM-01'} · Created {asset.createdAt}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      asset.status === 'Breakdown'
                        ? 'bg-critical-container text-on-critical-container'
                        : 'bg-success-container text-on-success-container'
                    }`}
                  >
                    {asset.status}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <p className="text-light-on-surface-variant">Sump Level</p>
                    <p className="font-mono font-bold text-sm tabular-nums">{idx === 0 ? '3.8 m' : '3.4 m'}</p>
                  </div>
                  <div>
                    <p className="text-light-on-surface-variant">Active Pumps</p>
                    <p className="font-mono font-bold text-sm tabular-nums">3 / 4 Running</p>
                  </div>
                  <div>
                    <p className="text-light-on-surface-variant">Feeder Voltage</p>
                    <p className="font-mono font-bold text-sm text-success tabular-nums">415 V · 3Φ</p>
                  </div>
                </div>

                {/* Operator Assignment (PI for their site + OMH/HO) */}
                <div className="pt-2 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-light-on-surface-variant">Assigned Pump Operator:</span>
                  {canEditSiteStaff ? (
                    <select
                      aria-label={`Assign Pump Operator for ${asset.name}`}
                      value={asset.assignedOperatorCode || ''}
                      onChange={(e) => updateAsset(asset.id, { assignedOperatorCode: e.target.value })}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1 text-xs font-mono"
                    >
                      <option value="">Unassigned</option>
                      {activePumpOperators.map((po) => (
                        <option key={po.id} value={po.id}>
                          {po.id} · {po.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-mono text-xs font-semibold">
                      {asset.assignedOperatorCode || '—'} {asset.assignedOperatorName ? `· ${asset.assignedOperatorName}` : ''}
                    </span>
                  )}
                </div>

                {canManageOrgAssets && (
                  <div className="flex items-center justify-end gap-3 pt-1 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => openEditAssetModal(asset)}
                      className="text-accent hover:underline"
                    >
                      Edit IPS
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAsset(asset)}
                      className="text-critical hover:underline"
                    >
                      Archive / Delete
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* TAB: PUMP MANAGEMENT */}
      {activeTab === 'Pump Management' && (
        <div className="flex flex-col gap-6">
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
            <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h2 className="font-headline text-base font-semibold">Pump Assets &amp; Duty Schedule</h2>
              <button
                type="button"
                onClick={() => navigate('pump-details', { pumpId: sitePumps[0]?.id })}
                className="text-xs font-bold text-accent hover:underline"
              >
                Open Pump Analytics →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Asset ID</th>
                    <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">
                      <div className="flex flex-col gap-1">
                        <span>Station &amp; Pump</span>
                        <select
                          aria-label="Filter pumps by Station"
                          value={effectivePumpStation}
                          onChange={(e) => setPumpStationFilter(e.target.value)}
                          className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2 py-1 text-[11px] font-semibold normal-case text-light-on-surface focus:border-accent focus:outline-none max-w-[210px]"
                        >
                          <option value="All">All Stations ({sitePumps.length})</option>
                          {pumpStations.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </th>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Duty</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Operator</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Run Hrs</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Energy Today</th>
                    <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">
                      <div className="flex flex-col gap-1">
                        <span>Status</span>
                        <select
                          aria-label="Filter pumps by Status"
                          value={effectivePumpStatus}
                          onChange={(e) => setPumpStatusFilter(e.target.value)}
                          className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2 py-1 text-[11px] font-semibold normal-case text-light-on-surface focus:border-accent focus:outline-none max-w-[140px]"
                        >
                          <option value="All">All Statuses</option>
                          {pumpStatuses.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredSitePumps.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-xs text-light-on-surface-variant">
                        No pumps match the selected station and status filters.
                      </td>
                    </tr>
                  ) : (
                    filteredSitePumps.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => navigate('pump-details', { pumpId: p.id })}
                        className="cursor-pointer hover:bg-light-surface-container-low"
                      >
                        <td className="px-4 py-3 font-mono text-[13px] font-semibold">{p.id}</td>
                        <td className="px-4 py-3 text-sm font-semibold">
                          <div>{p.station} · {p.pumpName} ({p.spec})</div>
                          {(p.parentUnit || p.zone) && (
                            <div className="text-[11px] font-normal text-light-on-surface-variant">
                              {[p.parentUnit, p.zone].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              p.dutyStatus === 'Standby'
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-accent-container text-on-accent-container'
                            }`}
                          >
                            {p.dutyStatus || 'Working'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">{p.operatorCode} · {p.operatorName}</td>
                        <td className="px-4 py-3 font-mono text-[13px] tabular-nums">{p.runningHoursToday} hrs</td>
                        <td className="px-4 py-3 font-mono text-[13px] tabular-nums">{p.energyUsedToday} kWh</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              p.status === 'Running' || p.status === 'Working'
                                ? 'bg-success-container text-on-success-container'
                                : p.status === 'Breakdown'
                                ? 'bg-critical-container text-on-critical-container'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <PumpMonitoringSection fixedSiteId={site.id} />
        </div>
      )}

      {/* TAB: MOTOR MANAGEMENT */}
      {activeTab === 'Motor Management' && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5">
          <h2 className="font-headline text-base font-semibold mb-3">Motor Health &amp; Winding Telemetry ({site.motorsCount} Motors)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="rounded border border-light-outline-variant p-4 flex flex-col gap-1.5">
                <p className="font-mono text-xs font-bold text-light-primary">MTR-{site.id.slice(-2)}-0{n}</p>
                <p className="text-sm font-semibold">125 HP Induction Motor</p>
                <p className="text-xs text-light-on-surface-variant">Load: <span className="font-mono font-semibold tabular-nums">142 A</span> · Temp: <span className="font-mono font-semibold tabular-nums">54°C</span></p>
                <span className="mt-1 inline-block w-fit px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-[11px] font-bold">Healthy</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB: EMPLOYEE MANAGEMENT */}
      {activeTab === 'Employee Management' && (
        <section className="flex flex-col gap-4">
          {/* Category-wise Employee Counts */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3">
            {ALL_EMP_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setEmpCatFilter(empCatFilter === cat ? 'All' : cat)}
                className={`text-left rounded-md border p-3 transition-colors ${
                  empCatFilter === cat
                    ? 'border-accent bg-accent-container/40'
                    : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-accent'
                }`}
              >
                <p className="font-bold text-[11px] text-light-on-surface-variant truncate">{cat}</p>
                <p className="font-headline text-xl font-semibold text-light-primary tabular-nums mt-0.5">
                  {empCategoryCounts[cat]}
                </p>
              </button>
            ))}
          </div>

          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
            <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-base font-semibold">
                  Site Employee Register — {site.name} ({filteredEmployees.length} of {siteEmployees.length} Personnel)
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  Plant Incharge: <strong>{site.incharge}</strong> · Reference operator codes auto-increment per category
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canEditSiteStaff && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddEmpCat('Pump Operator');
                      setAddEmpName('');
                      setAddEmpAssetId('');
                      setShowAddEmpModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold"
                  >
                    <span className="material-symbols-outlined text-[16px]">person_add</span>
                    <span>Add Site Employee</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate(currentUser?.role === 'PI' ? 'hrms-attendance' : 'site-staff-hrms')}
                  className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-xs font-bold text-accent hover:bg-light-surface-container-low"
                >
                  Open Attendance Register →
                </button>
              </div>
            </div>

            <div className="px-4 py-2.5 border-b border-light-outline-variant bg-light-surface-container-lowest flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEmpCatFilter('All')}
                className={`px-2.5 py-1 rounded text-xs font-bold ${
                  empCatFilter === 'All' ? 'bg-light-primary text-light-on-primary' : 'bg-light-surface-container-low text-light-on-surface'
                }`}
              >
                All ({siteEmployees.length})
              </button>
              {ALL_EMP_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setEmpCatFilter(cat)}
                  className={`px-2.5 py-1 rounded text-xs font-bold ${
                    empCatFilter === cat ? 'bg-light-primary text-light-on-primary' : 'bg-light-surface-container-low text-light-on-surface'
                  }`}
                >
                  {cat} ({empCategoryCounts[cat]})
                </button>
              ))}
            </div>

            <div className="overflow-x-auto max-h-[560px]">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0">
                  <tr>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Username / Code</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Employee Name</th>
                    <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">
                      <div className="flex flex-col gap-1">
                        <span>Designation</span>
                        <select
                          aria-label="Filter employees by Designation"
                          value={effectiveEmpDesignation}
                          onChange={(e) => setEmpDesignationFilter(e.target.value)}
                          className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2 py-1 text-[11px] font-semibold normal-case text-light-on-surface focus:border-accent focus:outline-none max-w-[180px]"
                        >
                          <option value="All">All Designations</option>
                          {empDesignations.map((des) => (
                            <option key={des} value={des}>
                              {des}
                            </option>
                          ))}
                        </select>
                      </div>
                    </th>
                    <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Mobile &amp; DOJ</th>
                    <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">
                      <div className="flex flex-col gap-1">
                        <span>Location / Zone / Duty</span>
                        <select
                          aria-label="Filter employees by Location, Zone, or Duty"
                          value={effectiveEmpLocation}
                          onChange={(e) => setEmpLocationFilter(e.target.value)}
                          className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2 py-1 text-[11px] font-semibold normal-case text-light-on-surface focus:border-accent focus:outline-none max-w-[190px]"
                        >
                          <option value="All">All Locations / Zones</option>
                          {empWorkLocations.length > 0 && (
                            <optgroup label="Work Location">
                              {empWorkLocations.map((loc) => (
                                <option key={`loc:${loc}`} value={`loc:${loc}`}>
                                  Location: {loc}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {empZones.length > 0 && (
                            <optgroup label="Zone">
                              {empZones.map((z) => (
                                <option key={`zone:${z}`} value={`zone:${z}`}>
                                  Zone: {z}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {empDutyTargets.length > 0 && (
                            <optgroup label="Assigned Asset / Duty">
                              {empDutyTargets.map((d) => (
                                <option key={`duty:${d}`} value={`duty:${d}`}>
                                  {d}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                    </th>
                    {canViewSalaries && (
                      <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Monthly CTC</th>
                    )}
                    <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Status &amp; Flags</th>
                    {canEditSiteStaff && (
                      <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredEmployees.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6 + (canViewSalaries ? 1 : 0) + (canEditSiteStaff ? 1 : 0)}
                        className="px-4 py-8 text-center text-xs text-light-on-surface-variant"
                      >
                        No employees match the selected filters.
                      </td>
                    </tr>
                  ) : null}
                  {filteredEmployees.map((emp) => {
                    const piBlocked = currentUser?.role === 'PI' && emp.category === 'Plant Incharge';
                    const isVo = emp.category === 'Valve Operator' || emp.additionalRole === 'Valve Operator';
                    return (
                      <tr key={emp.id} className="hover:bg-light-surface-container-low">
                        <td className="px-4 py-2.5 font-mono text-[13px] font-semibold text-light-primary">
                          <div>{emp.username || emp.id}</div>
                          {emp.username && emp.username !== emp.id && (
                            <div className="text-[11px] font-normal text-light-on-surface-variant">{emp.id}</div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-sm font-semibold">
                          <div>{emp.name}</div>
                          {emp.additionalRole && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-accent-container text-on-accent-container text-[10px] font-bold">
                              + {emp.additionalRole}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-light-on-surface">
                          <div className="font-semibold">{emp.designation || emp.category}</div>
                          {emp.designation && emp.designation !== emp.category && (
                            <div className="text-[11px] text-light-on-surface-variant">{emp.category}</div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-light-on-surface-variant">
                          <div className="font-mono">
                            {emp.mobile ? emp.mobile : <span className="italic text-amber-700">Not provided</span>}
                          </div>
                          <div className="text-[11px]">DOJ: {emp.dateOfJoining || '—'}</div>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-light-on-surface-variant">
                          <div>
                            {emp.workLocation || site.name}
                            {emp.zone ? ` · ${emp.zone}` : ''}
                          </div>
                          <div className="font-mono text-[11px] mt-0.5">
                            {isVo ? (
                              emp.assignedAssetId ? (
                                <span className="font-bold text-light-primary">{emp.assignedAssetId}</span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-critical-container text-on-critical-container font-body text-[11px] font-bold">
                                  Unassigned
                                </span>
                              )
                            ) : (
                              emp.assignedAssetId || 'Site Duty'
                            )}
                          </div>
                        </td>
                        {canViewSalaries && (
                          <td className="px-4 py-2.5 text-xs tabular-nums">
                            {emp.salaryMonthly !== null && emp.salaryMonthly !== undefined ? (
                              <div>
                                <span className="font-mono font-bold text-light-on-surface">
                                  ₹{emp.salaryMonthly.toLocaleString('en-IN')}
                                </span>
                                {emp.paymentMode && (
                                  <span className="ml-1.5 text-[11px] text-light-on-surface-variant">
                                    ({emp.paymentMode})
                                  </span>
                                )}
                                {emp.dutyNote && (
                                  <div className="text-[10px] text-light-on-surface-variant mt-0.5">{emp.dutyNote}</div>
                                )}
                              </div>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold">
                                Salary pending
                              </span>
                            )}
                          </td>
                        )}
                        <td className="px-4 py-2.5">
                          <div className="flex flex-col gap-1 items-start">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                emp.status === 'Active'
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-warning-container text-on-warning-container'
                              }`}
                            >
                              {emp.status}
                            </span>
                            {(emp.flags || []).map((flag) => (
                              <span
                                key={flag}
                                className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-semibold"
                              >
                                {flag}
                              </span>
                            ))}
                          </div>
                        </td>
                        {canEditSiteStaff && (
                          <td className="px-4 py-2.5 text-xs font-bold whitespace-nowrap">
                            {piBlocked ? (
                              <span className="text-light-on-surface-variant font-normal">Site Lead</span>
                            ) : (
                              <div className="flex items-center gap-3">
                                {isVo && canAssignHere && emp.status === 'Active' && (
                                  <button
                                    type="button"
                                    onClick={() => openHoOrOperatorAssignDialog(emp.id)}
                                    className="text-light-primary hover:underline"
                                  >
                                    {emp.assignedAssetId ? 'Change OHT' : 'Assign OHT'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditEmployeeModal(emp)}
                                  className="text-accent hover:underline"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setStaffModalState({
                                      target: mapSiteEmployeeToTarget(emp),
                                      mode: 'username',
                                    })
                                  }
                                  className="text-sky-700 hover:underline"
                                >
                                  Credentials / Reassign
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmEmpDelete(emp)}
                                  className="text-critical hover:underline"
                                >
                                  Deactivate / Delete
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB: ELECTRICITY CONSUMPTION */}
      {activeTab === 'Electricity Consumption' && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-base font-semibold">Daily Electricity Feeder &amp; Operator Energy Meter Log</h2>
              <p className="text-xs text-light-on-surface-variant">Total Metered Consumption Today: <strong className="font-mono">{site.kwh}</strong></p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-accent-container text-on-accent-container text-xs font-bold">PF 0.96</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded border border-light-outline-variant p-4">
              <p className="text-xs text-light-on-surface-variant">WTP Feeder (HT)</p>
              <p className="font-mono text-xl font-bold tabular-nums mt-1">{Math.round(site.kwhNum * 0.45).toLocaleString()} kWh</p>
            </div>
            <div className="rounded border border-light-outline-variant p-4">
              <p className="text-xs text-light-on-surface-variant">IPS-01 Pump House</p>
              <p className="font-mono text-xl font-bold tabular-nums mt-1">{Math.round(site.kwhNum * 0.35).toLocaleString()} kWh</p>
            </div>
            <div className="rounded border border-light-outline-variant p-4">
              <p className="text-xs text-light-on-surface-variant">IPS-02 Booster</p>
              <p className="font-mono text-xl font-bold tabular-nums mt-1">{Math.round(site.kwhNum * 0.20).toLocaleString()} kWh</p>
            </div>
          </div>

          <div className="border-t border-light-outline-variant pt-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-sm font-semibold">Pump Operator Energy Meter Submissions ({siteElectricityLogs.length})</h3>
              <button
                type="button"
                onClick={() => setActiveTab('Pump Management')}
                className="text-xs font-bold text-accent hover:underline"
              >
                Open Electricity Approvals &amp; Photos →
              </button>
            </div>
            {siteElectricityLogs.length === 0 ? (
              <p className="text-xs text-light-on-surface-variant">No operator Energy Meter logs submitted yet for {site.name}.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {siteElectricityLogs.map((el) => (
                  <div key={el.id} className="rounded border border-light-outline-variant p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {el.photoDataUrl && (
                        <img
                          src={el.photoDataUrl}
                          alt="Energy Meter Panel"
                          className="w-16 h-12 rounded object-cover border border-light-outline-variant shrink-0"
                        />
                      )}
                      <div>
                        <p className="font-mono text-sm font-bold text-light-primary">{el.reading} kWh</p>
                        <p className="text-xs text-light-on-surface">
                          {el.operatorCode} · {el.operatorName}
                        </p>
                        <p className="text-[11px] text-light-on-surface-variant">
                          {el.date} · {el.time}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        el.status === 'Approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {el.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB: DAILY REPORTS */}
      {activeTab === 'Daily Reports' && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3">
          <h2 className="font-headline text-base font-semibold">Shift Submission Summary (09 Dec 2026)</h2>
          <p className="text-sm text-light-on-surface-variant">
            Morning Shift: <strong className="text-success">{site.ohtSubmitted} / {siteOhtAssets.length} OHTs</strong> submitted with photo verification.
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" onClick={handleExportSiteOhts} className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
              Export Daily Shift Excel
            </button>
            <button type="button" onClick={() => navigate('export-center')} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
              Open Export Center
            </button>
          </div>
        </section>
      )}

      {/* TAB: PHOTO GALLERY */}
      {activeTab === 'Photo Gallery' && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {siteOhtReadings.map((o) => (
            <article
              key={o.asset.id}
              onClick={() => navigate('oht-tracker', { siteId: site.id, ohtId: o.id })}
              className="cursor-pointer rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3 hover:border-accent"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold">{o.id} · {o.meterId}</span>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${o.photoStatus === 'PHOTO SUBMITTED' ? 'bg-success-container text-on-success-container' : 'bg-critical-container text-on-critical-container'}`}>
                  {o.photoStatus}
                </span>
              </div>
              {o.photoStatus === 'PHOTO SUBMITTED' ? (
                <div className="h-32 rounded bg-light-primary-container text-light-on-primary-container flex flex-col items-center justify-center gap-1 p-3 text-center">
                  <span className="material-symbols-outlined text-[30px]">photo_camera</span>
                  <p className="font-mono text-xs">{o.photoFilename || `IMG_${o.meterId}.jpg`}</p>
                  <p className="text-[11px] opacity-85">{o.currentReading} kL · {o.lastSubmitted}</p>
                </div>
              ) : (
                <div className="h-32 rounded bg-light-surface-container-low border border-dashed border-critical text-critical flex flex-col items-center justify-center gap-1">
                  <span className="material-symbols-outlined text-[30px]">no_photography</span>
                  <p className="text-xs font-bold">Awaiting photo from {o.operatorCode}</p>
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      {/* TAB: MAINTENANCE */}
      {activeTab === 'Maintenance' && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-base font-semibold">Site Maintenance Tickets ({siteTickets.length})</h2>
            <button type="button" onClick={() => navigate('maintenance')} className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold">
              Open Full Breakdown Register
            </button>
          </div>
          {siteTickets.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant">No active breakdown tickets logged for {site.name}.</p>
          ) : (
            <div className="divide-y divide-light-outline-variant">
              {siteTickets.map((tk) => (
                <div key={tk.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-bold text-light-primary">{tk.id} · {tk.equipment}</p>
                    <p className="text-xs text-light-on-surface-variant mt-0.5">{tk.description}</p>
                    <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                      {tk.reportedAt}{tk.reportedByName ? ` · Reported by ${tk.reportedByName}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        tk.priority === 'Critical'
                          ? 'bg-critical-container text-on-critical-container'
                          : tk.priority === 'High'
                          ? 'bg-warning-container text-on-warning-container'
                          : tk.priority === 'Medium'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-light-surface-container text-light-on-surface-variant'
                      }`}
                    >
                      {tk.priority}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        tk.status === 'Open'
                          ? 'bg-critical-container text-on-critical-container'
                          : tk.status === 'Pending Acknowledgement' || tk.status === 'In Progress'
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-success-container text-on-success-container'
                      }`}
                    >
                      {tk.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB: ANALYTICS */}
      {activeTab === 'Analytics' && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3">
          <h2 className="font-headline text-base font-semibold">7-Day Treated Water Output vs. Energy Efficiency</h2>
          <p className="text-xs text-light-on-surface-variant">Specific Energy Consumption: <strong className="font-mono text-light-primary">58.1 kWh / ML</strong> (Within target benchmark)</p>
          <div className="grid grid-cols-7 gap-2 pt-3 items-end h-36">
            {[62, 64, 65, 61, 66, 65.5, 66.1].map((val, idx) => (
              <div key={idx} className="flex flex-col items-center gap-1 h-full justify-end">
                <span className="font-mono text-[11px] tabular-nums">{val}</span>
                <div className="w-full max-w-[36px] bg-accent rounded-t" style={{ height: `${(val / 70) * 100}%` }} />
                <span className="text-[11px] text-light-on-surface-variant">0{idx + 3} Dec</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB: ATTENDANCE & SALARY */}
      {activeTab === 'Attendance & Salary' && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-base font-semibold">Site HRMS, Attendance &amp; Payroll</h2>
            <p className="text-xs text-light-on-surface-variant mt-1">
              {site.presentToday} of {siteEmployees.length} staff present today · Monthly payslips &amp; leave approvals managed here.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate(canManageOrgAssets ? 'site-staff-hrms' : 'hrms-attendance')}
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold"
            >
              Open Attendance Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate('salary-leave')}
              className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold"
            >
              Salary Slip &amp; Leaves
            </button>
          </div>
        </section>
      )}

      {/* TAB: RA BILL MANAGEMENT */}
      {activeTab === 'RA Bill Management' && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-base font-semibold">Site RA Bills — {site.name} ({siteBills.length})</h2>
              <p className="text-xs text-light-on-surface-variant">
                Upload your exact site RA Bill Excel (.xlsx / .xls) — work happens strictly on your uploaded sheet format
              </p>
            </div>
            {siteBills.length > 0 && (
              <button
                type="button"
                onClick={() => navigate('ra-bill-editor', { billId: siteBills[0].id })}
                className="px-4 py-2 rounded bg-accent text-on-accent text-xs font-bold"
              >
                Open Excel Bill Editor
              </button>
            )}
          </div>

          {(canManageOrgAssets || currentUser?.role === 'PI') && (
            <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-4 flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[220px]">
                <label className="block font-bold text-xs text-light-on-surface mb-1">
                  Upload Your RA Bill Excel (.xlsx / .xls)
                </label>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setRaUploadFile(f);
                    if (f && !raUploadName.trim()) {
                      setRaUploadName(f.name.replace(/\.(xlsx|xls)$/i, ''));
                    }
                  }}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="w-60">
                <label className="block font-bold text-xs text-light-on-surface mb-1">
                  Bill Name / Period (Optional)
                </label>
                <input
                  type="text"
                  value={raUploadName}
                  onChange={(e) => setRaUploadName(e.target.value)}
                  placeholder="Defaults to Excel filename"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs"
                />
              </div>
              <button
                type="button"
                disabled={raUploading || !raUploadFile}
                onClick={async () => {
                  if (!raUploadFile) return;
                  setRaUploading(true);
                  const res = await uploadRaBillWorkbook({
                    file: raUploadFile,
                    siteId: site.id,
                    namePeriod: raUploadName.trim() || undefined,
                    editableMode: 'all-non-formula',
                  });
                  setRaUploading(false);
                  if (res.ok && res.bill) {
                    setRaUploadFile(null);
                    setRaUploadName('');
                    navigate('ra-bill-editor', { billId: res.bill.id });
                  }
                }}
                className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50"
              >
                {raUploading ? 'Uploading...' : 'Upload & Edit Excel'}
              </button>
            </div>
          )}

          {siteBills.length === 0 ? (
            <div className="rounded border border-dashed border-light-outline-variant p-6 text-center text-xs text-light-on-surface-variant">
              No RA Bill Excel files have been uploaded for <strong>{site.name}</strong> yet. Upload your own .xlsx or .xls file above to begin.
            </div>
          ) : (
            siteBills.map((b) => (
              <div key={b.id} className="rounded border border-light-outline-variant p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-sm">{b.namePeriod}</p>
                  <p className="font-mono text-xs text-light-on-surface-variant">
                    {b.billNumber} · {b.sourceFileName || 'Workbook'} {b.sheetNames?.length ? `(${b.sheetNames.length} sheets)` : ''} · Updated by {b.updatedBy}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {b.hasWorkbook && (
                    <button
                      type="button"
                      onClick={() => downloadRaBillExcel(b.id, b.sourceFileName)}
                      className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-bold text-light-on-surface hover:bg-light-surface-container-low inline-flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[15px]">download</span>
                      <span>Download .xlsx</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('ra-bill-editor', { billId: b.id })}
                    className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-bold text-light-primary hover:bg-light-surface-container-low"
                  >
                    Open Excel Copy ({b.status})
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* TAB: DOCUMENTS */}
      {effectiveActiveTab === 'Documents' && canAccessNewModules && (
        <SiteDocumentsTabSection site={site} />
      )}

      {/* TAB: CORRESPONDENCES */}
      {effectiveActiveTab === 'Correspondences' && canAccessNewModules && (
        <SiteCorrespondencesSection site={site} q={globalSearch.trim().toLowerCase()} />
      )}

      {/* TAB: SCADA STATUS */}
      {effectiveActiveTab === 'SCADA Status' && canAccessNewModules && (
        <SiteScadaSection site={site} />
      )}

      {/* TAB: PROBLEM REGISTER */}
      {effectiveActiveTab === 'Problem Register' && canAccessNewModules && (
        <SiteProblemRegisterSection site={site} />
      )}

      {/* TAB: MATERIAL AVAILABLE */}
      {effectiveActiveTab === 'Material Available' && canAccessNewModules && (
        <SiteMaterialSection site={site} />
      )}

      {/* TAB: VEHICLES & FUEL LOG */}
      {effectiveActiveTab === 'Vehicles' && (canAccessNewModules || isSupOnly) && (
        <SiteVehiclesSection site={site} />
      )}

      {/* MODAL: ADD ASSET (OMH / HO ONLY) */}
      {addAssetCat && canManageOrgAssets && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">Add New {addAssetCat} — {site.name}</h2>
              <button type="button" onClick={() => setAddAssetCat(null)} className="text-light-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddAssetSubmit} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Asset Reference Name</label>
                <input
                  required
                  value={newAssetName}
                  onChange={(e) => setNewAssetName(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Location / Zone</label>
                <input
                  required
                  value={newAssetLocation}
                  onChange={(e) => setNewAssetLocation(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              {addAssetCat !== 'OHMBR' && (
                <>
                  <div>
                    <label className="block text-xs font-bold mb-1">Meter / Feeder ID</label>
                    <input
                      value={newAssetMeterId}
                      onChange={(e) => setNewAssetMeterId(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Assigned Operator</label>
                    <select
                      value={newAssetOpCode}
                      onChange={(e) => setNewAssetOpCode(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                    >
                      <option value="">Unassigned</option>
                      {(addAssetCat === 'OHT' ? activeValveOperators : activePumpOperators).map((op) => (
                        <option key={op.id} value={op.id}>
                          {op.id} · {op.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddAssetCat(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Create {addAssetCat}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT ASSET (OMH / HO ONLY) */}
      {editingAsset && canManageOrgAssets && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">Edit {editingAsset.category} ({editingAsset.id})</h2>
              <button type="button" onClick={() => setEditingAsset(null)} className="text-light-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleEditAssetSubmit} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Asset Name</label>
                <input
                  required
                  value={editAssetName}
                  onChange={(e) => setEditAssetName(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Location / Zone</label>
                <input
                  required
                  value={editAssetLocation}
                  onChange={(e) => setEditAssetLocation(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Operational Status</label>
                <select
                  value={editAssetStatus}
                  onChange={(e) => setEditAssetStatus(e.target.value as AssetRecord['status'])}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  <option value="Active">Active</option>
                  <option value="Idle">Idle</option>
                  <option value="Breakdown">Breakdown</option>
                </select>
              </div>
              {editingAsset.category !== 'OHMBR' && (
                <>
                  <div>
                    <label className="block text-xs font-bold mb-1">Meter / Feeder ID</label>
                    <input
                      value={editAssetMeterId}
                      onChange={(e) => setEditAssetMeterId(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Assigned Operator</label>
                    <select
                      value={editAssetOpCode}
                      onChange={(e) => setEditAssetOpCode(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                    >
                      <option value="">Unassigned</option>
                      {(editingAsset.category === 'OHT' ? activeValveOperators : activePumpOperators).map((op) => (
                        <option key={op.id} value={op.id}>
                          {op.id} · {op.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingAsset(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Save Asset Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG: ARCHIVE / DELETE ASSET (OMH / HO ONLY) */}
      {confirmDeleteAsset && canManageOrgAssets && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-critical text-[24px]">warning</span>
              <div>
                <h2 className="font-headline text-lg font-semibold text-light-on-surface">
                  Archive / Remove {confirmDeleteAsset.name}?
                </h2>
                <p className="text-xs text-light-on-surface-variant mt-1">
                  Asset ID: <strong className="font-mono">{confirmDeleteAsset.id}</strong> · {site.name}
                </p>
              </div>
            </div>
            <div className="rounded bg-warning-container/40 border border-warning p-3 text-xs text-light-on-surface">
              Associated shift logs and operator assignments will be affected. Archiving deactivates this asset while{' '}
              <strong>preserving all historical meter readings, photographs, and reports</strong>.
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteAsset(null)}
                className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteAsset}
                className="px-4 py-2 rounded bg-critical text-on-critical text-xs font-bold"
              >
                Archive Asset (Preserve History)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD SITE EMPLOYEE (OMH, HO, or site-scoped PI) */}
      {showAddEmpModal && canEditSiteStaff && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">Add Employee — {site.name}</h2>
              <button type="button" onClick={() => setShowAddEmpModal(false)} className="text-light-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddEmployeeSubmit} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Designation / Category</label>
                <select
                  value={addEmpCat}
                  onChange={(e) => setAddEmpCat(e.target.value as EmployeeCategory)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  {(canManageOrgAssets ? ALL_EMP_CATEGORIES : PI_ALLOWED_EMP_CATEGORIES).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-3 text-xs flex items-center justify-between">
                <span>Auto-Incremented Code:</span>
                <strong className="font-mono text-sm text-light-primary">{nextEmpPreview.code}</strong>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Display Name (Optional — defaults to {nextEmpPreview.defaultName})</label>
                <input
                  value={addEmpName}
                  onChange={(e) => setAddEmpName(e.target.value)}
                  placeholder={nextEmpPreview.defaultName}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              {(addEmpCat === 'Pump Operator' || addEmpCat === 'Valve Operator') && (
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Assign to {addEmpCat === 'Pump Operator' ? 'IPS / Pump Station' : 'OHT Asset'}
                  </label>
                  <select
                    value={addEmpAssetId}
                    onChange={(e) => setAddEmpAssetId(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  >
                    <option value="">Site Duty (Assign Later)</option>
                    {(addEmpCat === 'Pump Operator' ? siteIpsAssets : siteOhtAssets).map((a) => (
                      <option key={a.id} value={a.name}>
                        {a.name} ({a.location})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddEmpModal(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Add {nextEmpPreview.code}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT SITE EMPLOYEE */}
      {editingEmp && canEditSiteStaff && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-lg p-6 flex flex-col gap-4 shadow-xl my-8">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">Edit Employee ({editingEmp.username || editingEmp.id})</h2>
              <button type="button" onClick={() => setEditingEmp(null)} className="text-light-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleEditEmployeeSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Display Name</label>
                  <input
                    required
                    value={editEmpName}
                    onChange={(e) => setEditEmpName(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Designation</label>
                  <input
                    value={editEmpDesignation}
                    onChange={(e) => setEditEmpDesignation(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Mobile Number</label>
                  <input
                    value={editEmpMobile}
                    onChange={(e) => setEditEmpMobile(e.target.value)}
                    placeholder="Empty if not provided"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Date of Joining</label>
                  <input
                    value={editEmpDoj}
                    onChange={(e) => setEditEmpDoj(e.target.value)}
                    placeholder="DD-MM-YYYY"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Work Location</label>
                  <input
                    value={editEmpWorkLocation}
                    onChange={(e) => setEditEmpWorkLocation(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Zone</label>
                  <input
                    value={editEmpZone}
                    onChange={(e) => setEditEmpZone(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  />
                </div>
                {canViewSalaries && (
                  <>
                    <div>
                      <label className="block text-xs font-bold mb-1">Monthly Salary (CTC ₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={editEmpSalary}
                        onChange={(e) => setEditEmpSalary(e.target.value)}
                        placeholder="Blank = Salary pending"
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Payment Mode</label>
                      <select
                        value={editEmpPaymentMode}
                        onChange={(e) => setEditEmpPaymentMode(e.target.value as '' | 'Bank' | 'Cash')}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                      >
                        <option value="">Not Specified</option>
                        <option value="Bank">Bank</option>
                        <option value="Cash">Cash</option>
                      </select>
                    </div>
                  </>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Status</label>
                <select
                  value={editEmpStatus}
                  onChange={(e) => setEditEmpStatus(e.target.value as SiteEmployee['status'])}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              {(editingEmp.category === 'Pump Operator' || editingEmp.category === 'Valve Operator' || editingEmp.additionalRole === 'Valve Operator') && (
                <div>
                  <label className="block text-xs font-bold mb-1">Assigned Asset</label>
                  <select
                    value={editEmpAssetId}
                    onChange={(e) => setEditEmpAssetId(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  >
                    <option value="">Site Duty</option>
                    {(editingEmp.category === 'Pump Operator'
                      ? [...siteIntakeAssets, ...siteWtpAssets, ...siteSumpAssets, ...siteIpsAssets]
                      : [...siteOhtAssets, ...siteSumpAssets, ...siteOhmbrAssets]
                    ).map((a) => (
                      <option key={a.id} value={a.name}>
                        {a.name} ({a.location})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingEmp(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Save Details
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DEACTIVATE / DELETE EMPLOYEE */}
      {confirmEmpDelete && canEditSiteStaff && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-warning text-[24px]">person_remove</span>
              <div>
                <h2 className="font-headline text-lg font-semibold">
                  Deactivate or Remove {confirmEmpDelete.id}?
                </h2>
                <p className="text-xs text-light-on-surface-variant mt-1">
                  {confirmEmpDelete.name} · {confirmEmpDelete.category} · {site.name}
                </p>
              </div>
            </div>
            <p className="text-xs text-light-on-surface-variant">
              Deactivating preserves attendance and shift submission history. Permanent removal removes the employee from this site&apos;s active roster.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmEmpDelete(null)}
                className="px-3 py-2 rounded border border-light-outline-variant text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await archiveOrDeleteSiteEmployee(site.id, confirmEmpDelete.id, 'archive');
                  setConfirmEmpDelete(null);
                }}
                className="px-3 py-2 rounded bg-warning text-white text-xs font-bold"
              >
                Deactivate
              </button>
              <button
                type="button"
                onClick={async () => {
                  await archiveOrDeleteSiteEmployee(site.id, confirmEmpDelete.id, 'permanent');
                  setConfirmEmpDelete(null);
                }}
                className="px-3 py-2 rounded bg-critical text-on-critical text-xs font-bold"
              >
                Remove Permanently
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL: ASSIGN / CHANGE / REMOVE OHT VALVE OPERATOR */}
      {assignModalOpen && canAssignHere && (() => {
        const dialogSite = state.sites.find((s) => s.id === assignSiteId) || site;
        const dialogOhts = state.assets.filter(
          (a) => a.siteId === dialogSite.id && a.category === 'OHT' && !a.archived && a.status !== 'Archived'
        );
        const dialogOht = dialogOhts.find((a) => a.id === assignOhtAssetId) || dialogOhts[0];
        const dialogVos = state.employees.filter(
          (e) => e.siteId === dialogSite.id && e.category === 'Valve Operator' && e.status === 'Active'
        );
        const existingOp = dialogOht?.assignedOperatorCode || '';

        return (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-lg font-semibold">
                  {assignConfirmStep === 'remove'
                    ? 'Confirm Remove Assignment'
                    : assignConfirmStep === 'change'
                    ? 'Confirm Operator Change'
                    : 'Assign Valve Operator'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setAssignModalOpen(false);
                    setAssignConfirmStep(null);
                  }}
                  className="text-light-on-surface-variant"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              {assignConfirmStep === 'remove' ? (
                <>
                  <div className="rounded bg-warning-container/40 border border-warning p-3 text-xs text-light-on-surface">
                    Remove <strong>{existingOp}</strong> from <strong>{dialogOht?.name}</strong> ({dialogSite.name})? All historical readings and photographs stay linked to {dialogOht?.name}.
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAssignModalOpen(false);
                        setAssignConfirmStep(null);
                      }}
                      className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAssignmentDialog}
                      className="px-4 py-2 rounded bg-critical text-on-critical text-xs font-bold"
                    >
                      Confirm Remove Assignment
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-3">
                  {/* Site Selector (Read-only for PI or row-level modal; selectable for HO/OMH) */}
                  <div>
                    <label className="block text-xs font-bold mb-1">Site</label>
                    {canManageOrgAssets && !assignOhtReadOnly ? (
                      <select
                        value={dialogSite.id}
                        onChange={(e) => {
                          const nextSiteId = e.target.value;
                          const nextSiteOhts = state.assets.filter(
                            (a) => a.siteId === nextSiteId && a.category === 'OHT' && !a.archived && a.status !== 'Archived'
                          );
                          const first = nextSiteOhts[0];
                          setAssignSiteId(nextSiteId);
                          setAssignOhtAssetId(first?.id || '');
                          setAssignOperatorCode(first?.assignedOperatorCode || '');
                          setAssignConfirmStep(null);
                        }}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                      >
                        {state.sites
                          .filter((s) => !s.archived)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.id})
                            </option>
                          ))}
                      </select>
                    ) : (
                      <input
                        readOnly
                        value={`${dialogSite.name} (${dialogSite.id})`}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm text-light-on-surface-variant"
                      />
                    )}
                  </div>

                  {/* OHT Name & ID (Read-only when launched from OHT row; selectable when launched globally) */}
                  <div>
                    <label className="block text-xs font-bold mb-1">OHT Name &amp; ID</label>
                    {assignOhtReadOnly ? (
                      <input
                        readOnly
                        value={dialogOht ? `${dialogOht.name} (${dialogOht.id})` : ''}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono text-light-on-surface-variant"
                      />
                    ) : (
                      <select
                        value={dialogOht?.id || ''}
                        onChange={(e) => {
                          const nextAsset = dialogOhts.find((a) => a.id === e.target.value);
                          setAssignOhtAssetId(e.target.value);
                          setAssignOperatorCode(nextAsset?.assignedOperatorCode || '');
                          setAssignConfirmStep(null);
                        }}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                      >
                        {dialogOhts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.id}) — {a.assignedOperatorCode || 'Unassigned'}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Valve Operator Dropdown filtered to selected site */}
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Valve Operator ({dialogSite.name})
                    </label>
                    <select
                      value={assignOperatorCode}
                      onChange={(e) => {
                        setAssignOperatorCode(e.target.value);
                        setAssignConfirmStep(null);
                      }}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                    >
                      <option value="">Unassigned</option>
                      {dialogVos.map((vo) => (
                        <option key={vo.id} value={vo.id}>
                          {vo.id} · {vo.name} {vo.assignedAssetId ? `(Currently: ${vo.assignedAssetId})` : '(Available)'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {assignConfirmStep === 'change' && (
                    <div className="rounded bg-warning-container/40 border border-warning p-3 text-xs text-light-on-surface">
                      Reassign <strong>{dialogOht?.name}</strong> from <strong>{existingOp}</strong> to{' '}
                      <strong>{assignOperatorCode}</strong>? Previous operator immediately loses access to {dialogOht?.name}.
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAssignModalOpen(false);
                        setAssignConfirmStep(null);
                      }}
                      className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAssignmentDialog}
                      className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold"
                    >
                      {assignConfirmStep === 'change' ? 'Confirm Save Assignment' : 'Save Assignment'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}
      {staffModalState && (
        <StaffActionModal
          target={staffModalState.target}
          initialMode={staffModalState.mode}
          onClose={() => setStaffModalState(null)}
        />
      )}
    </main>
  );
};

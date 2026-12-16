import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import {
  ProjectBoqItem,
  ProjectMachineryItem,
  ProjectMaterialStock,
  ProjectProcurementItem,
  ProjectProcurementStatus,
  ProjectQaSafetyItem,
  ProjectSiteTab,
  ProjectWorkPackage,
} from '../types';
import { downloadExcel, downloadFormattedXlsx } from '../utils/exportUtils';
import {
  ParsedProcurementSheetResult,
  parseProcurementWorkbookData,
} from '../utils/procurementExcel';
import {
  AgreementAndOmHandoverPanel,
  CorrespondencesPanel,
  DesignDrawingChecklistPanel,
  HindranceRegisterPanel,
  RoadForestPermissionsPanel,
  TransferToOmModal,
} from '../components/ProjectSiteModules';

const PROJECT_TABS: ProjectSiteTab[] = [
  'Overview & DPR',
  'WBS & Milestones',
  'BOQ & RA Billing',
  'Procurement',
  'Material Stock',
  'Machinery & Vehicles',
  'Manpower',
  'QA/QC & Drawings',
  'Hindrance Register',
  'Road & Forest NOC',
  'Design & Drawings',
  'Correspondences',
  'Agreement & O&M',
];

function formatInrCrore(amountInr: number): string {
  return `₹${(amountInr / 10_000_000).toFixed(2)} Cr`;
}

function formatInr(amountInr: number): string {
  return `₹${Math.round(amountInr).toLocaleString('en-IN')}`;
}

export const ProjectSiteView: React.FC = () => {
  const {
    state,
    currentUser,
    globalSearch,
    navigate,
    enterOmPortal,
    openPortalSelector,
    updateProjectSite,
    uploadProjectCorrespondencePdf,
    fetchProjectCorrespondencePdfBlob,
    importProjectProcurementExcel,
    showToast,
  } = usePortal();

  const projectSites = state.projectSites;
  const ps =
    projectSites.find((p) => p.info.id === state.selectedProjectId) || projectSites[0];
  const activeTab: ProjectSiteTab = state.selectedProjectTab || 'Overview & DPR';
  const setActiveTab = (tab: ProjectSiteTab) => {
    navigate('project-site', { projectId: ps.info.id, projectTab: tab });
  };
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
  const projectDropdownRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!projectDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (projectDropdownRef.current && !projectDropdownRef.current.contains(e.target as Node)) {
        setProjectDropdownOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProjectDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [projectDropdownOpen]);

  const handleSelectProject = (projectId: string) => {
    setProjectDropdownOpen(false);
    setDprModalOpen(false);
    setEditingWbs(null);
    setEditingBoq(null);
    setEditingMaterial(null);
    setQaModalOpen(false);
    setProcImportOpen(false);
    setProcAddOpen(false);
    setEditingProc(null);
    setTransferModalOpen(false);
    navigate('project-site', { projectId, projectTab: activeTab });
  };

  const [transferModalOpen, setTransferModalOpen] = useState(false);

  // DPR Modal State
  const [dprModalOpen, setDprModalOpen] = useState(false);
  const [dprDate, setDprDate] = useState(new Date().toISOString().slice(0, 10));
  const [dprWeather, setDprWeather] = useState<'Clear' | 'Cloudy' | 'Rainy'>('Clear');
  const [dprSummary, setDprSummary] = useState('');
  const [dprConcrete, setDprConcrete] = useState('45');
  const [dprPipe, setDprPipe] = useState('850');
  const [dprManpower, setDprManpower] = useState('190');
  const [dprEquip, setDprEquip] = useState('14');
  const [dprHindrances, setDprHindrances] = useState('None');
  const [saving, setSaving] = useState(false);

  // WBS Edit Modal State
  const [editingWbs, setEditingWbs] = useState<ProjectWorkPackage | null>(null);
  const [wbsCompletedQty, setWbsCompletedQty] = useState('');
  const [wbsStatus, setWbsStatus] = useState<ProjectWorkPackage['status']>('In Progress');

  // BOQ Edit Modal State
  const [editingBoq, setEditingBoq] = useState<ProjectBoqItem | null>(null);
  const [boqExecQty, setBoqExecQty] = useState('');
  const [boqRemarks, setBoqRemarks] = useState('');

  // Material Stock Modal State
  const [editingMaterial, setEditingMaterial] = useState<ProjectMaterialStock | null>(null);
  const [matMode, setMatMode] = useState<'receive' | 'consume'>('receive');
  const [matQty, setMatQty] = useState('');

  // QA/QC Modal State
  const [qaModalOpen, setQaModalOpen] = useState(false);
  const [qaType, setQaType] = useState<ProjectQaSafetyItem['type']>('Cube Test');
  const [qaRefNo, setQaRefNo] = useState('');
  const [qaTitle, setQaTitle] = useState('');
  const [qaLocation, setQaLocation] = useState('');
  const [qaStatus, setQaStatus] = useState<ProjectQaSafetyItem['resultOrStatus']>('Passed');
  const [qaInspector, setQaInspector] = useState('');
  const [qaRemarks, setQaRemarks] = useState('');

  // Procurement & Excel Import State
  const [procStatusFilter, setProcStatusFilter] = useState<'All' | ProjectProcurementStatus>('All');
  const [procImportOpen, setProcImportOpen] = useState(false);
  const [procFile, setProcFile] = useState<File | null>(null);
  const [procBuffer, setProcBuffer] = useState<ArrayBuffer | null>(null);
  const [procSelectedSheet, setProcSelectedSheet] = useState<string>('');
  const [procImportMode, setProcImportMode] = useState<'append' | 'replace'>('append');
  const [procPreview, setProcPreview] = useState<ParsedProcurementSheetResult | null>(null);
  const [procParseError, setProcParseError] = useState<string | null>(null);
  const [procImporting, setProcImporting] = useState(false);

  // Manual PO Add & Receipt Edit State
  const [procAddOpen, setProcAddOpen] = useState(false);
  const [newPoNumber, setNewPoNumber] = useState('');
  const [newItemCode, setNewItemCode] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newCategory, setNewCategory] = useState('Pipes & Specials');
  const [newUnit, setNewUnit] = useState('Mtr');
  const [newOrdQty, setNewOrdQty] = useState('100');
  const [newRecQty, setNewRecQty] = useState('0');
  const [newRate, setNewRate] = useState('1200');
  const [newSupplier, setNewSupplier] = useState('');
  const [newEta, setNewEta] = useState('');
  const [newRemarks, setNewRemarks] = useState('');

  const [editingProc, setEditingProc] = useState<ProjectProcurementItem | null>(null);
  const [editProcRecQty, setEditProcRecQty] = useState('');
  const [editProcStatus, setEditProcStatus] = useState<ProjectProcurementStatus>('Ordered');
  const [editProcEta, setEditProcEta] = useState('');
  const [editProcRemarks, setEditProcRemarks] = useState('');

  const q = globalSearch.trim().toLowerCase();

  const totalBoqContractInr = useMemo(
    () => ps.boqItems.reduce((sum, b) => sum + b.boqQty * b.rateInr, 0),
    [ps.boqItems]
  );
  const totalBoqExecutedInr = useMemo(
    () => ps.boqItems.reduce((sum, b) => sum + b.executedQty * b.rateInr, 0),
    [ps.boqItems]
  );
  const manpowerTotalSanctioned = useMemo(
    () => ps.manpower.reduce((sum, m) => sum + m.sanctionedStrength, 0),
    [ps.manpower]
  );
  const manpowerTotalPresent = useMemo(
    () => ps.manpower.reduce((sum, m) => sum + m.presentToday, 0),
    [ps.manpower]
  );
  const workingMachineryCount = useMemo(
    () => ps.machinery.filter((m) => m.status === 'Working').length,
    [ps.machinery]
  );

  const filteredWbs = useMemo(
    () =>
      ps.workPackages.filter(
        (w) =>
          !q ||
          w.title.toLowerCase().includes(q) ||
          w.wbsCode.toLowerCase().includes(q) ||
          w.category.toLowerCase().includes(q) ||
          w.engineerInCharge.toLowerCase().includes(q)
      ),
    [ps.workPackages, q]
  );

  const filteredBoq = useMemo(
    () =>
      ps.boqItems.filter(
        (b) =>
          !q ||
          b.itemNo.toLowerCase().includes(q) ||
          b.description.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q)
      ),
    [ps.boqItems, q]
  );

  const filteredMaterials = useMemo(
    () =>
      ps.materials.filter(
        (m) =>
          !q ||
          m.name.toLowerCase().includes(q) ||
          m.materialCode.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          m.supplier.toLowerCase().includes(q)
      ),
    [ps.materials, q]
  );

  const filteredMachinery = useMemo(
    () =>
      ps.machinery.filter(
        (m) =>
          !q ||
          m.assetCode.toLowerCase().includes(q) ||
          m.equipmentName.toLowerCase().includes(q) ||
          m.makeModel.toLowerCase().includes(q) ||
          m.operatorName.toLowerCase().includes(q) ||
          m.location.toLowerCase().includes(q)
      ),
    [ps.machinery, q]
  );

  const filteredQa = useMemo(
    () =>
      ps.qaSafetyItems.filter(
        (item) =>
          !q ||
          item.refNo.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.type.toLowerCase().includes(q) ||
          item.locationOrElement.toLowerCase().includes(q)
      ),
    [ps.qaSafetyItems, q]
  );

  const procurementItems = ps.procurementItems ?? [];
  const procurementImports = ps.procurementImports ?? [];

  const filteredProcurement = useMemo(
    () =>
      procurementItems.filter((item) => {
        if (procStatusFilter !== 'All' && item.status !== procStatusFilter) return false;
        if (!q) return true;
        return (
          item.poNumber.toLowerCase().includes(q) ||
          item.itemCode.toLowerCase().includes(q) ||
          item.itemName.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.supplier.toLowerCase().includes(q)
        );
      }),
    [procurementItems, procStatusFilter, q]
  );

  const procTotalValueInr = useMemo(
    () => procurementItems.reduce((sum, p) => sum + p.totalValueInr, 0),
    [procurementItems]
  );
  const procReceivedCount = useMemo(
    () => procurementItems.filter((p) => p.status === 'Delivered').length,
    [procurementItems]
  );
  const procOpenCount = useMemo(
    () =>
      procurementItems.filter(
        (p) => p.status === 'Ordered' || p.status === 'Partially Received' || p.status === 'Pending Dispatch'
      ).length,
    [procurementItems]
  );

  const handleProcurementFileChange = async (file: File | null) => {
    setProcFile(file);
    setProcPreview(null);
    setProcParseError(null);
    setProcSelectedSheet('');
    setProcBuffer(null);
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseProcurementWorkbookData(buf);
      setProcBuffer(buf);
      setProcSelectedSheet(parsed.selectedSheet);
      setProcPreview(parsed);
    } catch (err) {
      setProcParseError((err as Error).message || 'Could not read Excel file.');
    }
  };

  const handleProcurementSheetSwitch = (sheetName: string) => {
    setProcSelectedSheet(sheetName);
    if (!procBuffer) return;
    try {
      const parsed = parseProcurementWorkbookData(procBuffer, sheetName);
      setProcPreview(parsed);
      setProcParseError(null);
    } catch (err) {
      setProcPreview(null);
      setProcParseError((err as Error).message || 'Could not parse selected sheet.');
    }
  };

  const handleConfirmProcurementImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!procFile || !procPreview) return;
    setProcImporting(true);
    const res = await importProjectProcurementExcel({
      projectId: ps.info.id,
      file: procFile,
      sheetName: procSelectedSheet || procPreview.selectedSheet,
      mode: procImportMode,
    });
    setProcImporting(false);
    if (res.ok) {
      setProcImportOpen(false);
      setProcFile(null);
      setProcBuffer(null);
      setProcPreview(null);
      setProcParseError(null);
    }
  };

  const handleDownloadProcurementTemplate = () => {
    downloadFormattedXlsx(
      `${ps.info.code}_Procurement_Import_Template`,
      'Procurement_Register',
      [
        'PO No',
        'Item Code',
        'Item Description',
        'Category',
        'Unit',
        'Ordered Qty',
        'Received Qty',
        'Unit Rate (INR)',
        'Total Value (INR)',
        'Supplier',
        'PO Date',
        'Expected Delivery',
        'Status',
        'Remarks',
      ],
      [
        [
          `PO/${ps.info.code}/2026/101`,
          'PIPE-DIK9-400',
          'DI K-9 Pipe 400mm Dia with Tyton Gaskets',
          'Pipes & Specials',
          'Mtr',
          4500,
          2000,
          7850,
          35325000,
          'Electrosteel Castings Ltd.',
          '2026-12-01',
          '2027-01-15',
          'Partially Received',
          'Lot 1 delivered at site store',
        ],
        [
          `PO/${ps.info.code}/2026/102`,
          'CEM-OPC53',
          'OPC 53 Grade Bulk Cement Bags (50 kg)',
          'Cement & Concrete',
          'Bags',
          12000,
          12000,
          385,
          4620000,
          'Ultratech Cement Depot',
          '2026-11-20',
          '2026-12-05',
          'Delivered',
          'Tested & stacked at WTP store',
        ],
        [
          `PO/${ps.info.code}/2026/103`,
          'VALVE-AF-200',
          'CI Double Flanged Air & Sluice Valves 200mm',
          'Valves & Fittings',
          'Nos',
          40,
          0,
          28500,
          1140000,
          'Kirloskar Brothers Ltd.',
          '2026-12-10',
          '2027-01-25',
          'Ordered',
          'TPI inspection pending',
        ],
      ],
      {
        reportTitle: `Procurement Import Template — ${ps.info.name}`,
        siteScope: `${ps.info.code} · ${ps.info.location}`,
        dateRange: 'Fill or paste rows below headers & import into portal',
        generatedBy: currentUser?.name || 'Executive',
      }
    );
  };

  const handleExportProcurementExcel = () => {
    downloadFormattedXlsx(
      `${ps.info.code}_Procurement_Register`,
      'Procurement',
      [
        'PO No',
        'Item Code',
        'Item Description',
        'Category',
        'Unit',
        'Ordered Qty',
        'Received Qty',
        'Pending Qty',
        'Unit Rate (INR)',
        'Total Value (INR)',
        'Supplier',
        'Order Date',
        'Expected Delivery',
        'Status',
        'Remarks',
      ],
      procurementItems.map((p) => [
        p.poNumber,
        p.itemCode,
        p.itemName,
        p.category,
        p.unit,
        p.orderedQty,
        p.receivedQty,
        Math.max(0, Number((p.orderedQty - p.receivedQty).toFixed(2))),
        p.unitRateInr,
        p.totalValueInr,
        p.supplier,
        p.orderDate,
        p.expectedDelivery,
        p.status,
        p.remarks || '',
      ]),
      {
        reportTitle: `Project Procurement & PO Register — ${ps.info.name}`,
        siteScope: `${ps.info.code} · ${ps.info.location}`,
        dateRange: `${procurementItems.length} PO Line Items`,
        generatedBy: currentUser?.name || 'Executive',
      }
    );
  };

  const handleAddProcurementManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim() || !newSupplier.trim()) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'add-procurement-item',
        poNumber: newPoNumber.trim(),
        itemCode: newItemCode.trim(),
        itemName: newItemName.trim(),
        category: newCategory.trim() || 'General',
        unit: newUnit.trim() || 'Nos',
        orderedQty: Number(newOrdQty) || 0,
        receivedQty: Number(newRecQty) || 0,
        unitRateInr: Number(newRate) || 0,
        supplier: newSupplier.trim(),
        expectedDelivery: newEta.trim() || 'TBD',
        remarks: newRemarks.trim(),
      },
      'Procurement PO item added.'
    );
    setSaving(false);
    if (res.ok) {
      setProcAddOpen(false);
      setNewPoNumber('');
      setNewItemCode('');
      setNewItemName('');
      setNewSupplier('');
      setNewEta('');
      setNewRemarks('');
    }
  };

  const handleUpdateProcurementReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProc) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'update-procurement-receipt',
        procurementId: editingProc.id,
        receivedQty: Number(editProcRecQty) || 0,
        status: editProcStatus,
        expectedDelivery: editProcEta.trim(),
        remarks: editProcRemarks.trim(),
      },
      `Updated PO ${editingProc.poNumber}.`
    );
    setSaving(false);
    if (res.ok) setEditingProc(null);
  };

  const handleDeleteProcurementItem = async (item: ProjectProcurementItem) => {
    await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'delete-procurement-item',
        procurementId: item.id,
      },
      `Removed ${item.poNumber} line item.`
    );
  };

  const handleSubmitDpr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dprSummary.trim()) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'add-dpr',
        date: dprDate,
        weather: dprWeather,
        workSummary: dprSummary.trim(),
        concretePouredCum: Number(dprConcrete) || 0,
        pipeLaidMtr: Number(dprPipe) || 0,
        manpowerDeployed: Number(dprManpower) || 0,
        equipmentActive: Number(dprEquip) || 0,
        hindrances: dprHindrances.trim() || 'None',
      },
      'Daily Progress Report (DPR) saved.'
    );
    setSaving(false);
    if (res.ok) {
      setDprModalOpen(false);
      setDprSummary('');
    }
  };

  const handleSaveWbs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWbs) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'update-wbs',
        wbsId: editingWbs.id,
        completedQty: Number(wbsCompletedQty) || 0,
        status: wbsStatus,
      },
      `Updated WBS ${editingWbs.wbsCode} progress.`
    );
    setSaving(false);
    if (res.ok) setEditingWbs(null);
  };

  const handleSaveBoq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBoq) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'update-boq',
        boqId: editingBoq.id,
        executedQty: Number(boqExecQty) || 0,
        remarks: boqRemarks,
      },
      `Updated BOQ Item ${editingBoq.itemNo}.`
    );
    setSaving(false);
    if (res.ok) setEditingBoq(null);
  };

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMaterial) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'adjust-material',
        matId: editingMaterial.id,
        mode: matMode,
        qty: Number(matQty) || 0,
      },
      `Updated ${editingMaterial.name} stock.`
    );
    setSaving(false);
    if (res.ok) {
      setEditingMaterial(null);
      setMatQty('');
    }
  };

  const handleToggleMachineryStatus = async (
    eq: ProjectMachineryItem,
    status: ProjectMachineryItem['status']
  ) => {
    await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'toggle-machinery',
        eqId: eq.id,
        status,
        hoursToday: status === 'Working' ? Math.max(eq.hoursToday, 6) : status === 'Standby' ? 0 : 0,
      },
      `${eq.assetCode} marked ${status}.`
    );
  };

  const handleAddQaItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaTitle.trim() || !qaLocation.trim()) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'add-qa-item',
        type: qaType,
        refNo: qaRefNo.trim() || undefined,
        title: qaTitle.trim(),
        locationOrElement: qaLocation.trim(),
        resultOrStatus: qaStatus,
        inspectorName: qaInspector.trim() || currentUser?.name || 'QA Engineer',
        remarks: qaRemarks.trim(),
      },
      'QA/QC & Drawing entry logged.'
    );
    setSaving(false);
    if (res.ok) {
      setQaModalOpen(false);
      setQaRefNo('');
      setQaTitle('');
      setQaLocation('');
      setQaRemarks('');
    }
  };

  const handleExportBoqExcel = () => {
    downloadExcel(
      `${ps.info.code}_BOQ_Progress`,
      ['Item No', 'Description', 'Category', 'Unit', 'BOQ Qty', 'Executed Qty', 'Balance Qty', '% Exec', 'Rate (INR)', 'Executed Value (INR)'],
      ps.boqItems.map((b) => [
        b.itemNo,
        b.description,
        b.category,
        b.unit,
        b.boqQty,
        b.executedQty,
        Math.max(0, b.boqQty - b.executedQty),
        `${b.boqQty > 0 ? ((b.executedQty / b.boqQty) * 100).toFixed(1) : '0.0'}%`,
        b.rateInr,
        Math.round(b.executedQty * b.rateInr),
      ]),
      {
        reportTitle: `Project Site BOQ & RA Progress — ${ps.info.name}`,
        siteScope: `${ps.info.code} · ${ps.info.location}`,
        dateRange: ps.info.startDate + ' to ' + ps.info.targetCompletionDate,
        generatedBy: currentUser?.name || 'Executive',
      }
    );
  };

  return (
    <main className="p-4 sm:p-6 max-w-7xl mx-auto flex flex-col gap-6">
      {/* Project Selector Dropdown */}
      <section aria-label="Select Active Project" ref={projectDropdownRef} className="relative">
        <button
          type="button"
          onClick={() => setProjectDropdownOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={projectDropdownOpen}
          className="w-full rounded-lg border border-light-primary bg-light-surface-container-lowest ring-1 ring-light-primary/30 p-4 text-left transition-colors hover:bg-light-surface-container-low/60 flex items-center justify-between gap-4"
        >
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-mono font-bold text-light-on-surface-variant tabular-nums">
              ACTIVE PROJECT {Math.max(1, projectSites.findIndex((p) => p.info.id === ps.info.id) + 1)} OF {projectSites.length} · {ps.info.code} · {ps.info.location}
            </p>
            <p className="font-headline text-sm sm:text-base font-bold text-light-primary mt-1 leading-snug">
              {ps.info.name}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right hidden sm:block">
              <p className="font-mono text-sm font-bold text-light-primary tabular-nums">
                {ps.info.physicalProgressPct.toFixed(1)}%
              </p>
              <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                ₹{ps.info.contractValueCr.toFixed(1)} Cr
              </p>
            </div>
            <span
              className={`material-symbols-outlined text-[22px] text-light-primary transition-transform duration-150 ${
                projectDropdownOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            >
              expand_more
            </span>
          </div>
        </button>

        {projectDropdownOpen && (
          <div
            role="listbox"
            aria-label="Project Sites"
            className="absolute left-0 right-0 top-full mt-2 z-30 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-lg overflow-hidden"
          >
            <div className="px-4 py-2 bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wide text-light-on-surface-variant">
                Select Project Site ({projectSites.length})
              </span>
              <span className="text-[11px] text-light-on-surface-variant">
                Active selection stays open until changed
              </span>
            </div>
            <div className="divide-y divide-light-outline-variant max-h-80 overflow-y-auto">
              {projectSites.map((proj, idx) => {
                const isSelected = proj.info.id === ps.info.id;
                return (
                  <button
                    key={proj.info.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelectProject(proj.info.id)}
                    className={`w-full px-4 py-3.5 text-left transition-colors flex items-start justify-between gap-4 ${
                      isSelected
                        ? 'bg-light-primary/8 hover:bg-light-primary/12'
                        : 'hover:bg-light-surface-container-low'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-mono font-bold text-light-on-surface-variant tabular-nums">
                        PROJECT {idx + 1} · {proj.info.code} · {proj.info.location}
                      </p>
                      <p
                        className={`font-headline text-sm font-bold mt-0.5 leading-snug ${
                          isSelected ? 'text-light-primary' : 'text-light-on-surface'
                        }`}
                      >
                        {proj.info.name}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 pt-0.5">
                      <div className="text-right">
                        <p className="font-mono text-sm font-bold text-light-primary tabular-nums">
                          {proj.info.physicalProgressPct.toFixed(1)}%
                        </p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                          ₹{proj.info.contractValueCr.toFixed(1)} Cr
                        </p>
                      </div>
                      <span
                        className={`material-symbols-outlined text-[20px] ${
                          isSelected ? 'text-light-primary' : 'text-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Project Header Banner */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-light-on-surface-variant">
              Project Site Format · {ps.info.code} · {ps.info.contractNo}
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {ps.info.transferredToOm && ps.info.transferredOmSiteId ? (
                <button
                  type="button"
                  onClick={() =>
                    navigate('site-dashboard', { siteId: ps.info.transferredOmSiteId })
                  }
                  className="px-3 py-1.5 rounded bg-success text-white text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[15px]">check_circle</span>
                  <span>Open Transferred O&amp;M Site</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(true)}
                  className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[15px]">published_with_changes</span>
                  <span>Transfer to O&amp;M Phase</span>
                </button>
              )}
              <button
                type="button"
                onClick={openPortalSelector}
                className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-on-surface hover:bg-light-surface-container whitespace-nowrap"
              >
                Portal Gateway
              </button>
              <button
                type="button"
                onClick={enterOmPortal}
                className="px-3 py-1.5 rounded bg-accent text-on-accent text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[15px]">swap_horiz</span>
                <span>Switch to O&amp;M Portal</span>
              </button>
            </div>
          </div>

          <h1
            title={ps.info.name}
            className="font-headline text-base sm:text-lg font-semibold text-light-primary leading-snug line-clamp-2"
          >
            {ps.info.name}
          </h1>
          <p className="text-xs text-light-on-surface-variant">
            {ps.info.location} · Client: {ps.info.client} · PMC: {ps.info.pmcConsultant}
          </p>
        </div>

        {/* Key Contract & Execution Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 border-t border-light-outline-variant">
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Contract Value</p>
            <p className="font-mono text-base font-bold text-light-on-surface tabular-nums mt-0.5">
              ₹{ps.info.contractValueCr.toFixed(2)} Cr
            </p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Executed / Billed</p>
            <p className="font-mono text-base font-bold text-light-primary tabular-nums mt-0.5">
              ₹{ps.info.billedValueCr.toFixed(2)} Cr
            </p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Physical Progress</p>
            <p className="font-mono text-base font-bold text-success tabular-nums mt-0.5">
              {ps.info.physicalProgressPct.toFixed(1)}%
            </p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Financial Progress</p>
            <p className="font-mono text-base font-bold text-light-on-surface tabular-nums mt-0.5">
              {ps.info.financialProgressPct.toFixed(1)}%
            </p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Manpower Today</p>
            <p className="font-mono text-base font-bold text-light-on-surface tabular-nums mt-0.5">
              {manpowerTotalPresent} / {manpowerTotalSanctioned}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Target Completion</p>
            <p className="font-mono text-sm font-bold text-light-on-surface tabular-nums mt-0.5">
              {ps.info.targetCompletionDate}
            </p>
          </div>
        </div>
      </section>

      {/* Project Site Section Tabs */}
      <nav
        aria-label="Project Site Sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-light-outline-variant"
      >
        {PROJECT_TABS.map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-2 rounded-t text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: OVERVIEW & DPR */}
      {activeTab === 'Overview & DPR' && (
        <div className="flex flex-col gap-6">
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-headline text-base font-bold text-light-on-surface">
                  Project Scope &amp; Contract Profile
                </h2>
                <span className="text-xs font-bold text-success">● {ps.info.status}</span>
              </div>
              <p className="text-sm text-light-on-surface leading-relaxed">{ps.info.scopeSummary}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-light-outline-variant text-xs">
                <div>
                  <p className="text-light-on-surface-variant">Project Manager</p>
                  <p className="font-bold text-light-on-surface mt-0.5">{ps.info.projectManager}</p>
                </div>
                <div>
                  <p className="text-light-on-surface-variant">Commencement Date</p>
                  <p className="font-bold text-light-on-surface mt-0.5">{ps.info.startDate}</p>
                </div>
                <div>
                  <p className="text-light-on-surface-variant">Client Authority</p>
                  <p className="font-bold text-light-on-surface mt-0.5">{ps.info.client}</p>
                </div>
                <div>
                  <p className="text-light-on-surface-variant">PMC / Supervision</p>
                  <p className="font-bold text-light-on-surface mt-0.5">{ps.info.pmcConsultant}</p>
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col justify-between gap-4">
              <div>
                <h2 className="font-headline text-base font-bold text-light-on-surface">
                  Execution Snapshot
                </h2>
                <p className="text-xs text-light-on-surface-variant mt-0.5">
                  Live package &amp; site readiness summary
                </p>
              </div>
              <div className="flex flex-col gap-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold">Overall Physical Progress</span>
                    <span className="font-mono font-bold tabular-nums">{ps.info.physicalProgressPct.toFixed(1)}%</span>
                  </div>
                  <div className="h-2 rounded bg-light-surface-container overflow-hidden">
                    <div
                      className="h-full bg-light-primary"
                      style={{ width: `${Math.min(100, ps.info.physicalProgressPct)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold">Financial Billing Progress</span>
                    <span className="font-mono font-bold tabular-nums">{ps.info.financialProgressPct.toFixed(1)}%</span>
                  </div>
                  <div className="h-2 rounded bg-light-surface-container overflow-hidden">
                    <div
                      className="h-full bg-accent"
                      style={{ width: `${Math.min(100, ps.info.financialProgressPct)}%` }}
                    />
                  </div>
                </div>
                <div className="pt-2 border-t border-light-outline-variant flex justify-between text-xs">
                  <span className="text-light-on-surface-variant">Active Machinery</span>
                  <span className="font-mono font-bold tabular-nums">
                    {workingMachineryCount} / {ps.machinery.length} Working
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-light-on-surface-variant">WBS Packages Completed</span>
                  <span className="font-mono font-bold tabular-nums">
                    {ps.workPackages.filter((w) => w.status === 'Completed').length} / {ps.workPackages.length}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDprModalOpen(true)}
                className="w-full py-2 px-3 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">add_circle</span>
                <span>Submit Daily Progress Report (DPR)</span>
              </button>
            </div>
          </section>

          {/* Daily Progress Report Register */}
          <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
            <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-base font-bold text-light-on-surface">
                  Daily Progress Report (DPR) Register
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  Daily concreting, pipe laying, manpower, equipment &amp; hindrance log
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDprModalOpen(true)}
                className="px-3.5 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 whitespace-nowrap"
              >
                + Log DPR
              </button>
            </div>
            <div className="divide-y divide-light-outline-variant">
              {ps.dprs.map((dpr) => (
                <div key={dpr.id} className="p-5 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-light-primary tabular-nums">
                      {dpr.date} · {dpr.id} · Weather: {dpr.weather}
                    </span>
                    <span className="text-light-on-surface-variant">Submitted by {dpr.submittedBy}</span>
                  </div>
                  <p className="text-sm text-light-on-surface leading-relaxed">{dpr.workSummary}</p>
                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-light-on-surface-variant pt-1">
                    <span>
                      Concrete: <strong className="font-mono text-light-on-surface tabular-nums">{dpr.concretePouredCum} CuM</strong>
                    </span>
                    <span>
                      Pipe Laid: <strong className="font-mono text-light-on-surface tabular-nums">{dpr.pipeLaidMtr} Mtr</strong>
                    </span>
                    <span>
                      Manpower: <strong className="font-mono text-light-on-surface tabular-nums">{dpr.manpowerDeployed}</strong>
                    </span>
                    <span>
                      Active Equipment: <strong className="font-mono text-light-on-surface tabular-nums">{dpr.equipmentActive}</strong>
                    </span>
                  </div>
                  {dpr.hindrances && dpr.hindrances !== 'None' && (
                    <p className="text-xs text-warning font-semibold mt-1">
                      Hindrance / Hold Point: {dpr.hindrances}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: WBS & MILESTONES */}
      {activeTab === 'WBS & Milestones' && (
        <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-base font-bold text-light-on-surface">
                Work Breakdown Structure (WBS) &amp; Milestone Schedule
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Weighted physical progress across Civil, Pipeline, E&amp;M, and SCADA packages
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-light-primary tabular-nums">
              Overall: {ps.info.physicalProgressPct.toFixed(1)}%
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                  <th className="py-3 px-4 font-bold">WBS</th>
                  <th className="py-3 px-4 font-bold">Work Package</th>
                  <th className="py-3 px-4 font-bold">Discipline</th>
                  <th className="py-3 px-4 font-bold text-right">Scope</th>
                  <th className="py-3 px-4 font-bold text-right">Completed</th>
                  <th className="py-3 px-4 font-bold text-right">Wt %</th>
                  <th className="py-3 px-4 font-bold text-right">Progress</th>
                  <th className="py-3 px-4 font-bold">Target Date</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold">In-Charge</th>
                  <th className="py-3 px-4 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredWbs.map((w) => (
                  <tr key={w.id} className="hover:bg-light-surface-container-low/60">
                    <td className="py-3 px-4 font-mono font-bold tabular-nums">{w.wbsCode}</td>
                    <td className="py-3 px-4 font-semibold text-light-on-surface">{w.title}</td>
                    <td className="py-3 px-4 text-light-on-surface-variant">{w.category}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {w.scopeQty} {w.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {w.completedQty} {w.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{w.weightagePct}%</td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-light-primary">
                      {w.progressPct.toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">{w.milestoneDate}</td>
                    <td className="py-3 px-4 whitespace-nowrap font-bold">
                      <span
                        className={
                          w.status === 'Completed'
                            ? 'text-success'
                            : w.status === 'Delayed'
                            ? 'text-critical'
                            : w.status === 'In Progress'
                            ? 'text-accent'
                            : 'text-light-on-surface-variant'
                        }
                      >
                        {w.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">{w.engineerInCharge}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingWbs(w);
                          setWbsCompletedQty(String(w.completedQty));
                          setWbsStatus(w.status);
                        }}
                        className="px-2.5 py-1 rounded border border-light-outline-variant text-xs font-bold text-light-primary hover:bg-light-surface-container"
                      >
                        Update
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: BOQ & RA BILLING */}
      {activeTab === 'BOQ & RA Billing' && (
        <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="px-5 py-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-base font-bold text-light-on-surface">
                Bill of Quantities (BOQ) &amp; Execution Valuation
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Contract BOQ Base: <strong className="font-mono tabular-nums">{formatInrCrore(totalBoqContractInr)}</strong> · Executed Value:{' '}
                <strong className="font-mono text-light-primary tabular-nums">{formatInrCrore(totalBoqExecutedInr)}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportBoqExcel}
              className="px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-primary hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]">file_download</span>
              <span>Export BOQ Excel</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                  <th className="py-3 px-4 font-bold">Item</th>
                  <th className="py-3 px-4 font-bold">Description</th>
                  <th className="py-3 px-4 font-bold">Unit</th>
                  <th className="py-3 px-4 font-bold text-right">BOQ Qty</th>
                  <th className="py-3 px-4 font-bold text-right">Executed</th>
                  <th className="py-3 px-4 font-bold text-right">% Exec</th>
                  <th className="py-3 px-4 font-bold text-right">Rate (₹)</th>
                  <th className="py-3 px-4 font-bold text-right">Executed Amt</th>
                  <th className="py-3 px-4 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredBoq.map((b) => {
                  const pct = b.boqQty > 0 ? (b.executedQty / b.boqQty) * 100 : 0;
                  const execAmt = b.executedQty * b.rateInr;
                  return (
                    <tr key={b.id} className="hover:bg-light-surface-container-low/60">
                      <td className="py-3 px-4 font-mono font-bold tabular-nums">{b.itemNo}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-light-on-surface">{b.description}</p>
                        {b.remarks && <p className="text-[11px] text-light-on-surface-variant mt-0.5">{b.remarks}</p>}
                      </td>
                      <td className="py-3 px-4 font-mono">{b.unit}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {b.boqQty.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        {b.executedQty.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-light-primary font-bold">
                        {pct.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {b.rateInr.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        {formatInr(execAmt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBoq(b);
                            setBoqExecQty(String(b.executedQty));
                            setBoqRemarks(b.remarks || '');
                          }}
                          className="px-2.5 py-1 rounded border border-light-outline-variant text-xs font-bold text-light-primary hover:bg-light-surface-container"
                        >
                          Update Qty
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB: PROCUREMENT & EXCEL IMPORT */}
      {activeTab === 'Procurement' && (
        <div className="flex flex-col gap-6">
          {/* Procurement KPI Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
              <p className="text-[11px] font-semibold text-light-on-surface-variant">Total PO Line Items</p>
              <p className="font-mono text-xl font-bold text-light-primary tabular-nums mt-1">
                {procurementItems.length}
              </p>
            </div>
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
              <p className="text-[11px] font-semibold text-light-on-surface-variant">Procurement Value</p>
              <p className="font-mono text-xl font-bold text-light-on-surface tabular-nums mt-1">
                {formatInrCrore(procTotalValueInr)}
              </p>
            </div>
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
              <p className="text-[11px] font-semibold text-light-on-surface-variant">Fully Delivered</p>
              <p className="font-mono text-xl font-bold text-success tabular-nums mt-1">
                {procReceivedCount}
              </p>
            </div>
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
              <p className="text-[11px] font-semibold text-light-on-surface-variant">Open / In-Transit POs</p>
              <p className="font-mono text-xl font-bold text-accent tabular-nums mt-1">
                {procOpenCount}
              </p>
            </div>
          </section>

          {/* Main Procurement Register */}
          <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
            <div className="px-5 py-4 border-b border-light-outline-variant flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="font-headline text-base font-bold text-light-on-surface">
                  Procurement Register &amp; Excel Import · {ps.info.code}
                </h2>
                <p className="text-xs text-light-on-surface-variant mt-0.5">
                  Import vendor PO schedules directly from Excel (.xlsx / .xls / .csv) or track deliveries per Project Site
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadProcurementTemplate}
                  className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-on-surface hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]">description</span>
                  <span>Template (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportProcurementExcel}
                  disabled={procurementItems.length === 0}
                  className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-primary hover:bg-light-surface-container disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]">file_download</span>
                  <span>Export Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProcAddOpen(true)}
                  className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-xs font-bold text-light-primary hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Add PO</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProcFile(null);
                    setProcBuffer(null);
                    setProcPreview(null);
                    setProcParseError(null);
                    setProcImportOpen(true);
                  }}
                  className="px-3.5 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[16px]">upload_file</span>
                  <span>Import Procurement Excel</span>
                </button>
              </div>
            </div>

            {/* Status Filter Strip */}
            <div className="px-5 py-2.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center gap-2 overflow-x-auto">
              {(['All', 'Ordered', 'Partially Received', 'Delivered', 'Pending Dispatch', 'Cancelled'] as const).map(
                (statusOpt) => {
                  const active = procStatusFilter === statusOpt;
                  return (
                    <button
                      key={statusOpt}
                      type="button"
                      onClick={() => setProcStatusFilter(statusOpt)}
                      className={`px-3 py-1 rounded text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface-variant hover:bg-light-surface-container'
                      }`}
                    >
                      {statusOpt}
                    </button>
                  );
                }
              )}
            </div>

            <div className="overflow-x-auto">
              {filteredProcurement.length === 0 ? (
                <div className="p-8 text-center text-xs text-light-on-surface-variant flex flex-col items-center gap-2">
                  <span className="material-symbols-outlined text-[32px] opacity-60">table_view</span>
                  <p className="font-semibold text-light-on-surface">
                    No procurement entries match your filter.
                  </p>
                  <p>Use &quot;Import Procurement Excel&quot; to upload an .xlsx, .xls, or .csv sheet for {ps.info.code}.</p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                      <th className="py-3 px-4 font-bold">PO No</th>
                      <th className="py-3 px-4 font-bold">Code &amp; Material Item</th>
                      <th className="py-3 px-4 font-bold">Supplier</th>
                      <th className="py-3 px-4 font-bold text-right">Ordered</th>
                      <th className="py-3 px-4 font-bold text-right">Received</th>
                      <th className="py-3 px-4 font-bold text-right">Rate (₹)</th>
                      <th className="py-3 px-4 font-bold text-right">Total Value</th>
                      <th className="py-3 px-4 font-bold">Delivery / ETA</th>
                      <th className="py-3 px-4 font-bold">Status</th>
                      <th className="py-3 px-4 font-bold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {filteredProcurement.map((item) => (
                      <tr key={item.id} className="hover:bg-light-surface-container-low/60">
                        <td className="py-3 px-4 font-mono font-bold tabular-nums whitespace-nowrap">
                          {item.poNumber}
                        </td>
                        <td className="py-3 px-4 min-w-[220px]">
                          <p className="font-semibold text-light-on-surface">{item.itemName}</p>
                          <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                            <span className="font-mono">{item.itemCode}</span> · {item.category} · {item.unit}
                          </p>
                          {item.remarks && (
                            <p className="text-[11px] text-light-on-surface-variant mt-0.5">{item.remarks}</p>
                          )}
                        </td>
                        <td className="py-3 px-4">{item.supplier}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {item.orderedQty.toLocaleString('en-IN')} {item.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap text-light-primary">
                          {item.receivedQty.toLocaleString('en-IN')} {item.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {item.unitRateInr.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                          {formatInr(item.totalValueInr)}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap text-light-on-surface-variant">
                          {item.expectedDelivery}
                        </td>
                        <td className="py-3 px-4 font-bold whitespace-nowrap">
                          <span
                            className={
                              item.status === 'Delivered'
                                ? 'text-success'
                                : item.status === 'Partially Received'
                                ? 'text-accent'
                                : item.status === 'Cancelled'
                                ? 'text-critical'
                                : 'text-warning'
                            }
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProc(item);
                                setEditProcRecQty(String(item.receivedQty));
                                setEditProcStatus(item.status);
                                setEditProcEta(item.expectedDelivery);
                                setEditProcRemarks(item.remarks || '');
                              }}
                              className="px-2.5 py-1 rounded border border-light-outline-variant text-xs font-bold text-light-primary hover:bg-light-surface-container"
                            >
                              Update
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProcurementItem(item)}
                              aria-label={`Remove ${item.poNumber}`}
                              className="p-1 rounded border border-light-outline-variant text-critical hover:bg-critical-container"
                            >
                              <span className="material-symbols-outlined text-[15px]">delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          {/* Excel Import History Log */}
          {procurementImports.length > 0 && (
            <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
              <div className="px-5 py-3.5 border-b border-light-outline-variant">
                <h3 className="font-headline text-sm font-bold text-light-on-surface">
                  Recent Excel Import Log
                </h3>
              </div>
              <div className="divide-y divide-light-outline-variant">
                {procurementImports.map((batch) => (
                  <div
                    key={batch.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-light-on-surface">
                        {batch.fileName} · Sheet &quot;{batch.sheetName}&quot;
                      </p>
                      <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                        {batch.rowsImported} rows imported ({batch.mode === 'replace' ? 'Replaced register' : 'Merged/Appended'}) · Value{' '}
                        <span className="font-mono font-bold tabular-nums">{formatInrCrore(batch.totalValueInr)}</span>
                      </p>
                    </div>
                    <p className="text-[11px] font-mono text-light-on-surface-variant tabular-nums">
                      {batch.importedBy} · {batch.importedAt}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 4: MATERIAL STOCK */}
      {activeTab === 'Material Stock' && (
        <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-base font-bold text-light-on-surface">
                Project Store &amp; Construction Material Stock
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Cement, Steel, DI/HDPE Pipes, Aggregates &amp; Valves stock balance
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                  <th className="py-3 px-4 font-bold">Code</th>
                  <th className="py-3 px-4 font-bold">Material</th>
                  <th className="py-3 px-4 font-bold text-right">Total Req.</th>
                  <th className="py-3 px-4 font-bold text-right">Received</th>
                  <th className="py-3 px-4 font-bold text-right">Consumed</th>
                  <th className="py-3 px-4 font-bold text-right">Site Balance</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold">Supplier</th>
                  <th className="py-3 px-4 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredMaterials.map((m) => {
                  const balance = Math.max(0, m.receivedQty - m.consumedQty);
                  const low = balance <= m.minBufferQty;
                  return (
                    <tr key={m.id} className="hover:bg-light-surface-container-low/60">
                      <td className="py-3 px-4 font-mono font-bold tabular-nums">{m.materialCode}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-light-on-surface">{m.name}</p>
                        <p className="text-[11px] text-light-on-surface-variant">{m.category}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {m.requiredQty.toLocaleString('en-IN')} {m.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {m.receivedQty.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {m.consumedQty.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-light-primary">
                        {balance.toLocaleString('en-IN')} {m.unit}
                      </td>
                      <td className="py-3 px-4 font-bold whitespace-nowrap">
                        <span className={low ? 'text-critical' : 'text-success'}>
                          {low ? 'Low Buffer' : 'Adequate'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-light-on-surface-variant">{m.supplier}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMaterial(m);
                            setMatMode('receive');
                            setMatQty('');
                          }}
                          className="px-2.5 py-1 rounded border border-light-outline-variant text-xs font-bold text-light-primary hover:bg-light-surface-container whitespace-nowrap"
                        >
                          Receive / Issue
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: MACHINERY & VEHICLES */}
      {activeTab === 'Machinery & Vehicles' && (
        <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-base font-bold text-light-on-surface">
                Plant, Machinery &amp; Construction Fleet
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Excavators, Cranes, Batching Plant, Transit Mixers, DG Sets &amp; Pumps
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-light-primary tabular-nums">
              {workingMachineryCount} Working · {ps.machinery.length} Total
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                  <th className="py-3 px-4 font-bold">Asset Code</th>
                  <th className="py-3 px-4 font-bold">Equipment &amp; Make</th>
                  <th className="py-3 px-4 font-bold">Operator</th>
                  <th className="py-3 px-4 font-bold">Deployment Location</th>
                  <th className="py-3 px-4 font-bold text-right">Hrs Today</th>
                  <th className="py-3 px-4 font-bold text-right">Diesel (L)</th>
                  <th className="py-3 px-4 font-bold">Status</th>
                  <th className="py-3 px-4 font-bold text-right">Change Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredMachinery.map((eq) => (
                  <tr key={eq.id} className="hover:bg-light-surface-container-low/60">
                    <td className="py-3 px-4 font-mono font-bold tabular-nums">{eq.assetCode}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-light-on-surface">{eq.equipmentName}</p>
                      <p className="text-[11px] text-light-on-surface-variant">{eq.makeModel}</p>
                    </td>
                    <td className="py-3 px-4">{eq.operatorName}</td>
                    <td className="py-3 px-4 text-light-on-surface-variant">{eq.location}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{eq.hoursToday.toFixed(1)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{eq.fuelLitresToday} L</td>
                    <td className="py-3 px-4 font-bold whitespace-nowrap">
                      <span
                        className={
                          eq.status === 'Working'
                            ? 'text-success'
                            : eq.status === 'Standby'
                            ? 'text-warning'
                            : 'text-critical'
                        }
                      >
                        {eq.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <select
                        value={eq.status}
                        onChange={(e) =>
                          handleToggleMachineryStatus(eq, e.target.value as ProjectMachineryItem['status'])
                        }
                        aria-label={`Status for ${eq.assetCode}`}
                        className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2 py-1 text-xs font-semibold"
                      >
                        <option value="Working">Working</option>
                        <option value="Standby">Standby</option>
                        <option value="Under Maintenance">Under Maintenance</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 6: MANPOWER */}
      {activeTab === 'Manpower' && (
        <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-base font-bold text-light-on-surface">
                Site Manpower &amp; Subcontractor Deployment
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                CMR Technical Staff, Skilled Civil/Pipeline Trades &amp; Labor Gangs
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-light-primary tabular-nums">
              {manpowerTotalPresent} Present / {manpowerTotalSanctioned} Sanctioned
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                  <th className="py-3 px-4 font-bold">Category</th>
                  <th className="py-3 px-4 font-bold">Trade / Role</th>
                  <th className="py-3 px-4 font-bold">Agency / Contractor</th>
                  <th className="py-3 px-4 font-bold text-right">Sanctioned</th>
                  <th className="py-3 px-4 font-bold text-right">Present Today</th>
                  <th className="py-3 px-4 font-bold text-right">Attendance %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {ps.manpower.map((m) => {
                  const pct = m.sanctionedStrength > 0 ? (m.presentToday / m.sanctionedStrength) * 100 : 0;
                  return (
                    <tr key={m.id} className="hover:bg-light-surface-container-low/60">
                      <td className="py-3 px-4 font-bold text-light-on-surface-variant">{m.category}</td>
                      <td className="py-3 px-4 font-semibold text-light-on-surface">{m.trade}</td>
                      <td className="py-3 px-4">{m.contractor}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{m.sanctionedStrength}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-light-primary">
                        {m.presentToday}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{pct.toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 7: QA/QC & DRAWINGS */}
      {activeTab === 'QA/QC & Drawings' && (
        <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-base font-bold text-light-on-surface">
                QA/QC Test Register, EHS Safety &amp; GFC Drawings
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Concrete cube strengths, pipeline hydro-tests, RFIs, safety talks &amp; active drawings
              </p>
            </div>
            <button
              type="button"
              onClick={() => setQaModalOpen(true)}
              className="px-3.5 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 whitespace-nowrap"
            >
              + Add Record
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                  <th className="py-3 px-4 font-bold">Ref No</th>
                  <th className="py-3 px-4 font-bold">Date</th>
                  <th className="py-3 px-4 font-bold">Type</th>
                  <th className="py-3 px-4 font-bold">Description</th>
                  <th className="py-3 px-4 font-bold">Location / Element</th>
                  <th className="py-3 px-4 font-bold">Inspector / Agency</th>
                  <th className="py-3 px-4 font-bold">Result / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredQa.map((item) => (
                  <tr key={item.id} className="hover:bg-light-surface-container-low/60">
                    <td className="py-3 px-4 font-mono font-bold tabular-nums">{item.refNo}</td>
                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">{item.date}</td>
                    <td className="py-3 px-4 font-semibold">{item.type}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-light-on-surface">{item.title}</p>
                      {item.remarks && (
                        <p className="text-[11px] text-light-on-surface-variant mt-0.5">{item.remarks}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-light-on-surface-variant">{item.locationOrElement}</td>
                    <td className="py-3 px-4">{item.inspectorName}</td>
                    <td className="py-3 px-4 font-bold whitespace-nowrap">
                      <span
                        className={
                          item.resultOrStatus === 'Passed' ||
                          item.resultOrStatus === 'Approved' ||
                          item.resultOrStatus === 'Issued'
                            ? 'text-success'
                            : item.resultOrStatus === 'Observation'
                            ? 'text-critical'
                            : 'text-warning'
                        }
                      >
                        {item.resultOrStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 9: HINDRANCE REGISTER */}
      {activeTab === 'Hindrance Register' && (
        <HindranceRegisterPanel
          ps={ps}
          q={q}
          actorName={currentUser?.name || 'Executive'}
          updateProjectSite={updateProjectSite}
        />
      )}

      {/* TAB 10: ROAD & FOREST PERMISSION TRACKER */}
      {activeTab === 'Road & Forest NOC' && (
        <RoadForestPermissionsPanel
          ps={ps}
          q={q}
          actorName={currentUser?.name || 'Executive'}
          updateProjectSite={updateProjectSite}
        />
      )}

      {/* TAB 11: DESIGN & DRAWING CHECKLIST */}
      {activeTab === 'Design & Drawings' && (
        <DesignDrawingChecklistPanel
          ps={ps}
          q={q}
          actorName={currentUser?.name || 'Executive'}
          updateProjectSite={updateProjectSite}
        />
      )}

      {/* TAB 12: CORRESPONDENCES (INWARD / OUTWARD / WORD COMPOSER) */}
      {activeTab === 'Correspondences' && (
        <CorrespondencesPanel
          ps={ps}
          q={q}
          actorName={currentUser?.name || 'Executive'}
          updateProjectSite={updateProjectSite}
          uploadProjectCorrespondencePdf={uploadProjectCorrespondencePdf}
          fetchProjectCorrespondencePdfBlob={fetchProjectCorrespondencePdfBlob}
          showToast={showToast}
        />
      )}

      {/* TAB 13: AGREEMENT RELATED & O&M HANDOVER */}
      {activeTab === 'Agreement & O&M' && (
        <AgreementAndOmHandoverPanel
          ps={ps}
          q={q}
          actorName={currentUser?.name || 'Executive'}
          updateProjectSite={updateProjectSite}
          onOpenTransferModal={() => setTransferModalOpen(true)}
          onOpenTransferredOmSite={(siteId) =>
            navigate('site-dashboard', { siteId })
          }
        />
      )}

      {/* MODAL: Add DPR */}
      {dprModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSubmitDpr}
            className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Submit Daily Progress Report (DPR)</h3>
              <button type="button" onClick={() => setDprModalOpen(false)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Report Date</span>
                  <input type="date" value={dprDate} onChange={(e) => setDprDate(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" required />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Weather</span>
                  <select value={dprWeather} onChange={(e) => setDprWeather(e.target.value as 'Clear' | 'Cloudy' | 'Rainy')} className="rounded border border-light-outline-variant px-3 py-2">
                    <option value="Clear">Clear</option>
                    <option value="Cloudy">Cloudy</option>
                    <option value="Rainy">Rainy</option>
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Work Executed Summary</span>
                <textarea
                  rows={3}
                  value={dprSummary}
                  onChange={(e) => setDprSummary(e.target.value)}
                  placeholder="Describe civil pours, pipeline stretches, OHT works..."
                  className="rounded border border-light-outline-variant px-3 py-2"
                  required
                />
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Concrete (CuM)</span>
                  <input type="number" step="0.1" value={dprConcrete} onChange={(e) => setDprConcrete(e.target.value)} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Pipe Laid (Mtr)</span>
                  <input type="number" step="1" value={dprPipe} onChange={(e) => setDprPipe(e.target.value)} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Manpower</span>
                  <input type="number" value={dprManpower} onChange={(e) => setDprManpower(e.target.value)} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Equip. Active</span>
                  <input type="number" value={dprEquip} onChange={(e) => setDprEquip(e.target.value)} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Hindrances / Hold Points</span>
                <input type="text" value={dprHindrances} onChange={(e) => setDprHindrances(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setDprModalOpen(false)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                {saving ? 'Saving...' : 'Save DPR'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Update WBS */}
      {editingWbs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveWbs}
            className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Update WBS {editingWbs.wbsCode}</h3>
              <button type="button" onClick={() => setEditingWbs(null)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <p className="font-semibold text-light-on-surface">{editingWbs.title}</p>
              <label className="flex flex-col gap-1">
                <span className="font-bold">
                  Completed Quantity (Scope: {editingWbs.scopeQty} {editingWbs.unit})
                </span>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={editingWbs.scopeQty}
                  value={wbsCompletedQty}
                  onChange={(e) => setWbsCompletedQty(e.target.value)}
                  className="rounded border border-light-outline-variant px-3 py-2"
                  required
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Package Status</span>
                <select
                  value={wbsStatus}
                  onChange={(e) => setWbsStatus(e.target.value as ProjectWorkPackage['status'])}
                  className="rounded border border-light-outline-variant px-3 py-2"
                >
                  <option value="Completed">Completed</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Delayed">Delayed</option>
                  <option value="Planned">Planned</option>
                </select>
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setEditingWbs(null)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                Save Progress
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Update BOQ */}
      {editingBoq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveBoq}
            className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Update BOQ Item {editingBoq.itemNo}</h3>
              <button type="button" onClick={() => setEditingBoq(null)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <p className="font-semibold text-light-on-surface">{editingBoq.description}</p>
              <label className="flex flex-col gap-1">
                <span className="font-bold">
                  Cumulative Executed Qty (BOQ: {editingBoq.boqQty.toLocaleString('en-IN')} {editingBoq.unit})
                </span>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={editingBoq.boqQty}
                  value={boqExecQty}
                  onChange={(e) => setBoqExecQty(e.target.value)}
                  className="rounded border border-light-outline-variant px-3 py-2"
                  required
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Remarks</span>
                <input
                  type="text"
                  value={boqRemarks}
                  onChange={(e) => setBoqRemarks(e.target.value)}
                  className="rounded border border-light-outline-variant px-3 py-2"
                />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setEditingBoq(null)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                Save BOQ Qty
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Material Receive / Issue */}
      {editingMaterial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveMaterial}
            className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Stock Entry · {editingMaterial.materialCode}</h3>
              <button type="button" onClick={() => setEditingMaterial(null)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <p className="font-semibold text-light-on-surface">{editingMaterial.name}</p>
              <p className="text-light-on-surface-variant">
                Current Balance: <strong className="font-mono text-light-primary">{(editingMaterial.receivedQty - editingMaterial.consumedQty).toLocaleString('en-IN')} {editingMaterial.unit}</strong>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMatMode('receive')}
                  className={`py-2 rounded border font-bold ${matMode === 'receive' ? 'bg-light-primary text-light-on-primary border-light-primary' : 'border-light-outline-variant'}`}
                >
                  + Receive at Store
                </button>
                <button
                  type="button"
                  onClick={() => setMatMode('consume')}
                  className={`py-2 rounded border font-bold ${matMode === 'consume' ? 'bg-accent text-on-accent border-accent' : 'border-light-outline-variant'}`}
                >
                  - Issue to Site
                </button>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Quantity ({editingMaterial.unit})</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={matQty}
                  onChange={(e) => setMatQty(e.target.value)}
                  className="rounded border border-light-outline-variant px-3 py-2"
                  required
                />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setEditingMaterial(null)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                Save Stock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Add QA/Safety/Drawing */}
      {qaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleAddQaItem}
            className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Add QA/QC, Safety or GFC Record</h3>
              <button type="button" onClick={() => setQaModalOpen(false)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Type</span>
                  <select value={qaType} onChange={(e) => setQaType(e.target.value as ProjectQaSafetyItem['type'])} className="rounded border border-light-outline-variant px-3 py-2">
                    <option value="Cube Test">Cube Test</option>
                    <option value="Hydro Test">Hydro Test</option>
                    <option value="RFI">RFI</option>
                    <option value="Safety / TBT">Safety / TBT</option>
                    <option value="Drawing / GFC">Drawing / GFC</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Ref No</span>
                  <input type="text" value={qaRefNo} onChange={(e) => setQaRefNo(e.target.value)} placeholder="e.g. QAC-185" className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Title / Test Detail</span>
                <input type="text" value={qaTitle} onChange={(e) => setQaTitle(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" required />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Location / Structure</span>
                <input type="text" value={qaLocation} onChange={(e) => setQaLocation(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" required />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Status / Result</span>
                  <select value={qaStatus} onChange={(e) => setQaStatus(e.target.value as ProjectQaSafetyItem['resultOrStatus'])} className="rounded border border-light-outline-variant px-3 py-2">
                    <option value="Passed">Passed</option>
                    <option value="Approved">Approved</option>
                    <option value="Issued">Issued</option>
                    <option value="Open">Open</option>
                    <option value="Observation">Observation</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Inspector / Authority</span>
                  <input type="text" value={qaInspector} onChange={(e) => setQaInspector(e.target.value)} placeholder={currentUser?.name || 'QA Engineer'} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Remarks</span>
                <input type="text" value={qaRemarks} onChange={(e) => setQaRemarks(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setQaModalOpen(false)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                Save Record
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Import Procurement Excel */}
      {procImportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleConfirmProcurementImport}
            className="w-full max-w-3xl rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-headline text-sm font-bold text-light-on-surface">
                  Import Procurement Excel · {ps.info.code}
                </h3>
                <p className="text-[11px] text-light-on-surface-variant">
                  {ps.info.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProcImportOpen(false)}
                className="p-1 rounded hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-5 flex flex-col gap-4 text-xs overflow-y-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded border border-dashed border-light-outline-variant bg-light-surface-container-low">
                <div className="min-w-0">
                  <p className="font-bold text-light-on-surface">
                    Select Excel / CSV File (.xlsx, .xls, .csv)
                  </p>
                  <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                    Auto-detects columns: PO No, Item Code, Description, Category, Unit, Qty, Received, Rate, Value, Supplier, ETA, Status.
                  </p>
                </div>
                <label className="px-3.5 py-2 rounded bg-light-primary text-light-on-primary font-bold cursor-pointer hover:opacity-95 whitespace-nowrap shrink-0 text-center">
                  <span>{procFile ? 'Change File' : 'Choose Excel File'}</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => handleProcurementFileChange(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              {procFile && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-bold">Worksheet</span>
                    <select
                      value={procSelectedSheet}
                      onChange={(e) => handleProcurementSheetSwitch(e.target.value)}
                      disabled={!procPreview?.sheetNames.length}
                      className="rounded border border-light-outline-variant px-3 py-2 bg-light-surface-container-lowest"
                    >
                      {(procPreview?.sheetNames || [procSelectedSheet || 'Sheet1']).map((sh) => (
                        <option key={sh} value={sh}>
                          {sh}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex flex-col gap-1">
                    <span className="font-bold">Import Mode</span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setProcImportMode('append')}
                        className={`py-2 px-2 rounded border font-bold ${
                          procImportMode === 'append'
                            ? 'bg-light-primary text-light-on-primary border-light-primary'
                            : 'border-light-outline-variant bg-light-surface-container-lowest'
                        }`}
                      >
                        Merge / Append
                      </button>
                      <button
                        type="button"
                        onClick={() => setProcImportMode('replace')}
                        className={`py-2 px-2 rounded border font-bold ${
                          procImportMode === 'replace'
                            ? 'bg-accent text-on-accent border-accent'
                            : 'border-light-outline-variant bg-light-surface-container-lowest'
                        }`}
                      >
                        Replace All
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {procParseError && (
                <div className="p-3 rounded border border-critical bg-critical-container text-critical font-semibold">
                  {procParseError}
                </div>
              )}

              {procPreview && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-success">
                      Ready to import {procPreview.items.length} line items (Header Row #{procPreview.headerRowIndex})
                    </span>
                    <span className="font-mono font-bold text-light-primary tabular-nums">
                      Total Value:{' '}
                      {formatInrCrore(
                        procPreview.items.reduce((sum, r) => sum + r.totalValueInr, 0)
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-light-on-surface-variant">
                    Detected columns: {procPreview.detectedColumns.join(' · ')}
                  </p>
                  {procPreview.warnings.length > 0 && (
                    <p className="text-[11px] text-warning font-semibold">
                      {procPreview.warnings.join(' ')}
                    </p>
                  )}

                  <div className="border border-light-outline-variant rounded overflow-x-auto max-h-64">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                          <th className="py-2 px-3 font-bold">PO No</th>
                          <th className="py-2 px-3 font-bold">Item</th>
                          <th className="py-2 px-3 font-bold">Supplier</th>
                          <th className="py-2 px-3 font-bold text-right">Qty</th>
                          <th className="py-2 px-3 font-bold text-right">Rate</th>
                          <th className="py-2 px-3 font-bold text-right">Total</th>
                          <th className="py-2 px-3 font-bold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant">
                        {procPreview.items.slice(0, 8).map((row, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-mono font-bold whitespace-nowrap">{row.poNumber}</td>
                            <td className="py-2 px-3">{row.itemName}</td>
                            <td className="py-2 px-3">{row.supplier}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              {row.orderedQty} {row.unit}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {row.unitRateInr.toLocaleString('en-IN')}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                              {formatInr(row.totalValueInr)}
                            </td>
                            <td className="py-2 px-3 font-semibold whitespace-nowrap">{row.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {procPreview.items.length > 8 && (
                    <p className="text-[11px] text-light-on-surface-variant">
                      Showing first 8 of {procPreview.items.length} parsed rows.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadProcurementTemplate}
                className="text-xs font-bold text-light-primary hover:underline"
              >
                Download Sample Template
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProcImportOpen(false)}
                  className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!procPreview || procImporting}
                  className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50"
                >
                  {procImporting
                    ? 'Importing...'
                    : procPreview
                    ? `Confirm Import (${procPreview.items.length} rows)`
                    : 'Confirm Import'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Add Manual PO Entry */}
      {procAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleAddProcurementManual}
            className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Add Procurement PO Item · {ps.info.code}</h3>
              <button type="button" onClick={() => setProcAddOpen(false)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">PO Number</span>
                  <input
                    type="text"
                    value={newPoNumber}
                    onChange={(e) => setNewPoNumber(e.target.value)}
                    placeholder={`PO/${ps.info.code}/2026/...`}
                    className="rounded border border-light-outline-variant px-3 py-2"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Item Code</span>
                  <input
                    type="text"
                    value={newItemCode}
                    onChange={(e) => setNewItemCode(e.target.value)}
                    placeholder="e.g. PIPE-DI-300"
                    className="rounded border border-light-outline-variant px-3 py-2"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Item Description</span>
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  className="rounded border border-light-outline-variant px-3 py-2"
                  required
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Category</span>
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="rounded border border-light-outline-variant px-3 py-2"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Unit</span>
                  <input
                    type="text"
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    className="rounded border border-light-outline-variant px-3 py-2"
                  />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Ordered Qty</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newOrdQty}
                    onChange={(e) => setNewOrdQty(e.target.value)}
                    className="rounded border border-light-outline-variant px-2.5 py-2"
                    required
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Received Qty</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newRecQty}
                    onChange={(e) => setNewRecQty(e.target.value)}
                    className="rounded border border-light-outline-variant px-2.5 py-2"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Unit Rate (₹)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newRate}
                    onChange={(e) => setNewRate(e.target.value)}
                    className="rounded border border-light-outline-variant px-2.5 py-2"
                    required
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Supplier / Vendor</span>
                  <input
                    type="text"
                    value={newSupplier}
                    onChange={(e) => setNewSupplier(e.target.value)}
                    className="rounded border border-light-outline-variant px-3 py-2"
                    required
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Expected Delivery</span>
                  <input
                    type="date"
                    value={newEta}
                    onChange={(e) => setNewEta(e.target.value)}
                    className="rounded border border-light-outline-variant px-3 py-2"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Remarks</span>
                <input
                  type="text"
                  value={newRemarks}
                  onChange={(e) => setNewRemarks(e.target.value)}
                  className="rounded border border-light-outline-variant px-3 py-2"
                />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProcAddOpen(false)}
                className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save PO Item'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Update Procurement Delivery / Status */}
      {editingProc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleUpdateProcurementReceipt}
            className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Update Receipt · {editingProc.poNumber}</h3>
              <button type="button" onClick={() => setEditingProc(null)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <p className="font-semibold text-light-on-surface">{editingProc.itemName}</p>
              <p className="text-light-on-surface-variant">
                Ordered: <strong className="font-mono">{editingProc.orderedQty.toLocaleString('en-IN')} {editingProc.unit}</strong> · Supplier: {editingProc.supplier}
              </p>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Received Quantity ({editingProc.unit})</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={editProcRecQty}
                  onChange={(e) => setEditProcRecQty(e.target.value)}
                  className="rounded border border-light-outline-variant px-3 py-2"
                  required
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Status</span>
                  <select
                    value={editProcStatus}
                    onChange={(e) => setEditProcStatus(e.target.value as ProjectProcurementStatus)}
                    className="rounded border border-light-outline-variant px-3 py-2"
                  >
                    <option value="Ordered">Ordered</option>
                    <option value="Partially Received">Partially Received</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Pending Dispatch">Pending Dispatch</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Expected Delivery</span>
                  <input
                    type="text"
                    value={editProcEta}
                    onChange={(e) => setEditProcEta(e.target.value)}
                    className="rounded border border-light-outline-variant px-3 py-2"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Remarks</span>
                <input
                  type="text"
                  value={editProcRemarks}
                  onChange={(e) => setEditProcRemarks(e.target.value)}
                  className="rounded border border-light-outline-variant px-3 py-2"
                />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProc(null)}
                className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50"
              >
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Transfer Completed Project to O&M Phase */}
      {transferModalOpen && (
        <TransferToOmModal
          ps={ps}
          defaultIncharge={currentUser?.name || 'Project Incharge'}
          onClose={() => setTransferModalOpen(false)}
          updateProjectSite={updateProjectSite}
          onTransferred={() => setTransferModalOpen(false)}
        />
      )}
    </main>
  );
};

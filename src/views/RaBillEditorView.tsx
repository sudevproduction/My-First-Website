import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { RaWorkbookCell, RaWorkbookSheet } from '../types';
import {
  colIndexToLetter,
  evaluateWorkbookFormulas,
  formatExcelCellDisplay,
} from '../utils/excelFormula';

export const RaBillEditorView: React.FC = () => {
  const {
    state,
    currentUser,
    isOrgAdminRole,
    navigate,
    loadRaBillDetail,
    uploadRaBillWorkbook,
    updateRaBillWorkbookCell,
    downloadRaBillExcel,
    addRaBillComment,
    updateRaBillStatus,
    showToast,
  } = usePortal();

  const isEnterpriseAdmin = isOrgAdminRole(currentUser?.role);
  const isFieldOperator = currentUser?.role === 'PO' || currentUser?.role === 'VO' || currentUser?.role === 'STAFF';

  const scopedBills = useMemo(() => {
    if (isEnterpriseAdmin) return state.raBills;
    if (currentUser?.role === 'PI' && currentUser.siteId) {
      return state.raBills.filter((b) => b.siteId === currentUser.siteId);
    }
    return [];
  }, [state.raBills, isEnterpriseAdmin, currentUser?.role, currentUser?.siteId]);

  const requestedBill = useMemo(
    () => state.raBills.find((b) => b.id === state.selectedBillId) || null,
    [state.raBills, state.selectedBillId]
  );

  const crossSiteDenied = Boolean(
    currentUser?.role === 'PI' &&
      requestedBill &&
      currentUser.siteId &&
      requestedBill.siteId !== currentUser.siteId
  );

  const bill = crossSiteDenied
    ? undefined
    : scopedBills.find((b) => b.id === state.selectedBillId) || scopedBills[0];

  const [serverDenied, setServerDenied] = useState(false);
  const [loadingWorkbook, setLoadingWorkbook] = useState(false);
  const [activeSheetName, setActiveSheetName] = useState<string>('');
  const [selectedCellRef, setSelectedCellRef] = useState<string>('A1');
  const [editingCellRef, setEditingCellRef] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [allowFormulaEdit, setAllowFormulaEdit] = useState<boolean>(false);
  const [formulaBarDraft, setFormulaBarDraft] = useState<string>('');
  const [editingFormulaBar, setEditingFormulaBar] = useState<boolean>(false);
  const gridScrollRef = useRef<HTMLDivElement | null>(null);

  // Upload / Replace Excel state
  const activeSites = state.sites.filter((s) => !s.archived);
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [uploadSiteId, setUploadSiteId] = useState(
    currentUser?.role === 'PI' && currentUser.siteId
      ? currentUser.siteId
      : activeSites[0]?.id || 'SITE-05'
  );
  const [uploadNamePeriod, setUploadNamePeriod] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isFullScreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && editingCellRef === null) {
        setIsFullScreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullScreen, editingCellRef]);

  useEffect(() => {
    let active = true;
    const targetId = state.selectedBillId || bill?.id;
    if (!targetId || !currentUser?.id || isFieldOperator) {
      setServerDenied(false);
      return;
    }
    const existing = state.raBills.find((b) => b.id === targetId);
    const needsFetch = !existing?.workbookSheets && existing?.hasWorkbook !== false;
    if (needsFetch) {
      setLoadingWorkbook(true);
    }
    loadRaBillDetail(targetId).then((res) => {
      if (!active) return;
      setLoadingWorkbook(false);
      setServerDenied(res.status === 403);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.selectedBillId, bill?.id, currentUser?.id, isFieldOperator]);

  const sheets: RaWorkbookSheet[] = useMemo(() => bill?.workbookSheets || [], [bill?.workbookSheets]);

  useEffect(() => {
    if (sheets.length > 0 && !sheets.some((s) => s.name === activeSheetName)) {
      setActiveSheetName(sheets[0].name);
      setSelectedCellRef('A1');
      setEditingCellRef(null);
    }
  }, [sheets, activeSheetName]);

  const activeSheet = useMemo(
    () => sheets.find((s) => s.name === activeSheetName) || sheets[0] || null,
    [sheets, activeSheetName]
  );

  const computedValues = useMemo(() => {
    if (sheets.length === 0) return {};
    return evaluateWorkbookFormulas(sheets);
  }, [sheets]);

  const { mergeAnchorMap, coveredSlaveSet } = useMemo(() => {
    const anchorMap = new Map<string, { rowSpan: number; colSpan: number }>();
    const slaveSet = new Set<string>();
    if (!activeSheet) return { mergeAnchorMap: anchorMap, coveredSlaveSet: slaveSet };
    for (const m of activeSheet.merges || []) {
      anchorMap.set(`${m.startRow}:${m.startCol}`, {
        rowSpan: m.endRow - m.startRow + 1,
        colSpan: m.endCol - m.startCol + 1,
      });
      for (let r = m.startRow; r <= m.endRow; r += 1) {
        for (let c = m.startCol; c <= m.endCol; c += 1) {
          if (r === m.startRow && c === m.startCol) continue;
          slaveSet.add(`${r}:${c}`);
        }
      }
    }
    return { mergeAnchorMap: anchorMap, coveredSlaveSet: slaveSet };
  }, [activeSheet]);

  const selectedCellObj: RaWorkbookCell | undefined = activeSheet?.cells?.[selectedCellRef];
  const formulaBarDisplay = useMemo(() => {
    if (!activeSheet) return '';
    if (editingCellRef === selectedCellRef) return draftValue;
    if (selectedCellObj?.formula) return `=${selectedCellObj.formula.replace(/^=/, '')}`;
    if (selectedCellObj?.value === null || selectedCellObj?.value === undefined) return '';
    return String(selectedCellObj.value);
  }, [activeSheet, editingCellRef, selectedCellRef, draftValue, selectedCellObj]);

  useEffect(() => {
    if (!editingFormulaBar) {
      setFormulaBarDraft(formulaBarDisplay);
    }
  }, [formulaBarDisplay, editingFormulaBar]);

  const isCellEditable = (cell: RaWorkbookCell | undefined, row: number, col: number): boolean => {
    if (!bill || !activeSheet) return false;
    if (coveredSlaveSet.has(`${row}:${col}`)) return false;
    if (bill.editableMode === 'ranges') {
      if (cell?.formula || cell?.dataType === 'formula') return false;
      return Boolean(cell?.editable);
    }
    if (cell?.formula || cell?.dataType === 'formula') {
      return allowFormulaEdit;
    }
    return true;
  };

  const getCellEditInitialValue = (cell: RaWorkbookCell | undefined): string => {
    if (!cell) return '';
    if (cell.formula) return `=${cell.formula.replace(/^=/, '')}`;
    if (cell.value === null || cell.value === undefined) return '';
    return String(cell.value);
  };

  const commitCellEdit = async (sheetName: string, ref: string, rawInput: string) => {
    if (!bill) return;
    const prevCell = activeSheet?.cells?.[ref];
    const prevStr = getCellEditInitialValue(prevCell);
    setEditingCellRef(null);
    setEditingFormulaBar(false);
    if (rawInput === prevStr) return;
    setSaving(true);
    const res = await updateRaBillWorkbookCell(bill.id, sheetName, ref, rawInput, {
      allowFormulaOverride: allowFormulaEdit,
    });
    setSaving(false);
    if (!res.ok) {
      setDraftValue(prevStr);
      setFormulaBarDraft(prevStr);
    }
  };

  const handleUploadNewOrReplace = async (targetBillId?: string) => {
    if (!uploadFile) {
      showToast('Please select a .xlsx or .xls Excel file.');
      return;
    }
    const targetSite =
      currentUser?.role === 'PI' && currentUser.siteId
        ? currentUser.siteId
        : targetBillId && bill
        ? bill.siteId
        : uploadSiteId;

    setUploading(true);
    const res = await uploadRaBillWorkbook({
      file: uploadFile,
      siteId: targetSite,
      namePeriod: uploadNamePeriod.trim() || undefined,
      editableMode: 'all-non-formula',
      billId: targetBillId,
    });
    setUploading(false);
    if (res.ok && res.bill) {
      setUploadFile(null);
      setUploadNamePeriod('');
      setShowUploadPanel(false);
      if (replaceInputRef.current) replaceInputRef.current.value = '';
      if (res.bill.sheetNames?.length) {
        setActiveSheetName(res.bill.sheetNames[0]);
      }
      navigate('ra-bill-editor', { billId: res.bill.id });
    }
  };

  if (isFieldOperator || crossSiteDenied || serverDenied) {
    return (
      <main className="p-6 max-w-lg mx-auto w-full">
        <section className="rounded-md bg-light-surface-container-lowest border border-critical p-6 text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-critical text-[36px]">lock</span>
          <h1 className="font-headline text-base font-semibold text-light-on-surface">
            Access Denied — Site-Wise RA Bill Privacy
          </h1>
          <p className="text-xs text-light-on-surface-variant">
            {isFieldOperator
              ? 'Field operators and general site staff cannot access RA Bills.'
              : 'You are not authorized to view or edit RA Bills belonging to another site. Plant Incharge accounts can only open their own site’s RA Bills.'}
          </p>
          <button
            type="button"
            onClick={() =>
              navigate(
                currentUser?.role === 'PO'
                  ? 'pump-operator-form'
                  : currentUser?.role === 'VO'
                  ? 'valve-operator-form'
                  : currentUser?.role === 'STAFF'
                  ? 'hrms-attendance'
                  : 'site-dashboard',
                currentUser?.siteId ? { siteId: currentUser.siteId } : undefined
              )
            }
            className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold"
          >
            Return to My Authorized Dashboard
          </button>
        </section>
      </main>
    );
  }

  // Empty state or bill without uploaded Excel workbook — prompt user to upload their own Excel
  if (!bill || (!loadingWorkbook && (!bill.hasWorkbook || sheets.length === 0))) {
    return (
      <main className="p-6 max-w-2xl mx-auto w-full flex flex-col gap-5">
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-accent text-[32px]">upload_file</span>
            <div>
              <h1 className="font-headline text-lg font-semibold text-light-on-surface">
                {bill ? `Upload Your Excel Workbook for ${bill.namePeriod}` : 'Upload Your Excel Workbook for RA Bill'}
              </h1>
              <p className="text-xs text-light-on-surface-variant mt-1">
                No custom or preset format is created. Upload your exact <strong>.xlsx</strong> or <strong>.xls</strong> file — all your sheets, columns, rows, merged cells, colors, and Excel formulas will open exactly as in your Excel file.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {isEnterpriseAdmin && !bill && (
              <div>
                <label className="block font-bold text-xs text-light-on-surface mb-1">Site</label>
                <select
                  value={uploadSiteId}
                  onChange={(e) => setUploadSiteId(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                >
                  {activeSites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.id}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className={isEnterpriseAdmin && !bill ? '' : 'sm:col-span-2'}>
              <label className="block font-bold text-xs text-light-on-surface mb-1">
                RA Bill Period / Label (Optional)
              </label>
              <input
                type="text"
                value={uploadNamePeriod}
                onChange={(e) => setUploadNamePeriod(e.target.value)}
                placeholder={bill ? bill.namePeriod : 'e.g. Damehdi RA Bill - May 2026'}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
              />
            </div>
          </div>

          <label className="cursor-pointer rounded border-2 border-dashed border-accent bg-accent-container p-6 text-center block hover:opacity-95">
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setUploadFile(file);
                  if (!uploadNamePeriod.trim()) {
                    setUploadNamePeriod(file.name.replace(/\.(xlsx|xls)$/i, ''));
                  }
                }
              }}
            />
            <span className="material-symbols-outlined text-[32px] text-on-accent-container">description</span>
            <p className="font-bold text-sm text-on-accent-container mt-1 break-all">
              {uploadFile ? uploadFile.name : 'Click to select your .xlsx or .xls RA Bill Excel file'}
            </p>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate(isEnterpriseAdmin ? 'ho-ra-bills' : 'site-dashboard')}
              className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold text-light-on-surface"
            >
              Back
            </button>
            <button
              type="button"
              disabled={uploading || !uploadFile}
              onClick={() => handleUploadNewOrReplace(bill?.id)}
              className="px-5 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50"
            >
              {uploading ? 'Loading Excel Workbook...' : 'Open My Excel in RA Bill Editor'}
            </button>
          </div>
        </section>
      </main>
    );
  }

  const totalMandatory = Math.max(1, bill.mandatoryTotal || 1);
  const pct = Math.min(100, Math.round(((bill.mandatoryFilled || 0) / totalMandatory) * 100));
  const stepIndex =
    bill.status === 'Not Started'
      ? 2
      : bill.status === 'In Progress'
      ? 3
      : bill.status === 'Ready for Review'
      ? 4
      : bill.status === 'Completed'
      ? 5
      : 6;

  const steps = [
    '1. Excel Uploaded',
    '2. Working Copy',
    '3. In Progress',
    '4. Ready for Review',
    '5. HO Approved',
    '6. Submitted',
  ];

  const colCount = Math.max(1, activeSheet?.colCount || 1);
  const rowCount = Math.max(1, activeSheet?.rowCount || 1);
  const zoomScale = zoomPct / 100;

  const handleZoomOut = () => setZoomPct((z) => Math.max(40, z - 10));
  const handleZoomIn = () => setZoomPct((z) => Math.min(175, z + 10));
  const handleFitToScreen = () => {
    if (!activeSheet) return;
    const containerWidth = gridScrollRef.current?.clientWidth || 1000;
    let totalBaseWidth = 44;
    for (let cIdx = 0; cIdx < colCount; cIdx += 1) {
      const charW = activeSheet.colWidths?.[cIdx] || 12;
      totalBaseWidth += Math.max(72, Math.min(380, Math.round(charW * 8.2)));
    }
    const fitted = Math.floor(((containerWidth - 16) / Math.max(1, totalBaseWidth)) * 100);
    setZoomPct(Math.max(40, Math.min(125, fitted)));
  };

  return (
    <main className="p-6 pb-24 max-w-[1600px] w-full mx-auto flex flex-col gap-5">
      {/* Editor Toolbar Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
        <div className="flex flex-wrap items-center gap-3">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-light-on-surface-variant">
            <button type="button" onClick={() => navigate('site-dashboard', { siteId: bill.siteId })} className="hover:text-light-primary">
              {bill.siteName}
            </button>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <button
              type="button"
              onClick={() => navigate(isEnterpriseAdmin ? 'ho-ra-bills' : 'site-dashboard', { siteId: bill.siteId })}
              className="hover:text-light-primary"
            >
              RA Bill Management
            </button>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span className="font-bold text-light-primary">{bill.namePeriod}</span>
          </nav>

          <select
            aria-label="Select RA Bill"
            value={bill.id}
            onChange={(e) => navigate('ra-bill-editor', { billId: e.target.value })}
            className="rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1 text-xs font-mono font-semibold"
          >
            {scopedBills.map((b) => (
              <option key={b.id} value={b.id}>
                {b.billNumber} · {b.siteName} · {b.sourceFileName || b.namePeriod}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-bold text-xs">
            <span className="material-symbols-outlined text-[16px]">
              {saving ? 'sync' : 'cloud_done'}
            </span>
            <span>{saving ? 'Saving Cell...' : 'All Changes Saved'}</span>
          </span>

          <button
            type="button"
            onClick={() => setShowUploadPanel((v) => !v)}
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-bold text-xs hover:bg-light-surface-container-low inline-flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[16px]">upload_file</span>
            <span>{showUploadPanel ? 'Close Upload' : 'Replace / Upload Excel'}</span>
          </button>

          <button
            type="button"
            onClick={() => downloadRaBillExcel(bill.id, bill.sourceFileName)}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-bold text-xs whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>DOWNLOAD FINAL RA BILL (.XLSX)</span>
          </button>
        </div>
      </div>

      {/* Inline Replace / New Excel Drawer */}
      {showUploadPanel && (
        <section className="rounded-md bg-light-surface-container-lowest border border-accent p-4 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px]">
            <label className="block font-bold text-xs text-light-on-surface mb-1">
              Select Replacement Excel File (.xlsx / .xls)
            </label>
            <input
              ref={replaceInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="w-56">
            <label className="block font-bold text-xs text-light-on-surface mb-1">
              Bill Name / Period (Optional)
            </label>
            <input
              type="text"
              value={uploadNamePeriod}
              onChange={(e) => setUploadNamePeriod(e.target.value)}
              placeholder={bill.namePeriod}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="button"
            disabled={uploading || !uploadFile}
            onClick={() => handleUploadNewOrReplace(bill.id)}
            className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-bold text-xs disabled:opacity-50"
          >
            {uploading ? 'Replacing...' : 'Replace This Bill Excel'}
          </button>
          <button
            type="button"
            disabled={uploading || !uploadFile}
            onClick={() => handleUploadNewOrReplace(undefined)}
            className="px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-bold text-xs disabled:opacity-50"
          >
            Create as New Bill
          </button>
        </section>
      )}

      {/* Workflow Stepper */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h1 className="font-headline text-xl font-semibold text-light-on-surface">
              {bill.namePeriod}
            </h1>
            <p className="font-mono text-xs text-light-on-surface-variant">
              Source File: <strong>{bill.sourceFileName || 'Uploaded Workbook'}</strong> · {sheets.length} Sheet(s) · {bill.editableMode === 'ranges' ? `Editable Range: ${bill.editableRange}` : 'All non-formula cells editable (formulas protected)'}
            </p>
          </div>
          <span className="font-mono text-[13px] text-accent font-semibold tabular-nums">
            Populated: {pct}% ({bill.mandatoryFilled} / {totalMandatory})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          {steps.map((label, idx) => {
            const num = idx + 1;
            const cls =
              num < stepIndex
                ? 'bg-success-container text-on-success-container'
                : num === stepIndex
                ? 'bg-accent text-on-accent'
                : 'bg-light-surface-container text-light-on-surface-variant';
            return (
              <React.Fragment key={label}>
                <span className={`px-2.5 py-1 rounded-full ${cls}`}>{label}</span>
                {idx < steps.length - 1 && <span className="text-light-on-surface-variant">→</span>}
              </React.Fragment>
            );
          })}
        </div>
      </section>

      {/* Editor + Comments Split */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-start">
        {/* Exact Uploaded Excel Grid */}
        <section
          className={
            isFullScreen
              ? 'fixed inset-0 z-50 bg-light-surface-container-lowest flex flex-col overflow-hidden'
              : 'xl:col-span-3 rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden flex flex-col'
          }
        >
          {/* Full Screen Header Bar */}
          {isFullScreen && (
            <div className="px-4 py-2.5 bg-light-primary text-light-on-primary flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="material-symbols-outlined text-[20px]">table_view</span>
                <span className="font-headline font-semibold text-sm truncate">
                  {bill.siteName} · {bill.namePeriod} ({bill.sourceFileName || bill.billNumber})
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface-container-lowest/15 text-xs font-bold">
                  <span className="material-symbols-outlined text-[15px]">{saving ? 'sync' : 'cloud_done'}</span>
                  <span>{saving ? 'Saving...' : 'Saved'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => downloadRaBillExcel(bill.id, bill.sourceFileName)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-primary font-bold text-xs hover:opacity-95"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  <span>Download .xlsx</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullScreen(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-on-primary/40 text-light-on-primary font-bold text-xs hover:bg-light-on-primary/10"
                >
                  <span className="material-symbols-outlined text-[16px]">close_fullscreen</span>
                  <span>Exit Full View</span>
                </button>
              </div>
            </div>
          )}

          {/* Formula Bar + Zoom & Full View Controls */}
          <div className="px-3 py-2 bg-light-surface-container-low border-b border-light-outline-variant flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="px-2 py-0.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-xs font-semibold text-light-on-surface whitespace-nowrap">
              {activeSheet ? `${activeSheet.name}!${selectedCellRef}` : selectedCellRef}
            </span>
            <span className="font-mono text-xs font-semibold text-light-on-surface-variant">fx</span>
            {(() => {
              const selParsed = /^([A-Z]+)(\d+)$/i.exec(selectedCellRef);
              const selRow = selParsed ? Number(selParsed[2]) : 1;
              const selCol = selParsed
                ? selParsed[1].toUpperCase().split('').reduce((acc, ch) => acc * 26 + (ch.charCodeAt(0) - 64), 0)
                : 1;
              const canEditSelected = activeSheet ? isCellEditable(selectedCellObj, selRow, selCol) : false;
              return (
                <input
                  type="text"
                  readOnly={!canEditSelected}
                  value={editingFormulaBar ? formulaBarDraft : formulaBarDisplay}
                  placeholder={canEditSelected ? 'Enter value or Excel formula e.g. =SUM(C2:C10)' : ''}
                  onFocus={() => {
                    if (!canEditSelected) return;
                    setEditingFormulaBar(true);
                    setFormulaBarDraft(formulaBarDisplay);
                  }}
                  onChange={(e) => setFormulaBarDraft(e.target.value)}
                  onBlur={() => {
                    if (editingFormulaBar && activeSheet) {
                      commitCellEdit(activeSheet.name, selectedCellRef, formulaBarDraft);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && activeSheet && canEditSelected) {
                      e.preventDefault();
                      commitCellEdit(activeSheet.name, selectedCellRef, formulaBarDraft);
                      (e.currentTarget as HTMLInputElement).blur();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setEditingFormulaBar(false);
                      setFormulaBarDraft(formulaBarDisplay);
                      (e.currentTarget as HTMLInputElement).blur();
                    }
                  }}
                  className={`flex-1 min-w-[180px] rounded border px-2.5 py-1 font-mono text-xs focus:outline-none ${
                    canEditSelected
                      ? 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface focus:border-accent'
                      : 'border-light-outline-variant bg-light-surface-container text-light-on-surface-variant'
                  }`}
                />
              );
            })()}
            {bill.editableMode !== 'ranges' && (
              <button
                type="button"
                onClick={() => setAllowFormulaEdit((v) => !v)}
                title="Toggle editing existing Excel formula cells"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-bold whitespace-nowrap ${
                  allowFormulaEdit
                    ? 'border-accent bg-accent-container text-on-accent-container'
                    : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]">
                  {allowFormulaEdit ? 'lock_open' : 'lock'}
                </span>
                <span>{allowFormulaEdit ? 'Formulas Unlocked' : 'Unlock Formulas'}</span>
              </button>
            )}

            {/* Zoom Controls */}
            <div className="flex items-center gap-1 rounded border border-light-outline-variant bg-light-surface-container-lowest px-1.5 py-0.5">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomPct <= 40}
                title="Zoom Out"
                aria-label="Zoom Out"
                className="p-1 rounded hover:bg-light-surface-container text-light-on-surface disabled:opacity-40 inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[16px]">zoom_out</span>
              </button>
              <select
                aria-label="Zoom Percentage"
                value={[40, 50, 60, 65, 75, 85, 90, 100, 115, 125, 140, 150, 175].includes(zoomPct) ? zoomPct : 'custom'}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) setZoomPct(v);
                }}
                className="bg-transparent font-mono text-xs font-semibold text-light-primary px-1 py-0.5 focus:outline-none cursor-pointer"
              >
                {![40, 50, 60, 65, 75, 85, 90, 100, 115, 125, 140, 150, 175].includes(zoomPct) && (
                  <option value="custom">{zoomPct}%</option>
                )}
                {[40, 50, 60, 65, 75, 85, 90, 100, 115, 125, 140, 150, 175].map((pctOpt) => (
                  <option key={pctOpt} value={pctOpt}>
                    {pctOpt}%
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomPct >= 175}
                title="Zoom In"
                aria-label="Zoom In"
                className="p-1 rounded hover:bg-light-surface-container text-light-on-surface disabled:opacity-40 inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[16px]">zoom_in</span>
              </button>
              <button
                type="button"
                onClick={handleFitToScreen}
                title="Fit All Columns to Screen"
                className="px-2 py-0.5 rounded text-[11px] font-bold text-light-primary hover:bg-light-surface-container"
              >
                Fit
              </button>
              {zoomPct !== 100 && (
                <button
                  type="button"
                  onClick={() => setZoomPct(100)}
                  title="Reset Zoom to 100%"
                  className="px-1.5 py-0.5 rounded text-[11px] font-bold text-light-on-surface-variant hover:bg-light-surface-container"
                >
                  100%
                </button>
              )}
            </div>

            {!isFullScreen && (
              <button
                type="button"
                onClick={() => setIsFullScreen(true)}
                title="Open Excel Full View"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-bold text-xs hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-[16px]">open_in_full</span>
                <span>Full View</span>
              </button>
            )}
          </div>

          {/* Native Workbook Spreadsheet Grid */}
          {loadingWorkbook || !activeSheet ? (
            <div className="p-10 text-center text-xs text-light-on-surface-variant">
              Loading exact Excel sheets &amp; formulas...
            </div>
          ) : (
            <div
              ref={gridScrollRef}
              className={
                isFullScreen
                  ? 'overflow-auto flex-1 min-h-0 bg-white'
                  : 'overflow-auto max-h-[70vh] bg-white'
              }
            >
              <table className="border-collapse text-xs">
                <thead className="sticky top-0 z-20 bg-light-surface-container">
                  <tr>
                    <th
                      style={{
                        width: `${Math.max(28, Math.round(44 * zoomScale))}px`,
                        minWidth: `${Math.max(28, Math.round(44 * zoomScale))}px`,
                        fontSize: `${Math.max(9, Math.round(11 * zoomScale))}px`,
                      }}
                      className="sticky left-0 z-30 px-1.5 py-1 border border-light-outline-variant bg-light-surface-container font-mono text-light-on-surface-variant text-center"
                    >
                      #
                    </th>
                    {Array.from({ length: colCount }, (_, cIdx) => {
                      const col = cIdx + 1;
                      const letter = colIndexToLetter(col);
                      const charW = activeSheet.colWidths?.[cIdx] || 12;
                      const baseColPx = Math.max(72, Math.min(380, Math.round(charW * 8.2)));
                      const pxWidth = Math.max(36, Math.round(baseColPx * zoomScale));
                      return (
                        <th
                          key={letter}
                          style={{
                            minWidth: `${pxWidth}px`,
                            width: `${pxWidth}px`,
                            fontSize: `${Math.max(9, Math.round(11 * zoomScale))}px`,
                          }}
                          className="px-1.5 py-1 border border-light-outline-variant font-mono font-bold text-light-on-surface-variant text-center"
                        >
                          {letter}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: rowCount }, (_, rIdx) => {
                    const row = rIdx + 1;
                    const rowHeight = activeSheet.rowHeights?.[row];
                    const scaledFontBase = Math.max(9, Math.round(11 * zoomScale));
                    return (
                      <tr
                        key={row}
                        style={
                          rowHeight
                            ? { height: `${Math.max(16, Math.round(rowHeight * 1.35 * zoomScale))}px` }
                            : undefined
                        }
                      >
                        <td
                          style={{ fontSize: `${scaledFontBase}px` }}
                          className="sticky left-0 z-10 px-1.5 py-0.5 border border-light-outline-variant bg-light-surface-container-low font-mono text-light-on-surface-variant text-center select-none"
                        >
                          {row}
                        </td>
                        {Array.from({ length: colCount }, (_, cIdx) => {
                          const col = cIdx + 1;
                          if (coveredSlaveSet.has(`${row}:${col}`)) {
                            return null;
                          }
                          const ref = `${colIndexToLetter(col)}${row}`;
                          const cell = activeSheet.cells?.[ref];
                          const mergeSpan = mergeAnchorMap.get(`${row}:${col}`);
                          const editable = isCellEditable(cell, row, col);
                          const isSelected = selectedCellRef === ref;
                          const isEditing = editingCellRef === ref;

                          const rawComputed =
                            cell?.formula !== undefined
                              ? computedValues[activeSheet.name]?.[ref] ?? cell.cachedResult ?? null
                              : cell?.value ?? null;
                          const displayStr = formatExcelCellDisplay(rawComputed, cell?.style?.numFmt);

                          const st = cell?.style;
                          const baseFontSize = st?.fontSize ? Math.max(10, Math.min(18, st.fontSize)) : 12;
                          const scaledFontSize = Math.max(8, Math.min(28, Math.round(baseFontSize * zoomScale)));
                          const padY = Math.max(1, Math.round(4 * zoomScale));
                          const padX = Math.max(3, Math.round(8 * zoomScale));
                          const cellMinH = Math.max(18, Math.round(26 * zoomScale));

                          const cellStyle: React.CSSProperties = {
                            backgroundColor: st?.fillColor || (cell?.formula ? '#F4F7FA' : undefined),
                            color: st?.fontColor || undefined,
                            fontWeight: st?.bold ? 700 : undefined,
                            fontStyle: st?.italic ? 'italic' : undefined,
                            textDecoration: st?.underline ? 'underline' : undefined,
                            fontSize: `${scaledFontSize}px`,
                            textAlign: st?.align || (typeof rawComputed === 'number' ? 'right' : 'left'),
                            verticalAlign: st?.valign || 'middle',
                            whiteSpace: st?.wrapText ? 'pre-wrap' : 'nowrap',
                            borderTopColor: st?.borderTop ? '#475569' : undefined,
                            borderRightColor: st?.borderRight ? '#475569' : undefined,
                            borderBottomColor: st?.borderBottom ? '#475569' : undefined,
                            borderLeftColor: st?.borderLeft ? '#475569' : undefined,
                          };

                          return (
                            <td
                              key={ref}
                              rowSpan={mergeSpan?.rowSpan}
                              colSpan={mergeSpan?.colSpan}
                              style={cellStyle}
                              onClick={() => {
                                setSelectedCellRef(ref);
                                if (editable && !isEditing) {
                                  setEditingCellRef(ref);
                                  setDraftValue(getCellEditInitialValue(cell));
                                }
                              }}
                              className={`border border-light-outline-variant p-0 relative ${
                                isSelected ? 'ring-2 ring-inset ring-accent z-10' : ''
                              } ${editable ? 'cursor-text hover:bg-accent-container/20' : 'cursor-default'}`}
                            >
                              {isEditing ? (
                                <input
                                  autoFocus
                                  type="text"
                                  value={draftValue}
                                  onChange={(e) => setDraftValue(e.target.value)}
                                  onBlur={() => commitCellEdit(activeSheet.name, ref, draftValue)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      commitCellEdit(activeSheet.name, ref, draftValue);
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      setEditingCellRef(null);
                                      setDraftValue(getCellEditInitialValue(cell));
                                    }
                                  }}
                                  style={{
                                    minHeight: `${cellMinH}px`,
                                    padding: `${padY}px ${padX}px`,
                                    fontSize: `${scaledFontSize}px`,
                                  }}
                                  className="w-full h-full border-0 bg-white text-light-on-surface font-mono focus:outline-none"
                                />
                              ) : (
                                <div
                                  style={{
                                    minHeight: `${cellMinH}px`,
                                    padding: `${padY}px ${padX}px`,
                                  }}
                                  className={`leading-snug ${
                                    typeof rawComputed === 'number' || cell?.formula ? 'tabular-nums' : ''
                                  }`}
                                  title={cell?.formula ? `Formula: =${cell.formula}` : displayStr}
                                >
                                  {displayStr}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Exact Sheet Tabs from Uploaded Workbook */}
          <div className="px-3 py-2 bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 overflow-x-auto">
              {sheets.map((sheet) => (
                <button
                  key={sheet.name}
                  type="button"
                  onClick={() => {
                    setActiveSheetName(sheet.name);
                    setSelectedCellRef('A1');
                    setEditingCellRef(null);
                  }}
                  className={`px-3 py-1 rounded-sm font-bold text-xs shrink-0 ${
                    activeSheet?.name === sheet.name
                      ? 'bg-light-surface-container-lowest border border-light-outline-variant text-light-primary shadow-xs'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {sheet.name}
                </button>
              ))}
            </div>
            <span className="font-mono text-[11px] text-light-on-surface-variant shrink-0">
              {rowCount} rows × {colCount} cols · Zoom {zoomPct}%
            </span>
          </div>
        </section>

        {/* Comments & Version History Panel */}
        <aside className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-4">
          <h2 className="font-bold text-[15px] text-light-on-surface">Comments &amp; History</h2>
          <div className="flex flex-col gap-3 max-h-72 overflow-y-auto">
            {bill.comments.map((c, idx) => (
              <div key={idx} className="rounded bg-light-surface-container-low p-3 border border-light-outline-variant">
                <p className="font-bold text-xs text-light-primary">{c.author}</p>
                <p className="text-xs text-light-on-surface mt-1">{c.text}</p>
                <p className="font-mono text-[11px] text-light-on-surface-variant mt-1">
                  {c.version} · {c.timestamp}
                </p>
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Add review note..."
              className="flex-1 rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1.5 text-xs focus:border-accent focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (newComment.trim()) {
                  addRaBillComment(bill.id, newComment);
                  setNewComment('');
                }
              }}
              className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-bold text-light-primary hover:bg-light-surface-container-low"
            >
              Post
            </button>
          </div>

          <button
            type="button"
            onClick={() => updateRaBillStatus(bill.id, 'Ready for Review')}
            className="w-full py-2 rounded bg-accent text-on-accent font-bold text-xs hover:opacity-90"
          >
            Submit for HO Review
          </button>

          {isEnterpriseAdmin && bill.status !== 'Completed' && bill.status !== 'Submitted' && (
            <button
              type="button"
              onClick={() => updateRaBillStatus(bill.id, 'Completed')}
              className="w-full py-2 rounded bg-success text-on-success font-bold text-xs hover:opacity-90"
            >
              Approve &amp; Mark Completed
            </button>
          )}
        </aside>
      </div>
    </main>
  );
};

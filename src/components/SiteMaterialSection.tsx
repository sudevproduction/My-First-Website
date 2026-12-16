import React, { useMemo, useState } from 'react';
import { getPeriodBounds } from './SiteProblemRegisterSection';
import { usePortal } from '../context/PortalContext';
import { MaterialCategory, MaterialItem, SiteInfo } from '../types';
import {
  downloadFormattedXlsx,
  formatExportTimestamp,
  triggerPrintPDF,
} from '../utils/exportUtils';

const MATERIAL_CATEGORIES: MaterialCategory[] = [
  'Chemicals',
  'Consumables',
  'Electrical',
  'Mechanical',
  'Others',
  'Pipes & Fittings',
  'Safety',
  'Spares',
  'Stationery',
  'Tools',
  'Valves',
];

type PeriodOption = 'Daily' | 'Weekly' | 'Monthly' | 'Yearly' | 'Custom Date Range';
type MaterialSubView = 'register' | 'procure' | 'ho-received' | 'ledger';

function getStockStatus(item: MaterialItem): {
  label: 'Sufficient' | 'Excess' | 'Shortage';
  excessQty: number;
  shortageQty: number;
  badgeClass: string;
} {
  if (item.availableQty < item.minRequiredQty) {
    return {
      label: 'Shortage',
      excessQty: 0,
      shortageQty: Number((item.minRequiredQty - item.availableQty).toFixed(2)),
      badgeClass: 'bg-critical-container text-on-critical-container',
    };
  }
  if (item.availableQty > item.minRequiredQty) {
    return {
      label: 'Excess',
      excessQty: Number((item.availableQty - item.minRequiredQty).toFixed(2)),
      shortageQty: 0,
      badgeClass: 'bg-blue-100 text-blue-800',
    };
  }
  return {
    label: 'Sufficient',
    excessQty: 0,
    shortageQty: 0,
    badgeClass: 'bg-success-container text-on-success-container',
  };
}

export const SiteMaterialSection: React.FC<{ site: SiteInfo }> = ({ site }) => {
  const {
    state,
    currentUser,
    showToast,
    addMaterialItem,
    updateMaterialItem,
    useMaterialStock,
    dispatchMaterialToSite,
    logSiteExport,
  } = usePortal();

  const todayIso = new Date().toISOString().slice(0, 10);
  const isSitePi = Boolean(currentUser?.role === 'PI' && currentUser.siteId === site.id);
  const isHo = currentUser?.role === 'HO';

  const [subView, setSubView] = useState<MaterialSubView>('register');
  const [searchTerm, setSearchTerm] = useState('');
  const [catFilter, setCatFilter] = useState<'All' | MaterialCategory>('All');
  const [sortAsc, setSortAsc] = useState(true);

  const [period, setPeriod] = useState<PeriodOption>('Monthly');
  const [customStart, setCustomStart] = useState(`${todayIso.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(todayIso);

  const bounds = useMemo(
    () => getPeriodBounds(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  const siteMaterials = useMemo(
    () => state.materials.filter((m) => m.siteId === site.id),
    [state.materials, site.id]
  );

  const siteMovements = useMemo(
    () => state.materialMovements.filter((mv) => mv.siteId === site.id),
    [state.materialMovements, site.id]
  );

  const filteredMaterials = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return siteMaterials
      .filter((m) => {
        if (subView === 'procure' && m.availableQty >= m.minRequiredQty) return false;
        if (catFilter !== 'All' && m.category !== catFilter) return false;
        if (!q) return true;
        return (
          m.itemCode.toLowerCase().includes(q) ||
          m.itemName.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          (m.remarks || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        sortAsc
          ? a.itemName.localeCompare(b.itemName)
          : b.itemName.localeCompare(a.itemName)
      );
  }, [siteMaterials, subView, catFilter, searchTerm, sortAsc]);

  const periodMovements = useMemo(() => {
    return siteMovements.filter((mv) => {
      if (subView === 'ho-received' && mv.type !== 'Received from HO') return false;
      return mv.date >= bounds.start && mv.date <= bounds.end;
    });
  }, [siteMovements, subView, bounds]);

  const shortageItems = useMemo(
    () => siteMaterials.filter((m) => m.availableQty < m.minRequiredQty),
    [siteMaterials]
  );
  const hoReceivedAll = useMemo(
    () => siteMovements.filter((mv) => mv.type === 'Received from HO'),
    [siteMovements]
  );

  // Add Item Modal (PI)
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState<MaterialCategory>('Chemicals');
  const [newUnit, setNewUnit] = useState('Kg');
  const [newAvail, setNewAvail] = useState('0');
  const [newMinReq, setNewMinReq] = useState('0');
  const [newRemarks, setNewRemarks] = useState('');

  // Edit Item Modal (PI)
  const [editItem, setEditItem] = useState<MaterialItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCat, setEditCat] = useState<MaterialCategory>('Chemicals');
  const [editUnit, setEditUnit] = useState('');
  const [editAvail, setEditAvail] = useState('0');
  const [editMinReq, setEditMinReq] = useState('0');
  const [editRemarks, setEditRemarks] = useState('');
  const [editReason, setEditReason] = useState('');

  // Record Usage Modal (PI)
  const [useItem, setUseItem] = useState<MaterialItem | null>(null);
  const [useQty, setUseQty] = useState('');
  const [useDate, setUseDate] = useState(todayIso);
  const [useReason, setUseReason] = useState('');
  const [useRemarks, setUseRemarks] = useState('');

  // HO Dispatch Modal (HO)
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [dispSiteId, setDispSiteId] = useState(site.id);
  const [dispMode, setDispMode] = useState<'existing' | 'new'>('existing');
  const [dispExistingItemId, setDispExistingItemId] = useState('');
  const [dispCode, setDispCode] = useState('');
  const [dispName, setDispName] = useState('');
  const [dispCat, setDispCat] = useState<MaterialCategory>('Chemicals');
  const [dispUnit, setDispUnit] = useState('Kg');
  const [dispQty, setDispQty] = useState('');
  const [dispDate, setDispDate] = useState(todayIso);
  const [dispChallan, setDispChallan] = useState('');
  const [dispRemarks, setDispRemarks] = useState('');

  const targetSiteItemsForDispatch = useMemo(
    () => state.materials.filter((m) => m.siteId === dispSiteId).sort((a, b) => a.itemName.localeCompare(b.itemName)),
    [state.materials, dispSiteId]
  );

  const openDispatchModal = () => {
    const initialList = state.materials.filter((m) => m.siteId === site.id);
    setDispSiteId(site.id);
    setDispMode(initialList.length > 0 ? 'existing' : 'new');
    setDispExistingItemId(initialList[0]?.id || '');
    setDispCode('');
    setDispName('');
    setDispCat('Chemicals');
    setDispUnit('Kg');
    setDispQty('');
    setDispDate(todayIso);
    setDispChallan('');
    setDispRemarks('');
    setShowDispatchModal(true);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await addMaterialItem(site.id, {
      itemCode: newCode.trim().toUpperCase(),
      itemName: newName.trim(),
      category: newCat,
      unit: newUnit.trim(),
      availableQty: Number(newAvail),
      minRequiredQty: Number(newMinReq),
      remarks: newRemarks.trim() || undefined,
    });
    if (res.ok) {
      setShowAddModal(false);
      setNewCode('');
      setNewName('');
      setNewAvail('0');
      setNewMinReq('0');
      setNewRemarks('');
    }
  };

  const openEditModal = (item: MaterialItem) => {
    setEditItem(item);
    setEditName(item.itemName);
    setEditCat(item.category);
    setEditUnit(item.unit);
    setEditAvail(String(item.availableQty));
    setEditMinReq(String(item.minRequiredQty));
    setEditRemarks(item.remarks || '');
    setEditReason('');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    const res = await updateMaterialItem(site.id, editItem.id, {
      itemName: editName.trim(),
      category: editCat,
      unit: editUnit.trim(),
      availableQty: Number(editAvail),
      minRequiredQty: Number(editMinReq),
      remarks: editRemarks.trim(),
      reason: editReason.trim() || undefined,
    });
    if (res.ok) setEditItem(null);
  };

  const handleUseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useItem) return;
    const res = await useMaterialStock(site.id, useItem.id, {
      quantity: Number(useQty),
      date: useDate,
      reason: useReason.trim(),
      remarks: useRemarks.trim() || undefined,
    });
    if (res.ok) {
      setUseItem(null);
      setUseQty('');
      setUseReason('');
      setUseRemarks('');
    }
  };

  const handleDispatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await dispatchMaterialToSite(dispSiteId, {
      targetSiteId: dispSiteId,
      itemId: dispMode === 'existing' ? dispExistingItemId : undefined,
      itemCode: dispMode === 'new' ? dispCode.trim().toUpperCase() : undefined,
      itemName: dispMode === 'new' ? dispName.trim() : undefined,
      category: dispMode === 'new' ? dispCat : undefined,
      unit: dispMode === 'new' ? dispUnit.trim() : undefined,
      quantity: Number(dispQty),
      dispatchDate: dispDate,
      challanNo: dispChallan.trim(),
      remarks: dispRemarks.trim() || undefined,
    });
    if (res.ok) setShowDispatchModal(false);
  };

  const registerTotals = useMemo(() => {
    return filteredMaterials.reduce(
      (acc, m) => {
        const st = getStockStatus(m);
        acc.avail += m.availableQty;
        acc.req += m.minRequiredQty;
        acc.excess += st.excessQty;
        acc.shortage += st.shortageQty;
        return acc;
      },
      { avail: 0, req: 0, excess: 0, shortage: 0 }
    );
  }, [filteredMaterials]);

  const generatedTimestamp = formatExportTimestamp();
  const generatedBy = currentUser?.name || site.incharge;

  const handleExportExcel = async () => {
    if (subView === 'ledger' || subView === 'ho-received') {
      const headers = [
        'Date',
        'Movement Type',
        'Item Code',
        'Item Name',
        'Category',
        'Unit',
        'Opening Qty',
        'Qty Change',
        'Closing Qty',
        'Challan / Reference',
        'Updated By',
        'Reason / Remarks',
      ];
      const rows = periodMovements.map((mv) => [
        mv.date,
        mv.type,
        mv.itemCode,
        mv.itemName,
        mv.category,
        mv.unit,
        mv.openingQty,
        mv.deltaQty,
        mv.closingQty,
        mv.challanNo || '—',
        mv.actorName,
        mv.reason || mv.remarks || '—',
      ]);
      downloadFormattedXlsx(
        `${site.name.replace(/[^a-z0-9]/gi, '_')}_Material_${subView === 'ho-received' ? 'HO_Received' : 'Ledger'}`,
        subView === 'ho-received' ? 'Material Received' : 'Stock Ledger',
        headers,
        rows,
        {
          reportTitle:
            subView === 'ho-received'
              ? 'Material Received from HO Report'
              : 'Site Material Stock Movement Ledger',
          siteScope: `${site.name} (${site.id})`,
          componentLabel: catFilter,
          dateRange: bounds.label,
          generatedBy,
          generatedAt: generatedTimestamp,
        },
        ['TOTAL MOVEMENTS', rows.length, '', '', '', '', '', '', '', '', '', '']
      );
      await logSiteExport({
        siteId: site.id,
        moduleName: 'Material Available',
        format: 'Excel',
        filterSummary: `${subView} · ${bounds.label}`,
        rowCount: rows.length,
      });
    } else {
      const headers = [
        'Item Code',
        'Item Name',
        'Category',
        'Unit',
        'Available Quantity',
        'Minimum Required Quantity',
        'Excess Quantity',
        'Shortage / To Be Procured',
        'Status',
        'Last Updated Date',
        'Updated By',
        'Remarks',
      ];
      const rows = filteredMaterials.map((m) => {
        const st = getStockStatus(m);
        return [
          m.itemCode,
          m.itemName,
          m.category,
          m.unit,
          m.availableQty,
          m.minRequiredQty,
          st.excessQty,
          st.shortageQty,
          st.label,
          m.lastUpdatedDate,
          m.updatedBy,
          m.remarks || '—',
        ];
      });
      const summaryRow = [
        `TOTAL (${rows.length})`,
        subView === 'procure' ? 'Items to Procure' : 'All Stock Items',
        catFilter,
        '',
        Number(registerTotals.avail.toFixed(2)),
        Number(registerTotals.req.toFixed(2)),
        Number(registerTotals.excess.toFixed(2)),
        Number(registerTotals.shortage.toFixed(2)),
        `${shortageItems.length} Shortage`,
        '',
        '',
        '',
      ];
      downloadFormattedXlsx(
        `${site.name.replace(/[^a-z0-9]/gi, '_')}_Material_Available`,
        'Material Available',
        headers,
        rows,
        {
          reportTitle: 'Site Material Available Report',
          siteScope: `${site.name} (${site.id})`,
          componentLabel: `${subView === 'procure' ? 'Shortage / Items to Procure' : 'Full Register'} · ${catFilter}`,
          dateRange: bounds.label,
          generatedBy,
          generatedAt: generatedTimestamp,
        },
        summaryRow
      );
      await logSiteExport({
        siteId: site.id,
        moduleName: 'Material Available',
        format: 'Excel',
        filterSummary: `${subView} · ${catFilter} · ${bounds.label}`,
        rowCount: rows.length,
      });
    }
    showToast(`Downloaded Material Report Excel (.xlsx) for ${site.name}.`);
  };

  const handleExportPdf = async () => {
    await logSiteExport({
      siteId: site.id,
      moduleName: 'Material Available',
      format: 'PDF',
      filterSummary: `${subView} · ${catFilter} · ${bounds.label}`,
      rowCount: subView === 'ledger' || subView === 'ho-received' ? periodMovements.length : filteredMaterials.length,
    });
    triggerPrintPDF();
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-2">
        <h2 className="text-lg font-bold">CMR Infrastructure Pvt. Ltd. — Material Available Report</h2>
        <p className="text-xs">
          Site: {site.name} ({site.id}) | Category: {catFilter} | Period: {bounds.label} | Generated:{' '}
          {generatedTimestamp} | Generated By: {generatedBy}
        </p>
      </div>

      {/* Summary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-xs font-bold text-light-on-surface-variant">Total Registered Items</p>
          <p className="font-headline text-2xl font-semibold text-light-primary tabular-nums mt-1">
            {siteMaterials.length}
          </p>
          <p className="text-xs text-light-on-surface-variant mt-0.5">A–Z Site Material Register</p>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-xs font-bold text-light-on-surface-variant">Items to Procure (Shortage)</p>
          <p className="font-headline text-2xl font-semibold text-critical tabular-nums mt-1">
            {shortageItems.length}
          </p>
          <p className="text-xs text-critical mt-0.5">Available &lt; Minimum Required</p>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-xs font-bold text-light-on-surface-variant">Received from HO</p>
          <p className="font-headline text-2xl font-semibold text-success tabular-nums mt-1">
            {hoReceivedAll.length}
          </p>
          <p className="text-xs text-light-on-surface-variant mt-0.5">Dispatches logged via Challan</p>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-xs font-bold text-light-on-surface-variant">Stock Movements</p>
          <p className="font-headline text-2xl font-semibold text-light-on-surface tabular-nums mt-1">
            {siteMovements.length}
          </p>
          <p className="text-xs text-light-on-surface-variant mt-0.5">Opening, Received, Used &amp; Adjusted</p>
        </article>
      </section>

      {/* Action & Filter Bar */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'register', label: `Material Register (${siteMaterials.length})` },
                { id: 'procure', label: `Items to Procure (${shortageItems.length})` },
                { id: 'ho-received', label: `Material Received from HO (${hoReceivedAll.length})` },
                { id: 'ledger', label: `Stock Movement Ledger (${siteMovements.length})` },
              ] as { id: MaterialSubView; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`px-3 py-1.5 rounded text-xs font-bold border transition-colors ${
                  subView === tab.id
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:bg-light-surface-container'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSitePi && (
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-accent text-on-accent text-xs font-bold"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>Add Material Item</span>
              </button>
            )}
            {isHo && (
              <button
                type="button"
                onClick={openDispatchModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-accent text-on-accent text-xs font-bold"
              >
                <span className="material-symbols-outlined text-[16px]">local_shipping</span>
                <span>Dispatch Material to Site</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary text-xs font-bold hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-[16px]">table_view</span>
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold"
            >
              <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
              <span>PDF</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-light-outline-variant">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">
              Search Material
            </label>
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Item Code, Name, Category..."
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">
              Category
            </label>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'All' | MaterialCategory)}
              className="rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 text-xs font-bold"
            >
              <option value="All">All Categories</option>
              {MATERIAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">
              Report Period
            </label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as PeriodOption)}
              className="rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 text-xs font-bold"
            >
              <option value="Daily">Daily</option>
              <option value="Weekly">Weekly</option>
              <option value="Monthly">Monthly</option>
              <option value="Yearly">Yearly</option>
              <option value="Custom Date Range">Custom Date Range</option>
            </select>
          </div>

          {period === 'Custom Date Range' && (
            <>
              <div>
                <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">
                  From
                </label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1.5 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">
                  To
                </label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1.5 text-xs font-bold"
                />
              </div>
            </>
          )}
        </div>
      </section>

      {/* REGISTER OR ITEMS TO PROCURE VIEW */}
      {(subView === 'register' || subView === 'procure') && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-headline text-base font-semibold">
                {subView === 'procure'
                  ? `Items to Procure (Shortage) — ${site.name}`
                  : `Material Available Register — ${site.name}`}
              </h3>
              <p className="text-xs text-light-on-surface-variant">
                {isSitePi
                  ? 'Plant Incharge can add items, update Minimum Required Quantity, and record daily consumption'
                  : isHo
                  ? 'Read-only site stock · Use "Dispatch Material to Site" to replenish stock'
                  : 'Site material stock register (read-only)'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSortAsc((s) => !s)}
              className="px-3 py-1 rounded border border-light-outline-variant bg-white text-xs font-bold no-print"
            >
              Sort Name: {sortAsc ? 'A → Z' : 'Z → A'}
            </button>
          </div>

          {filteredMaterials.length === 0 ? (
            <div className="p-8 text-center text-xs text-light-on-surface-variant">
              No data yet
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Item Code</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Item Name</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Category</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Unit</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Available Qty</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Min Required</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Excess Qty</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Shortage / Procure</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Status</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Updated</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Remarks</th>
                    {isSitePi && (
                      <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant no-print">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredMaterials.map((item) => {
                    const st = getStockStatus(item);
                    return (
                      <tr key={item.id} className="hover:bg-light-surface-container-low/50">
                        <td className="px-3.5 py-3 font-mono text-xs font-bold text-light-primary whitespace-nowrap">
                          {item.itemCode}
                        </td>
                        <td className="px-3.5 py-3 text-xs font-semibold text-light-on-surface">{item.itemName}</td>
                        <td className="px-3.5 py-3 text-xs whitespace-nowrap">{item.category}</td>
                        <td className="px-3.5 py-3 text-xs whitespace-nowrap">{item.unit}</td>
                        <td className="px-3.5 py-3 font-mono text-xs font-bold tabular-nums">{item.availableQty}</td>
                        <td className="px-3.5 py-3 font-mono text-xs tabular-nums">{item.minRequiredQty}</td>
                        <td className="px-3.5 py-3 font-mono text-xs text-blue-700 tabular-nums">{st.excessQty}</td>
                        <td className="px-3.5 py-3 font-mono text-xs font-bold text-critical tabular-nums">{st.shortageQty}</td>
                        <td className="px-3.5 py-3 text-xs whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${st.badgeClass}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-[11px] text-light-on-surface-variant whitespace-nowrap">
                          <span className="font-mono">{item.lastUpdatedDate}</span> · {item.updatedBy}
                        </td>
                        <td className="px-3.5 py-3 text-xs text-light-on-surface-variant">{item.remarks || '—'}</td>
                        {isSitePi && (
                          <td className="px-3.5 py-3 text-xs whitespace-nowrap no-print">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setUseItem(item);
                                  setUseQty('');
                                  setUseDate(todayIso);
                                  setUseReason('');
                                  setUseRemarks('');
                                }}
                                className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-bold"
                              >
                                Record Used
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="px-2.5 py-1 rounded border border-light-outline-variant text-[11px] font-bold text-light-primary hover:bg-light-surface-container"
                              >
                                Edit
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-light-surface-container-low border-t-2 border-light-outline-variant text-xs font-bold">
                  <tr>
                    <td className="px-3.5 py-3" colSpan={4}>
                      TOTAL ({filteredMaterials.length} Items)
                    </td>
                    <td className="px-3.5 py-3 font-mono tabular-nums">{Number(registerTotals.avail.toFixed(2))}</td>
                    <td className="px-3.5 py-3 font-mono tabular-nums">{Number(registerTotals.req.toFixed(2))}</td>
                    <td className="px-3.5 py-3 font-mono tabular-nums text-blue-700">{Number(registerTotals.excess.toFixed(2))}</td>
                    <td className="px-3.5 py-3 font-mono tabular-nums text-critical">{Number(registerTotals.shortage.toFixed(2))}</td>
                    <td className="px-3.5 py-3" colSpan={isSitePi ? 4 : 3}>
                      Shortage Items: {shortageItems.length}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      )}

      {/* MATERIAL RECEIVED FROM HO OR FULL LEDGER */}
      {(subView === 'ho-received' || subView === 'ledger') && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low">
            <h3 className="font-headline text-base font-semibold">
              {subView === 'ho-received'
                ? `Material Received from HO — ${site.name} (${periodMovements.length})`
                : `Stock Movement Ledger — ${site.name} (${periodMovements.length})`}
            </h3>
            <p className="text-xs text-light-on-surface-variant">
              Filtered for {bounds.label} · Tracks opening balance, HO dispatches, daily usage, and adjustments
            </p>
          </div>
          {periodMovements.length === 0 ? (
            <div className="p-8 text-center text-xs text-light-on-surface-variant">
              No data yet
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Date</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Type</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Item</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Opening</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Change</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Closing</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Challan / Reason</th>
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {periodMovements.map((mv) => (
                    <tr key={mv.id} className="hover:bg-light-surface-container-low/50">
                      <td className="px-3.5 py-3 font-mono text-xs whitespace-nowrap">{mv.date}</td>
                      <td className="px-3.5 py-3 text-xs whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            mv.type === 'Received from HO'
                              ? 'bg-success-container text-on-success-container'
                              : mv.type === 'Used'
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-light-surface-container text-light-on-surface'
                          }`}
                        >
                          {mv.type}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 text-xs">
                        <span className="font-mono font-bold text-light-primary mr-1.5">{mv.itemCode}</span>
                        <span className="font-semibold">{mv.itemName}</span> ({mv.unit})
                      </td>
                      <td className="px-3.5 py-3 font-mono text-xs tabular-nums">{mv.openingQty}</td>
                      <td
                        className={`px-3.5 py-3 font-mono text-xs font-bold tabular-nums ${
                          mv.deltaQty >= 0 ? 'text-success' : 'text-critical'
                        }`}
                      >
                        {mv.deltaQty >= 0 ? `+${mv.deltaQty}` : mv.deltaQty}
                      </td>
                      <td className="px-3.5 py-3 font-mono text-xs font-bold tabular-nums">{mv.closingQty}</td>
                      <td className="px-3.5 py-3 text-xs text-light-on-surface-variant">
                        {mv.challanNo ? <span className="font-mono font-bold text-light-on-surface mr-1.5">Challan: {mv.challanNo} ·</span> : null}
                        {mv.reason || mv.remarks || '—'}
                      </td>
                      <td className="px-3.5 py-3 text-xs whitespace-nowrap">{mv.actorName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* MODAL: ADD MATERIAL ITEM (PI ONLY) */}
      {showAddModal && isSitePi && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold">Add Material Item — {site.name}</h3>
              <button type="button" onClick={() => setShowAddModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Item Code *</label>
                  <input
                    required
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="CHM-001"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Category *</label>
                  <select
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value as MaterialCategory)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  >
                    {MATERIAL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Item Name *</label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Alum / Bleaching Powder / Chlorinator Valve"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Unit *</label>
                  <input
                    required
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    placeholder="Kg / Ltr / Nos"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Available Qty *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={newAvail}
                    onChange={(e) => setNewAvail(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Min Required *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={newMinReq}
                    onChange={(e) => setNewMinReq(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Remarks</label>
                <input
                  value={newRemarks}
                  onChange={(e) => setNewRemarks(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Save Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT / ADJUST MATERIAL ITEM (PI ONLY) */}
      {editItem && isSitePi && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold">Edit {editItem.itemCode}</h3>
              <button type="button" onClick={() => setEditItem(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Item Name</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Category</label>
                  <select
                    value={editCat}
                    onChange={(e) => setEditCat(e.target.value as MaterialCategory)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  >
                    {MATERIAL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Unit</label>
                  <input
                    required
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Available Qty</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={editAvail}
                    onChange={(e) => setEditAvail(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Min Required Qty</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={editMinReq}
                    onChange={(e) => setEditMinReq(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              {Number(editAvail) !== editItem.availableQty && (
                <div>
                  <label className="block text-xs font-bold mb-1 text-critical">
                    Reason for Stock Adjustment *
                  </label>
                  <input
                    required
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="Physical verification count / damage / correction..."
                    className="w-full rounded border border-red-300 bg-red-50/40 px-3 py-2 text-xs"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold mb-1">Remarks</label>
                <input
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditItem(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD CONSUMPTION / USED (PI ONLY) */}
      {useItem && isSitePi && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold">
                Record Usage — {useItem.itemName} ({useItem.itemCode})
              </h3>
              <button type="button" onClick={() => setUseItem(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <p className="text-xs text-light-on-surface-variant">
              Current Available Stock: <strong className="font-mono text-light-primary">{useItem.availableQty} {useItem.unit}</strong>
            </p>
            <form onSubmit={handleUseSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Quantity Used ({useItem.unit}) *</label>
                  <input
                    type="number"
                    min="0.01"
                    max={useItem.availableQty}
                    step="0.01"
                    required
                    value={useQty}
                    onChange={(e) => setUseQty(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={useDate}
                    onChange={(e) => setUseDate(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Reason / Work Reference *</label>
                <input
                  required
                  value={useReason}
                  onChange={(e) => setUseReason(e.target.value)}
                  placeholder="Daily WTP dosing, pipe leakage repair, valve maintenance..."
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Remarks</label>
                <input
                  value={useRemarks}
                  onChange={(e) => setUseRemarks(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setUseItem(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Confirm Usage
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DISPATCH MATERIAL TO SITE (HO TEAM ONLY) */}
      {showDispatchModal && isHo && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-lg p-6 flex flex-col gap-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold">Dispatch Material to Site (HO Team)</h3>
              <button type="button" onClick={() => setShowDispatchModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleDispatchSubmit} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Destination Site *</label>
                <select
                  value={dispSiteId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setDispSiteId(nextId);
                    const nextItems = state.materials.filter((m) => m.siteId === nextId);
                    setDispMode(nextItems.length > 0 ? 'existing' : 'new');
                    setDispExistingItemId(nextItems[0]?.id || '');
                  }}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-bold"
                >
                  {state.sites
                    .filter((s) => !s.archived)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.id})
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex items-center gap-3 text-xs font-bold">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={dispMode === 'existing'}
                    disabled={targetSiteItemsForDispatch.length === 0}
                    onChange={() => setDispMode('existing')}
                  />
                  <span>Existing Site Item ({targetSiteItemsForDispatch.length})</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={dispMode === 'new'}
                    onChange={() => setDispMode('new')}
                  />
                  <span>New Item at Site</span>
                </label>
              </div>

              {dispMode === 'existing' ? (
                <div>
                  <label className="block text-xs font-bold mb-1">Select Item *</label>
                  <select
                    required
                    value={dispExistingItemId}
                    onChange={(e) => setDispExistingItemId(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  >
                    {targetSiteItemsForDispatch.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.itemCode} · {it.itemName} (Current: {it.availableQty} {it.unit})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">Item Code *</label>
                    <input
                      required
                      value={dispCode}
                      onChange={(e) => setDispCode(e.target.value)}
                      placeholder="CHM-002"
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Item Name *</label>
                    <input
                      required
                      value={dispName}
                      onChange={(e) => setDispName(e.target.value)}
                      placeholder="PAC Chemical Bags"
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Category *</label>
                    <select
                      value={dispCat}
                      onChange={(e) => setDispCat(e.target.value as MaterialCategory)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                    >
                      {MATERIAL_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Unit *</label>
                    <input
                      required
                      value={dispUnit}
                      onChange={(e) => setDispUnit(e.target.value)}
                      placeholder="Kg / Bags / Nos"
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Dispatch Qty *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={dispQty}
                    onChange={(e) => setDispQty(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Dispatch Date *</label>
                  <input
                    type="date"
                    required
                    value={dispDate}
                    onChange={(e) => setDispDate(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Challan / Ref No *</label>
                  <input
                    required
                    value={dispChallan}
                    onChange={(e) => setDispChallan(e.target.value)}
                    placeholder="CH-HO-2026-01"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Remarks</label>
                <input
                  value={dispRemarks}
                  onChange={(e) => setDispRemarks(e.target.value)}
                  placeholder="Transporter details / store note..."
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowDispatchModal(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Confirm HO Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

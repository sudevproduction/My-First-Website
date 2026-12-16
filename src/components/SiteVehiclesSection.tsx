import React, { useMemo, useState } from 'react';
import { getPeriodBounds } from './SiteProblemRegisterSection';
import { usePortal } from '../context/PortalContext';
import {
  FuelLogEntry,
  SiteInfo,
  VehicleFuelType,
  VehicleRecord,
  VehicleStatus,
  VehicleType,
} from '../types';
import {
  downloadFormattedXlsx,
  formatExportTimestamp,
  triggerPrintPDF,
} from '../utils/exportUtils';

const VEHICLE_TYPES: VehicleType[] = ['Car', 'Jeep', 'Bike', 'JCB', 'Tractor', 'Other'];
const FUEL_TYPES: VehicleFuelType[] = ['Diesel', 'Petrol', 'CNG', 'Electric'];
const VEHICLE_STATUSES: VehicleStatus[] = ['Active', 'Under Repair', 'Returned'];

type PeriodOption = 'Daily' | 'Weekly' | 'Monthly' | 'Yearly' | 'Custom Date Range';

function readImageFile(file: File): Promise<{ dataUrl: string; filename: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ dataUrl: String(reader.result || ''), filename: file.name });
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export const SiteVehiclesSection: React.FC<{ site: SiteInfo }> = ({ site }) => {
  const {
    state,
    currentUser,
    isSupervisorUser,
    showToast,
    addVehicleRecord,
    updateVehicleRecord,
    addFuelLogEntry,
    correctFuelLogEntry,
    logSiteExport,
  } = usePortal();

  const todayIso = new Date().toISOString().slice(0, 10);
  const role = currentUser?.role;
  const canManageVehicles = role === 'HO' || role === 'CEO' || role === 'MD';
  const canEnterFuel =
    Boolean(currentUser?.siteId === site.id) &&
    (role === 'PI' || isSupervisorUser(currentUser));
  const canViewOrgMonitoring = role === 'HO' || role === 'CEO' || role === 'MD' || role === 'OMH';

  const [period, setPeriod] = useState<PeriodOption>('Monthly');
  const [customStart, setCustomStart] = useState(`${todayIso.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(todayIso);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('ALL');

  const bounds = useMemo(
    () => getPeriodBounds(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  const siteVehicles = useMemo(
    () => state.vehicles.filter((v) => v.siteId === site.id),
    [state.vehicles, site.id]
  );

  const activeSiteVehicles = useMemo(
    () => siteVehicles.filter((v) => v.status !== 'Returned'),
    [siteVehicles]
  );

  const filteredSiteFuelLogs = useMemo(() => {
    return state.fuelLogs.filter((f) => {
      if (f.siteId !== site.id) return false;
      if (selectedVehicleId !== 'ALL' && f.vehicleId !== selectedVehicleId) return false;
      return f.date >= bounds.start && f.date <= bounds.end;
    });
  }, [state.fuelLogs, site.id, selectedVehicleId, bounds]);

  const fuelTotals = useMemo(() => {
    let litres = 0;
    let amount = 0;
    let km = 0;
    let mileageSum = 0;
    let mileageCount = 0;
    for (const f of filteredSiteFuelLogs) {
      litres += f.quantityLitres;
      amount += f.amount;
      if (f.kmRun) km += f.kmRun;
      if (f.mileageKmPerLitre) {
        mileageSum += f.mileageKmPerLitre;
        mileageCount += 1;
      }
    }
    return {
      litres: Number(litres.toFixed(2)),
      amount: Number(amount.toFixed(2)),
      km: Number(km.toFixed(1)),
      avgMileage: mileageCount > 0 ? Number((mileageSum / mileageCount).toFixed(2)) : null,
    };
  }, [filteredSiteFuelLogs]);

  // Vehicle-wise aggregation for this site
  const vehicleWiseSummary = useMemo(() => {
    const map = new Map<
      string,
      { vehicleReg: string; vehicleType: string; litres: number; amount: number; km: number; entries: number }
    >();
    for (const f of filteredSiteFuelLogs) {
      const prev = map.get(f.vehicleId) || {
        vehicleReg: f.vehicleReg,
        vehicleType: f.vehicleType,
        litres: 0,
        amount: 0,
        km: 0,
        entries: 0,
      };
      prev.litres += f.quantityLitres;
      prev.amount += f.amount;
      prev.km += f.kmRun || 0;
      prev.entries += 1;
      map.set(f.vehicleId, prev);
    }
    return Array.from(map.entries()).map(([vehicleId, stats]) => ({
      vehicleId,
      ...stats,
      litres: Number(stats.litres.toFixed(2)),
      amount: Number(stats.amount.toFixed(2)),
      km: Number(stats.km.toFixed(1)),
    }));
  }, [filteredSiteFuelLogs]);

  // Cross-site monitoring (HO / CEO / MD / OMH)
  const crossSiteMonitoring = useMemo(() => {
    if (!canViewOrgMonitoring) return [];
    return state.sites
      .filter((s) => !s.archived)
      .map((s) => {
        const vehs = state.vehicles.filter((v) => v.siteId === s.id && v.status !== 'Returned');
        const logs = state.fuelLogs.filter(
          (f) => f.siteId === s.id && f.date >= bounds.start && f.date <= bounds.end
        );
        const litres = logs.reduce((sum, f) => sum + f.quantityLitres, 0);
        const amount = logs.reduce((sum, f) => sum + f.amount, 0);
        return {
          siteId: s.id,
          siteName: s.name,
          vehicleCount: vehs.length,
          litres: Number(litres.toFixed(2)),
          amount: Number(amount.toFixed(2)),
          entries: logs.length,
        };
      });
  }, [canViewOrgMonitoring, state.sites, state.vehicles, state.fuelLogs, bounds]);

  // Add Vehicle Modal (HO / CEO / MD)
  const [showAddVehModal, setShowAddVehModal] = useState(false);
  const [vType, setVType] = useState<VehicleType>('Jeep');
  const [vReg, setVReg] = useState('');
  const [vMake, setVMake] = useState('');
  const [vFuel, setVFuel] = useState<VehicleFuelType>('Diesel');
  const [vDriver, setVDriver] = useState('');
  const [vAssignedDate, setVAssignedDate] = useState(todayIso);
  const [vStatus, setVStatus] = useState<VehicleStatus>('Active');
  const [vRemarks, setVRemarks] = useState('');

  // Manage / Transfer Vehicle Modal (HO / CEO / MD)
  const [manageVeh, setManageVeh] = useState<VehicleRecord | null>(null);
  const [mSiteId, setMSiteId] = useState('');
  const [mStatus, setMStatus] = useState<VehicleStatus>('Active');
  const [mDriver, setMDriver] = useState('');
  const [mRemarks, setMRemarks] = useState('');
  const [mReason, setMReason] = useState('');

  // Add Fuel Entry Modal (Site PI / Supervisor)
  const [showFuelModal, setShowFuelModal] = useState(false);
  const [fVehId, setFVehId] = useState('');
  const [fDate, setFDate] = useState(todayIso);
  const [fType, setFType] = useState<VehicleFuelType>('Diesel');
  const [fQty, setFQty] = useState('');
  const [fRate, setFRate] = useState('');
  const [fAmount, setFAmount] = useState('');
  const [fOdometer, setFOdometer] = useState('');
  const [fFilledBy, setFFilledBy] = useState('');
  const [fPurpose, setFPurpose] = useState('');
  const [fPhotoUrl, setFPhotoUrl] = useState<string | undefined>(undefined);
  const [fPhotoName, setFPhotoName] = useState<string | undefined>(undefined);

  // Correct Fuel Entry Modal (PI / Supervisor — audited immutable correction)
  const [correctLog, setCorrectLog] = useState<FuelLogEntry | null>(null);
  const [cDate, setCDate] = useState('');
  const [cQty, setCQty] = useState('');
  const [cRate, setCRate] = useState('');
  const [cAmount, setCAmount] = useState('');
  const [cOdo, setCOdo] = useState('');
  const [cFilledBy, setCFilledBy] = useState('');
  const [cPurpose, setCPurpose] = useState('');
  const [cReason, setCReason] = useState('');

  const [historyLog, setHistoryLog] = useState<FuelLogEntry | null>(null);

  const openFuelModal = () => {
    const firstVeh = activeSiteVehicles[0];
    setFVehId(firstVeh?.id || '');
    setFDate(todayIso);
    setFType(firstVeh?.fuelType || 'Diesel');
    setFQty('');
    setFRate('');
    setFAmount('');
    setFOdometer('');
    setFFilledBy(firstVeh?.driverName || currentUser?.name || '');
    setFPurpose('');
    setFPhotoUrl(undefined);
    setFPhotoName(undefined);
    setShowFuelModal(true);
  };

  const handleQtyOrRateChange = (nextQtyStr: string, nextRateStr: string) => {
    setFQty(nextQtyStr);
    setFRate(nextRateStr);
    const q = Number(nextQtyStr);
    const r = Number(nextRateStr);
    if (Number.isFinite(q) && Number.isFinite(r) && q > 0 && r >= 0) {
      setFAmount(String(Number((q * r).toFixed(2))));
    }
  };

  const handleAddVehicleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await addVehicleRecord(site.id, {
      vehicleType: vType,
      regNumber: vReg.trim().toUpperCase(),
      makeModel: vMake.trim(),
      fuelType: vFuel,
      driverName: vDriver.trim(),
      assignedDate: vAssignedDate,
      status: vStatus,
      remarks: vRemarks.trim() || undefined,
    });
    if (res.ok) {
      setShowAddVehModal(false);
      setVReg('');
      setVMake('');
      setVDriver('');
      setVRemarks('');
    }
  };

  const openManageVehicle = (v: VehicleRecord) => {
    setManageVeh(v);
    setMSiteId(v.siteId);
    setMStatus(v.status);
    setMDriver(v.driverName);
    setMRemarks(v.remarks || '');
    setMReason('');
  };

  const handleManageVehicleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manageVeh) return;
    const res = await updateVehicleRecord(manageVeh.siteId, manageVeh.id, {
      targetSiteId: mSiteId,
      status: mStatus,
      driverName: mDriver.trim(),
      remarks: mRemarks.trim(),
      reason: mReason.trim() || undefined,
    });
    if (res.ok) setManageVeh(null);
  };

  const handleFuelPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      showToast('Select an image file under 2 MB for fuel bill photo.');
      return;
    }
    try {
      const res = await readImageFile(file);
      setFPhotoUrl(res.dataUrl);
      setFPhotoName(res.filename);
    } catch {
      showToast('Could not read bill image.');
    }
  };

  const handleAddFuelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await addFuelLogEntry(site.id, {
      vehicleId: fVehId,
      date: fDate,
      fuelType: fType,
      quantityLitres: Number(fQty),
      rate: Number(fRate),
      amount: Number(fAmount),
      odometerReading: fOdometer.trim() === '' ? undefined : Number(fOdometer),
      filledBy: fFilledBy.trim(),
      purposeRemarks: fPurpose.trim() || 'Routine O&M duty',
      billPhotoDataUrl: fPhotoUrl,
      billPhotoFilename: fPhotoName,
    });
    if (res.ok) setShowFuelModal(false);
  };

  const openCorrectModal = (entry: FuelLogEntry) => {
    setCorrectLog(entry);
    setCDate(entry.date);
    setCQty(String(entry.quantityLitres));
    setCRate(String(entry.rate));
    setCAmount(String(entry.amount));
    setCOdo(entry.odometerReading !== undefined ? String(entry.odometerReading) : '');
    setCFilledBy(entry.filledBy);
    setCPurpose(entry.purposeRemarks);
    setCReason('');
  };

  const handleCorrectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctLog) return;
    const res = await correctFuelLogEntry(site.id, correctLog.id, {
      date: cDate,
      quantityLitres: Number(cQty),
      rate: Number(cRate),
      amount: Number(cAmount),
      odometerReading: cOdo.trim() === '' ? undefined : Number(cOdo),
      filledBy: cFilledBy.trim(),
      purposeRemarks: cPurpose.trim(),
      reason: cReason.trim(),
    });
    if (res.ok) setCorrectLog(null);
  };

  const generatedTimestamp = formatExportTimestamp();
  const generatedBy = currentUser?.name || site.incharge;
  const selectedVehicleLabel =
    selectedVehicleId === 'ALL'
      ? 'All Vehicles'
      : siteVehicles.find((v) => v.id === selectedVehicleId)?.regNumber || selectedVehicleId;

  const handleExportVehiclesExcel = async () => {
    const headers = [
      'Vehicle ID',
      'Vehicle Type',
      'Registration Number',
      'Make / Model',
      'Fuel Type',
      'Driver / Assigned Person',
      'Date Assigned',
      'Status',
      'Remarks',
    ];
    const rows = siteVehicles.map((v) => [
      v.vehicleId,
      v.vehicleType,
      v.regNumber,
      v.makeModel,
      v.fuelType,
      v.driverName,
      v.assignedDate,
      v.status,
      v.remarks || '—',
    ]);
    downloadFormattedXlsx(
      `${site.name.replace(/[^a-z0-9]/gi, '_')}_Vehicle_Register`,
      'Vehicle Register',
      headers,
      rows,
      {
        reportTitle: 'Site Vehicle Register Report',
        siteScope: `${site.name} (${site.id})`,
        componentLabel: 'All Site Vehicles',
        dateRange: bounds.label,
        generatedBy,
        generatedAt: generatedTimestamp,
      },
      [`TOTAL VEHICLES: ${rows.length}`, `Active: ${siteVehicles.filter((v) => v.status === 'Active').length}`, '', '', '', '', '', '', '']
    );
    await logSiteExport({
      siteId: site.id,
      moduleName: 'Vehicles & Fuel',
      format: 'Excel',
      filterSummary: `Vehicle Register (${rows.length})`,
      rowCount: rows.length,
    });
    showToast(`Downloaded Vehicle Register Excel (.xlsx) for ${site.name}.`);
  };

  const handleExportFuelExcel = async () => {
    const headers = [
      'Entry ID',
      'Date',
      'Vehicle Reg',
      'Vehicle Type',
      'Fuel Type',
      'Quantity (L)',
      'Rate (INR)',
      'Amount (INR)',
      'Odometer Reading',
      'KM Run',
      'Mileage (km/L)',
      'Filled By',
      'Purpose / Remarks',
      'Corrections',
    ];
    const rows = filteredSiteFuelLogs.map((f) => [
      f.id,
      f.date,
      f.vehicleReg,
      f.vehicleType,
      f.fuelType,
      f.quantityLitres,
      f.rate,
      f.amount,
      f.odometerReading ?? '—',
      f.kmRun ?? '—',
      f.mileageKmPerLitre ?? '—',
      f.filledBy,
      f.purposeRemarks,
      f.correctionHistory.length,
    ]);
    downloadFormattedXlsx(
      `${site.name.replace(/[^a-z0-9]/gi, '_')}_Fuel_Consumption`,
      'Fuel Consumption',
      headers,
      rows,
      {
        reportTitle: 'Site Vehicle Fuel Consumption Report',
        siteScope: `${site.name} (${site.id})`,
        componentLabel: selectedVehicleLabel,
        dateRange: bounds.label,
        generatedBy,
        generatedAt: generatedTimestamp,
      },
      [
        `TOTAL (${rows.length})`,
        '',
        selectedVehicleLabel,
        '',
        '',
        fuelTotals.litres,
        '',
        fuelTotals.amount,
        '',
        fuelTotals.km,
        fuelTotals.avgMileage ?? '—',
        '',
        '',
        '',
      ]
    );
    await logSiteExport({
      siteId: site.id,
      moduleName: 'Vehicles & Fuel',
      format: 'Excel',
      filterSummary: `Fuel Log · ${selectedVehicleLabel} · ${bounds.label}`,
      rowCount: rows.length,
    });
    showToast(`Downloaded Fuel Consumption Excel (.xlsx) for ${site.name}.`);
  };

  const handleExportPdf = async () => {
    await logSiteExport({
      siteId: site.id,
      moduleName: 'Vehicles & Fuel',
      format: 'PDF',
      filterSummary: `${selectedVehicleLabel} · ${bounds.label}`,
      rowCount: filteredSiteFuelLogs.length + siteVehicles.length,
    });
    triggerPrintPDF();
  };

  const maxVehicleLitres = Math.max(1, ...vehicleWiseSummary.map((v) => v.litres));
  const maxSiteLitres = Math.max(1, ...crossSiteMonitoring.map((s) => s.litres));

  return (
    <div className="flex flex-col gap-6">
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-2">
        <h2 className="text-lg font-bold">CMR Infrastructure Pvt. Ltd. — Vehicles &amp; Fuel Consumption Report</h2>
        <p className="text-xs">
          Site: {site.name} ({site.id}) | Vehicle: {selectedVehicleLabel} | Period: {bounds.label} | Generated:{' '}
          {generatedTimestamp} | Generated By: {generatedBy}
        </p>
      </div>

      {/* Top KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-xs font-bold text-light-on-surface-variant">Total Vehicles at this Site</p>
          <p className="font-headline text-2xl font-semibold text-light-primary tabular-nums mt-1">
            {siteVehicles.length}
          </p>
          <p className="text-xs text-light-on-surface-variant mt-0.5">
            Active: {siteVehicles.filter((v) => v.status === 'Active').length} · Repair:{' '}
            {siteVehicles.filter((v) => v.status === 'Under Repair').length}
          </p>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-xs font-bold text-light-on-surface-variant">Fuel Consumed ({period})</p>
          <p className="font-headline text-2xl font-semibold text-light-on-surface tabular-nums mt-1">
            {fuelTotals.litres} L
          </p>
          <p className="text-xs text-light-on-surface-variant mt-0.5">{filteredSiteFuelLogs.length} fuel entries</p>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-xs font-bold text-light-on-surface-variant">Fuel Expenditure ({period})</p>
          <p className="font-headline text-2xl font-semibold text-light-primary tabular-nums mt-1">
            ₹{fuelTotals.amount.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-light-on-surface-variant mt-0.5">{bounds.label}</p>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-xs font-bold text-light-on-surface-variant">Distance &amp; Avg Mileage</p>
          <p className="font-headline text-2xl font-semibold text-success tabular-nums mt-1">
            {fuelTotals.km} km
          </p>
          <p className="text-xs text-light-on-surface-variant mt-0.5">
            Avg Mileage: {fuelTotals.avgMileage !== null ? `${fuelTotals.avgMileage} km/L` : '—'}
          </p>
        </article>
      </section>

      {/* Filter & Export Controls */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-wrap items-end justify-between gap-4 no-print">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">
              Vehicle Filter
            </label>
            <select
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 text-xs font-bold"
            >
              <option value="ALL">All Vehicles ({siteVehicles.length})</option>
              {siteVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.regNumber} ({v.vehicleType})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">
              Period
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

        <div className="flex flex-wrap items-center gap-2">
          {canManageVehicles && (
            <button
              type="button"
              onClick={() => setShowAddVehModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-accent text-on-accent text-xs font-bold"
            >
              <span className="material-symbols-outlined text-[16px]">directions_car</span>
              <span>Add / Assign Vehicle</span>
            </button>
          )}
          {canEnterFuel && (
            <button
              type="button"
              disabled={activeSiteVehicles.length === 0}
              onClick={openFuelModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">local_gas_station</span>
              <span>Enter Fuel Log</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportVehiclesExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary text-xs font-bold hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-[16px]">table_view</span>
            <span>Vehicles (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={handleExportFuelExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary text-xs font-bold hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-[16px]">table_view</span>
            <span>Fuel (.xlsx)</span>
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
      </section>

      {/* SECTION A: VEHICLE REGISTER */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low">
          <h3 className="font-headline text-base font-semibold">
            Vehicle Register — {site.name} ({siteVehicles.length})
          </h3>
          <p className="text-xs text-light-on-surface-variant">
            {canManageVehicles
              ? 'HO Team, CEO, and MD can add, assign, transfer, or mark vehicles returned'
              : 'Vehicles currently assigned to this site (read-only)'}
          </p>
        </div>
        {siteVehicles.length === 0 ? (
          <div className="p-8 text-center text-xs text-light-on-surface-variant">No data yet</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Vehicle ID</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Type</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Reg. Number</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Make / Model</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Fuel</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Driver</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Assigned Date</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Status</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Remarks</th>
                  {canManageVehicles && (
                    <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant no-print">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {siteVehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-light-surface-container-low/50">
                    <td className="px-3.5 py-3 font-mono text-xs font-bold text-light-primary whitespace-nowrap">
                      {v.vehicleId}
                    </td>
                    <td className="px-3.5 py-3 text-xs font-semibold whitespace-nowrap">{v.vehicleType}</td>
                    <td className="px-3.5 py-3 font-mono text-xs font-bold whitespace-nowrap">{v.regNumber}</td>
                    <td className="px-3.5 py-3 text-xs">{v.makeModel}</td>
                    <td className="px-3.5 py-3 text-xs whitespace-nowrap">{v.fuelType}</td>
                    <td className="px-3.5 py-3 text-xs">{v.driverName}</td>
                    <td className="px-3.5 py-3 font-mono text-xs whitespace-nowrap">{v.assignedDate}</td>
                    <td className="px-3.5 py-3 text-xs whitespace-nowrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          v.status === 'Active'
                            ? 'bg-success-container text-on-success-container'
                            : v.status === 'Under Repair'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-light-surface-container text-light-on-surface-variant'
                        }`}
                      >
                        {v.status}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 text-xs text-light-on-surface-variant">{v.remarks || '—'}</td>
                    {canManageVehicles && (
                      <td className="px-3.5 py-3 text-xs whitespace-nowrap no-print">
                        <button
                          type="button"
                          onClick={() => openManageVehicle(v)}
                          className="px-2.5 py-1 rounded border border-light-outline-variant text-[11px] font-bold text-light-primary hover:bg-light-surface-container"
                        >
                          Manage / Transfer
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SECTION B: FUEL LOG */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low">
          <h3 className="font-headline text-base font-semibold">
            Fuel Consumption Log — {site.name} ({filteredSiteFuelLogs.length})
          </h3>
          <p className="text-xs text-light-on-surface-variant">
            {canEnterFuel
              ? 'PI & Supervisor can log fuel entries and record audited corrections (entries cannot be deleted)'
              : 'Read-only fuel log with immutable correction audit history'}
          </p>
        </div>

        {filteredSiteFuelLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-light-on-surface-variant">No data yet</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Date</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Vehicle</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Fuel</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Qty (L)</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Rate</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Amount (₹)</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Odometer</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">KM / Mileage</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Filled By &amp; Purpose</th>
                  <th className="px-3.5 py-3 text-xs font-bold uppercase text-light-on-surface-variant no-print">Audit / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredSiteFuelLogs.map((f) => (
                  <tr key={f.id} className="hover:bg-light-surface-container-low/50">
                    <td className="px-3.5 py-3 font-mono text-xs whitespace-nowrap">{f.date}</td>
                    <td className="px-3.5 py-3 text-xs whitespace-nowrap">
                      <span className="font-mono font-bold text-light-primary">{f.vehicleReg}</span>
                      <span className="text-light-on-surface-variant ml-1">({f.vehicleType})</span>
                    </td>
                    <td className="px-3.5 py-3 text-xs whitespace-nowrap">{f.fuelType}</td>
                    <td className="px-3.5 py-3 font-mono text-xs font-bold tabular-nums">{f.quantityLitres}</td>
                    <td className="px-3.5 py-3 font-mono text-xs tabular-nums">₹{f.rate}</td>
                    <td className="px-3.5 py-3 font-mono text-xs font-bold tabular-nums">
                      ₹{f.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-3.5 py-3 font-mono text-xs tabular-nums">
                      {f.odometerReading !== undefined ? f.odometerReading : '—'}
                    </td>
                    <td className="px-3.5 py-3 font-mono text-xs tabular-nums whitespace-nowrap">
                      {f.kmRun !== undefined ? `${f.kmRun} km` : '—'}
                      {f.mileageKmPerLitre !== undefined ? ` · ${f.mileageKmPerLitre} km/L` : ''}
                    </td>
                    <td className="px-3.5 py-3 text-xs max-w-xs">
                      <p className="font-semibold">{f.filledBy}</p>
                      <p className="text-[11px] text-light-on-surface-variant">{f.purposeRemarks}</p>
                    </td>
                    <td className="px-3.5 py-3 text-xs whitespace-nowrap no-print">
                      <div className="flex items-center gap-2">
                        {canEnterFuel && (
                          <button
                            type="button"
                            onClick={() => openCorrectModal(f)}
                            className="px-2.5 py-1 rounded border border-light-outline-variant text-[11px] font-bold text-light-primary hover:bg-light-surface-container"
                          >
                            Record Correction
                          </button>
                        )}
                        {(f.correctionHistory.length > 0 || f.billPhotoDataUrl) && (
                          <button
                            type="button"
                            onClick={() => setHistoryLog(f)}
                            className="px-2.5 py-1 rounded bg-light-surface-container text-[11px] font-bold text-light-on-surface"
                          >
                            {f.correctionHistory.length > 0
                              ? `History (${f.correctionHistory.length})`
                              : 'Bill Photo'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-light-surface-container-low border-t-2 border-light-outline-variant text-xs font-bold">
                <tr>
                  <td className="px-3.5 py-3" colSpan={3}>
                    TOTAL ({filteredSiteFuelLogs.length} Entries)
                  </td>
                  <td className="px-3.5 py-3 font-mono tabular-nums">{fuelTotals.litres} L</td>
                  <td className="px-3.5 py-3">—</td>
                  <td className="px-3.5 py-3 font-mono tabular-nums">₹{fuelTotals.amount.toLocaleString('en-IN')}</td>
                  <td className="px-3.5 py-3">—</td>
                  <td className="px-3.5 py-3 font-mono tabular-nums">
                    {fuelTotals.km} km {fuelTotals.avgMileage ? `· Avg ${fuelTotals.avgMileage} km/L` : ''}
                  </td>
                  <td className="px-3.5 py-3" colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* SECTION C: VISUAL MONITORING & CROSS-SITE COMPARISON (HO / MD / CEO / OMH) */}
      {canViewOrgMonitoring && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3">
            <h3 className="font-headline text-base font-semibold">
              Vehicle-Wise Fuel Consumption — {site.name} ({period})
            </h3>
            {vehicleWiseSummary.length === 0 ? (
              <p className="text-xs text-light-on-surface-variant py-6 text-center">No data yet</p>
            ) : (
              <div className="flex flex-col gap-3">
                {vehicleWiseSummary.map((item) => (
                  <div key={item.vehicleId} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-light-primary">
                        {item.vehicleReg} ({item.vehicleType})
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {item.litres} L · ₹{item.amount.toLocaleString('en-IN')} · {item.km} km
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded bg-light-surface-container overflow-hidden">
                      <div
                        className="h-full bg-accent rounded"
                        style={{ width: `${Math.max(4, (item.litres / maxVehicleLitres) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3">
            <h3 className="font-headline text-base font-semibold">
              Site-Wise Fleet &amp; Fuel Monitor — All Sites ({period})
            </h3>
            <div className="flex flex-col gap-3 max-h-[320px] overflow-y-auto pr-1">
              {crossSiteMonitoring.map((row) => (
                <div key={row.siteId} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-light-on-surface">
                      {row.siteName}{' '}
                      <span className="text-[11px] font-mono text-light-on-surface-variant">
                        ({row.vehicleCount} vehicles)
                      </span>
                    </span>
                    <span className="font-mono tabular-nums font-bold">
                      {row.litres} L · ₹{row.amount.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded bg-light-surface-container overflow-hidden">
                    <div
                      className="h-full bg-light-primary rounded"
                      style={{ width: `${row.litres > 0 ? Math.max(4, (row.litres / maxSiteLitres) * 100) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* MODAL: ADD / ASSIGN VEHICLE (HO / CEO / MD) */}
      {showAddVehModal && canManageVehicles && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold">Assign Vehicle — {site.name}</h3>
              <button type="button" onClick={() => setShowAddVehModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddVehicleSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Vehicle Type *</label>
                  <select
                    value={vType}
                    onChange={(e) => setVType(e.target.value as VehicleType)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  >
                    {VEHICLE_TYPES.map((vt) => (
                      <option key={vt} value={vt}>
                        {vt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Registration Number *</label>
                  <input
                    required
                    value={vReg}
                    onChange={(e) => setVReg(e.target.value)}
                    placeholder="MP17CC1234"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono uppercase"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Make / Model *</label>
                  <input
                    required
                    value={vMake}
                    onChange={(e) => setVMake(e.target.value)}
                    placeholder="Mahindra Bolero / JCB 3DX"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Fuel Type *</label>
                  <select
                    value={vFuel}
                    onChange={(e) => setVFuel(e.target.value as VehicleFuelType)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  >
                    {FUEL_TYPES.map((ft) => (
                      <option key={ft} value={ft}>
                        {ft}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Driver / Assigned Person *</label>
                  <input
                    required
                    value={vDriver}
                    onChange={(e) => setVDriver(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Date Assigned *</label>
                  <input
                    type="date"
                    required
                    value={vAssignedDate}
                    onChange={(e) => setVAssignedDate(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Status</label>
                <select
                  value={vStatus}
                  onChange={(e) => setVStatus(e.target.value as VehicleStatus)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                >
                  {VEHICLE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Remarks</label>
                <input
                  value={vRemarks}
                  onChange={(e) => setVRemarks(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddVehModal(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Save Vehicle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MANAGE / TRANSFER / RETURN VEHICLE (HO / CEO / MD) */}
      {manageVeh && canManageVehicles && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold">
                Manage {manageVeh.regNumber} ({manageVeh.vehicleId})
              </h3>
              <button type="button" onClick={() => setManageVeh(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleManageVehicleSubmit} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Assigned Site (Transfer if changed)</label>
                <select
                  value={mSiteId}
                  onChange={(e) => setMSiteId(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Status</label>
                  <select
                    value={mStatus}
                    onChange={(e) => setMStatus(e.target.value as VehicleStatus)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  >
                    {VEHICLE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Driver / Assigned</label>
                  <input
                    required
                    value={mDriver}
                    onChange={(e) => setMDriver(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Remarks</label>
                <input
                  value={mRemarks}
                  onChange={(e) => setMRemarks(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Update / Transfer Reason</label>
                <input
                  value={mReason}
                  onChange={(e) => setMReason(e.target.value)}
                  placeholder="Optional reason logged in audit trail..."
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setManageVeh(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Update Vehicle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ENTER FUEL LOG (PI / SUPERVISOR ONLY) */}
      {showFuelModal && canEnterFuel && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-lg p-6 flex flex-col gap-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold">Enter Fuel Log — {site.name}</h3>
              <button type="button" onClick={() => setShowFuelModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddFuelSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={fDate}
                    onChange={(e) => setFDate(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Vehicle *</label>
                  <select
                    required
                    value={fVehId}
                    onChange={(e) => {
                      const nextV = activeSiteVehicles.find((v) => v.id === e.target.value);
                      setFVehId(e.target.value);
                      if (nextV) {
                        setFType(nextV.fuelType);
                        setFFilledBy(nextV.driverName);
                      }
                    }}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  >
                    {activeSiteVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.regNumber} ({v.vehicleType})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Fuel Type</label>
                  <select
                    value={fType}
                    onChange={(e) => setFType(e.target.value as VehicleFuelType)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-2 text-xs"
                  >
                    {FUEL_TYPES.map((ft) => (
                      <option key={ft} value={ft}>
                        {ft}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Qty (L) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={fQty}
                    onChange={(e) => handleQtyOrRateChange(e.target.value, fRate)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Rate (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={fRate}
                    onChange={(e) => handleQtyOrRateChange(fQty, e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={fAmount}
                    onChange={(e) => setFAmount(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Odometer / Hour Reading</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={fOdometer}
                    onChange={(e) => setFOdometer(e.target.value)}
                    placeholder="Auto-calculates km run & mileage"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Filled By *</label>
                  <input
                    required
                    value={fFilledBy}
                    onChange={(e) => setFFilledBy(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Purpose / Remarks *</label>
                <input
                  required
                  value={fPurpose}
                  onChange={(e) => setFPurpose(e.target.value)}
                  placeholder="OHT inspection round, JCB trenching, intake diesel transport..."
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Optional Bill Photo Upload</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFuelPhoto}
                  className="text-xs"
                />
                {fPhotoName && <p className="text-[11px] text-success font-bold mt-1">Attached: {fPhotoName}</p>}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowFuelModal(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Save Fuel Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AUDITED FUEL LOG CORRECTION (PI / SUPERVISOR) */}
      {correctLog && canEnterFuel && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-lg p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold">
                Record Audited Correction ({correctLog.vehicleReg} · {correctLog.date})
              </h3>
              <button type="button" onClick={() => setCorrectLog(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded p-2.5">
              Original values remain preserved in the correction audit history and System Audit Log.
            </p>
            <form onSubmit={handleCorrectSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={cDate}
                    onChange={(e) => setCDate(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Qty (L)</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={cQty}
                    onChange={(e) => setCQty(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Rate (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={cRate}
                    onChange={(e) => setCRate(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-2 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={cAmount}
                    onChange={(e) => setCAmount(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-2 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Odometer Reading</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={cOdo}
                    onChange={(e) => setCOdo(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Filled By</label>
                  <input
                    required
                    value={cFilledBy}
                    onChange={(e) => setCFilledBy(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Purpose / Remarks</label>
                <input
                  required
                  value={cPurpose}
                  onChange={(e) => setCPurpose(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1 text-critical">Mandatory Correction Reason *</label>
                <textarea
                  rows={2}
                  required
                  value={cReason}
                  onChange={(e) => setCReason(e.target.value)}
                  placeholder="Explain why the original fuel entry is being corrected..."
                  className="w-full rounded border border-red-300 bg-red-50/30 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCorrectLog(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Save Audited Correction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CORRECTION HISTORY & BILL PHOTO */}
      {historyLog && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-lg p-6 flex flex-col gap-4 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold">
                Fuel Log Details — {historyLog.vehicleReg} ({historyLog.date})
              </h3>
              <button type="button" onClick={() => setHistoryLog(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            {historyLog.billPhotoDataUrl && (
              <div className="rounded border border-light-outline-variant p-2 bg-light-surface-container-low">
                <p className="text-[11px] font-bold mb-1">Bill Photo ({historyLog.billPhotoFilename || 'Receipt'})</p>
                <img
                  src={historyLog.billPhotoDataUrl}
                  alt="Fuel bill attachment"
                  className="max-h-48 rounded object-contain mx-auto"
                />
              </div>
            )}
            {historyLog.correctionHistory.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase text-light-on-surface-variant">
                  Correction Audit History
                </p>
                {historyLog.correctionHistory.map((c) => (
                  <div key={c.id} className="rounded border border-light-outline-variant p-3 text-xs bg-light-surface-container-low/50">
                    <div className="flex justify-between gap-2 font-bold">
                      <span>{c.correctedByName} ({c.correctedByRole})</span>
                      <span className="font-mono text-[11px] text-light-on-surface-variant">{c.correctedAt}</span>
                    </div>
                    <p className="text-critical mt-1">Reason: {c.reason}</p>
                    <p className="text-[11px] text-light-on-surface-variant mt-1">
                      Old: {c.oldValues.quantityLitres} L · ₹{c.oldValues.amount} · Odo {c.oldValues.odometerReading ?? '—'}
                    </p>
                    <p className="text-[11px] text-light-on-surface font-semibold">
                      New: {c.newValues.quantityLitres} L · ₹{c.newValues.amount} · Odo {c.newValues.odometerReading ?? '—'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

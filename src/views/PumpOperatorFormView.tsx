import React, { useEffect, useMemo, useState } from 'react';
import { CameraPhotoCapture } from '../components/CameraPhotoCapture';
import { usePortal } from '../context/PortalContext';
import { TODAY_ISO } from '../data/mockData';
import { MaintenanceTicket, PumpDailyOperation, PumpMetricApprovalStatus, PumpRecord } from '../types';

type PoMainTab = 'My Pumps' | 'Electricity' | 'Breakdown';

function computeClientDurationPreview(start: string | null, stop: string | null): {
  label: string;
  hours: number;
  overnight: boolean;
} {
  if (!start) return { label: 'Not Started', hours: 0, overnight: false };
  if (!stop) return { label: 'Currently Running', hours: 0, overnight: false };
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = stop.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) {
    return { label: '—', hours: 0, overnight: false };
  }
  const sMin = sh * 60 + sm;
  const eMin = eh * 60 + em;
  const overnight = eMin < sMin;
  const diff = overnight ? 24 * 60 - sMin + eMin : eMin - sMin;
  const hh = String(Math.floor(diff / 60)).padStart(2, '0');
  const mm = String(diff % 60).padStart(2, '0');
  return {
    label: `${hh}h ${mm}m${overnight ? ' (Overnight)' : ''}`,
    hours: Number((diff / 60).toFixed(2)),
    overnight,
  };
}

function sanitizeNumericInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 2) return cleaned;
  return `${parts[0]}.${parts.slice(1).join('')}`;
}

function getStatusPillClasses(status: PumpMetricApprovalStatus | 'Running'): string {
  switch (status) {
    case 'Approved':
      return 'bg-success-container text-on-success-container';
    case 'Pending Approval':
      return 'bg-warning-container text-on-warning-container';
    case 'Running':
      return 'bg-accent-container text-on-accent-container';
    default:
      return 'bg-critical-container text-on-critical-container';
  }
}

export const PumpOperatorFormView: React.FC = () => {
  const {
    state,
    currentUser,
    savePumpTime,
    requestPumpTimeCorrection,
    submitPumpMeter,
    submitElectricityReading,
    submitBreakdownTicket,
  } = usePortal();

  const [activeTab, setActiveTab] = useState<PoMainTab>('My Pumps');
  const targetSiteId = currentUser?.siteId || state.selectedSiteId || 'SITE-05';
  const siteName = state.sites.find((s) => s.id === targetSiteId)?.name || targetSiteId;

  // Strictly assigned pumps for Pump Operator (supports single or multi-operator pumps)
  const assignedPumps = useMemo<PumpRecord[]>(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'PO') {
      const uid = currentUser.id.toUpperCase();
      return state.pumps.filter(
        (p) =>
          p.siteId === targetSiteId &&
          ((p.operatorCodes?.some((c) => c.toUpperCase() === uid) ?? false) ||
            p.operatorCode
              .split(',')
              .some((c) => c.trim().toUpperCase() === uid))
      );
    }
    return state.pumps.filter((p) => p.siteId === targetSiteId);
  }, [currentUser, state.pumps, targetSiteId]);

  const [selectedPumpId, setSelectedPumpId] = useState<string>(assignedPumps[0]?.id || '');

  useEffect(() => {
    if (assignedPumps.length > 0 && !assignedPumps.some((p) => p.id === selectedPumpId)) {
      setSelectedPumpId(assignedPumps[0].id);
    }
  }, [assignedPumps, selectedPumpId]);

  const activePump = assignedPumps.find((p) => p.id === selectedPumpId) || assignedPumps[0] || null;

  const getOpForPump = (pumpId: string): PumpDailyOperation | undefined =>
    state.pumpOperations.find((op) => op.date === TODAY_ISO && op.pumpId === pumpId);

  const activeOp = activePump ? getOpForPump(activePump.id) : undefined;

  // Section A: Start / Stop Time form state (per selected pump)
  const [startInput, setStartInput] = useState<string>('');
  const [stopInput, setStopInput] = useState<string>('');
  const [showTimeCorrection, setShowTimeCorrection] = useState<boolean>(false);
  const [corrStart, setCorrStart] = useState<string>('');
  const [corrStop, setCorrStop] = useState<string>('');
  const [corrReason, setCorrReason] = useState<string>('');

  // Section B: Flow Meter state
  const [flowInput, setFlowInput] = useState<string>('');
  const [flowPhotoUrl, setFlowPhotoUrl] = useState<string>('');
  const [flowPhotoName, setFlowPhotoName] = useState<string>('');
  const [flowResubmitOpen, setFlowResubmitOpen] = useState<boolean>(false);
  const [flowResubmitReading, setFlowResubmitReading] = useState<string>('');
  const [flowResubmitPhotoUrl, setFlowResubmitPhotoUrl] = useState<string>('');
  const [flowResubmitPhotoName, setFlowResubmitPhotoName] = useState<string>('');
  const [flowResubmitRemarks, setFlowResubmitRemarks] = useState<string>('');

  // Section C: Bulk Meter state
  const [bulkInput, setBulkInput] = useState<string>('');
  const [bulkPhotoUrl, setBulkPhotoUrl] = useState<string>('');
  const [bulkPhotoName, setBulkPhotoName] = useState<string>('');
  const [bulkResubmitOpen, setBulkResubmitOpen] = useState<boolean>(false);
  const [bulkResubmitReading, setBulkResubmitReading] = useState<string>('');
  const [bulkResubmitPhotoUrl, setBulkResubmitPhotoUrl] = useState<string>('');
  const [bulkResubmitPhotoName, setBulkResubmitPhotoName] = useState<string>('');
  const [bulkResubmitRemarks, setBulkResubmitRemarks] = useState<string>('');

  // Electricity state
  const todayElectricity = useMemo(
    () =>
      state.electricityLogs.find(
        (el) =>
          el.date === TODAY_ISO &&
          el.siteId === targetSiteId &&
          (!currentUser || el.operatorCode.toUpperCase() === currentUser.id.toUpperCase())
      ),
    [state.electricityLogs, targetSiteId, currentUser]
  );
  const [elecReading, setElecReading] = useState<string>('');
  const [elecPhotoUrl, setElecPhotoUrl] = useState<string>('');
  const [elecPhotoName, setElecPhotoName] = useState<string>('');
  const [elecCorrOpen, setElecCorrOpen] = useState<boolean>(false);
  const [elecCorrReading, setElecCorrReading] = useState<string>('');
  const [elecCorrPhotoUrl, setElecCorrPhotoUrl] = useState<string>('');
  const [elecCorrPhotoName, setElecCorrPhotoName] = useState<string>('');
  const [elecCorrReason, setElecCorrReason] = useState<string>('');

  // Breakdown state
  const equipmentOptions = useMemo(() => {
    const opts: { value: string; label: string; type: 'Pump' | 'Electricity Panel' | 'Other'; id?: string }[] = [];
    for (const p of assignedPumps) {
      opts.push({
        value: `PUMP:${p.id}`,
        label: `${p.station} · ${p.pumpName} (${p.id})`,
        type: 'Pump',
        id: p.id,
      });
    }
    opts.push({
      value: 'ELEC_PANEL',
      label: `Electricity Panel (${siteName} Main HT/LT Feeder)`,
      type: 'Electricity Panel',
      id: `PANEL-${targetSiteId}`,
    });
    const stationAssets = state.assets.filter(
      (a) =>
        a.siteId === targetSiteId &&
        ['IPS', 'Intake', 'WTP', 'SUMP'].includes(a.category) &&
        !a.archived &&
        (!currentUser ||
          currentUser.role !== 'PO' ||
          a.assignedOperatorCode === currentUser.id ||
          (a.assignedOperatorCodes?.includes(currentUser.id) ?? false))
    );
    for (const ast of stationAssets) {
      opts.push({
        value: `ASSET:${ast.id}`,
        label: `${ast.name} Station Auxiliary (${ast.location})`,
        type: 'Other',
        id: ast.id,
      });
    }
    return opts;
  }, [assignedPumps, siteName, targetSiteId, state.assets, currentUser]);

  const [bdEquipmentVal, setBdEquipmentVal] = useState<string>(equipmentOptions[0]?.value || 'ELEC_PANEL');
  const [bdPriority, setBdPriority] = useState<'Critical' | 'High' | 'Medium' | 'Low'>('High');
  const [bdDescription, setBdDescription] = useState<string>('');
  const [bdBanner, setBdBanner] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<boolean>(false);

  // Sync per-pump form fields whenever pump or backend operation changes
  useEffect(() => {
    setStartInput(activeOp?.startTime || '');
    setStopInput(activeOp?.stopTime || '');
    setCorrStart(activeOp?.startTime || '');
    setCorrStop(activeOp?.stopTime || '');
    setShowTimeCorrection(false);

    setFlowInput(activeOp?.flowMeter.reading !== null && activeOp?.flowMeter.reading !== undefined ? String(activeOp.flowMeter.reading) : '');
    setFlowPhotoUrl(activeOp?.flowMeter.photoDataUrl || '');
    setFlowPhotoName(activeOp?.flowMeter.photoFilename || '');
    setFlowResubmitOpen(false);
    setFlowResubmitReading('');
    setFlowResubmitPhotoUrl('');
    setFlowResubmitPhotoName('');
    setFlowResubmitRemarks('');

    setBulkInput(activeOp?.bulkMeter.reading !== null && activeOp?.bulkMeter.reading !== undefined ? String(activeOp.bulkMeter.reading) : '');
    setBulkPhotoUrl(activeOp?.bulkMeter.photoDataUrl || '');
    setBulkPhotoName(activeOp?.bulkMeter.photoFilename || '');
    setBulkResubmitOpen(false);
    setBulkResubmitReading('');
    setBulkResubmitPhotoUrl('');
    setBulkResubmitPhotoName('');
    setBulkResubmitRemarks('');
  }, [activePump?.id, activeOp?.updatedAt]);

  useEffect(() => {
    if (equipmentOptions.length > 0 && !equipmentOptions.some((o) => o.value === bdEquipmentVal)) {
      setBdEquipmentVal(equipmentOptions[0].value);
    }
  }, [equipmentOptions, bdEquipmentVal]);

  const operatorTickets = useMemo(
    () =>
      state.tickets.filter(
        (tk) =>
          tk.siteId === targetSiteId &&
          (!currentUser ||
            currentUser.role !== 'PO' ||
            tk.reportedById?.toUpperCase() === currentUser.id.toUpperCase() ||
            assignedPumps.some((p) => p.id === tk.equipmentId))
      ),
    [state.tickets, targetSiteId, currentUser, assignedPumps]
  );

  const previewTime = computeClientDurationPreview(
    activeOp?.startTime || startInput || null,
    activeOp?.stopTime || stopInput || null
  );

  const handleSaveStartTime = async () => {
    if (!activePump || !startInput) return;
    setBusyAction(true);
    await savePumpTime(activePump.id, 'start', startInput, TODAY_ISO);
    setBusyAction(false);
  };

  const handleSaveStopTime = async () => {
    if (!activePump || !stopInput) return;
    setBusyAction(true);
    await savePumpTime(activePump.id, 'stop', stopInput, TODAY_ISO);
    setBusyAction(false);
  };

  const handleTimeCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePump || !corrReason.trim()) return;
    setBusyAction(true);
    const ok = await requestPumpTimeCorrection(activePump.id, corrStart || undefined, corrStop || undefined, corrReason.trim(), TODAY_ISO);
    setBusyAction(false);
    if (ok) {
      setShowTimeCorrection(false);
      setCorrReason('');
    }
  };

  const handleSubmitInitialMeter = async (type: 'flow' | 'bulk') => {
    if (!activePump) return;
    const rawVal = type === 'flow' ? flowInput : bulkInput;
    const photoUrl = type === 'flow' ? flowPhotoUrl : bulkPhotoUrl;
    const photoName = type === 'flow' ? flowPhotoName : bulkPhotoName;
    if (!rawVal || Number.isNaN(Number(rawVal)) || !photoUrl) return;
    setBusyAction(true);
    await submitPumpMeter(activePump.id, {
      meterType: type,
      reading: Number(rawVal),
      photoDataUrl: photoUrl,
      photoFilename: photoName || `${type.toUpperCase()}_${activePump.id}.jpg`,
      date: TODAY_ISO,
    });
    setBusyAction(false);
  };

  const handleSubmitResubmitMeter = async (type: 'flow' | 'bulk') => {
    if (!activePump) return;
    const rawVal = type === 'flow' ? flowResubmitReading : bulkResubmitReading;
    const photoUrl = type === 'flow' ? flowResubmitPhotoUrl : bulkResubmitPhotoUrl;
    const photoName = type === 'flow' ? flowResubmitPhotoName : bulkResubmitPhotoName;
    const remarks = type === 'flow' ? flowResubmitRemarks : bulkResubmitRemarks;
    if (!rawVal || Number.isNaN(Number(rawVal)) || !photoUrl) return;
    setBusyAction(true);
    const ok = await submitPumpMeter(activePump.id, {
      meterType: type,
      reading: Number(rawVal),
      photoDataUrl: photoUrl,
      photoFilename: photoName || `${type.toUpperCase()}_RESUB_${activePump.id}.jpg`,
      remarks: remarks.trim() || 'Operator resubmitted reading for approval.',
      isResubmit: true,
      date: TODAY_ISO,
    });
    setBusyAction(false);
    if (ok) {
      if (type === 'flow') setFlowResubmitOpen(false);
      else setBulkResubmitOpen(false);
    }
  };

  const handleSubmitElectricity = async () => {
    if (!elecReading || Number.isNaN(Number(elecReading)) || !elecPhotoUrl) return;
    setBusyAction(true);
    const ok = await submitElectricityReading({
      reading: Number(elecReading),
      photoDataUrl: elecPhotoUrl,
      photoFilename: elecPhotoName || `ELEC_${targetSiteId}.jpg`,
      date: TODAY_ISO,
    });
    setBusyAction(false);
    if (ok) {
      setElecReading('');
      setElecPhotoUrl('');
      setElecPhotoName('');
    }
  };

  const handleSubmitElecCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elecCorrReading || !elecCorrPhotoUrl || !elecCorrReason.trim()) return;
    setBusyAction(true);
    const ok = await submitElectricityReading({
      reading: Number(elecCorrReading),
      photoDataUrl: elecCorrPhotoUrl,
      photoFilename: elecCorrPhotoName || `ELEC_CORR_${targetSiteId}.jpg`,
      date: TODAY_ISO,
      isCorrectionRequest: true,
      reason: elecCorrReason.trim(),
    });
    setBusyAction(false);
    if (ok) {
      setElecCorrOpen(false);
      setElecCorrReading('');
      setElecCorrPhotoUrl('');
      setElecCorrReason('');
    }
  };

  const handleSubmitBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bdDescription.trim()) return;
    const chosen = equipmentOptions.find((o) => o.value === bdEquipmentVal) || equipmentOptions[0];
    setBusyAction(true);
    const created = await submitBreakdownTicket({
      siteId: targetSiteId,
      equipment: chosen?.label || 'Pump Equipment',
      equipmentId: chosen?.id,
      equipmentType: chosen?.type || 'Other',
      priority: bdPriority,
      description: bdDescription.trim(),
    });
    setBusyAction(false);
    if (created) {
      setBdDescription('');
      setBdBanner(`Breakdown Ticket ${created.id} submitted (${created.priority}) at ${created.reportedTime || created.reportedAt}.`);
    }
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] pb-24">
      <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5 max-w-4xl mx-auto w-full">
        {/* Top Header + 3 Main Tabs (My Pumps | Electricity | Breakdown) */}
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-headline text-lg sm:text-xl font-semibold text-light-primary">
                Pump Operator Daily Operations
              </h1>
              <p className="text-xs text-light-on-surface-variant">
                {siteName} · Operator: <span className="font-mono font-bold text-light-on-surface">{currentUser?.id}</span> ({currentUser?.name}) · Date:{' '}
                <span className="font-mono font-semibold">{TODAY_ISO}</span>
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-accent-container text-on-accent-container text-xs font-bold">
              {assignedPumps.length} Assigned Pump{assignedPumps.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1" role="tablist" aria-label="Pump Operator Modules">
            {(['My Pumps', 'Electricity', 'Breakdown'] as const).map((tab) => {
              const isSelected = activeTab === tab;
              const icon =
                tab === 'My Pumps' ? 'water_pump' : tab === 'Electricity' ? 'bolt' : 'warning';
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab)}
                  className={`min-h-11 rounded border px-3 py-2 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors ${
                    isSelected
                      ? 'bg-light-primary text-light-on-primary border-light-primary shadow-sm'
                      : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-accent'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">{icon}</span>
                  <span>{tab}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* =============================================================== */}
        {/* TAB 1: MY PUMPS                                                 */}
        {/* =============================================================== */}
        {activeTab === 'My Pumps' && (
          <div className="flex flex-col gap-5">
            {assignedPumps.length === 0 ? (
              <section className="rounded-md bg-light-surface-container-lowest border border-warning p-6 text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-warning text-[36px]">water_pump</span>
                <h2 className="font-headline text-base font-semibold text-light-on-surface">
                  No Pumps Assigned to {currentUser?.id}
                </h2>
                <p className="text-xs text-light-on-surface-variant max-w-md">
                  Only your Plant Incharge, O&amp;M Head, or HO Team can assign pumps to your account. Electricity and Breakdown reporting tabs remain available.
                </p>
              </section>
            ) : (
              <>
                {/* Individual Pump Cards Selector */}
                <section className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-headline text-sm font-bold uppercase tracking-wide text-light-on-surface-variant">
                      Select Individual Pump (Fill One By One)
                    </h2>
                    <span className="text-[11px] text-light-on-surface-variant">
                      Tap a pump card to enter Start/Stop, Flow Meter &amp; Bulk Meter
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {assignedPumps.map((p) => {
                      const op = getOpForPump(p.id);
                      const isSelected = p.id === activePump?.id;
                      const isRunningNow = Boolean(op?.startLocked && !op?.stopLocked);
                      const overallStatus: PumpMetricApprovalStatus | 'Running' =
                        op?.flowMeter.status === 'Pending Approval' ||
                        op?.bulkMeter.status === 'Pending Approval' ||
                        op?.timeCorrectionRequest?.status === 'Pending Approval'
                          ? 'Pending Approval'
                          : isRunningNow
                          ? 'Running'
                          : op?.flowMeter.locked && op?.bulkMeter.locked && op?.stopLocked
                          ? 'Approved'
                          : 'Not Submitted';

                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPumpId(p.id)}
                          className={`text-left rounded-md border p-4 flex flex-col gap-2.5 transition-all ${
                            isSelected
                              ? 'border-2 border-accent bg-light-surface-container-lowest shadow-sm'
                              : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-accent'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-headline text-sm font-bold text-light-primary">
                                {p.station} · {p.pumpName}
                              </p>
                              <p className="font-mono text-[11px] text-light-on-surface-variant">
                                {p.id} · {p.spec}
                                {p.zone ? ` · ${p.zone}` : ''}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${getStatusPillClasses(overallStatus)}`}>
                                {overallStatus === 'Running' ? 'Currently Running' : overallStatus}
                              </span>
                              {p.dutyStatus && (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    p.dutyStatus === 'Standby'
                                      ? 'bg-slate-200 text-slate-700'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {p.dutyStatus}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-light-outline-variant text-[11px]">
                            <div>
                              <span className="text-light-on-surface-variant block">Run Hrs Today</span>
                              <span className="font-mono font-bold text-light-on-surface">
                                {op?.stopLocked
                                  ? `${op.runningHoursAuto}h`
                                  : op?.startLocked
                                  ? 'Running'
                                  : '0h'}
                              </span>
                            </div>
                            <div>
                              <span className="text-light-on-surface-variant block">Flow Meter</span>
                              <span
                                className={`font-bold ${
                                  op?.flowMeter.status === 'Approved'
                                    ? 'text-success'
                                    : op?.flowMeter.status === 'Pending Approval'
                                    ? 'text-warning'
                                    : 'text-critical'
                                }`}
                              >
                                {op?.flowMeter.status === 'Approved'
                                  ? `${op.flowMeter.reading}`
                                  : op?.flowMeter.status || 'Not Submitted'}
                              </span>
                            </div>
                            <div>
                              <span className="text-light-on-surface-variant block">Bulk Meter</span>
                              <span
                                className={`font-bold ${
                                  op?.bulkMeter.status === 'Approved'
                                    ? 'text-success'
                                    : op?.bulkMeter.status === 'Pending Approval'
                                    ? 'text-warning'
                                    : 'text-critical'
                                }`}
                              >
                                {op?.bulkMeter.status === 'Approved'
                                  ? `${op.bulkMeter.reading}`
                                  : op?.bulkMeter.status || 'Not Submitted'}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Active Selected Pump Detailed Individual Entry Form */}
                {activePump && (
                  <div className="flex flex-col gap-4">
                    {/* Selected Pump Banner */}
                    <section className="rounded-md bg-light-primary text-light-on-primary p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider opacity-80 font-bold">
                          Active Pump Entry Form
                        </p>
                        <h2 className="font-headline text-lg font-bold">
                          {activePump.station} · {activePump.pumpName} ({activePump.id})
                        </h2>
                        <p className="text-xs opacity-90">
                          {activePump.spec} · Meter ID: <span className="font-mono">{activePump.meterId}</span>
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="px-2.5 py-1 rounded bg-light-primary-container text-xs font-mono font-bold">
                          Assigned: {activePump.operatorCode}
                        </span>
                      </div>
                    </section>

                    {/* =================================================== */}
                    {/* A. RUNNING HOURS TODAY                              */}
                    {/* =================================================== */}
                    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 sm:p-5 flex flex-col gap-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
                        <div>
                          <h3 className="font-headline text-base font-bold text-light-primary">
                            A. Running Hours Today
                          </h3>
                          <p className="text-xs text-light-on-surface-variant">
                            Enter Start Time &amp; Stop Time separately. Once saved, each time entry is permanently locked.
                          </p>
                        </div>
                        {activeOp?.startLocked && !activeOp?.stopLocked ? (
                          <span className="px-2.5 py-1 rounded-full bg-accent-container text-on-accent-container text-xs font-bold">
                            Currently Running
                          </span>
                        ) : activeOp?.stopLocked ? (
                          <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container text-xs font-bold">
                            Times Locked
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-critical-container text-on-critical-container text-xs font-bold">
                            Not Started
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                        {/* Start Time */}
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="pump-start-time" className="text-xs font-bold text-light-on-surface flex items-center justify-between">
                            <span>Start Time</span>
                            {activeOp?.startLocked && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-success font-bold">
                                <span className="material-symbols-outlined text-[14px]">lock</span>
                                Locked
                              </span>
                            )}
                          </label>
                          <div className="flex gap-2">
                            <input
                              id="pump-start-time"
                              type="time"
                              disabled={Boolean(activeOp?.startLocked)}
                              value={activeOp?.startLocked ? activeOp.startTime || '' : startInput}
                              onChange={(e) => setStartInput(e.target.value)}
                              className="flex-1 min-h-11 rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-mono text-sm font-bold text-light-primary disabled:opacity-80 disabled:bg-light-surface-container"
                            />
                            {!activeOp?.startLocked && (
                              <button
                                type="button"
                                disabled={!startInput || busyAction}
                                onClick={handleSaveStartTime}
                                className="px-3.5 min-h-11 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50 whitespace-nowrap"
                              >
                                Save &amp; Lock
                              </button>
                            )}
                          </div>
                          {activeOp?.startSubmittedAt && (
                            <p className="text-[11px] font-mono text-light-on-surface-variant">
                              Saved: {activeOp.startSubmittedAt}
                            </p>
                          )}
                        </div>

                        {/* Stop Time */}
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="pump-stop-time" className="text-xs font-bold text-light-on-surface flex items-center justify-between">
                            <span>Stop Time</span>
                            {activeOp?.stopLocked && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-success font-bold">
                                <span className="material-symbols-outlined text-[14px]">lock</span>
                                Locked
                              </span>
                            )}
                          </label>
                          <div className="flex gap-2">
                            <input
                              id="pump-stop-time"
                              type="time"
                              disabled={Boolean(activeOp?.stopLocked) || !activeOp?.startLocked}
                              value={activeOp?.stopLocked ? activeOp.stopTime || '' : stopInput}
                              onChange={(e) => setStopInput(e.target.value)}
                              className="flex-1 min-h-11 rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-mono text-sm font-bold text-light-primary disabled:opacity-80 disabled:bg-light-surface-container"
                            />
                            {!activeOp?.stopLocked && (
                              <button
                                type="button"
                                disabled={!activeOp?.startLocked || !stopInput || busyAction}
                                onClick={handleSaveStopTime}
                                className="px-3.5 min-h-11 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50 whitespace-nowrap"
                              >
                                Save &amp; Lock
                              </button>
                            )}
                          </div>
                          {activeOp?.stopSubmittedAt ? (
                            <p className="text-[11px] font-mono text-light-on-surface-variant">
                              Saved: {activeOp.stopSubmittedAt}
                            </p>
                          ) : !activeOp?.startLocked ? (
                            <p className="text-[11px] text-light-on-surface-variant">Save Start Time first</p>
                          ) : null}
                        </div>

                        {/* Auto-Calculated Running Hours (Non-Editable) */}
                        <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-3 flex flex-col justify-center">
                          <span className="text-[11px] font-bold uppercase text-light-on-surface-variant">
                            Running Hours Today (Auto)
                          </span>
                          <p className="font-mono text-xl font-bold text-light-primary tabular-nums mt-0.5">
                            {activeOp?.stopLocked
                              ? `${activeOp.runningHoursAuto} hrs`
                              : previewTime.hours > 0
                              ? `${previewTime.hours} hrs`
                              : previewTime.label}
                          </p>
                          <p className="text-[11px] text-light-on-surface-variant">
                            {activeOp?.stopLocked
                              ? activeOp.runningDurationLabel
                              : previewTime.overnight
                              ? 'Overnight shift auto-detected'
                              : 'System-calculated · Non-editable'}
                          </p>
                        </div>
                      </div>

                      {activeOp?.timeCorrectionRequest && (
                        <div
                          className={`rounded border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                            activeOp.timeCorrectionRequest.status === 'Pending Approval'
                              ? 'border-warning bg-warning-container text-on-warning-container'
                              : activeOp.timeCorrectionRequest.status === 'Approved'
                              ? 'border-success bg-success-container text-on-success-container'
                              : 'border-critical bg-critical-container text-on-critical-container'
                          }`}
                        >
                          <div>
                            <p className="font-bold">
                              Time Correction Request: {activeOp.timeCorrectionRequest.status}
                            </p>
                            <p className="mt-0.5">
                              Requested: {activeOp.timeCorrectionRequest.requestedStartTime || '—'} to{' '}
                              {activeOp.timeCorrectionRequest.requestedStopTime || '—'} · Reason:{' '}
                              {activeOp.timeCorrectionRequest.reason}
                            </p>
                            {activeOp.timeCorrectionRequest.reviewRemarks && (
                              <p className="mt-0.5 font-semibold">
                                Reviewer Note: {activeOp.timeCorrectionRequest.reviewRemarks}
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {(activeOp?.startLocked || activeOp?.stopLocked) && (
                        <div className="flex flex-col gap-2 pt-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[11px] text-light-on-surface-variant">
                              Locked entries cannot be edited or deleted by operators. Correction requires Plant Incharge / O&amp;M Head / HO approval.
                            </p>
                            {activeOp?.timeCorrectionRequest?.status !== 'Pending Approval' && (
                              <button
                                type="button"
                                onClick={() => setShowTimeCorrection((s) => !s)}
                                className="text-xs font-bold text-accent hover:underline"
                              >
                                {showTimeCorrection ? 'Cancel Request' : 'Request Time Correction / Reopen'}
                              </button>
                            )}
                          </div>

                          {showTimeCorrection && (
                            <form
                              onSubmit={handleTimeCorrectionSubmit}
                              className="rounded border border-accent bg-accent-container/30 p-3 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                            >
                              <div>
                                <label className="block text-[11px] font-bold mb-1">Proposed Start Time</label>
                                <input
                                  type="time"
                                  value={corrStart}
                                  onChange={(e) => setCorrStart(e.target.value)}
                                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs font-mono"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold mb-1">Proposed Stop Time</label>
                                <input
                                  type="time"
                                  value={corrStop}
                                  onChange={(e) => setCorrStop(e.target.value)}
                                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs font-mono"
                                />
                              </div>
                              <div className="sm:col-span-3 flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  required
                                  placeholder="Explain why time correction/reopen is needed..."
                                  value={corrReason}
                                  onChange={(e) => setCorrReason(e.target.value)}
                                  className="flex-1 rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-xs"
                                />
                                <button
                                  type="submit"
                                  disabled={busyAction}
                                  className="px-4 py-2 rounded bg-warning text-on-warning text-xs font-bold whitespace-nowrap"
                                >
                                  Send for Approval
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      )}
                    </section>

                    {/* =================================================== */}
                    {/* B. FLOW METER READING                               */}
                    {/* =================================================== */}
                    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 sm:p-5 flex flex-col gap-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
                        <div>
                          <h3 className="font-headline text-base font-bold text-light-primary">
                            B. Flow Meter Reading
                          </h3>
                          <p className="text-xs text-light-on-surface-variant">
                            Numeric Flow Meter reading + live camera photo. Initial submission locks; use RESUBMIT for PI approval.
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${getStatusPillClasses(
                            activeOp?.flowMeter.status || 'Not Submitted'
                          )}`}
                        >
                          {activeOp?.flowMeter.status === 'Pending Approval'
                            ? 'PENDING APPROVAL'
                            : activeOp?.flowMeter.status || 'Not Submitted'}
                        </span>
                      </div>

                      {!activeOp?.flowMeter.locked ? (
                        <div className="flex flex-col gap-3">
                          <div>
                            <label htmlFor="flow-meter-input" className="block text-xs font-bold mb-1">
                              Flow Meter Reading (Numbers Only)
                            </label>
                            <input
                              id="flow-meter-input"
                              type="text"
                              inputMode="decimal"
                              placeholder="Enter numeric reading (e.g. 24810.5)"
                              value={flowInput}
                              onChange={(e) => setFlowInput(sanitizeNumericInput(e.target.value))}
                              className="w-full min-h-12 rounded border border-light-outline-variant bg-light-surface-container-low px-4 py-2.5 font-mono text-lg font-bold text-light-primary tabular-nums focus:border-accent focus:outline-none"
                            />
                          </div>

                          <CameraPhotoCapture
                            label="Flow Meter Photo"
                            photoDataUrl={flowPhotoUrl}
                            photoFilename={flowPhotoName}
                            statusBadge={{
                              text: flowPhotoUrl ? 'Photo Ready' : 'Photo Required',
                              tone: flowPhotoUrl ? 'success' : 'critical',
                            }}
                            onCapture={(url, name) => {
                              setFlowPhotoUrl(url);
                              setFlowPhotoName(name);
                            }}
                            onClear={() => {
                              setFlowPhotoUrl('');
                              setFlowPhotoName('');
                            }}
                          />

                          <button
                            type="button"
                            disabled={!flowInput || !flowPhotoUrl || busyAction}
                            onClick={() => handleSubmitInitialMeter('flow')}
                            className="w-full min-h-12 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-bold text-sm flex items-center justify-center gap-2"
                          >
                            <span className="material-symbols-outlined text-[20px]">check_circle</span>
                            <span>Submit Flow Meter Reading &amp; Photo</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-3">
                          {/* Official Locked Record */}
                          <div className="rounded border border-success bg-success-container/35 p-3.5 flex flex-col gap-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="text-[11px] font-bold uppercase text-on-success-container">
                                  Official Locked Reading
                                </span>
                                <p className="font-mono text-xl font-bold text-light-primary">
                                  {activeOp.flowMeter.reading} m³
                                </p>
                                <p className="text-[11px] text-light-on-surface-variant font-mono">
                                  Submitted: {activeOp.flowMeter.submittedAt} · By {activeOp.flowMeter.submittedById}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setFlowResubmitOpen((v) => !v)}
                                className="px-4 py-2 rounded bg-warning text-on-warning font-bold text-xs flex items-center gap-1.5"
                              >
                                <span className="material-symbols-outlined text-[16px]">refresh</span>
                                <span>{flowResubmitOpen ? 'Close Resubmit' : 'RESUBMIT'}</span>
                              </button>
                            </div>
                            <CameraPhotoCapture
                              label="Official Flow Meter Photograph (Locked)"
                              photoDataUrl={activeOp.flowMeter.photoDataUrl}
                              photoFilename={activeOp.flowMeter.photoFilename}
                              locked
                              statusBadge={{ text: 'Locked Official Photo', tone: 'success' }}
                              onCapture={() => {}}
                            />
                            {activeOp.flowMeter.reviewRemarks && (
                              <p className="text-xs text-light-on-surface">
                                <strong>Last Review Note:</strong> {activeOp.flowMeter.reviewRemarks} ({activeOp.flowMeter.lastReviewedBy})
                              </p>
                            )}
                          </div>

                          {/* Pending Resubmission Notice */}
                          {activeOp.flowMeter.pendingRevision && (
                            <div className="rounded border border-warning bg-warning-container p-3.5 flex flex-col gap-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-xs text-on-warning-container uppercase">
                                  PENDING APPROVAL — Revised Flow Meter Entry
                                </span>
                                <span className="font-mono text-xs font-bold text-on-warning-container">
                                  {activeOp.flowMeter.pendingRevision.submittedAt}
                                </span>
                              </div>
                              <p className="text-xs text-on-warning-container">
                                Proposed Reading:{' '}
                                <strong className="font-mono">{activeOp.flowMeter.pendingRevision.reading} m³</strong> · Official reading (
                                <span className="font-mono">{activeOp.flowMeter.reading}</span>) remains unchanged until Plant Incharge approves.
                              </p>
                              {activeOp.flowMeter.pendingRevision.remarks && (
                                <p className="text-xs text-on-warning-container">
                                  Reason: {activeOp.flowMeter.pendingRevision.remarks}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Resubmission Form */}
                          {flowResubmitOpen && (
                            <div className="rounded border border-warning bg-light-surface-container-low p-4 flex flex-col gap-3">
                              <p className="text-xs font-bold text-warning">
                                Submit Revised Flow Meter Reading (Does NOT overwrite official record until PI approves)
                              </p>
                              <div>
                                <label className="block text-xs font-bold mb-1">Revised Flow Meter Reading (Numbers Only)</label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  placeholder="Enter corrected numeric reading"
                                  value={flowResubmitReading}
                                  onChange={(e) => setFlowResubmitReading(sanitizeNumericInput(e.target.value))}
                                  className="w-full min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 font-mono text-base font-bold"
                                />
                              </div>
                              <CameraPhotoCapture
                                label="New Flow Meter Photo"
                                photoDataUrl={flowResubmitPhotoUrl}
                                photoFilename={flowResubmitPhotoName}
                                statusBadge={{
                                  text: flowResubmitPhotoUrl ? 'New Photo Ready' : 'New Photo Required',
                                  tone: flowResubmitPhotoUrl ? 'warning' : 'critical',
                                }}
                                onCapture={(url, name) => {
                                  setFlowResubmitPhotoUrl(url);
                                  setFlowResubmitPhotoName(name);
                                }}
                                onClear={() => {
                                  setFlowResubmitPhotoUrl('');
                                  setFlowResubmitPhotoName('');
                                }}
                              />
                              <div>
                                <label className="block text-xs font-bold mb-1">Reason for Resubmission</label>
                                <input
                                  type="text"
                                  placeholder="Reason for correction..."
                                  value={flowResubmitRemarks}
                                  onChange={(e) => setFlowResubmitRemarks(e.target.value)}
                                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-xs"
                                />
                              </div>
                              <button
                                type="button"
                                disabled={!flowResubmitReading || !flowResubmitPhotoUrl || busyAction}
                                onClick={() => handleSubmitResubmitMeter('flow')}
                                className="w-full min-h-11 rounded bg-warning text-on-warning font-bold text-xs disabled:opacity-50"
                              >
                                Send Resubmission for Plant Incharge Approval
                              </button>
                            </div>
                          )}

                          {/* Flow Meter Revision History */}
                          {activeOp.flowMeter.history.length > 0 && (
                            <details className="rounded border border-light-outline-variant bg-light-surface-container-low p-3 text-xs">
                              <summary className="cursor-pointer font-bold text-light-primary">
                                Flow Meter Submission History ({activeOp.flowMeter.history.length} records)
                              </summary>
                              <div className="mt-2 divide-y divide-light-outline-variant">
                                {activeOp.flowMeter.history.map((h, i) => (
                                  <div key={i} className="py-2 flex items-center justify-between gap-2">
                                    <div>
                                      <p className="font-bold">
                                        {h.actionLabel} · <span className="font-mono">{h.reading} m³</span>
                                      </p>
                                      <p className="text-[11px] text-light-on-surface-variant">
                                        {h.submittedAt} · {h.submittedByName}
                                        {h.remarks ? ` · "${h.remarks}"` : ''}
                                      </p>
                                    </div>
                                    <span className="font-mono text-[11px] text-light-on-surface-variant">
                                      {h.photoFilename || '—'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </details>
                          )}
                        </div>
                      )}
                    </section>

                    {/* =================================================== */}
                    {/* C. BULK METER READING                               */}
                    {/* =================================================== */}
                    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 sm:p-5 flex flex-col gap-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
                        <div>
                          <h3 className="font-headline text-base font-bold text-light-primary">
                            C. Bulk Meter Reading
                          </h3>
                          <p className="text-xs text-light-on-surface-variant">
                            Numeric Bulk Meter reading + live camera photo. Follows the same lock &amp; RESUBMIT approval workflow.
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${getStatusPillClasses(
                            activeOp?.bulkMeter.status || 'Not Submitted'
                          )}`}
                        >
                          {activeOp?.bulkMeter.status === 'Pending Approval'
                            ? 'PENDING APPROVAL'
                            : activeOp?.bulkMeter.status || 'Not Submitted'}
                        </span>
                      </div>

                      {!activeOp?.bulkMeter.locked ? (
                        <div className="flex flex-col gap-3">
                          <div>
                            <label htmlFor="bulk-meter-input" className="block text-xs font-bold mb-1">
                              Bulk Meter Reading (Numbers Only)
                            </label>
                            <input
                              id="bulk-meter-input"
                              type="text"
                              inputMode="decimal"
                              placeholder="Enter numeric bulk meter reading (e.g. 18940.0)"
                              value={bulkInput}
                              onChange={(e) => setBulkInput(sanitizeNumericInput(e.target.value))}
                              className="w-full min-h-12 rounded border border-light-outline-variant bg-light-surface-container-low px-4 py-2.5 font-mono text-lg font-bold text-light-primary tabular-nums focus:border-accent focus:outline-none"
                            />
                          </div>

                          <CameraPhotoCapture
                            label="Bulk Meter Photo"
                            photoDataUrl={bulkPhotoUrl}
                            photoFilename={bulkPhotoName}
                            statusBadge={{
                              text: bulkPhotoUrl ? 'Photo Ready' : 'Photo Required',
                              tone: bulkPhotoUrl ? 'success' : 'critical',
                            }}
                            onCapture={(url, name) => {
                              setBulkPhotoUrl(url);
                              setBulkPhotoName(name);
                            }}
                            onClear={() => {
                              setBulkPhotoUrl('');
                              setBulkPhotoName('');
                            }}
                          />

                          <button
                            type="button"
                            disabled={!bulkInput || !bulkPhotoUrl || busyAction}
                            onClick={() => handleSubmitInitialMeter('bulk')}
                            className="w-full min-h-12 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-bold text-sm flex items-center justify-center gap-2"
                          >
                            <span className="material-symbols-outlined text-[20px]">check_circle</span>
                            <span>Submit Bulk Meter Reading &amp; Photo</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-3">
                          <div className="rounded border border-success bg-success-container/35 p-3.5 flex flex-col gap-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="text-[11px] font-bold uppercase text-on-success-container">
                                  Official Locked Reading
                                </span>
                                <p className="font-mono text-xl font-bold text-light-primary">
                                  {activeOp.bulkMeter.reading} kL
                                </p>
                                <p className="text-[11px] text-light-on-surface-variant font-mono">
                                  Submitted: {activeOp.bulkMeter.submittedAt} · By {activeOp.bulkMeter.submittedById}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setBulkResubmitOpen((v) => !v)}
                                className="px-4 py-2 rounded bg-warning text-on-warning font-bold text-xs flex items-center gap-1.5"
                              >
                                <span className="material-symbols-outlined text-[16px]">refresh</span>
                                <span>{bulkResubmitOpen ? 'Close Resubmit' : 'RESUBMIT'}</span>
                              </button>
                            </div>
                            <CameraPhotoCapture
                              label="Official Bulk Meter Photograph (Locked)"
                              photoDataUrl={activeOp.bulkMeter.photoDataUrl}
                              photoFilename={activeOp.bulkMeter.photoFilename}
                              locked
                              statusBadge={{ text: 'Locked Official Photo', tone: 'success' }}
                              onCapture={() => {}}
                            />
                            {activeOp.bulkMeter.reviewRemarks && (
                              <p className="text-xs text-light-on-surface">
                                <strong>Last Review Note:</strong> {activeOp.bulkMeter.reviewRemarks} ({activeOp.bulkMeter.lastReviewedBy})
                              </p>
                            )}
                          </div>

                          {activeOp.bulkMeter.pendingRevision && (
                            <div className="rounded border border-warning bg-warning-container p-3.5 flex flex-col gap-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-xs text-on-warning-container uppercase">
                                  PENDING APPROVAL — Revised Bulk Meter Entry
                                </span>
                                <span className="font-mono text-xs font-bold text-on-warning-container">
                                  {activeOp.bulkMeter.pendingRevision.submittedAt}
                                </span>
                              </div>
                              <p className="text-xs text-on-warning-container">
                                Proposed Reading:{' '}
                                <strong className="font-mono">{activeOp.bulkMeter.pendingRevision.reading} kL</strong> · Official reading (
                                <span className="font-mono">{activeOp.bulkMeter.reading}</span>) remains unchanged until Plant Incharge approves.
                              </p>
                            </div>
                          )}

                          {bulkResubmitOpen && (
                            <div className="rounded border border-warning bg-light-surface-container-low p-4 flex flex-col gap-3">
                              <p className="text-xs font-bold text-warning">
                                Submit Revised Bulk Meter Reading (PENDING APPROVAL until PI approves)
                              </p>
                              <div>
                                <label className="block text-xs font-bold mb-1">Revised Bulk Meter Reading (Numbers Only)</label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  placeholder="Enter corrected numeric reading"
                                  value={bulkResubmitReading}
                                  onChange={(e) => setBulkResubmitReading(sanitizeNumericInput(e.target.value))}
                                  className="w-full min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 font-mono text-base font-bold"
                                />
                              </div>
                              <CameraPhotoCapture
                                label="New Bulk Meter Photo"
                                photoDataUrl={bulkResubmitPhotoUrl}
                                photoFilename={bulkResubmitPhotoName}
                                statusBadge={{
                                  text: bulkResubmitPhotoUrl ? 'New Photo Ready' : 'New Photo Required',
                                  tone: bulkResubmitPhotoUrl ? 'warning' : 'critical',
                                }}
                                onCapture={(url, name) => {
                                  setBulkResubmitPhotoUrl(url);
                                  setBulkResubmitPhotoName(name);
                                }}
                                onClear={() => {
                                  setBulkResubmitPhotoUrl('');
                                  setBulkResubmitPhotoName('');
                                }}
                              />
                              <div>
                                <label className="block text-xs font-bold mb-1">Reason for Resubmission</label>
                                <input
                                  type="text"
                                  placeholder="Reason for correction..."
                                  value={bulkResubmitRemarks}
                                  onChange={(e) => setBulkResubmitRemarks(e.target.value)}
                                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-xs"
                                />
                              </div>
                              <button
                                type="button"
                                disabled={!bulkResubmitReading || !bulkResubmitPhotoUrl || busyAction}
                                onClick={() => handleSubmitResubmitMeter('bulk')}
                                className="w-full min-h-11 rounded bg-warning text-on-warning font-bold text-xs disabled:opacity-50"
                              >
                                Send Resubmission for Plant Incharge Approval
                              </button>
                            </div>
                          )}

                          {activeOp.bulkMeter.history.length > 0 && (
                            <details className="rounded border border-light-outline-variant bg-light-surface-container-low p-3 text-xs">
                              <summary className="cursor-pointer font-bold text-light-primary">
                                Bulk Meter Submission History ({activeOp.bulkMeter.history.length} records)
                              </summary>
                              <div className="mt-2 divide-y divide-light-outline-variant">
                                {activeOp.bulkMeter.history.map((h, i) => (
                                  <div key={i} className="py-2 flex items-center justify-between gap-2">
                                    <div>
                                      <p className="font-bold">
                                        {h.actionLabel} · <span className="font-mono">{h.reading} kL</span>
                                      </p>
                                      <p className="text-[11px] text-light-on-surface-variant">
                                        {h.submittedAt} · {h.submittedByName}
                                        {h.remarks ? ` · "${h.remarks}"` : ''}
                                      </p>
                                    </div>
                                    <span className="font-mono text-[11px] text-light-on-surface-variant">
                                      {h.photoFilename || '—'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </details>
                          )}
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 2: ELECTRICITY MODULE                                       */}
        {/* =============================================================== */}
        {activeTab === 'Electricity' && (
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
              <div>
                <h2 className="font-headline text-base font-bold text-light-primary">
                  Daily Energy Meter Reading — {siteName}
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  Operator: {currentUser?.id} · Date: {TODAY_ISO}. Permanently locks upon submission.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                    todayElectricity?.status === 'Pending Approval'
                      ? 'bg-warning-container text-on-warning-container'
                      : todayElectricity?.locked
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-critical-container text-on-critical-container'
                  }`}
                >
                  {todayElectricity?.status === 'Pending Approval'
                    ? 'Correction Pending Approval'
                    : todayElectricity?.locked
                    ? 'Reading Submitted & Locked'
                    : 'Reading Not Submitted'}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                    todayElectricity?.photoDataUrl
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-critical-container text-on-critical-container'
                  }`}
                >
                  {todayElectricity?.photoDataUrl ? 'Panel Photo Submitted' : 'Panel Photo Not Submitted'}
                </span>
              </div>
            </div>

            {!todayElectricity?.locked ? (
              <div className="flex flex-col gap-3">
                <div>
                  <label htmlFor="energy-meter-input" className="block text-xs font-bold mb-1">
                    Energy Meter Reading (kWh · Numbers Only)
                  </label>
                  <input
                    id="energy-meter-input"
                    type="text"
                    inputMode="decimal"
                    placeholder="Enter Energy Meter kWh reading (e.g. 84520.6)"
                    value={elecReading}
                    onChange={(e) => setElecReading(sanitizeNumericInput(e.target.value))}
                    className="w-full min-h-12 rounded border border-light-outline-variant bg-light-surface-container-low px-4 py-2.5 font-mono text-lg font-bold text-light-primary tabular-nums focus:border-accent focus:outline-none"
                  />
                </div>

                <CameraPhotoCapture
                  label="Panel / Energy Meter Photo"
                  photoDataUrl={elecPhotoUrl}
                  photoFilename={elecPhotoName}
                  statusBadge={{
                    text: elecPhotoUrl ? 'Photo Ready' : 'Photo Required',
                    tone: elecPhotoUrl ? 'success' : 'critical',
                  }}
                  onCapture={(url, name) => {
                    setElecPhotoUrl(url);
                    setElecPhotoName(name);
                  }}
                  onClear={() => {
                    setElecPhotoUrl('');
                    setElecPhotoName('');
                  }}
                />

                <button
                  type="button"
                  disabled={!elecReading || !elecPhotoUrl || busyAction}
                  onClick={handleSubmitElectricity}
                  className="w-full min-h-12 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-bold text-sm flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[20px]">lock</span>
                  <span>Save &amp; Lock Energy Meter Reading</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="rounded border border-success bg-success-container/35 p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase text-on-success-container">
                        Permanently Locked Energy Reading
                      </span>
                      <p className="font-mono text-2xl font-bold text-light-primary">
                        {todayElectricity.reading} kWh
                      </p>
                      <p className="text-xs text-light-on-surface-variant font-mono">
                        Date: {todayElectricity.date} · Time: {todayElectricity.time} · Operator: {todayElectricity.operatorCode} · Site: {todayElectricity.siteId}
                      </p>
                    </div>
                    {todayElectricity.status !== 'Pending Approval' && (
                      <button
                        type="button"
                        onClick={() => setElecCorrOpen((v) => !v)}
                        className="px-3.5 py-2 rounded border border-warning bg-warning-container text-on-warning-container text-xs font-bold"
                      >
                        {elecCorrOpen ? 'Cancel Correction' : 'Request Correction (Approval)'}
                      </button>
                    )}
                  </div>

                  <CameraPhotoCapture
                    label="Submitted Panel / Energy Meter Photograph (Locked)"
                    photoDataUrl={todayElectricity.photoDataUrl}
                    photoFilename={todayElectricity.photoFilename}
                    locked
                    statusBadge={{ text: 'Locked Panel Photo', tone: 'success' }}
                    onCapture={() => {}}
                  />
                </div>

                {todayElectricity.pendingCorrection && (
                  <div className="rounded border border-warning bg-warning-container p-3.5 text-xs text-on-warning-container">
                    <p className="font-bold">PENDING APPROVAL — Energy Meter Correction Request</p>
                    <p className="mt-0.5">
                      Proposed: <strong className="font-mono">{todayElectricity.pendingCorrection.reading} kWh</strong> · Reason:{' '}
                      {todayElectricity.pendingCorrection.reason}
                    </p>
                  </div>
                )}

                {elecCorrOpen && (
                  <form
                    onSubmit={handleSubmitElecCorrection}
                    className="rounded border border-warning bg-light-surface-container-low p-4 flex flex-col gap-3"
                  >
                    <p className="text-xs font-bold text-warning">
                      Correction Request (Requires Plant Incharge Approval — Official reading stays locked)
                    </p>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      placeholder="Corrected kWh reading"
                      value={elecCorrReading}
                      onChange={(e) => setElecCorrReading(sanitizeNumericInput(e.target.value))}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 font-mono text-sm font-bold"
                    />
                    <CameraPhotoCapture
                      label="New Panel / Meter Photo"
                      photoDataUrl={elecCorrPhotoUrl}
                      photoFilename={elecCorrPhotoName}
                      statusBadge={{
                        text: elecCorrPhotoUrl ? 'Photo Ready' : 'Photo Required',
                        tone: elecCorrPhotoUrl ? 'warning' : 'critical',
                      }}
                      onCapture={(url, name) => {
                        setElecCorrPhotoUrl(url);
                        setElecCorrPhotoName(name);
                      }}
                    />
                    <input
                      type="text"
                      required
                      placeholder="Reason for electricity correction request..."
                      value={elecCorrReason}
                      onChange={(e) => setElecCorrReason(e.target.value)}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!elecCorrReading || !elecCorrPhotoUrl || !elecCorrReason.trim() || busyAction}
                      className="px-4 py-2.5 rounded bg-warning text-on-warning text-xs font-bold disabled:opacity-50"
                    >
                      Submit Correction for Approval
                    </button>
                  </form>
                )}
              </div>
            )}
          </section>
        )}

        {/* =============================================================== */}
        {/* TAB 3: BREAKDOWN MANAGEMENT MODULE                              */}
        {/* =============================================================== */}
        {activeTab === 'Breakdown' && (
          <div className="flex flex-col gap-5">
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 sm:p-5 flex flex-col gap-4">
              <div className="border-b border-light-outline-variant pb-3">
                <h2 className="font-headline text-base font-bold text-critical">
                  Report Equipment Breakdown
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  Submit breakdown tickets for any assigned pump, Electricity Panel, or station equipment. Unlimited tickets allowed.
                </p>
              </div>

              <form onSubmit={handleSubmitBreakdown} className="flex flex-col gap-3.5">
                <div>
                  <label htmlFor="bd-equipment" className="block text-xs font-bold mb-1">
                    A. Equipment Selection
                  </label>
                  <select
                    id="bd-equipment"
                    value={bdEquipmentVal}
                    onChange={(e) => setBdEquipmentVal(e.target.value)}
                    className="w-full min-h-11 rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-semibold"
                  >
                    {equipmentOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bd-priority" className="block text-xs font-bold mb-1">
                    B. Breakdown Priority
                  </label>
                  <select
                    id="bd-priority"
                    value={bdPriority}
                    onChange={(e) => setBdPriority(e.target.value as 'Critical' | 'High' | 'Medium' | 'Low')}
                    className="w-full min-h-11 rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-semibold"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="bd-issue" className="block text-xs font-bold mb-1">
                    C. What is the issue / What happened?
                  </label>
                  <textarea
                    id="bd-issue"
                    required
                    rows={3}
                    placeholder="What is the issue / What happened? Describe fault, noise, panel trip, leakage, or motor failure..."
                    value={bdDescription}
                    onChange={(e) => setBdDescription(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2.5 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!bdDescription.trim() || busyAction}
                  className="w-full min-h-12 rounded bg-critical text-on-critical font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[20px]">warning</span>
                  <span>Submit Breakdown Ticket</span>
                </button>
              </form>

              {bdBanner && (
                <div role="status" className="rounded border border-success bg-success-container text-on-success-container p-3 text-xs font-bold">
                  {bdBanner}
                </div>
              )}
            </section>

            {/* Submitted Breakdown Tickets */}
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
              <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
                <h3 className="font-headline text-sm font-bold text-light-primary">
                  My Submitted Breakdown Tickets ({operatorTickets.length})
                </h3>
              </div>
              {operatorTickets.length === 0 ? (
                <p className="p-5 text-center text-xs text-light-on-surface-variant">
                  No breakdown tickets submitted yet.
                </p>
              ) : (
                <div className="divide-y divide-light-outline-variant">
                  {operatorTickets.map((tk: MaintenanceTicket) => (
                    <div key={tk.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-light-primary">{tk.id}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              tk.priority === 'Critical'
                                ? 'bg-critical-container text-on-critical-container'
                                : tk.priority === 'High'
                                ? 'bg-warning-container text-on-warning-container'
                                : 'bg-accent-container text-on-accent-container'
                            }`}
                          >
                            {tk.priority}
                          </span>
                          <span className="text-xs font-semibold text-light-on-surface">{tk.equipment}</span>
                        </div>
                        <p className="text-xs text-light-on-surface-variant mt-1">{tk.description}</p>
                        <p className="text-[11px] font-mono text-light-on-surface-variant mt-1">
                          Reported: {tk.reportedAt}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          tk.status === 'Resolved' || tk.status === 'Closed'
                            ? 'bg-success-container text-on-success-container'
                            : tk.status === 'In Progress'
                            ? 'bg-accent-container text-on-accent-container'
                            : tk.status === 'Pending Acknowledgement'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-critical-container text-on-critical-container'
                        }`}
                      >
                        {tk.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation (Strictly 3 Tabs: My Pumps | Electricity | Breakdown) */}
      <nav
        className="fixed bottom-0 inset-x-0 lg:left-64 bg-light-surface-container-lowest border-t border-light-outline-variant grid grid-cols-3 py-2 px-2 z-20"
        aria-label="Pump Operator Navigation"
      >
        {(['My Pumps', 'Electricity', 'Breakdown'] as const).map((tab) => {
          const active = activeTab === tab;
          const icon = tab === 'My Pumps' ? 'water_pump' : tab === 'Electricity' ? 'bolt' : 'warning';
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex flex-col items-center gap-0.5 ${
                active ? 'text-accent' : 'text-light-on-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[22px]">{icon}</span>
              <span className="font-bold text-xs">{tab}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

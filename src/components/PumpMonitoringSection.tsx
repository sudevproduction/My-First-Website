import React, { useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { TODAY_ISO } from '../data/mockData';
import {
  ElectricityDailyLog,
  MaintenanceTicket,
  PumpApprovalAuditEntry,
  PumpDailyOperation,
  PumpRecord,
} from '../types';

interface PumpMonitoringSectionProps {
  fixedSiteId?: string;
}

interface LightboxState {
  title: string;
  subtitle: string;
  src: string;
}

export const PumpMonitoringSection: React.FC<PumpMonitoringSectionProps> = ({ fixedSiteId }) => {
  const { state, currentUser, assignPumpOperator, decidePumpApproval, updateTicketStatus, navigate, showToast } =
    usePortal();

  const [siteFilter, setSiteFilter] = useState<string>(fixedSiteId || 'ALL');
  const [stationFilter, setStationFilter] = useState<string>('ALL');
  const [operatorFilter, setOperatorFilter] = useState<string>('ALL');
  const [pumpFilter, setPumpFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>(TODAY_ISO);
  const [assignDrafts, setAssignDrafts] = useState<Record<string, string>>({});
  const [approvalRemarks, setApprovalRemarks] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const effectiveSiteFilter = fixedSiteId || siteFilter;
  const activeSites = useMemo(() => state.sites.filter((s) => !s.archived), [state.sites]);
  const isManagement =
    currentUser?.role === 'PI' ||
    currentUser?.role === 'MD' ||
    currentUser?.role === 'CEO' ||
    currentUser?.role === 'OMH' ||
    currentUser?.role === 'HO';

  const pumpsInSiteScope = useMemo(() => {
    return state.pumps.filter((p) => effectiveSiteFilter === 'ALL' || p.siteId === effectiveSiteFilter);
  }, [state.pumps, effectiveSiteFilter]);

  const stationOptions = useMemo(() => {
    const set = new Set<string>(pumpsInSiteScope.map((p) => p.station));
    return Array.from(set).sort();
  }, [pumpsInSiteScope]);

  const operatorOptions = useMemo(() => {
    return state.employees.filter(
      (e) =>
        e.category === 'Pump Operator' &&
        e.status === 'Active' &&
        (effectiveSiteFilter === 'ALL' || e.siteId === effectiveSiteFilter)
    );
  }, [state.employees, effectiveSiteFilter]);

  const filteredPumps = useMemo(() => {
    return pumpsInSiteScope.filter((p) => {
      if (stationFilter !== 'ALL' && p.station !== stationFilter) return false;
      if (
        operatorFilter !== 'ALL' &&
        p.operatorCode !== operatorFilter &&
        !(p.operatorCodes?.includes(operatorFilter) ?? false) &&
        !p.operatorCode.split(',').some((c) => c.trim() === operatorFilter)
      ) {
        return false;
      }
      if (pumpFilter !== 'ALL' && p.id !== pumpFilter) return false;
      return true;
    });
  }, [pumpsInSiteScope, stationFilter, operatorFilter, pumpFilter]);

  const opByPumpId = useMemo(() => {
    const map = new Map<string, PumpDailyOperation>();
    for (const op of state.pumpOperations) {
      if (op.date === dateFilter) {
        map.set(op.pumpId, op);
      }
    }
    return map;
  }, [state.pumpOperations, dateFilter]);

  const filteredElectricityLogs = useMemo(() => {
    return state.electricityLogs.filter((el) => {
      if (el.date !== dateFilter) return false;
      if (effectiveSiteFilter !== 'ALL' && el.siteId !== effectiveSiteFilter) return false;
      if (operatorFilter !== 'ALL' && el.operatorCode !== operatorFilter) return false;
      return true;
    });
  }, [state.electricityLogs, dateFilter, effectiveSiteFilter, operatorFilter]);

  const electricityByOperatorKey = useMemo(() => {
    const map = new Map<string, ElectricityDailyLog>();
    for (const el of filteredElectricityLogs) {
      map.set(`${el.siteId}__${el.operatorCode}`, el);
    }
    return map;
  }, [filteredElectricityLogs]);

  const filteredTickets = useMemo(() => {
    return state.tickets.filter((tk) => {
      if (effectiveSiteFilter !== 'ALL' && tk.siteId !== effectiveSiteFilter) return false;
      if (pumpFilter !== 'ALL' && tk.equipmentId && tk.equipmentId !== pumpFilter) return false;
      return true;
    });
  }, [state.tickets, effectiveSiteFilter, pumpFilter]);

  const filteredAuditLogs = useMemo(() => {
    return state.pumpApprovalLogs.filter((log) => {
      if (effectiveSiteFilter !== 'ALL' && log.siteId !== effectiveSiteFilter) return false;
      if (dateFilter && log.date !== dateFilter) return false;
      if (pumpFilter !== 'ALL' && log.targetId !== pumpFilter) return false;
      return true;
    });
  }, [state.pumpApprovalLogs, effectiveSiteFilter, dateFilter, pumpFilter]);

  // Pump Operations KPI counts
  const pumpKpis = useMemo(() => {
    let startSubmitted = 0;
    let stopSubmitted = 0;
    let currentlyRunning = 0;
    let totalRunHours = 0;
    let flowSubmitted = 0;
    let flowPhotosSubmitted = 0;
    let bulkSubmitted = 0;
    let bulkPhotosSubmitted = 0;
    let pendingApprovals = 0;

    for (const pump of filteredPumps) {
      const op = opByPumpId.get(pump.id);
      if (op?.startLocked) startSubmitted += 1;
      if (op?.stopLocked) stopSubmitted += 1;
      if (op?.startLocked && !op?.stopLocked) currentlyRunning += 1;
      totalRunHours += op ? op.runningHoursAuto : 0;

      if (op && op.flowMeter.status !== 'Not Submitted') {
        flowSubmitted += 1;
        if (op.flowMeter.photoDataUrl || op.flowMeter.photoFilename) flowPhotosSubmitted += 1;
      }
      if (op && op.bulkMeter.status !== 'Not Submitted') {
        bulkSubmitted += 1;
        if (op.bulkMeter.photoDataUrl || op.bulkMeter.photoFilename) bulkPhotosSubmitted += 1;
      }
      if (op?.flowMeter.status === 'Pending Approval') pendingApprovals += 1;
      if (op?.bulkMeter.status === 'Pending Approval') pendingApprovals += 1;
      if (op?.timeCorrectionRequest?.status === 'Pending Approval') pendingApprovals += 1;
    }

    const total = filteredPumps.length;
    return {
      total,
      startSubmitted,
      stopSubmitted,
      currentlyRunning,
      totalRunHours: Number(totalRunHours.toFixed(2)),
      flowSubmitted,
      flowNotSubmitted: Math.max(0, total - flowSubmitted),
      flowPhotosSubmitted,
      flowPhotosNotSubmitted: Math.max(0, total - flowPhotosSubmitted),
      bulkSubmitted,
      bulkNotSubmitted: Math.max(0, total - bulkSubmitted),
      bulkPhotosSubmitted,
      bulkPhotosNotSubmitted: Math.max(0, total - bulkPhotosSubmitted),
      pendingApprovals,
    };
  }, [filteredPumps, opByPumpId]);

  // Electricity KPI counts (compared against unique assigned pump operators in scope)
  const electricityKpis = useMemo(() => {
    const uniqueOpKeys = new Set<string>(
      filteredPumps
        .filter((p) => p.operatorCode && p.operatorCode !== 'Unassigned')
        .map((p) => `${p.siteId}__${p.operatorCode}`)
    );
    const expectedOperators = Math.max(uniqueOpKeys.size, filteredElectricityLogs.length);
    const submitted = filteredElectricityLogs.filter((e) => e.reading !== null).length;
    const photosSubmitted = filteredElectricityLogs.filter((e) => Boolean(e.photoDataUrl || e.photoFilename)).length;
    const pending = filteredElectricityLogs.filter((e) => e.status === 'Pending Approval').length;
    return {
      expectedOperators,
      submitted,
      notSubmitted: Math.max(0, expectedOperators - submitted),
      photosSubmitted,
      photosNotSubmitted: Math.max(0, expectedOperators - photosSubmitted),
      pending,
    };
  }, [filteredPumps, filteredElectricityLogs]);

  // Breakdown KPI counts
  const breakdownKpis = useMemo(() => {
    const counts = {
      total: filteredTickets.length,
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      open: 0,
      pendingAck: 0,
      inProgress: 0,
      resolved: 0,
      closed: 0,
    };
    for (const tk of filteredTickets) {
      if (tk.priority === 'Critical') counts.critical += 1;
      else if (tk.priority === 'High') counts.high += 1;
      else if (tk.priority === 'Medium' || tk.priority === 'Normal') counts.medium += 1;
      else if (tk.priority === 'Low') counts.low += 1;

      if (tk.status === 'Open') counts.open += 1;
      else if (tk.status === 'Pending Acknowledgement') counts.pendingAck += 1;
      else if (tk.status === 'In Progress') counts.inProgress += 1;
      else if (tk.status === 'Resolved') counts.resolved += 1;
      else if (tk.status === 'Closed') counts.closed += 1;
    }
    return counts;
  }, [filteredTickets]);

  // Pending Approvals list in scope
  const pendingApprovalItems = useMemo(() => {
    type PendingItem =
      | {
          key: string;
          kind: 'flow' | 'bulk';
          title: string;
          siteId: string;
          siteName: string;
          pumpName: string;
          operatorLabel: string;
          recordId: string;
          officialReading: string;
          officialPhoto?: string;
          officialTime?: string;
          newReading: string;
          newPhoto?: string;
          newTime: string;
          remarks?: string;
        }
      | {
          key: string;
          kind: 'time';
          title: string;
          siteId: string;
          siteName: string;
          pumpName: string;
          operatorLabel: string;
          recordId: string;
          officialReading: string;
          newReading: string;
          newTime: string;
          remarks?: string;
        }
      | {
          key: string;
          kind: 'electricity';
          title: string;
          siteId: string;
          siteName: string;
          pumpName: string;
          operatorLabel: string;
          recordId: string;
          officialReading: string;
          officialPhoto?: string;
          officialTime?: string;
          newReading: string;
          newPhoto?: string;
          newTime: string;
          remarks?: string;
        };

    const items: PendingItem[] = [];
    for (const op of state.pumpOperations) {
      if (effectiveSiteFilter !== 'ALL' && op.siteId !== effectiveSiteFilter) continue;
      if (pumpFilter !== 'ALL' && op.pumpId !== pumpFilter) continue;
      if (op.flowMeter.status === 'Pending Approval' && op.flowMeter.pendingRevision) {
        items.push({
          key: `flow__${op.id}`,
          kind: 'flow',
          title: 'Flow Meter Resubmission',
          siteId: op.siteId,
          siteName: op.plantName,
          pumpName: `${op.station} · ${op.pumpName}`,
          operatorLabel: `${op.flowMeter.pendingRevision.submittedById} · ${op.flowMeter.pendingRevision.submittedByName}`,
          recordId: op.id,
          officialReading: `${op.flowMeter.reading ?? '—'} m³`,
          officialPhoto: op.flowMeter.photoDataUrl,
          officialTime: op.flowMeter.submittedAt,
          newReading: `${op.flowMeter.pendingRevision.reading} m³`,
          newPhoto: op.flowMeter.pendingRevision.photoDataUrl,
          newTime: op.flowMeter.pendingRevision.submittedAt,
          remarks: op.flowMeter.pendingRevision.remarks,
        });
      }
      if (op.bulkMeter.status === 'Pending Approval' && op.bulkMeter.pendingRevision) {
        items.push({
          key: `bulk__${op.id}`,
          kind: 'bulk',
          title: 'Bulk Meter Resubmission',
          siteId: op.siteId,
          siteName: op.plantName,
          pumpName: `${op.station} · ${op.pumpName}`,
          operatorLabel: `${op.bulkMeter.pendingRevision.submittedById} · ${op.bulkMeter.pendingRevision.submittedByName}`,
          recordId: op.id,
          officialReading: `${op.bulkMeter.reading ?? '—'} kL`,
          officialPhoto: op.bulkMeter.photoDataUrl,
          officialTime: op.bulkMeter.submittedAt,
          newReading: `${op.bulkMeter.pendingRevision.reading} kL`,
          newPhoto: op.bulkMeter.pendingRevision.photoDataUrl,
          newTime: op.bulkMeter.pendingRevision.submittedAt,
          remarks: op.bulkMeter.pendingRevision.remarks,
        });
      }
      if (op.timeCorrectionRequest?.status === 'Pending Approval') {
        items.push({
          key: `time__${op.id}`,
          kind: 'time',
          title: 'Start / Stop Time Correction Request',
          siteId: op.siteId,
          siteName: op.plantName,
          pumpName: `${op.station} · ${op.pumpName}`,
          operatorLabel: `${op.timeCorrectionRequest.requestedById} · ${op.timeCorrectionRequest.requestedByName}`,
          recordId: op.id,
          officialReading: `${op.startTime || '—'} → ${op.stopTime || 'Running'}`,
          newReading: `${op.timeCorrectionRequest.requestedStartTime || '—'} → ${op.timeCorrectionRequest.requestedStopTime || '—'}`,
          newTime: op.timeCorrectionRequest.requestedAt,
          remarks: op.timeCorrectionRequest.reason,
        });
      }
    }

    for (const el of state.electricityLogs) {
      if (effectiveSiteFilter !== 'ALL' && el.siteId !== effectiveSiteFilter) continue;
      if (el.status === 'Pending Approval' && el.pendingCorrection) {
        items.push({
          key: `elec__${el.id}`,
          kind: 'electricity',
          title: 'Electricity Reading Correction',
          siteId: el.siteId,
          siteName: el.siteName,
          pumpName: 'Main HT / LT Panel',
          operatorLabel: `${el.operatorCode} · ${el.operatorName}`,
          recordId: el.id,
          officialReading: `${el.reading ?? '—'} kWh`,
          officialPhoto: el.photoDataUrl,
          officialTime: el.submittedAt,
          newReading: `${el.pendingCorrection.reading} kWh`,
          newPhoto: el.pendingCorrection.photoDataUrl,
          newTime: el.pendingCorrection.submittedAt,
          remarks: el.pendingCorrection.reason,
        });
      }
    }
    return items;
  }, [state.pumpOperations, state.electricityLogs, effectiveSiteFilter, pumpFilter]);

  const handleAssignSubmit = async (pump: PumpRecord) => {
    const selectedCode = assignDrafts[pump.id] ?? pump.operatorCode;
    if (!selectedCode || selectedCode === 'Unassigned') {
      showToast('Select an active Pump Operator to assign.');
      return;
    }
    setBusyKey(`assign-${pump.id}`);
    await assignPumpOperator(pump.siteId, pump.id, selectedCode);
    setBusyKey(null);
  };

  const handleApprovalAction = async (
    itemKey: string,
    targetType: 'flow' | 'bulk' | 'time' | 'electricity',
    recordId: string,
    decision: 'approve' | 'reject' | 'reopen'
  ) => {
    const remarks = (approvalRemarks[itemKey] || '').trim();
    if (decision === 'reject' && !remarks) {
      showToast('Please enter rejection remarks before rejecting.');
      return;
    }
    setBusyKey(itemKey);
    const ok = await decidePumpApproval({ targetType, recordId, decision, remarks: remarks || undefined });
    setBusyKey(null);
    if (ok) {
      setApprovalRemarks((prev) => {
        const next = { ...prev };
        delete next[itemKey];
        return next;
      });
    }
  };

  const handleReopenPumpTime = async (op: PumpDailyOperation) => {
    setBusyKey(`reopen-${op.id}`);
    await decidePumpApproval({
      targetType: 'time',
      recordId: op.id,
      decision: 'reopen',
      remarks: 'Reopened by authorized management for correction.',
    });
    setBusyKey(null);
  };

  const siteNameFor = (id: string) => activeSites.find((s) => s.id === id)?.name || id;

  return (
    <div className="flex flex-col gap-6">
      {/* HEADER & FILTERS BAR */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-lg font-semibold text-light-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[22px] text-light-primary">monitoring</span>
              Pump Operations, Photo Verification, Electricity &amp; Approvals Center
            </h2>
            <p className="text-xs text-light-on-surface-variant mt-0.5">
              Live pump-by-pump running hours, mandatory photo tracking, energy panel logs, assignments, and resubmission approvals
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
              Submitted &amp; Approved
            </span>
            <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-800 border border-red-300">
              Not Submitted
            </span>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
              Pending Approval
            </span>
            <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 border border-blue-300">
              Currently Running
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">Site</label>
            <select
              value={effectiveSiteFilter}
              disabled={Boolean(fixedSiteId)}
              onChange={(e) => {
                setSiteFilter(e.target.value);
                setStationFilter('ALL');
                setOperatorFilter('ALL');
                setPumpFilter('ALL');
              }}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-semibold disabled:opacity-75"
            >
              {!fixedSiteId && <option value="ALL">All Sites ({activeSites.length})</option>}
              {activeSites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">Plant / Station</label>
            <select
              value={stationFilter}
              onChange={(e) => {
                setStationFilter(e.target.value);
                setPumpFilter('ALL');
              }}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-semibold"
            >
              <option value="ALL">All Stations</option>
              {stationOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">Pump Operator</label>
            <select
              value={operatorFilter}
              onChange={(e) => setOperatorFilter(e.target.value)}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-semibold"
            >
              <option value="ALL">All Operators ({operatorOptions.length})</option>
              {operatorOptions.map((op) => (
                <option key={`${op.siteId}-${op.id}`} value={op.id}>
                  {op.id} · {op.name} ({siteNameFor(op.siteId)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">Pump</label>
            <select
              value={pumpFilter}
              onChange={(e) => setPumpFilter(e.target.value)}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-semibold"
            >
              <option value="ALL">All Pumps ({pumpsInSiteScope.length})</option>
              {pumpsInSiteScope.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} · {p.station} {p.pumpName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">Date</label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value || TODAY_ISO)}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-mono font-semibold"
            />
          </div>
        </div>
      </section>

      {/* 3 KPI SUMMARY STRIPS */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Strip 1: Pump Operations KPIs */}
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-sm font-semibold text-light-on-surface">
              Pump-Wise Operations KPIs
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-xs font-mono font-bold">
              {pumpKpis.total} Pumps
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded border border-light-outline-variant p-2">
              <p className="text-[11px] text-light-on-surface-variant">Start / Stop Saved</p>
              <p className="font-mono font-bold text-sm tabular-nums text-emerald-700">
                {pumpKpis.startSubmitted} / {pumpKpis.stopSubmitted}
              </p>
            </div>
            <div className="rounded border border-blue-200 bg-blue-50/70 p-2">
              <p className="text-[11px] text-blue-800 font-semibold">Currently Running</p>
              <p className="font-mono font-bold text-sm tabular-nums text-blue-700">{pumpKpis.currentlyRunning}</p>
            </div>
            <div className="rounded border border-light-outline-variant p-2">
              <p className="text-[11px] text-light-on-surface-variant">Total Run Hours</p>
              <p className="font-mono font-bold text-sm tabular-nums text-light-primary">{pumpKpis.totalRunHours} hrs</p>
            </div>
            <div className="rounded border border-light-outline-variant p-2">
              <p className="text-[11px] text-light-on-surface-variant">Flow Meter (Sub / Miss)</p>
              <p className="font-mono font-bold text-sm tabular-nums">
                <span className="text-emerald-700">{pumpKpis.flowSubmitted}</span> /{' '}
                <span className="text-red-700">{pumpKpis.flowNotSubmitted}</span>
              </p>
            </div>
            <div className="rounded border border-light-outline-variant p-2">
              <p className="text-[11px] text-light-on-surface-variant">Bulk Meter (Sub / Miss)</p>
              <p className="font-mono font-bold text-sm tabular-nums">
                <span className="text-emerald-700">{pumpKpis.bulkSubmitted}</span> /{' '}
                <span className="text-red-700">{pumpKpis.bulkNotSubmitted}</span>
              </p>
            </div>
            <div className="rounded border border-amber-200 bg-amber-50/70 p-2">
              <p className="text-[11px] text-amber-800 font-semibold">Pending Approvals</p>
              <p className="font-mono font-bold text-sm tabular-nums text-amber-700">{pumpKpis.pendingApprovals}</p>
            </div>
          </div>
        </article>

        {/* Strip 2: Electricity Monitoring KPIs */}
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-sm font-semibold text-light-on-surface">
              Electricity Monitoring KPIs
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-accent-container text-on-accent-container text-xs font-mono font-bold">
              {dateFilter}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded border border-emerald-200 bg-emerald-50/60 p-2.5">
              <p className="text-[11px] text-emerald-800">Readings Submitted / Pending</p>
              <p className="font-mono font-bold text-base tabular-nums">
                <span className="text-emerald-700">{electricityKpis.submitted}</span> /{' '}
                <span className="text-red-700">{electricityKpis.notSubmitted}</span>
              </p>
            </div>
            <div className="rounded border border-light-outline-variant p-2.5">
              <p className="text-[11px] text-light-on-surface-variant">Panel Photos (Sub / Miss)</p>
              <p className="font-mono font-bold text-base tabular-nums">
                <span className="text-emerald-700">{electricityKpis.photosSubmitted}</span> /{' '}
                <span className="text-red-700">{electricityKpis.photosNotSubmitted}</span>
              </p>
            </div>
            <div className="col-span-2 rounded border border-amber-200 bg-amber-50/70 p-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-900">Pending Electricity Corrections</span>
              <span className="font-mono font-bold text-base text-amber-700 tabular-nums">
                {electricityKpis.pending}
              </span>
            </div>
          </div>
        </article>

        {/* Strip 3: Breakdown Monitoring KPIs */}
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-sm font-semibold text-light-on-surface">
              Breakdown Monitoring KPIs
            </h3>
            <button
              type="button"
              onClick={() => navigate('maintenance')}
              className="text-xs font-bold text-accent hover:underline"
            >
              Full Register ({breakdownKpis.total}) →
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2 text-xs">
            <div className="rounded border border-red-200 bg-red-50/70 p-2 text-center">
              <p className="text-[10px] font-bold text-red-800 uppercase">Critical</p>
              <p className="font-mono font-bold text-sm text-red-700">{breakdownKpis.critical}</p>
            </div>
            <div className="rounded border border-amber-200 bg-amber-50/70 p-2 text-center">
              <p className="text-[10px] font-bold text-amber-800 uppercase">High</p>
              <p className="font-mono font-bold text-sm text-amber-700">{breakdownKpis.high}</p>
            </div>
            <div className="rounded border border-blue-200 bg-blue-50/70 p-2 text-center">
              <p className="text-[10px] font-bold text-blue-800 uppercase">Medium</p>
              <p className="font-mono font-bold text-sm text-blue-700">{breakdownKpis.medium}</p>
            </div>
            <div className="rounded border border-light-outline-variant p-2 text-center">
              <p className="text-[10px] font-bold text-light-on-surface-variant uppercase">Low</p>
              <p className="font-mono font-bold text-sm">{breakdownKpis.low}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span className="px-2 py-0.5 rounded bg-red-100 text-red-800">Open: {breakdownKpis.open}</span>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">
              Pending Ack: {breakdownKpis.pendingAck}
            </span>
            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800">
              In Progress: {breakdownKpis.inProgress}
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
              Resolved/Closed: {breakdownKpis.resolved + breakdownKpis.closed}
            </span>
          </div>
        </article>
      </section>

      {/* MANDATORY SEPARATE PUMP-WISE PHOTO SUBMISSION MONITORING SECTION */}
      <section
        aria-label="Pump-Wise Photo Submission Monitoring"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden"
      >
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-headline text-base font-semibold text-light-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-light-primary">photo_library</span>
              Pump-Wise Photo Submission Monitoring ({dateFilter})
            </h3>
            <p className="text-xs text-light-on-surface-variant">
              Dedicated Flow Meter photo, Bulk Meter photo, Panel photo, and live Running Status verification for each pump ({pumpKpis.flowPhotosSubmitted}/{pumpKpis.total} Flow Photos · {pumpKpis.bulkPhotosSubmitted}/{pumpKpis.total} Bulk Photos)
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Pump &amp; Operator</th>
                <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Running Status</th>
                <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Flow Meter &amp; Photo</th>
                <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Bulk Meter &amp; Photo</th>
                <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Electricity Panel Photo</th>
                <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredPumps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-light-on-surface-variant">
                    No pumps match the selected site/station/operator filters.
                  </td>
                </tr>
              ) : (
                filteredPumps.map((pump) => {
                  const op = opByPumpId.get(pump.id);
                  const elecLog =
                    electricityByOperatorKey.get(`${pump.siteId}__${pump.operatorCode}`) ||
                    pump.operatorCodes
                      ?.map((c) => electricityByOperatorKey.get(`${pump.siteId}__${c}`))
                      .find(Boolean);
                  const isRunningNow = Boolean(op?.startLocked && !op?.stopLocked);
                  const isCompletedDay = Boolean(op?.startLocked && op?.stopLocked);

                  const renderPhotoCell = (
                    label: string,
                    status: string,
                    readingVal: number | null | undefined,
                    unit: string,
                    photoUrl?: string,
                    submittedAt?: string
                  ) => {
                    const badgeCls =
                      status === 'Approved'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : status === 'Pending Approval'
                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                        : 'bg-red-100 text-red-800 border-red-300';
                    return (
                      <div className="flex items-center gap-2.5">
                        {photoUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setLightbox({
                                title: `${pump.station} · ${pump.pumpName} — ${label}`,
                                subtitle: `Reading: ${readingVal ?? '—'} ${unit} · Submitted: ${submittedAt || dateFilter} · Operator: ${pump.operatorCode}`,
                                src: photoUrl,
                              })
                            }
                            className="w-14 h-10 rounded overflow-hidden border border-light-outline-variant shrink-0 hover:ring-2 hover:ring-light-primary"
                            title="Click to zoom photo"
                          >
                            <img src={photoUrl} alt={`${pump.pumpName} ${label}`} className="w-full h-full object-cover" />
                          </button>
                        ) : (
                          <div className="w-14 h-10 rounded border border-dashed border-red-300 bg-red-50 flex items-center justify-center text-red-600 shrink-0">
                            <span className="material-symbols-outlined text-[18px]">no_photography</span>
                          </div>
                        )}
                        <div>
                          <span className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${badgeCls}`}>
                            {status === 'Approved'
                              ? 'Submitted & Approved'
                              : status === 'Pending Approval'
                              ? 'Pending Approval'
                              : 'Not Submitted'}
                          </span>
                          <p className="font-mono text-xs font-semibold text-light-on-surface mt-0.5">
                            {readingVal !== null && readingVal !== undefined ? `${readingVal} ${unit}` : 'Awaiting reading'}
                          </p>
                        </div>
                      </div>
                    );
                  };

                  return (
                    <tr key={pump.id} className="hover:bg-light-surface-container-low">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <p className="font-mono text-xs font-bold text-light-primary">{pump.id}</p>
                          {pump.dutyStatus && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                pump.dutyStatus === 'Standby'
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-accent-container text-on-accent-container'
                              }`}
                            >
                              {pump.dutyStatus}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-light-on-surface">
                          {pump.station} · {pump.pumpName}
                        </p>
                        <p className="text-xs text-light-on-surface-variant">
                          {siteNameFor(pump.siteId)} · <strong>{pump.operatorCode}</strong> ({pump.operatorName})
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        {isRunningNow ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-300 text-xs font-bold">
                            Currently Running
                          </span>
                        ) : isCompletedDay ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold">
                            Submitted ({op?.runningHoursAuto} hrs)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-300 text-xs font-bold">
                            Not Started
                          </span>
                        )}
                        <p className="font-mono text-[11px] text-light-on-surface-variant mt-1">
                          {op?.startTime ? `Start: ${op.startTime}` : 'Start: —'} ·{' '}
                          {op?.stopTime ? `Stop: ${op.stopTime}` : isRunningNow ? 'Running...' : 'Stop: —'}
                          {op?.isOvernight ? ' (Overnight)' : ''}
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        {renderPhotoCell(
                          'Flow Meter',
                          op?.flowMeter.status || 'Not Submitted',
                          op?.flowMeter.reading,
                          'm³',
                          op?.flowMeter.photoDataUrl,
                          op?.flowMeter.submittedAt
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {renderPhotoCell(
                          'Bulk Meter',
                          op?.bulkMeter.status || 'Not Submitted',
                          op?.bulkMeter.reading,
                          'kL',
                          op?.bulkMeter.photoDataUrl,
                          op?.bulkMeter.submittedAt
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {renderPhotoCell(
                          'Electricity Panel',
                          elecLog?.status || 'Not Submitted',
                          elecLog?.reading,
                          'kWh',
                          elecLog?.photoDataUrl,
                          elecLog?.submittedAt
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <button
                            type="button"
                            onClick={() => navigate('pump-details', { pumpId: pump.id })}
                            className="text-xs font-bold text-accent hover:underline"
                          >
                            Analytics →
                          </button>
                          {isManagement && op && (op.startLocked || op.stopLocked) && (
                            <button
                              type="button"
                              disabled={busyKey === `reopen-${op.id}`}
                              onClick={() => handleReopenPumpTime(op)}
                              className="text-xs font-bold text-amber-700 hover:underline disabled:opacity-50"
                            >
                              {busyKey === `reopen-${op.id}` ? 'Reopening...' : 'Reopen Time Lock'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* CENTRALIZED APPROVAL SYSTEM SECTION */}
      <section
        aria-label="Centralized Pump & Meter Approval Center"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden"
      >
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-headline text-base font-semibold text-light-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-amber-700">approval</span>
              Centralized Resubmission &amp; Correction Approvals ({pendingApprovalItems.length} Pending)
            </h3>
            <p className="text-xs text-light-on-surface-variant">
              Side-by-side comparison of Official vs. Resubmitted readings &amp; photographs. Official records stay untouched until approved.
            </p>
          </div>
        </div>

        {pendingApprovalItems.length === 0 ? (
          <div className="p-6 text-center text-sm text-light-on-surface-variant">
            No pending resubmissions or time correction requests in the selected scope.
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant">
            {pendingApprovalItems.map((item) => {
              const canApproveMeterHere = currentUser?.role === 'PI' && currentUser.siteId === item.siteId;
              const canApproveTimeHere =
                item.kind === 'time' &&
                (currentUser?.role === 'MD' ||
                  currentUser?.role === 'CEO' ||
                  currentUser?.role === 'OMH' ||
                  currentUser?.role === 'HO' ||
                  (currentUser?.role === 'PI' && currentUser.siteId === item.siteId));

              return (
                <div key={item.key} className="p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-bold mr-2">
                        PENDING APPROVAL
                      </span>
                      <span className="font-headline text-sm font-semibold text-light-on-surface">
                        {item.title} · {item.siteName} ({item.pumpName})
                      </span>
                      <p className="text-xs text-light-on-surface-variant mt-0.5">
                        Submitted by <strong>{item.operatorLabel}</strong> · {item.newTime}
                        {item.remarks ? ` · Reason: "${item.remarks}"` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Official Entry */}
                    <div className="rounded border border-emerald-300 bg-emerald-50/40 p-3 flex items-center gap-3">
                      {'officialPhoto' in item && item.officialPhoto ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightbox({
                              title: `${item.pumpName} — Official Record`,
                              subtitle: `${item.officialReading} · ${item.officialTime || ''}`,
                              src: item.officialPhoto!,
                            })
                          }
                          className="w-20 h-14 rounded overflow-hidden border border-emerald-300 shrink-0"
                        >
                          <img src={item.officialPhoto} alt="Official meter" className="w-full h-full object-cover" />
                        </button>
                      ) : null}
                      <div>
                        <p className="text-[11px] font-bold uppercase text-emerald-800">Official Active Record</p>
                        <p className="font-mono text-base font-bold text-light-on-surface">{item.officialReading}</p>
                        {'officialTime' in item && item.officialTime && (
                          <p className="text-[11px] text-light-on-surface-variant">{item.officialTime}</p>
                        )}
                      </div>
                    </div>

                    {/* Resubmitted Entry */}
                    <div className="rounded border border-amber-300 bg-amber-50/50 p-3 flex items-center gap-3">
                      {'newPhoto' in item && item.newPhoto ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightbox({
                              title: `${item.pumpName} — Resubmitted Record`,
                              subtitle: `${item.newReading} · ${item.newTime}`,
                              src: item.newPhoto!,
                            })
                          }
                          className="w-20 h-14 rounded overflow-hidden border border-amber-300 shrink-0"
                        >
                          <img src={item.newPhoto} alt="Resubmitted meter" className="w-full h-full object-cover" />
                        </button>
                      ) : null}
                      <div>
                        <p className="text-[11px] font-bold uppercase text-amber-800">Resubmitted / Proposed Change</p>
                        <p className="font-mono text-base font-bold text-amber-900">{item.newReading}</p>
                        <p className="text-[11px] text-light-on-surface-variant">{item.newTime}</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={approvalRemarks[item.key] || ''}
                      onChange={(e) => setApprovalRemarks((prev) => ({ ...prev, [item.key]: e.target.value }))}
                      placeholder="Review remarks (required if rejecting)..."
                      className="flex-1 min-w-[220px] rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 text-xs"
                    />
                    {item.kind === 'time' ? (
                      canApproveTimeHere ? (
                        <>
                          <button
                            type="button"
                            disabled={busyKey === item.key}
                            onClick={() => handleApprovalAction(item.key, 'time', item.recordId, 'approve')}
                            className="px-3 py-1.5 rounded bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                          >
                            Approve Requested Time
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === item.key}
                            onClick={() => handleApprovalAction(item.key, 'time', item.recordId, 'reopen')}
                            className="px-3 py-1.5 rounded bg-blue-700 text-white text-xs font-bold disabled:opacity-50"
                          >
                            Reopen Entry for Operator
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === item.key}
                            onClick={() => handleApprovalAction(item.key, 'time', item.recordId, 'reject')}
                            className="px-3 py-1.5 rounded border border-red-400 text-red-700 text-xs font-bold disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </>
                      ) : null
                    ) : canApproveMeterHere ? (
                      <>
                        <button
                          type="button"
                          disabled={busyKey === item.key}
                          onClick={() => handleApprovalAction(item.key, item.kind, item.recordId, 'approve')}
                          className="px-3 py-1.5 rounded bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                        >
                          Approve &amp; Make Official
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === item.key}
                          onClick={() => handleApprovalAction(item.key, item.kind, item.recordId, 'reject')}
                          className="px-3 py-1.5 rounded border border-red-400 text-red-700 text-xs font-bold disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <span className="px-2.5 py-1 rounded bg-light-surface-container text-xs font-semibold text-light-on-surface-variant">
                        Awaiting Site Plant Incharge Approval
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* PUMP ASSIGNMENT PANEL (PI own site, OMH & HO all sites) */}
      {isManagement && (
        <section
          aria-label="Pump Operator Assignment"
          className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden"
        >
          <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low">
            <h3 className="font-headline text-base font-semibold text-light-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-light-primary">assignment_ind</span>
              Pump Assignment &amp; Reassignment ({filteredPumps.length} Pumps)
            </h3>
            <p className="text-xs text-light-on-surface-variant">
              Authorized for Plant Incharge (own site), O&amp;M Head, and HO Team only. Every assignment updates operator dashboards immediately.
            </p>
          </div>
          <div className="overflow-x-auto max-h-[380px]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0">
                <tr>
                  <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Pump</th>
                  <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Site &amp; Station</th>
                  <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Current Operator</th>
                  <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Assign / Reassign Operator</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredPumps.map((pump) => {
                  const siteOps = state.employees.filter(
                    (e) => e.siteId === pump.siteId && e.category === 'Pump Operator' && e.status === 'Active'
                  );
                  const draftVal = assignDrafts[pump.id] ?? pump.operatorCode;
                  const canEditThisSite =
                    currentUser?.role === 'MD' ||
                    currentUser?.role === 'CEO' ||
                    currentUser?.role === 'OMH' ||
                    currentUser?.role === 'HO' ||
                    (currentUser?.role === 'PI' && currentUser.siteId === pump.siteId);
                  return (
                    <tr key={pump.id} className="hover:bg-light-surface-container-low">
                      <td className="px-4 py-2.5 font-mono text-xs font-bold text-light-primary">
                        {pump.id} · {pump.pumpName}
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        {siteNameFor(pump.siteId)} · {pump.station}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-semibold">
                        {pump.operatorCode} · {pump.operatorName}
                      </td>
                      <td className="px-4 py-2.5">
                        {canEditThisSite ? (
                          <div className="flex items-center gap-2">
                            <select
                              value={draftVal}
                              onChange={(e) =>
                                setAssignDrafts((prev) => ({ ...prev, [pump.id]: e.target.value }))
                              }
                              className="rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1 text-xs"
                            >
                              {siteOps.map((op) => (
                                <option key={op.id} value={op.id}>
                                  {op.id} · {op.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={busyKey === `assign-${pump.id}` || siteOps.length === 0}
                              onClick={() => handleAssignSubmit(pump)}
                              className="px-3 py-1 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50"
                            >
                              {busyKey === `assign-${pump.id}` ? 'Saving...' : 'Assign'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-light-on-surface-variant">View Only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ELECTRICITY SUBMISSIONS TABLE & BREAKDOWN QUICK STATUS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Electricity Submissions */}
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
            <h3 className="font-headline text-sm font-semibold">
              Electricity Meter Submissions ({filteredElectricityLogs.length})
            </h3>
            <span className="text-xs font-mono text-light-on-surface-variant">{dateFilter}</span>
          </div>
          {filteredElectricityLogs.length === 0 ? (
            <div className="p-5 text-xs text-light-on-surface-variant">No electricity meter logs submitted for this filter.</div>
          ) : (
            <div className="divide-y divide-light-outline-variant max-h-[320px] overflow-y-auto">
              {filteredElectricityLogs.map((el) => (
                <div key={el.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {el.photoDataUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            title: `Electricity Panel — ${el.siteName}`,
                            subtitle: `${el.reading} kWh · ${el.date} ${el.time} · ${el.operatorCode} (${el.operatorName})`,
                            src: el.photoDataUrl!,
                          })
                        }
                        className="w-14 h-10 rounded overflow-hidden border border-light-outline-variant shrink-0"
                      >
                        <img src={el.photoDataUrl} alt="Electricity meter" className="w-full h-full object-cover" />
                      </button>
                    ) : null}
                    <div>
                      <p className="text-xs font-bold text-light-on-surface">
                        {el.siteName} · <span className="font-mono text-light-primary">{el.reading} kWh</span>
                      </p>
                      <p className="text-[11px] text-light-on-surface-variant">
                        {el.operatorCode} ({el.operatorName}) · {el.time}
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
        </section>

        {/* Recent Breakdowns in Scope */}
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
            <h3 className="font-headline text-sm font-semibold">
              Breakdowns Reported ({filteredTickets.length})
            </h3>
            <button
              type="button"
              onClick={() => navigate('maintenance')}
              className="text-xs font-bold text-accent hover:underline"
            >
              Open Register →
            </button>
          </div>
          {filteredTickets.length === 0 ? (
            <div className="p-5 text-xs text-light-on-surface-variant">No breakdown tickets for this filter.</div>
          ) : (
            <div className="divide-y divide-light-outline-variant max-h-[320px] overflow-y-auto">
              {filteredTickets.slice(0, 8).map((tk: MaintenanceTicket) => (
                <div key={tk.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-[200px] flex-1">
                    <p className="text-xs font-bold text-light-on-surface">
                      <span className="font-mono text-light-primary">{tk.id}</span> · {tk.siteName} · {tk.equipment}
                    </p>
                    <p className="text-[11px] text-light-on-surface-variant mt-0.5">{tk.description}</p>
                    <p className="text-[10px] text-light-on-surface-variant mt-0.5">
                      Priority: <strong>{tk.priority}</strong> · {tk.reportedAt}
                      {tk.reportedByName ? ` · By ${tk.reportedByName}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-[11px] font-bold">
                      {tk.status}
                    </span>
                    {isManagement && tk.status === 'Open' && (
                      <button
                        type="button"
                        onClick={() => updateTicketStatus(tk.id, 'Pending Acknowledgement')}
                        className="text-[11px] font-bold text-amber-700 hover:underline"
                      >
                        Acknowledge
                      </button>
                    )}
                    {isManagement && (tk.status === 'Open' || tk.status === 'Pending Acknowledgement') && (
                      <button
                        type="button"
                        onClick={() => updateTicketStatus(tk.id, 'In Progress')}
                        className="text-[11px] font-bold text-blue-700 hover:underline"
                      >
                        Start Work
                      </button>
                    )}
                    {isManagement && tk.status === 'In Progress' && (
                      <button
                        type="button"
                        onClick={() => updateTicketStatus(tk.id, 'Resolved')}
                        className="text-[11px] font-bold text-emerald-700 hover:underline"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* DATE-WISE HISTORICAL & APPROVAL AUDIT LOG */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
          <div>
            <h3 className="font-headline text-sm font-semibold">
              Date-Wise Pump, Meter &amp; Approval Audit History ({filteredAuditLogs.length})
            </h3>
            <p className="text-xs text-light-on-surface-variant">
              Complete historical trail of original entries, resubmissions, approvals, rejections, time unlocks, and pump reassignments
            </p>
          </div>
        </div>
        {filteredAuditLogs.length === 0 ? (
          <div className="p-5 text-xs text-light-on-surface-variant">No audit activity recorded for {dateFilter}.</div>
        ) : (
          <div className="overflow-x-auto max-h-[300px]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0">
                <tr>
                  <th className="px-4 py-2 text-[11px] font-bold uppercase text-light-on-surface-variant">Timestamp</th>
                  <th className="px-4 py-2 text-[11px] font-bold uppercase text-light-on-surface-variant">Site &amp; Target</th>
                  <th className="px-4 py-2 text-[11px] font-bold uppercase text-light-on-surface-variant">Action</th>
                  <th className="px-4 py-2 text-[11px] font-bold uppercase text-light-on-surface-variant">Change</th>
                  <th className="px-4 py-2 text-[11px] font-bold uppercase text-light-on-surface-variant">Actor &amp; Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant text-xs">
                {filteredAuditLogs.map((log: PumpApprovalAuditEntry) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2 font-mono text-[11px] whitespace-nowrap">{log.timestamp}</td>
                    <td className="px-4 py-2">
                      <strong>{log.siteName}</strong> · {log.targetType} ({log.targetLabel})
                    </td>
                    <td className="px-4 py-2">
                      <span className="px-2 py-0.5 rounded-full bg-light-surface-container font-bold text-[11px]">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px]">
                      {log.previousValue ? `${log.previousValue} → ` : ''}
                      <strong>{log.newValue || '—'}</strong>
                    </td>
                    <td className="px-4 py-2">
                      {log.actorName} ({log.actorRole}){log.remarks ? ` · "${log.remarks}"` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* PHOTO ZOOM LIGHTBOX */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="w-full max-w-2xl rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-light-outline-variant flex items-center justify-between">
              <div>
                <h4 className="font-headline text-base font-semibold text-light-on-surface">{lightbox.title}</h4>
                <p className="text-xs text-light-on-surface-variant">{lightbox.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-1.5 rounded hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="p-4 bg-black/5 flex justify-center">
              <img src={lightbox.src} alt={lightbox.title} className="max-h-[70vh] w-auto rounded border border-light-outline-variant" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

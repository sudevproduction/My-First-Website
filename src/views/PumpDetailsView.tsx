import React from 'react';
import { usePortal } from '../context/PortalContext';
import { TODAY_ISO } from '../data/mockData';
import { PumpRecord } from '../types';
import { downloadExcel } from '../utils/exportUtils';

export const PumpDetailsView: React.FC = () => {
  const { state, currentUser, navigate, showToast } = usePortal();
  const targetSiteId = currentUser?.siteId || state.selectedSiteId || 'SITE-05';
  const scopedPumps = currentUser?.siteId
    ? state.pumps.filter((p) => p.siteId === currentUser.siteId)
    : state.pumps;
  const ipsFallbackPumps: PumpRecord[] =
    scopedPumps.length === 0
      ? state.assets
          .filter((a) => a.siteId === targetSiteId && ['IPS', 'Intake', 'WTP', 'SUMP'].includes(a.category) && !a.archived && a.status !== 'Archived')
          .map((a, idx) => ({
            id: a.id,
            siteId: a.siteId,
            station: a.name,
            pumpName: `Pump-0${idx + 1}`,
            spec: '100 HP Centrifugal',
            meterId: a.meterId || `EM-${a.siteId.slice(-2)}-0${idx + 1}`,
            operatorCode: a.assignedOperatorCode || 'PO-01',
            operatorName: a.assignedOperatorName || 'Pump Operator',
            status: a.status === 'Breakdown' ? 'Breakdown' : a.status === 'Idle' ? 'Idle' : 'Running',
            runningHoursToday: 16.0,
            idleHoursToday: 8.0,
            energyMeterKwh: 32500 + idx * 1450,
            energyUsedToday: 840,
            breakdowns30d: 0,
            photoStatus: 'PHOTO NOT SUBMITTED',
            weeklyHours: [
              { date: '03 Dec', run: 16, idle: 8 },
              { date: '04 Dec', run: 17, idle: 7 },
              { date: '05 Dec', run: 16, idle: 8 },
              { date: '06 Dec', run: 15, idle: 9 },
              { date: '07 Dec', run: 17, idle: 7 },
              { date: '08 Dec', run: 16.5, idle: 7.5 },
              { date: '09 Dec', run: 16.0, idle: 8.0 },
            ],
          }))
      : [];
  const availablePumps = scopedPumps.length > 0 ? scopedPumps : ipsFallbackPumps.length > 0 ? ipsFallbackPumps : state.pumps;
  const pump = availablePumps.find((p) => p.id === state.selectedPumpId) || availablePumps[0];
  const site =
    state.sites.find((s) => s.id === (currentUser?.siteId || pump?.siteId || targetSiteId)) ||
    state.sites.find((s) => !s.archived) ||
    state.sites[0];
  const todayOp = pump
    ? state.pumpOperations.find((o) => o.pumpId === pump.id && o.date === TODAY_ISO)
    : undefined;

  if (!pump) {
    return (
      <main className="p-6 max-w-md mx-auto w-full">
        <section className="rounded-md bg-light-surface-container-lowest border border-warning p-6 text-center flex flex-col items-center gap-2">
          <span className="material-symbols-outlined text-warning text-[36px]">water_pump</span>
          <h1 className="font-headline text-base font-semibold text-light-on-surface">
            No pump records available for {site?.name || 'this site'}
          </h1>
        </section>
      </main>
    );
  }

  const handleExport = () => {
    downloadExcel(
      `${pump.pumpName}_Performance`,
      ['Date', 'Running Hours', 'Idle Hours', 'Status'],
      pump.weeklyHours.map((w) => [w.date, `${w.run} hrs`, `${w.idle} hrs`, pump.status]),
      {
        reportTitle: `${pump.station} · ${pump.pumpName} (${pump.spec}) Performance`,
        siteScope: `${site.name} (${site.id})`,
        dateRange: '03 Dec – 09 Dec 2026',
        generatedBy: currentUser?.name || site.incharge,
      }
    );
    showToast(`Exported ${pump.pumpName}_Performance.xls`);
  };

  return (
    <main className="p-6 pb-24 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-light-on-surface-variant mb-1">
            <button type="button" onClick={() => navigate('site-dashboard', { siteId: site.id })} className="hover:text-light-primary">
              {site.name}
            </button>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span>Pump Management</span>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span className="font-bold text-light-primary">
              {pump.station} · {pump.pumpName}
            </span>
          </nav>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-headline text-2xl font-semibold text-light-on-surface">
              {pump.station} · {pump.pumpName} ({pump.spec})
            </h1>
            <span
              className={`px-2.5 py-1 rounded-full font-bold text-xs ${
                pump.status === 'Running'
                  ? 'bg-success-container text-on-success-container'
                  : 'bg-critical-container text-on-critical-container'
              }`}
            >
              {pump.status}
            </span>
            {pump.dutyStatus && (
              <span
                className={`px-2.5 py-1 rounded-full font-bold text-xs ${
                  pump.dutyStatus === 'Standby'
                    ? 'bg-slate-200 text-slate-700'
                    : 'bg-accent-container text-on-accent-container'
                }`}
              >
                {pump.dutyStatus}
              </span>
            )}
            <select
              aria-label="Select Pump"
              value={pump.id}
              onChange={(e) => navigate('pump-details', { pumpId: e.target.value })}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1 font-mono text-xs font-semibold"
            >
              {availablePumps.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} · {p.station} {p.pumpName}
                </option>
              ))}
            </select>
          </div>

          <p className="text-xs text-light-on-surface-variant mt-1">
            Assigned Operator: <strong>{pump.operatorCode} · {pump.operatorName}</strong>
            {pump.parentUnit ? ` · Unit: ${pump.parentUnit}` : ''}
            {pump.zone ? ` (${pump.zone})` : ''} · Asset ID:{' '}
            <span className="font-mono font-semibold">{pump.id}</span> · Meter:{' '}
            <span className="font-mono font-semibold">{pump.meterId}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px]">download</span>
          <span className="font-bold text-sm">Download Excel</span>
        </button>
      </div>

      {/* KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-light-on-surface-variant">Running Hours (Today)</p>
          <p className="font-headline text-2xl font-semibold text-light-primary tabular-nums mt-1">
            {pump.runningHoursToday} hrs
          </p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-light-on-surface-variant">Idle Hours (Today)</p>
          <p className="font-headline text-2xl font-semibold text-light-on-surface tabular-nums mt-1">
            {pump.idleHoursToday} hrs
          </p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-light-on-surface-variant">Energy Used (Today)</p>
          <p className="font-headline text-2xl font-semibold text-accent tabular-nums mt-1">
            {pump.energyUsedToday.toLocaleString('en-IN')} kWh
          </p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-light-on-surface-variant">Breakdowns (30d)</p>
          <p
            className={`font-headline text-2xl font-semibold tabular-nums mt-1 ${
              pump.breakdowns30d === 0 ? 'text-success' : 'text-critical'
            }`}
          >
            {pump.breakdowns30d}
          </p>
        </div>
      </section>

      {/* Today's Operator Log & Photo Verification */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              Today&apos;s Pump Operation &amp; Meter Photo Log ({TODAY_ISO})
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Start: <strong className="font-mono">{todayOp?.startTime || 'Not Started'}</strong> · Stop:{' '}
              <strong className="font-mono">{todayOp?.stopTime || (todayOp?.startLocked ? 'Currently Running' : '—')}</strong> · Auto Run:{' '}
              <strong className="font-mono">{todayOp ? `${todayOp.runningHoursAuto} hrs` : `${pump.runningHoursToday} hrs`}</strong>
              {todayOp?.isOvernight ? ' (Overnight)' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('site-dashboard', { siteId: site.id })}
            className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-bold text-light-primary hover:bg-light-surface-container-low"
          >
            Open Site Pump Monitoring →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded border border-light-outline-variant p-3 flex items-center gap-3">
            {todayOp?.flowMeter.photoDataUrl ? (
              <img src={todayOp.flowMeter.photoDataUrl} alt="Flow Meter" className="w-20 h-14 rounded object-cover border border-light-outline-variant shrink-0" />
            ) : (
              <div className="w-20 h-14 rounded border border-dashed border-red-300 bg-red-50 flex items-center justify-center text-red-600 shrink-0">
                <span className="material-symbols-outlined text-[20px]">no_photography</span>
              </div>
            )}
            <div>
              <p className="text-xs font-bold text-light-on-surface-variant">Flow Meter Reading</p>
              <p className="font-mono text-base font-bold text-light-primary">
                {todayOp?.flowMeter.reading !== null && todayOp?.flowMeter.reading !== undefined ? `${todayOp.flowMeter.reading} m³` : 'Not Submitted'}
              </p>
              <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-light-surface-container text-[11px] font-bold">
                {todayOp?.flowMeter.status || 'Not Submitted'}
              </span>
            </div>
          </div>

          <div className="rounded border border-light-outline-variant p-3 flex items-center gap-3">
            {todayOp?.bulkMeter.photoDataUrl ? (
              <img src={todayOp.bulkMeter.photoDataUrl} alt="Bulk Meter" className="w-20 h-14 rounded object-cover border border-light-outline-variant shrink-0" />
            ) : (
              <div className="w-20 h-14 rounded border border-dashed border-red-300 bg-red-50 flex items-center justify-center text-red-600 shrink-0">
                <span className="material-symbols-outlined text-[20px]">no_photography</span>
              </div>
            )}
            <div>
              <p className="text-xs font-bold text-light-on-surface-variant">Bulk Meter Reading</p>
              <p className="font-mono text-base font-bold text-light-primary">
                {todayOp?.bulkMeter.reading !== null && todayOp?.bulkMeter.reading !== undefined ? `${todayOp.bulkMeter.reading} kL` : 'Not Submitted'}
              </p>
              <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-light-surface-container text-[11px] font-bold">
                {todayOp?.bulkMeter.status || 'Not Submitted'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Running vs Idle Chart */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-headline text-base font-semibold text-light-on-surface">
            7-Day Running vs. Idle Hours
          </h2>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-success inline-block" /> Running Hours
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-light-surface-container-highest inline-block" /> Idle Hours
            </span>
          </div>
        </div>

        <svg viewBox="0 0 600 170" className="w-full h-auto" role="img" aria-label="7-day running vs idle hours chart">
          <line x1="30" y1="130" x2="580" y2="130" stroke="#C2C7CD" strokeWidth="1" />
          {pump.weeklyHours.map((day, i) => {
            const baseX = 55 + i * 75;
            const runH = Math.round((day.run / 24) * 115);
            const idleH = Math.round((day.idle / 24) * 115);
            return (
              <g key={day.date}>
                <rect x={baseX} y={130 - runH} width="28" height={runH} rx="3" fill="#15803D" />
                <text x={baseX + 14} y={125 - runH} fontFamily="Source Code Pro, monospace" fontSize="9" fill="#15803D" textAnchor="middle">
                  {day.run}h
                </text>
                <rect x={baseX + 30} y={130 - idleH} width="20" height={idleH} rx="3" fill="#E3E2E4" />
                <text x={baseX + 25} y="150" fontFamily="Mulish, sans-serif" fontSize="11" fill="#42474D" textAnchor="middle">
                  {day.date}
                </text>
              </g>
            );
          })}
        </svg>
      </section>
    </main>
  );
};

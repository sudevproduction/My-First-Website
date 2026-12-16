import React, { useMemo, useState } from 'react';
import { classifyTicketCategory } from './ProblemTrackerBar';
import { usePortal } from '../context/PortalContext';
import { MaintenanceTicket, ProblemCategory, SiteInfo } from '../types';
import {
  downloadFormattedXlsx,
  formatExportTimestamp,
  triggerPrintPDF,
} from '../utils/exportUtils';

const ALL_COMPONENTS: ProblemCategory[] = [
  'OHTs',
  'OHMBR',
  'IPS',
  'Pumps',
  'Motors',
  'Staff',
  'Maintenance',
  'SCADA',
  'Vehicles',
];

type PeriodOption = 'Daily' | 'Weekly' | 'Monthly' | 'Yearly' | 'Custom Date Range';

const MONTHS: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

export function resolveTicketIsoDate(tk: MaintenanceTicket): string {
  if (tk.reportedDate && /^\d{4}-\d{2}-\d{2}$/.test(tk.reportedDate)) {
    return tk.reportedDate;
  }
  const raw = (tk.reportedAt || '').trim();
  const isoMatch = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];

  const dmyMatch = raw.match(/(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})?/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const mon = MONTHS[dmyMatch[2].toLowerCase()] || '12';
    const year = dmyMatch[3] || String(new Date().getFullYear());
    return `${year}-${mon}-${day}`;
  }
  return new Date().toISOString().slice(0, 10);
}

export function getPeriodBounds(
  period: PeriodOption,
  customStart: string,
  customEnd: string
): { start: string; end: string; label: string } {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  if (period === 'Daily') {
    return { start: today, end: today, label: `Daily (${today})` };
  }
  if (period === 'Weekly') {
    const startD = new Date(now);
    startD.setDate(now.getDate() - 6);
    const start = startD.toISOString().slice(0, 10);
    return { start, end: today, label: `Weekly (${start} to ${today})` };
  }
  if (period === 'Monthly') {
    const start = `${today.slice(0, 7)}-01`;
    return { start, end: today, label: `Monthly (${start} to ${today})` };
  }
  if (period === 'Yearly') {
    const start = `${today.slice(0, 4)}-01-01`;
    return { start, end: today, label: `Yearly (${start} to ${today})` };
  }
  const s = customStart || '2020-01-01';
  const e = customEnd || today;
  return {
    start: s <= e ? s : e,
    end: s <= e ? e : s,
    label: `Custom (${s} to ${e})`,
  };
}

export const SiteProblemRegisterSection: React.FC<{ site: SiteInfo }> = ({ site }) => {
  const { state, currentUser, showToast, logSiteExport } = usePortal();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [selectedComponent, setSelectedComponent] = useState<'All Components' | ProblemCategory>('All Components');
  const [period, setPeriod] = useState<PeriodOption>('Monthly');
  const [customStart, setCustomStart] = useState<string>(`${todayIso.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState<string>(todayIso);

  const bounds = useMemo(
    () => getPeriodBounds(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  // Merge existing site tickets dynamically; include any SCADA tickets not yet mirrored
  const unifiedSiteTickets = useMemo(() => {
    const baseTickets = state.tickets.filter((t) => t.siteId === site.id);
    const existingIds = new Set(baseTickets.map((t) => t.id));
    const extraScada: MaintenanceTicket[] = state.scadaTickets
      .filter((st) => st.siteId === site.id && !existingIds.has(st.id))
      .map((st) => ({
        id: st.id,
        siteId: st.siteId,
        siteName: st.siteName,
        equipment: 'SCADA Telemetry & PLC',
        equipmentId: `SCADA-${st.siteId}`,
        categoryTag: 'SCADA' as ProblemCategory,
        priority: st.escalations.length > 0 ? 'Critical' : 'High',
        assignedTech: 'HO SCADA Desk',
        status:
          st.piStatus === 'Resolved & Confirmed'
            ? 'Closed'
            : st.problemSolverStatus === 'Resolved'
            ? 'Resolved'
            : st.piStatus === 'Reopened'
            ? 'Pending Acknowledgement'
            : st.problemSolverStatus === 'Reported'
            ? 'Open'
            : 'In Progress',
        sla: '24 hrs',
        reportedAt: st.createdAt,
        reportedDate: st.date,
        reportedById: st.raisedById,
        reportedByName: st.raisedByName,
        description: st.reason,
        resolutionDate: st.resolvedAt,
        remarks: st.hoRemarks || st.reopenReason || 'SCADA daily status ticket',
      }));
    return [...baseTickets, ...extraScada];
  }, [state.tickets, state.scadaTickets, site.id]);

  const dateFilteredTickets = useMemo(() => {
    return unifiedSiteTickets.filter((tk) => {
      const iso = resolveTicketIsoDate(tk);
      return iso >= bounds.start && iso <= bounds.end;
    });
  }, [unifiedSiteTickets, bounds]);

  const componentSummary = useMemo(() => {
    return ALL_COMPONENTS.map((comp) => {
      const list = dateFilteredTickets.filter((tk) => classifyTicketCategory(tk) === comp);
      const open = list.filter((t) => t.status === 'Open').length;
      const inProgress = list.filter((t) => t.status === 'In Progress').length;
      const pending = list.filter((t) => t.status === 'Pending Acknowledgement').length;
      const resolved = list.filter((t) => t.status === 'Resolved').length;
      const closed = list.filter((t) => t.status === 'Closed' || t.status === 'Resolved').length;
      return {
        component: comp,
        total: list.length,
        open,
        inProgress,
        pending,
        resolved,
        closed,
      };
    });
  }, [dateFilteredTickets]);

  const filteredRows = useMemo(() => {
    return dateFilteredTickets
      .filter((tk) =>
        selectedComponent === 'All Components' ? true : classifyTicketCategory(tk) === selectedComponent
      )
      .map((tk) => ({
        ticket: tk,
        component: classifyTicketCategory(tk),
        reportedDate: resolveTicketIsoDate(tk),
      }));
  }, [dateFilteredTickets, selectedComponent]);

  const totals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => {
        acc.total += 1;
        if (r.ticket.status === 'Open') acc.open += 1;
        else if (r.ticket.status === 'In Progress') acc.inProgress += 1;
        else if (r.ticket.status === 'Pending Acknowledgement') acc.pending += 1;
        else if (r.ticket.status === 'Resolved') acc.resolved += 1;
        else if (r.ticket.status === 'Closed') acc.closed += 1;
        return acc;
      },
      { total: 0, open: 0, inProgress: 0, pending: 0, resolved: 0, closed: 0 }
    );
  }, [filteredRows]);

  const generatedTimestamp = formatExportTimestamp();
  const generatedBy = currentUser?.name || site.incharge;

  const handleDownloadExcel = async () => {
    const headers = [
      'Problem ID',
      'Component',
      'Equipment ID',
      'Description',
      'Priority',
      'Reported By',
      'Reported Date',
      'Assigned To',
      'Status',
      'Resolution Date',
      'Remarks',
    ];
    const rows = filteredRows.map(({ ticket, component, reportedDate }) => [
      ticket.id,
      component,
      ticket.equipmentId || ticket.equipment,
      ticket.description,
      ticket.priority,
      ticket.reportedByName || 'Site Operations',
      reportedDate,
      ticket.assignedTech,
      ticket.status,
      ticket.resolutionDate || (ticket.status === 'Resolved' || ticket.status === 'Closed' ? reportedDate : '—'),
      ticket.remarks || '—',
    ]);
    const summaryRow = [
      `TOTAL (${totals.total})`,
      selectedComponent,
      `Open: ${totals.open}`,
      `In Progress: ${totals.inProgress}`,
      `Pending: ${totals.pending}`,
      `Resolved: ${totals.resolved}`,
      `Closed: ${totals.closed}`,
      '',
      '',
      '',
      '',
    ];

    downloadFormattedXlsx(
      `${site.name.replace(/[^a-z0-9]/gi, '_')}_Problem_Register_${selectedComponent.replace(/\s+/g, '_')}`,
      'Problem Register',
      headers,
      rows,
      {
        reportTitle: 'Site Problem Register Report',
        siteScope: `${site.name} (${site.id})`,
        componentLabel: selectedComponent,
        dateRange: bounds.label,
        generatedBy,
        generatedAt: generatedTimestamp,
      },
      summaryRow
    );

    await logSiteExport({
      siteId: site.id,
      moduleName: 'Problem Register',
      format: 'Excel',
      filterSummary: `${selectedComponent} · ${bounds.label}`,
      rowCount: rows.length,
    });
    showToast(`Downloaded Problem Register Excel (.xlsx) for ${site.name}.`);
  };

  const handleDownloadPdf = async () => {
    await logSiteExport({
      siteId: site.id,
      moduleName: 'Problem Register',
      format: 'PDF',
      filterSummary: `${selectedComponent} · ${bounds.label}`,
      rowCount: filteredRows.length,
    });
    triggerPrintPDF();
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Print-Only Formal Header */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-2">
        <h2 className="text-lg font-bold">CMR Infrastructure Pvt. Ltd. — Site Problem Register Report</h2>
        <p className="text-xs">
          Site: {site.name} ({site.id}) | Component: {selectedComponent} | Date Range: {bounds.label} | Generated:{' '}
          {generatedTimestamp} | Generated By: {generatedBy}
        </p>
      </div>

      {/* Filters & Export Bar */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-wrap items-end justify-between gap-4 no-print">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">
              Component
            </label>
            <select
              aria-label="Filter Problem Register by Component"
              value={selectedComponent}
              onChange={(e) => setSelectedComponent(e.target.value as 'All Components' | ProblemCategory)}
              className="rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-bold"
            >
              <option value="All Components">All Components ({dateFilteredTickets.length})</option>
              {ALL_COMPONENTS.map((comp) => (
                <option key={comp} value={comp}>
                  {comp}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-light-on-surface-variant mb-1">
              Period
            </label>
            <select
              aria-label="Filter Problem Register by Period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as PeriodOption)}
              className="rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-bold"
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
                  From Date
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
                  To Date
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
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container text-xs font-bold"
          >
            <span className="material-symbols-outlined text-[16px]">table_view</span>
            <span>Download Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold"
          >
            <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
            <span>Download PDF</span>
          </button>
        </div>
      </section>

      {/* Component-wise Dynamic Summary Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {componentSummary.map((c) => {
          const activeCount = c.open + c.inProgress + c.pending;
          const isSelected = selectedComponent === c.component;
          return (
            <button
              key={c.component}
              type="button"
              onClick={() =>
                setSelectedComponent((prev) => (prev === c.component ? 'All Components' : c.component))
              }
              className={`text-left rounded-md border p-3.5 transition-colors ${
                isSelected
                  ? 'border-accent bg-accent-container/30'
                  : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-accent'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-light-on-surface">{c.component}</p>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                    activeCount > 0
                      ? 'bg-critical-container text-on-critical-container'
                      : 'bg-success-container text-on-success-container'
                  }`}
                >
                  {c.total}
                </span>
              </div>
              <p className="text-[11px] text-light-on-surface-variant mt-1.5 tabular-nums">
                Open: <strong>{c.open}</strong> · In Prog: <strong>{c.inProgress}</strong> · Pend: <strong>{c.pending}</strong> · Closed: <strong>{c.closed}</strong>
              </p>
            </button>
          );
        })}
      </section>

      {/* Summary Totals Table */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline text-base font-semibold text-light-on-surface">
              Problem Register — {site.name} ({selectedComponent})
            </h3>
            <p className="text-xs text-light-on-surface-variant">
              Showing {filteredRows.length} issue(s) for {bounds.label} · Open: {totals.open} · In Progress: {totals.inProgress} · Pending: {totals.pending} · Resolved/Closed: {totals.resolved + totals.closed}
            </p>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-light-on-surface-variant">
            No data yet
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Problem ID</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Component</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Equipment ID</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Description</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Priority</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Reported By</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Reported Date</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Assigned To</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Status</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Resolution Date</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredRows.map(({ ticket, component, reportedDate }) => (
                  <tr key={ticket.id} className="hover:bg-light-surface-container-low/50">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-light-primary whitespace-nowrap">
                      {ticket.id}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">{component}</td>
                    <td className="px-4 py-3 font-mono text-xs text-light-on-surface-variant whitespace-nowrap">
                      {ticket.equipmentId || ticket.equipment}
                    </td>
                    <td className="px-4 py-3 text-xs max-w-xs">{ticket.description}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          ticket.priority === 'Critical'
                            ? 'bg-critical-container text-on-critical-container'
                            : ticket.priority === 'High'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-light-surface-container text-light-on-surface-variant'
                        }`}
                      >
                        {ticket.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      {ticket.reportedByName || 'Site Operations'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">{reportedDate}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">{ticket.assignedTech}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          ticket.status === 'Resolved' || ticket.status === 'Closed'
                            ? 'bg-success-container text-on-success-container'
                            : ticket.status === 'In Progress'
                            ? 'bg-blue-100 text-blue-800'
                            : ticket.status === 'Pending Acknowledgement'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-critical-container text-on-critical-container'
                        }`}
                      >
                        {ticket.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                      {ticket.resolutionDate ||
                        (ticket.status === 'Resolved' || ticket.status === 'Closed' ? reportedDate : '—')}
                    </td>
                    <td className="px-4 py-3 text-xs text-light-on-surface-variant">
                      {ticket.remarks || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-light-surface-container-low border-t-2 border-light-outline-variant font-bold text-xs">
                <tr>
                  <td className="px-4 py-3" colSpan={3}>
                    TOTAL ISSUES: {totals.total}
                  </td>
                  <td className="px-4 py-3" colSpan={8}>
                    Open: {totals.open} · In Progress: {totals.inProgress} · Pending: {totals.pending} · Resolved:{' '}
                    {totals.resolved} · Closed: {totals.closed}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

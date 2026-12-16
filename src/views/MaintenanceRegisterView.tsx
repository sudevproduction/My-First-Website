import React, { useEffect, useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { MaintenanceTicket } from '../types';
import { downloadExcel } from '../utils/exportUtils';

export const MaintenanceRegisterView: React.FC = () => {
  const {
    state,
    currentUser,
    globalSearch,
    clearSelectedTicket,
    reportBreakdown,
    updateTicketStatus,
    showToast,
  } = usePortal();
  const [statusFilter, setStatusFilter] = useState<'All' | MaintenanceTicket['status']>('All');
  const [showModal, setShowModal] = useState(false);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);

  const isSiteScoped = Boolean(currentUser?.siteId);
  const [siteId, setSiteId] = useState(currentUser?.siteId || state.selectedSiteId || 'SITE-05');
  const [equipment, setEquipment] = useState('');
  const [priority, setPriority] = useState<MaintenanceTicket['priority']>('High');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!state.selectedTicketId) return;
    setStatusFilter('All');
    setActiveTicketId(state.selectedTicketId);
  }, [state.selectedTicketId]);

  const scopedTickets = useMemo(() => {
    if (isSiteScoped && currentUser?.siteId) {
      return state.tickets.filter((tk) => tk.siteId === currentUser.siteId);
    }
    return state.tickets;
  }, [state.tickets, isSiteScoped, currentUser?.siteId]);

  const filteredTickets = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return scopedTickets.filter((tk) => {
      const ms = statusFilter === 'All' || tk.status === statusFilter;
      const mq =
        !q ||
        tk.id.toLowerCase().includes(q) ||
        tk.siteName.toLowerCase().includes(q) ||
        tk.equipment.toLowerCase().includes(q) ||
        tk.assignedTech.toLowerCase().includes(q);
      return ms && mq;
    });
  }, [scopedTickets, statusFilter, globalSearch]);

  const activeTicket = useMemo(
    () => (activeTicketId ? scopedTickets.find((t) => t.id === activeTicketId) || null : null),
    [scopedTickets, activeTicketId]
  );

  const openCount = scopedTickets.filter((t) => t.status === 'Open').length;
  const pendingAckCount = scopedTickets.filter((t) => t.status === 'Pending Acknowledgement').length;
  const inProgressCount = scopedTickets.filter((t) => t.status === 'In Progress').length;
  const overdueCount = scopedTickets.filter((t) => t.sla.toLowerCase().includes('overdue')).length;
  const resolvedCount = scopedTickets.filter((t) => t.status === 'Resolved' || t.status === 'Closed').length;

  const activeSites = state.sites.filter((s) => !s.archived);
  const siteScopeLabel =
    isSiteScoped && currentUser?.siteId
      ? activeSites.find((s) => s.id === currentUser.siteId)?.name || currentUser.siteId
      : `All ${activeSites.length} Sites`;

  const handleExport = () => {
    downloadExcel(
      'Maintenance_Breakdown_Register',
      ['Complaint ID', 'Site', 'Equipment', 'Priority', 'Assigned Tech', 'Status', 'SLA', 'Description'],
      filteredTickets.map((t) => [t.id, t.siteName, t.equipment, t.priority, t.assignedTech, t.status, t.sla, t.description]),
      {
        reportTitle: 'Maintenance & Breakdown Register',
        siteScope: siteScopeLabel,
        dateRange: 'December 2026',
        generatedBy: currentUser?.name || 'O&M Head',
      }
    );
    showToast('Exported Maintenance_Breakdown_Register.xls');
  };

  const handleSubmitTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipment.trim()) return;
    reportBreakdown(siteId, equipment.trim(), priority, description.trim() || 'Reported from Maintenance Register.');
    setEquipment('');
    setDescription('');
    setShowModal(false);
  };

  return (
    <main className="p-6 pb-24 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl font-semibold text-light-on-surface">
            Maintenance &amp; Breakdown Register
          </h1>
          <p className="text-xs text-light-on-surface-variant mt-0.5">
            Track pump, motor, and flow meter complaints with overdue SLA alerts
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span className="font-bold text-sm">Log Breakdown</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span className="font-bold text-sm">Download Excel</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-critical">Open Breakdowns</p>
          <p className="font-headline text-2xl font-semibold text-critical tabular-nums mt-1">{openCount}</p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-amber-700">Pending Acknowledgement</p>
          <p className="font-headline text-2xl font-semibold text-amber-700 tabular-nums mt-1">{pendingAckCount}</p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-warning">In Progress</p>
          <p className="font-headline text-2xl font-semibold text-warning tabular-nums mt-1">{inProgressCount}</p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-critical">Overdue Alerts</p>
          <p className="font-headline text-2xl font-semibold text-critical tabular-nums mt-1">{overdueCount}</p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-success">Resolved / Closed</p>
          <p className="font-headline text-2xl font-semibold text-success tabular-nums mt-1">{resolvedCount}</p>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(['All', 'Open', 'Pending Acknowledgement', 'In Progress', 'Resolved', 'Closed'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
              statusFilter === st
                ? 'bg-light-primary text-light-on-primary'
                : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Table */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Complaint ID</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Site &amp; Equipment</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Priority</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Assigned Tech</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Status</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">SLA</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredTickets.map((t) => {
                const isSelected = activeTicketId === t.id;
                return (
                <tr
                  key={t.id}
                  onClick={() => setActiveTicketId(t.id)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-accent-container/40 ring-1 ring-inset ring-accent' : 'hover:bg-light-surface-container-low'
                  }`}
                >
                  <td className="px-4 py-3 font-mono text-[13px] font-semibold text-light-primary">{t.id}</td>
                  <td className="px-4 py-3">
                    <p className="text-sm font-semibold">{t.siteName} · {t.equipment}</p>
                    <p className="text-xs text-light-on-surface-variant">{t.description}</p>
                    <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                      {t.reportedAt}{t.reportedByName ? ` · By ${t.reportedByName}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${
                        t.priority === 'Critical'
                          ? 'bg-critical-container text-on-critical-container'
                          : t.priority === 'High'
                          ? 'bg-warning-container text-on-warning-container'
                          : t.priority === 'Medium'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-accent-container text-on-accent-container'
                      }`}
                    >
                      {t.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[13px]">{t.assignedTech}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${
                        t.status === 'Open'
                          ? 'bg-critical-container text-on-critical-container'
                          : t.status === 'Pending Acknowledgement'
                          ? 'bg-amber-100 text-amber-800'
                          : t.status === 'In Progress'
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-success-container text-on-success-container'
                      }`}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td
                    className={`px-4 py-3 font-bold text-xs ${
                      t.sla.includes('Overdue')
                        ? 'text-critical'
                        : t.status === 'Resolved' || t.status === 'Closed'
                        ? 'text-success'
                        : 'text-warning'
                    }`}
                  >
                    {t.sla}
                  </td>
                    <td className="px-4 py-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-2">
                      {t.status === 'Open' && (
                        <>
                          <button
                            type="button"
                            onClick={() => updateTicketStatus(t.id, 'Pending Acknowledgement')}
                            className="text-xs font-bold text-amber-700 hover:underline"
                          >
                            Acknowledge
                          </button>
                          <button
                            type="button"
                            onClick={() => updateTicketStatus(t.id, 'In Progress')}
                            className="text-xs font-bold text-accent hover:underline"
                          >
                            Start Work
                          </button>
                        </>
                      )}
                      {t.status === 'Pending Acknowledgement' && (
                        <button
                          type="button"
                          onClick={() => updateTicketStatus(t.id, 'In Progress')}
                          className="text-xs font-bold text-accent hover:underline"
                        >
                          Start Work
                        </button>
                      )}
                      {t.status === 'In Progress' && (
                        <button
                          type="button"
                          onClick={() => updateTicketStatus(t.id, 'Resolved')}
                          className="text-xs font-bold text-success hover:underline"
                        >
                          Mark Resolved
                        </button>
                      )}
                      {t.status === 'Resolved' && (
                        <button
                          type="button"
                          onClick={() => updateTicketStatus(t.id, 'Closed')}
                          className="text-xs font-bold text-light-primary hover:underline"
                        >
                          Close Ticket
                        </button>
                      )}
                      {t.status === 'Closed' && (
                        <span className="text-xs text-light-on-surface-variant">Closed</span>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Log Breakdown Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">Log Equipment Breakdown</h2>
              <button type="button" onClick={() => setShowModal(false)}>
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleSubmitTicket} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Site</label>
                <select
                  value={isSiteScoped && currentUser?.siteId ? currentUser.siteId : siteId}
                  disabled={isSiteScoped}
                  onChange={(e) => setSiteId(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm disabled:opacity-75"
                >
                  {(isSiteScoped && currentUser?.siteId
                    ? activeSites.filter((s) => s.id === currentUser.siteId)
                    : activeSites
                  ).map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Equipment / Asset</label>
                <input
                  type="text"
                  required
                  value={equipment}
                  onChange={(e) => setEquipment(e.target.value)}
                  placeholder="e.g. IPS-01 Pump-01"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as MaintenanceTicket['priority'])}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                  <option value="Normal">Normal</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Fault Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe fault or alarm..."
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-critical text-on-critical text-xs font-bold">
                  Submit Complaint
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Selected Problem Detail & Action Modal */}
      {activeTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-bold text-light-primary">{activeTicket.id}</p>
                <h2 className="font-headline text-base font-bold text-light-on-surface">
                  {activeTicket.siteName} · {activeTicket.equipment}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTicketId(null);
                  clearSelectedTicket();
                }}
                className="p-1 rounded hover:bg-light-surface-container"
                aria-label="Close ticket detail"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-light-surface-container-low p-3 rounded border border-light-outline-variant">
                <div>
                  <p className="text-light-on-surface-variant">Priority</p>
                  <p className="font-bold text-light-on-surface mt-0.5">{activeTicket.priority}</p>
                </div>
                <div>
                  <p className="text-light-on-surface-variant">Current Status</p>
                  <p className="font-bold text-light-primary mt-0.5">{activeTicket.status}</p>
                </div>
                <div>
                  <p className="text-light-on-surface-variant">SLA Window</p>
                  <p className="font-bold text-critical mt-0.5">{activeTicket.sla}</p>
                </div>
                <div>
                  <p className="text-light-on-surface-variant">Assigned Tech</p>
                  <p className="font-mono font-bold mt-0.5">{activeTicket.assignedTech}</p>
                </div>
                <div>
                  <p className="text-light-on-surface-variant">Reported At</p>
                  <p className="font-mono mt-0.5">{activeTicket.reportedAt}</p>
                </div>
                <div>
                  <p className="text-light-on-surface-variant">Reported By</p>
                  <p className="font-semibold mt-0.5">{activeTicket.reportedByName || 'Site Operations'}</p>
                </div>
              </div>
              <div>
                <p className="font-bold text-light-on-surface-variant mb-1">Fault / Problem Description</p>
                <p className="text-sm text-light-on-surface leading-relaxed bg-light-surface-container-low/60 p-3 rounded border border-light-outline-variant">
                  {activeTicket.description}
                </p>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {activeTicket.status === 'Open' && (
                  <button
                    type="button"
                    onClick={() => updateTicketStatus(activeTicket.id, 'Pending Acknowledgement')}
                    className="px-3 py-1.5 rounded bg-warning text-on-warning text-xs font-bold"
                  >
                    Acknowledge
                  </button>
                )}
                {(activeTicket.status === 'Open' || activeTicket.status === 'Pending Acknowledgement') && (
                  <button
                    type="button"
                    onClick={() => updateTicketStatus(activeTicket.id, 'In Progress')}
                    className="px-3 py-1.5 rounded bg-accent text-on-accent text-xs font-bold"
                  >
                    Start Work
                  </button>
                )}
                {activeTicket.status === 'In Progress' && (
                  <button
                    type="button"
                    onClick={() => updateTicketStatus(activeTicket.id, 'Resolved')}
                    className="px-3 py-1.5 rounded bg-success text-on-success text-xs font-bold"
                  >
                    Mark Resolved
                  </button>
                )}
                {activeTicket.status === 'Resolved' && (
                  <button
                    type="button"
                    onClick={() => updateTicketStatus(activeTicket.id, 'Closed')}
                    className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold"
                  >
                    Close Ticket
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTicketId(null);
                  clearSelectedTicket();
                }}
                className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold text-light-on-surface"
              >
                View All Problems
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

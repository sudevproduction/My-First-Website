import React, { useEffect, useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { MaintenanceTicket, ProblemCategory } from '../types';
import {
  PROBLEM_CATEGORIES,
  classifyTicketCategory,
  getProblemCategoryLabel,
  getSiteCategoryOpenCount,
  isTicketOpen,
} from '../components/ProblemTrackerBar';

export const SiteProblemTrackerView: React.FC = () => {
  const { state, currentUser, navigate, clearSelectedTicket, reportBreakdown, updateTicketStatus } = usePortal();

  const isAuthorizedRole =
    currentUser?.role === 'MD' ||
    currentUser?.role === 'CEO' ||
    currentUser?.role === 'OMH' ||
    currentUser?.role === 'HO' ||
    currentUser?.role === 'PI';

  const targetSiteId =
    currentUser?.role === 'PI' && currentUser.siteId
      ? state.selectedSiteId || currentUser.siteId
      : state.selectedSiteId || 'SITE-05';

  const piCrossSiteBlocked =
    currentUser?.role === 'PI' && Boolean(currentUser.siteId) && targetSiteId !== currentUser.siteId;

  const site = state.sites.find((s) => s.id === targetSiteId) || state.sites[0];
  const activeCategory: ProblemCategory | 'Maintenance' = state.selectedProblemCategory || 'Maintenance';

  const [statusFilter, setStatusFilter] = useState<'All' | 'Open Only' | 'Resolved/Closed'>('All');
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [showLogModal, setShowLogModal] = useState(false);
  const [formCategory, setFormCategory] = useState<ProblemCategory>(
    activeCategory === 'Maintenance' ? 'IPS' : activeCategory
  );
  const [formEquipment, setFormEquipment] = useState('');
  const [formPriority, setFormPriority] = useState<MaintenanceTicket['priority']>('High');
  const [formDesc, setFormDesc] = useState('');

  useEffect(() => {
    if (!state.selectedTicketId) return;
    setStatusFilter('All');
    setActiveTicketId(state.selectedTicketId);
  }, [state.selectedTicketId]);

  const filteredTickets = useMemo(() => {
    return state.tickets.filter((t) => {
      if (t.siteId !== site?.id) return false;
      if (activeCategory !== 'Maintenance' && classifyTicketCategory(t) !== activeCategory) return false;
      if (statusFilter === 'Open Only' && !isTicketOpen(t)) return false;
      if (statusFilter === 'Resolved/Closed' && isTicketOpen(t)) return false;
      return true;
    });
  }, [state.tickets, site?.id, activeCategory, statusFilter]);

  const activeTicket = useMemo(
    () => (activeTicketId ? state.tickets.find((t) => t.id === activeTicketId) || null : null),
    [state.tickets, activeTicketId]
  );

  const activeScadaTicket = useMemo(
    () =>
      !activeTicket && activeTicketId
        ? state.scadaTickets.find((st) => st.id === activeTicketId) || null
        : null,
    [activeTicket, activeTicketId, state.scadaTickets]
  );

  if (!isAuthorizedRole || piCrossSiteBlocked) {
    return (
      <div className="bg-white border border-red-200 rounded-md p-8 text-center max-w-xl mx-auto mt-8">
        <span className="material-symbols-outlined text-4xl text-red-600 mb-2">gpp_bad</span>
        <h2 className="text-lg font-bold text-slate-900">Access Denied</h2>
        <p className="text-sm text-slate-600 mt-1">
          {piCrossSiteBlocked
            ? 'Plant Incharges can only view and manage problem trackers for their own assigned site.'
            : 'You do not have permission to view Site Problem & Maintenance Trackers.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('site-dashboard', { siteId: currentUser?.siteId || 'SITE-05' })}
          className="mt-4 px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded hover:bg-slate-800"
        >
          Return to Authorized Workspace
        </button>
      </div>
    );
  }

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formEquipment.trim() || !formDesc.trim() || !site) return;
    reportBreakdown(site.id, formEquipment.trim(), formPriority, formDesc.trim(), formCategory);
    setFormEquipment('');
    setFormDesc('');
    setShowLogModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-md px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => navigate('site-dashboard', { siteId: site.id })}
              className="hover:text-sky-700 font-semibold flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">arrow_back</span>
              {site?.name} Overview
            </button>
            <span>/</span>
            <span className="font-semibold text-slate-700">{getProblemCategoryLabel(activeCategory)}</span>
          </div>
          <h1 className="text-lg font-bold text-slate-900 mt-1">
            {site?.name} · {getProblemCategoryLabel(activeCategory)} Problem Tracker
          </h1>
          <p className="text-xs text-slate-500">
            Site-scoped open defects, asset breakdowns, and maintenance resolution tracking · Incharge: {site?.incharge}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | 'Open Only' | 'Resolved/Closed')}
            className="text-xs font-semibold border border-slate-300 rounded px-3 py-2 bg-white text-slate-700"
          >
            <option value="All">All Statuses</option>
            <option value="Open Only">Open Problems Only</option>
            <option value="Resolved/Closed">Resolved / Closed</option>
          </select>
          <button
            type="button"
            onClick={() => {
              setFormCategory(activeCategory === 'Maintenance' ? 'IPS' : activeCategory);
              setShowLogModal(true);
            }}
            className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">add_circle</span>
            Log Site Problem
          </button>
        </div>
      </div>

      {/* Category Switcher Pills (Green = 0 open, Red = >0 open) */}
      <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-wrap items-center gap-2">
        {PROBLEM_CATEGORIES.map((cat) => {
          const openCount = getSiteCategoryOpenCount(state.tickets, site.id, cat);
          const hasProblem = openCount > 0;
          const isActive = activeCategory === cat;
          const label = getProblemCategoryLabel(cat);
          return (
            <button
              key={cat}
              type="button"
              onClick={() => navigate('problem-tracker', { siteId: site.id, problemCategory: cat })}
              className={`px-3 py-1.5 rounded border text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                hasProblem
                  ? isActive
                    ? 'bg-red-600 border-red-700 text-white'
                    : 'bg-red-50 border-red-300 text-red-800 hover:bg-red-100'
                  : isActive
                  ? 'bg-emerald-600 border-emerald-700 text-white'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isActive ? 'bg-white' : hasProblem ? 'bg-red-600' : 'bg-emerald-600'
                }`}
              />
              <span>
                {label}
                {hasProblem ? ` – ${openCount}` : ' (0)'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tickets Table */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            {getProblemCategoryLabel(activeCategory)} Tickets ({filteredTickets.length})
          </span>
          <span className="text-xs text-slate-500">
            Open: <strong className="text-red-700">{filteredTickets.filter(isTicketOpen).length}</strong> · Resolved/Closed:{' '}
            <strong className="text-emerald-700">{filteredTickets.filter((t) => !isTicketOpen(t)).length}</strong>
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-2.5 px-3">Ticket ID</th>
                <th className="py-2.5 px-3">Equipment / Category</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3">Priority</th>
                <th className="py-2.5 px-3">Reported By</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Assigned Technician</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No {statusFilter === 'Open Only' ? 'open ' : ''}problems recorded under{' '}
                    <strong>{getProblemCategoryLabel(activeCategory)}</strong> for {site?.name}.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((t) => {
                  const cat = classifyTicketCategory(t);
                  const open = isTicketOpen(t);
                  const isHighlighted = activeTicketId === t.id;
                  return (
                    <tr
                      key={t.id}
                      onClick={() => setActiveTicketId(t.id)}
                      className={`cursor-pointer ${
                        isHighlighted ? 'bg-sky-50 ring-1 ring-inset ring-sky-500' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{t.id}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800">{t.equipment}</div>
                        <span className="inline-block mt-0.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {cat}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 max-w-xs">{t.description}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-bold text-[10px] uppercase ${
                            t.priority === 'Critical'
                              ? 'bg-red-100 text-red-800'
                              : t.priority === 'High'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {t.priority}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{t.reportedByName || 'Site Operations'}</td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{t.reportedDate || t.reportedAt}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{t.assignedTech}</td>
                      <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={t.status}
                          onChange={(e) => updateTicketStatus(t.id, e.target.value as MaintenanceTicket['status'])}
                          className={`text-[11px] font-bold rounded border px-2 py-1 ${
                            open
                              ? 'bg-red-50 border-red-200 text-red-800'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          }`}
                        >
                          <option value="Open">Open</option>
                          <option value="Pending Acknowledgement">Pending Acknowledgement</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Resolved">Resolved</option>
                          <option value="Closed">Closed</option>
                        </select>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Log Site Problem Modal */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleLogSubmit}
            className="bg-white rounded-md border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Log Site Problem · {site?.name}
              </h3>
              <button
                type="button"
                onClick={() => setShowLogModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Problem Category</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as ProblemCategory)}
                  className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                >
                  <option value="OHTs">OHTs</option>
                  <option value="OHMBR">OHMBR</option>
                  <option value="IPS">IPS</option>
                  <option value="Pumps">Pumps</option>
                  <option value="Motors">Motors</option>
                  <option value="Staff">Staff</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Equipment / Asset / Staff Unit</label>
                <input
                  type="text"
                  required
                  value={formEquipment}
                  onChange={(e) => setFormEquipment(e.target.value)}
                  placeholder="e.g. OHT-04 Valve, IPS-01 Pump-02, Motor-01"
                  className="w-full border border-slate-300 rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                <select
                  value={formPriority}
                  onChange={(e) => setFormPriority(e.target.value as MaintenanceTicket['priority'])}
                  className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Normal">Normal</option>
                  <option value="Low">Low</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Issue Description</label>
                <textarea
                  required
                  rows={3}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Describe the defect or operational issue..."
                  className="w-full border border-slate-300 rounded px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowLogModal(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white rounded"
              >
                Create Problem Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Selected Problem Detail Modal (MaintenanceTicket or SCADA Ticket) */}
      {(activeTicket || activeScadaTicket) && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-md border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-bold text-sky-700">
                  {activeTicket ? activeTicket.id : activeScadaTicket!.id}
                </p>
                <h3 className="text-sm font-bold text-slate-900">
                  {activeTicket
                    ? `${activeTicket.siteName} · ${activeTicket.equipment}`
                    : `${site?.name} · SCADA Control System Alert`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTicketId(null);
                  clearSelectedTicket();
                }}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close problem modal"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {activeTicket ? (
              <div className="p-5 space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded border border-slate-200">
                  <div>
                    <p className="text-slate-500">Category</p>
                    <p className="font-bold text-slate-900 mt-0.5">{classifyTicketCategory(activeTicket)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Priority</p>
                    <p className="font-bold text-red-700 mt-0.5">{activeTicket.priority}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Status</p>
                    <p className="font-bold text-slate-900 mt-0.5">{activeTicket.status}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Assigned Tech</p>
                    <p className="font-mono font-bold text-slate-800 mt-0.5">{activeTicket.assignedTech}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Reported Date</p>
                    <p className="font-mono text-slate-700 mt-0.5">{activeTicket.reportedDate || activeTicket.reportedAt}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Reported By</p>
                    <p className="font-semibold text-slate-800 mt-0.5">{activeTicket.reportedByName || 'Site Operations'}</p>
                  </div>
                </div>
                <div>
                  <p className="font-bold text-slate-600 mb-1">Problem Description</p>
                  <p className="text-sm text-slate-800 bg-slate-50 p-3 rounded border border-slate-200 leading-relaxed">
                    {activeTicket.description}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <select
                    value={activeTicket.status}
                    onChange={(e) =>
                      updateTicketStatus(activeTicket.id, e.target.value as MaintenanceTicket['status'])
                    }
                    className="text-xs font-bold rounded border border-slate-300 px-3 py-1.5 bg-white"
                  >
                    <option value="Open">Open</option>
                    <option value="Pending Acknowledgement">Pending Acknowledgement</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTicketId(null);
                      clearSelectedTicket();
                    }}
                    className="px-3.5 py-1.5 rounded bg-slate-900 text-white text-xs font-bold"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-5 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded border border-slate-200">
                  <div>
                    <p className="text-slate-500">Status</p>
                    <p className="font-bold text-red-700 mt-0.5">{activeScadaTicket!.piStatus}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Solver Status</p>
                    <p className="font-bold text-slate-900 mt-0.5">{activeScadaTicket!.problemSolverStatus}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Reported On</p>
                    <p className="font-mono mt-0.5">{activeScadaTicket!.date}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Reported By</p>
                    <p className="font-semibold mt-0.5">{activeScadaTicket!.raisedByName}</p>
                  </div>
                </div>
                <div>
                  <p className="font-bold text-slate-600 mb-1">SCADA Issue Reason</p>
                  <p className="text-sm text-slate-800 bg-slate-50 p-3 rounded border border-slate-200">
                    {activeScadaTicket!.reason}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      clearSelectedTicket();
                      navigate('site-dashboard', { siteId: activeScadaTicket!.siteId, siteTab: 'SCADA' });
                    }}
                    className="px-3.5 py-1.5 rounded bg-sky-600 text-white text-xs font-bold"
                  >
                    Open Site SCADA Panel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTicketId(null);
                      clearSelectedTicket();
                    }}
                    className="px-3.5 py-1.5 rounded border border-slate-300 text-xs font-bold text-slate-700"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

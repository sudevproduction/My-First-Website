import React, { useMemo, useState } from 'react';
import { ProblemTrackerBar } from '../components/ProblemTrackerBar';
import { PumpMonitoringSection } from '../components/PumpMonitoringSection';
import { usePortal } from '../context/PortalContext';
import { SiteInfo } from '../types';
import { downloadExcel } from '../utils/exportUtils';
import { t } from '../utils/i18n';

function statusBadgeClasses(type: SiteInfo['statusType']) {
  if (type === 'success') return 'bg-success-container text-on-success-container';
  if (type === 'warning') return 'bg-warning-container text-on-warning-container';
  return 'bg-critical-container text-on-critical-container';
}

export const OmHeadDashboardView: React.FC = () => {
  const {
    state,
    currentUser,
    canManageOrgAssets,
    globalSearch,
    navigate,
    addSite,
    updateSite,
    archiveOrDeleteSite,
    showToast,
  } = usePortal();

  const [activeGroup, setActiveGroup] = useState<'all' | 'Rewa' | 'Independent'>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSite, setEditingSite] = useState<SiteInfo | null>(null);
  const [confirmDeleteSite, setConfirmDeleteSite] = useState<SiteInfo | null>(null);

  // Add Site state
  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState<'Rewa' | 'Independent'>('Independent');
  const [newCap, setNewCap] = useState('8.5 MLD');
  const [newCapMld, setNewCapMld] = useState('8.5');
  const [newIncharge, setNewIncharge] = useState('');
  const [newStaff, setNewStaff] = useState('38');

  // Edit Site state
  const [editName, setEditName] = useState('');
  const [editGroup, setEditGroup] = useState<'Rewa' | 'Independent'>('Independent');
  const [editCap, setEditCap] = useState('');
  const [editCapMld, setEditCapMld] = useState('');
  const [editIncharge, setEditIncharge] = useState('');
  const [editStatus, setEditStatus] = useState<SiteInfo['status']>('Running');

  const activeSites = useMemo(() => state.sites.filter((s) => !s.archived), [state.sites]);

  const filteredSites = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return activeSites.filter((s) => {
      const matchGroup = activeGroup === 'all' || s.group === activeGroup;
      const matchQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.incharge.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.cap.toLowerCase().includes(q);
      return matchGroup && matchQuery;
    });
  }, [activeSites, activeGroup, globalSearch]);

  // Dynamically computed totals from DB
  const totalSites = activeSites.length;
  const activeSiteIds = new Set(activeSites.map((s) => s.id));
  const activeAssets = state.assets.filter(
    (a) => !a.archived && a.status !== 'Archived' && activeSiteIds.has(a.siteId)
  );
  const activeEmployees = state.employees.filter(
    (e) => e.status !== 'Archived' && activeSiteIds.has(e.siteId)
  );

  const totalIps = activeAssets.filter((a) => a.category === 'IPS').length;
  const totalOhmbr = activeAssets.filter((a) => a.category === 'OHMBR').length;
  const totalOhts = activeAssets.filter((a) => a.category === 'OHT').length;
  const totalStaff = activeEmployees.length;
  const totalIncharges = activeEmployees.filter((e) => e.category === 'Plant Incharge').length;

  const totalCapMld = activeSites.reduce((acc, s) => acc + s.capMld, 0);
  const totalSubmittedOhts = activeSites.reduce((acc, s) => acc + Math.min(s.ohtSubmitted, s.ohtCount), 0);
  const totalPumps = activeSites.reduce((acc, s) => acc + s.pumpsCount, 0);
  const totalMotors = activeSites.reduce((acc, s) => acc + s.motorsCount, 0);
  const totalKwh = activeSites.reduce((acc, s) => acc + s.kwhNum, 0);
  const pendingReports = Math.max(0, totalOhts - totalSubmittedOhts);
  const openTickets = state.tickets.filter(
    (tk) => tk.status !== 'Resolved' && tk.status !== 'Closed' && activeSiteIds.has(tk.siteId)
  ).length;
  const criticalBreakdowns = state.tickets.filter(
    (tk) =>
      tk.status !== 'Resolved' &&
      tk.status !== 'Closed' &&
      tk.priority === 'Critical' &&
      activeSiteIds.has(tk.siteId)
  ).length;
  const activeOmhUsers = useMemo(
    () => state.users.filter((u) => u.role === 'OMH' && u.status === 'Active'),
    [state.users]
  );
  const runningPumps = Math.max(0, totalPumps - openTickets);
  const submittedPct = totalOhts > 0 ? ((totalSubmittedOhts / totalOhts) * 100).toFixed(1) : '0.0';

  const handleDownloadSummary = () => {
    downloadExcel(
      'CMR_All_Sites_Summary_Dec2026',
      ['Site ID', 'Site Name', 'Group', 'Plant Capacity', 'Plant Incharge', 'OHTs', 'OHMBR', 'IPS', 'Employees', 'Electricity Today', 'Status'],
      filteredSites.map((s) => [
        s.id,
        s.name,
        s.group,
        s.cap,
        s.incharge,
        s.ohtCount,
        s.ohmbrCount,
        s.ipsCount,
        s.staff,
        s.kwh,
        s.status,
      ]),
      {
        reportTitle: 'Organisation-Wide O&M Site Summary',
        siteScope: `${totalSites} Operational Sites`,
        dateRange: '09 Dec 2026',
        generatedBy: currentUser?.name || 'J. Satish K Rao',
      },
      [
        'TOTAL',
        `${filteredSites.length} Sites`,
        '—',
        `${totalCapMld.toFixed(2)} MLD`,
        `${totalIncharges} Plant Incharges`,
        totalOhts,
        totalOhmbr,
        totalIps,
        totalStaff,
        `${totalKwh.toLocaleString('en-IN')} kWh`,
        'Active',
      ]
    );
    showToast('Downloaded CMR_All_Sites_Summary_Dec2026.xls');
  };

  const handleAddSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newIncharge.trim()) return;
    const capNum = parseFloat(newCapMld) || 5.0;
    await addSite({
      name: newName.trim(),
      group: newGroup,
      cap: newCap.trim() || `${capNum} MLD`,
      capMld: capNum,
      incharge: newIncharge.trim(),
      staff: parseInt(newStaff, 10) || 36,
    });
    setShowAddModal(false);
    setNewName('');
    setNewIncharge('');
  };

  const openEditModal = (site: SiteInfo) => {
    setEditingSite(site);
    setEditName(site.name);
    setEditGroup(site.group);
    setEditCap(site.cap);
    setEditCapMld(String(site.capMld));
    setEditIncharge(site.incharge);
    setEditStatus(site.status);
  };

  const handleEditSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSite || !editName.trim() || !editIncharge.trim()) return;
    await updateSite(editingSite.id, {
      name: editName.trim(),
      group: editGroup,
      cap: editCap.trim() || `${editCapMld} MLD`,
      capMld: parseFloat(editCapMld) || editingSite.capMld,
      incharge: editIncharge.trim(),
      status: editStatus,
      statusType:
        editStatus === 'Breakdown' ? 'critical' : editStatus === 'Pending' ? 'warning' : 'success',
    });
    setEditingSite(null);
  };

  const rewaCount = activeSites.filter((s) => s.group === 'Rewa').length;
  const indCount = activeSites.filter((s) => s.group === 'Independent').length;
  const maxCap = Math.max(...activeSites.map((s) => s.capMld), 68.5);

  return (
    <main className="p-6 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
      {/* Breadcrumb & Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-light-on-surface-variant mb-1">
            <span className="font-bold text-light-primary">Dashboard</span>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span>{t(state.lang, 'breadcrumb-sites')}</span>
          </nav>
          <h1 className="font-headline text-2xl font-semibold text-light-on-surface">
            {t(state.lang, 'page-title')}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <span className="text-xs text-light-on-surface-variant">
              Welcome, <strong className="text-light-primary">{currentUser?.name}</strong> ({currentUser?.roleLabel || 'MD'}) · {currentUser?.username || currentUser?.id}
            </span>
            {activeOmhUsers.length === 0 && (
              <span className="px-2 py-0.5 rounded bg-light-surface-container border border-light-outline-variant text-[11px] font-bold text-light-on-surface-variant">
                O&amp;M Head Slot: No user assigned
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadSummary}
            className="inline-flex items-center gap-2 px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
            <span className="font-bold text-sm">Download Excel</span>
          </button>
          {canManageOrgAssets && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
              <span className="font-bold text-sm">Add New Site</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Strip */}
      <section aria-label="Organisation Summary KPIs" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 items-stretch">
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs text-light-on-surface-variant">Total Sites</span>
            <span className="material-symbols-outlined text-[20px] text-accent">location_city</span>
          </div>
          <p className="font-headline text-2xl font-semibold text-light-on-surface tabular-nums">{totalSites}</p>
          <p className="text-xs text-light-on-surface-variant">
            {totalIncharges} Plant Incharges (2 at Kuthuliya)
          </p>
        </article>

        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs text-light-on-surface-variant">IPS / OHMBR</span>
            <span className="material-symbols-outlined text-[20px] text-light-primary">water_pump</span>
          </div>
          <p className="font-headline text-2xl font-semibold text-light-on-surface tabular-nums">
            {totalIps} / {totalOhmbr}
          </p>
          <p className="text-xs text-light-on-surface-variant">
            {totalIps} IPS · {totalOhmbr} OHMBRs active
          </p>
        </article>

        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs text-light-on-surface-variant">Total OHTs &amp; Staff</span>
            <span className="material-symbols-outlined text-[20px] text-success">water_drop</span>
          </div>
          <p className="font-headline text-2xl font-semibold text-light-on-surface tabular-nums">{totalOhts}</p>
          <p className="text-xs text-light-on-surface-variant">
            {totalStaff} Employees · {totalCapMld.toFixed(2)} MLD
          </p>
        </article>

        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs text-light-on-surface-variant">Pending Reports</span>
            <span className="material-symbols-outlined text-[20px] text-warning">pending_actions</span>
          </div>
          <p className="font-headline text-2xl font-semibold text-warning tabular-nums">{pendingReports}</p>
          <p className="text-xs text-light-on-surface-variant">Morning shift OHT readings</p>
        </article>

        <article
          onClick={() => navigate('maintenance')}
          className="cursor-pointer rounded-md bg-light-surface-container-lowest border border-light-outline-variant hover:border-critical p-4 flex flex-col justify-between gap-2 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="font-bold text-xs text-light-on-surface-variant">Maintenance Issues</span>
            <span className="material-symbols-outlined text-[20px] text-critical">warning</span>
          </div>
          <p className="font-headline text-2xl font-semibold text-critical tabular-nums">{openTickets}</p>
          <p className="text-xs text-light-on-surface-variant">
            {criticalBreakdowns} critical breakdown · click to inspect
          </p>
        </article>
      </section>

      {/* All Clickable Site Cards */}
      <section aria-label="Regional Sites" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-headline text-xl font-semibold text-light-on-surface">
            Regional Water Supply Sites ({totalSites})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveGroup('all')}
              className={`px-3 py-1.5 rounded-full font-bold text-xs transition-colors ${
                activeGroup === 'all'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
              }`}
            >
              All Sites ({totalSites})
            </button>
            <button
              type="button"
              onClick={() => setActiveGroup('Rewa')}
              className={`px-3 py-1.5 rounded-full font-bold text-xs transition-colors ${
                activeGroup === 'Rewa'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
              }`}
            >
              Rewa Group ({rewaCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveGroup('Independent')}
              className={`px-3 py-1.5 rounded-full font-bold text-xs transition-colors ${
                activeGroup === 'Independent'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low'
              }`}
            >
              Independent ({indCount})
            </button>
          </div>
        </div>

        {filteredSites.length === 0 ? (
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-8 text-center">
            <p className="font-bold text-sm text-light-on-surface">No sites match your search filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
            {filteredSites.map((s) => (
              <article
                key={s.id}
                onClick={() => navigate('site-dashboard', { siteId: s.id })}
                className="cursor-pointer rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col justify-between gap-4 hover:border-accent transition-colors duration-100"
              >
                <header className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-headline text-base font-semibold text-light-on-surface">
                      {s.name}
                    </h3>
                    <p className="font-mono text-[13px] font-semibold text-light-on-surface-variant mt-0.5">
                      {s.id} · {s.cap}
                    </p>
                    <p className="text-xs text-light-on-surface-variant mt-1">
                      Incharge: <strong className="text-light-on-surface">{s.incharge}</strong>
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full ${statusBadgeClasses(
                      s.statusType
                    )} font-bold text-xs shrink-0`}
                  >
                    {s.status}
                  </span>
                </header>

                <div className="grid grid-cols-4 gap-2 py-2.5 border-y border-light-outline-variant">
                  <div>
                    <p className="text-xs text-light-on-surface-variant">OHTs</p>
                    <p className="font-bold text-[15px] text-light-on-surface tabular-nums">
                      {s.ohtCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-light-on-surface-variant">OHMBR/IPS</p>
                    <p className="font-bold text-[15px] text-light-on-surface tabular-nums">
                      {s.ohmbrCount} / {s.ipsCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-light-on-surface-variant">Pumps/Mot.</p>
                    <p className="font-bold text-[15px] text-light-on-surface tabular-nums">
                      {s.pumpsCount} / {s.motorsCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-light-on-surface-variant">Staff</p>
                    <p className="font-bold text-[15px] text-light-on-surface tabular-nums">
                      {s.staff}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-light-on-surface-variant">
                  <span>Electricity Today:</span>
                  <span className="font-mono font-semibold text-light-on-surface tabular-nums">
                    {s.kwh}
                  </span>
                </div>

                <div onClick={(e) => e.stopPropagation()} className="pt-1 border-t border-light-outline-variant">
                  <ProblemTrackerBar siteId={s.id} compact />
                </div>

                <footer className="flex items-center gap-2">
                  <button
                    type="button"
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-100"
                  >
                    <span className="font-bold text-xs tracking-wide">OPEN SITE DASHBOARD</span>
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                  {canManageOrgAssets && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(s);
                        }}
                        title="Edit Site"
                        className="p-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low"
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteSite(s);
                        }}
                        title="Archive / Delete Site"
                        className="p-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-critical hover:bg-critical-container"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    </>
                  )}
                </footer>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Analytics Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-headline text-base font-semibold text-light-on-surface">
                Site-Wise Plant Capacity (MLD)
              </h3>
              <p className="text-xs text-light-on-surface-variant">
                Rated capacity across all {totalSites} plants (Total: {totalCapMld.toFixed(2)} MLD)
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-accent-container text-on-accent-container font-bold text-xs shrink-0">
              Water Production
            </span>
          </div>

          <svg
            viewBox="0 0 560 190"
            className="w-full h-auto"
            role="img"
            aria-label="Bar chart of site capacities in MLD"
          >
            <line x1="30" y1="150" x2="545" y2="150" stroke="#C2C7CD" strokeWidth="1" />
            {activeSites.slice(0, 9).map((s, idx) => {
              const x = 44 + idx * 55;
              const barHeight = Math.max(5, Math.round((s.capMld / maxCap) * 130));
              const y = 150 - barHeight;
              const isKuthuliya = s.id === 'SITE-05';
              const shortName = s.name.replace(' (Rewa)', '');
              return (
                <g
                  key={s.id}
                  onClick={() => navigate('site-dashboard', { siteId: s.id })}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={y}
                    width="32"
                    height={barHeight}
                    rx="3"
                    fill={isKuthuliya ? '#2563EB' : '#12354E'}
                  />
                  <text
                    x={x + 16}
                    y={y - 5}
                    fontFamily="Source Code Pro, monospace"
                    fontSize="9"
                    fontWeight={isKuthuliya ? '700' : '500'}
                    fill="#1A1C1E"
                    textAnchor="middle"
                  >
                    {s.capMld}
                  </text>
                  <text
                    x={x + 16}
                    y="168"
                    fontFamily="Mulish, sans-serif"
                    fontSize="10"
                    fontWeight={isKuthuliya ? '700' : '400'}
                    fill={isKuthuliya ? '#001F34' : '#42474D'}
                    textAnchor="middle"
                  >
                    {shortName}
                  </text>
                </g>
              );
            })}
          </svg>
        </article>

        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-headline text-base font-semibold text-light-on-surface">
                Report Submission &amp; Pump Performance
              </h3>
              <p className="text-xs text-light-on-surface-variant">
                Today&apos;s morning shift compliance across {totalOhts} OHTs &amp; {totalPumps} pumps
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-bold text-xs shrink-0 tabular-nums">
              {submittedPct}% Submitted
            </span>
          </div>

          <div className="flex flex-col gap-4 pt-2">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-bold text-light-on-surface">OHT Bulk Flow Readings Submitted</span>
                <span className="font-mono tabular-nums text-success">
                  {totalSubmittedOhts} / {totalOhts}
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-light-surface-container overflow-hidden">
                <div className="h-full bg-success rounded-full" style={{ width: `${submittedPct}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-bold text-light-on-surface">Pumps Running Normally</span>
                <span className="font-mono tabular-nums text-success">
                  {runningPumps} / {totalPumps}
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-light-surface-container overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full"
                  style={{ width: `${totalPumps > 0 ? ((runningPumps / totalPumps) * 100).toFixed(1) : 0}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-bold text-light-on-surface">Pending Verification / Photos</span>
                <span className="font-mono tabular-nums text-warning">{pendingReports}</span>
              </div>
              <div className="w-full h-3 rounded-full bg-light-surface-container overflow-hidden">
                <div
                  className="h-full bg-warning rounded-full"
                  style={{ width: `${totalOhts > 0 ? Math.min(100, (pendingReports / totalOhts) * 100 * 2) : 0}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-bold text-light-on-surface">Active Breakdowns</span>
                <span className="font-mono tabular-nums text-critical">{openTickets}</span>
              </div>
              <div className="w-full h-3 rounded-full bg-light-surface-container overflow-hidden">
                <div className="h-full bg-critical rounded-full" style={{ width: `${Math.min(100, openTickets * 4)}%` }} />
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* Site-Wise Capacity & Asset Summary Table */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3 bg-light-surface-container-low">
          <div>
            <h3 className="font-headline text-base font-semibold text-light-on-surface">
              Site-Wise Capacity &amp; Asset Summary Table
            </h3>
            <p className="text-xs text-light-on-surface-variant">
              Dynamic database totals across {totalSites} sites, {totalIps} IPS, {totalOhmbr} OHMBRs, {totalOhts} OHTs, and {totalStaff} employees
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadSummary}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
            <span className="font-bold text-xs">Download Excel</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Site ID</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Site Name</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Plant Capacity</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Plant Incharge</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">IPS / OHMBR / OHT</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Employees</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Status</th>
                {canManageOrgAssets && (
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredSites.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => navigate('site-dashboard', { siteId: s.id })}
                  className="cursor-pointer hover:bg-light-surface-container-low transition-colors duration-100"
                >
                  <td className="px-4 py-3 font-mono text-[13px] font-semibold text-light-on-surface-variant">{s.id}</td>
                  <td className="px-4 py-3 text-sm font-semibold text-light-on-surface">{s.name}</td>
                  <td className="px-4 py-3 text-sm tabular-nums text-light-on-surface">{s.cap}</td>
                  <td className="px-4 py-3 text-sm text-light-on-surface">{s.incharge}</td>
                  <td className="px-4 py-3 font-mono text-[13px] tabular-nums text-light-on-surface-variant">
                    {s.ipsCount} / {s.ohmbrCount} / {s.ohtCount}
                  </td>
                  <td className="px-4 py-3 font-mono text-sm tabular-nums text-light-on-surface">{s.staff}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-0.5 rounded-full ${statusBadgeClasses(s.statusType)} font-bold text-xs`}>
                      {s.status}
                    </span>
                  </td>
                  {canManageOrgAssets && (
                    <td
                      className="px-4 py-3 text-xs font-bold whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openEditModal(s)}
                        className="text-accent hover:underline mr-3"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSite(s)}
                        className="text-critical hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-light-surface-container border-t-2 border-light-outline-variant font-bold">
              <tr>
                <td className="px-4 py-3 font-mono text-xs text-light-primary">TOTAL</td>
                <td className="px-4 py-3 text-xs text-light-primary">{totalSites} Operational Sites</td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums text-light-primary">
                  {totalCapMld.toFixed(2)} MLD
                </td>
                <td className="px-4 py-3 text-xs text-light-primary">{totalIncharges} Plant Incharges</td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums text-light-primary">
                  {totalIps} / {totalOhmbr} / {totalOhts}
                </td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums text-light-primary">{totalStaff}</td>
                <td className="px-4 py-3 text-xs text-success">Live DB</td>
                {canManageOrgAssets && <td className="px-4 py-3" />}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Org-Wide Pump Operations, Photo Tracking, Electricity, Breakdowns & Approvals */}
      <PumpMonitoringSection />

      {/* Add Site Modal (OMH & HO Team Only) */}
      {showAddModal && canManageOrgAssets && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold text-light-on-surface">
                Add New Water Supply Site
              </h2>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1 rounded hover:bg-light-surface-container-low">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <p className="text-xs text-light-on-surface-variant">
              Automatically initializes 2 IPS, 2 OHMBR, 30 OHTs, and site employee register.
            </p>
            <form onSubmit={handleAddSite} className="flex flex-col gap-3">
              <div>
                <label className="block font-bold text-xs mb-1">Site Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Satna Rural"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-xs mb-1">Parent Group</label>
                  <select
                    value={newGroup}
                    onChange={(e) => setNewGroup(e.target.value as 'Rewa' | 'Independent')}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  >
                    <option value="Independent">Independent</option>
                    <option value="Rewa">Rewa Group</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-xs mb-1">Capacity (MLD numeric)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newCapMld}
                    onChange={(e) => {
                      setNewCapMld(e.target.value);
                      setNewCap(`${e.target.value} MLD`);
                    }}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-xs mb-1">Capacity Display Label</label>
                <input
                  type="text"
                  required
                  value={newCap}
                  onChange={(e) => setNewCap(e.target.value)}
                  placeholder="e.g. 8.5 MLD"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-xs mb-1">Plant Incharge</label>
                  <input
                    type="text"
                    required
                    value={newIncharge}
                    onChange={(e) => setNewIncharge(e.target.value)}
                    placeholder="Incharge name"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-xs mb-1">Initial Staff Count</label>
                  <input
                    type="number"
                    min="8"
                    required
                    value={newStaff}
                    onChange={(e) => setNewStaff(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded border border-light-outline-variant text-sm font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-sm font-bold"
                >
                  Create Site
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Site Modal (OMH & HO Team Only) */}
      {editingSite && canManageOrgAssets && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold text-light-on-surface">
                Edit Site · {editingSite.id}
              </h2>
              <button type="button" onClick={() => setEditingSite(null)} className="p-1 rounded hover:bg-light-surface-container-low">
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleEditSite} className="flex flex-col gap-3">
              <div>
                <label className="block font-bold text-xs mb-1">Site Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-xs mb-1">Group</label>
                  <select
                    value={editGroup}
                    onChange={(e) => setEditGroup(e.target.value as 'Rewa' | 'Independent')}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  >
                    <option value="Independent">Independent</option>
                    <option value="Rewa">Rewa Group</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-xs mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as SiteInfo['status'])}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  >
                    <option value="Running">Running</option>
                    <option value="Pending">Pending</option>
                    <option value="Breakdown">Breakdown</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-xs mb-1">Capacity Label (MLD)</label>
                  <input
                    type="text"
                    required
                    value={editCap}
                    onChange={(e) => setEditCap(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-xs mb-1">Numeric MLD</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={editCapMld}
                    onChange={(e) => setEditCapMld(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-xs mb-1">Plant Incharge</label>
                <input
                  type="text"
                  required
                  value={editIncharge}
                  onChange={(e) => setEditIncharge(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSite(null)}
                  className="px-4 py-2 rounded border border-light-outline-variant text-sm font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-sm font-bold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog Before Archiving / Deleting Site */}
      {confirmDeleteSite && canManageOrgAssets && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-md bg-light-surface-container-lowest border border-critical p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[24px] text-critical mt-0.5">warning</span>
              <div>
                <h2 className="font-headline text-lg font-semibold text-light-on-surface">
                  Confirm Archive / Delete Site — {confirmDeleteSite.name}
                </h2>
                <p className="text-xs text-light-on-surface-variant mt-1">
                  Associated asset registers ({confirmDeleteSite.ipsCount} IPS, {confirmDeleteSite.ohmbrCount} OHMBR,{' '}
                  {confirmDeleteSite.ohtCount} OHTs) and {confirmDeleteSite.staff} employee allocations may be affected.
                </p>
              </div>
            </div>
            <div className="rounded bg-warning-container/60 border border-warning p-3 text-xs text-on-warning-container">
              <strong>Preservation Policy:</strong> Archiving/deactivating is strongly preferred over permanent deletion. All historical OHT readings, meter photographs, RA Bills, and audit reports are preserved.
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteSite(null)}
                className="px-3 py-2 rounded border border-light-outline-variant text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await archiveOrDeleteSite(confirmDeleteSite.id, 'permanent');
                  setConfirmDeleteSite(null);
                }}
                className="px-3 py-2 rounded border border-critical text-critical text-xs font-bold hover:bg-critical-container"
              >
                Delete (Keep History)
              </button>
              <button
                type="button"
                onClick={async () => {
                  await archiveOrDeleteSite(confirmDeleteSite.id, 'archive');
                  setConfirmDeleteSite(null);
                }}
                className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold"
              >
                Archive Site (Recommended)
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

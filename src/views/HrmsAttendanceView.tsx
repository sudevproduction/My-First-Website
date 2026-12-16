import React, { useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { AttendanceRecord } from '../types';
import { downloadExcel } from '../utils/exportUtils';
import { t } from '../utils/i18n';

function chipClass(tone: AttendanceRecord['statusType']) {
  if (tone === 'success') return 'bg-success-container text-on-success-container';
  if (tone === 'warning') return 'bg-warning-container text-on-warning-container';
  if (tone === 'accent') return 'bg-accent-container text-on-accent-container';
  return 'bg-critical-container text-on-critical-container';
}

export const HrmsAttendanceView: React.FC = () => {
  const { state, currentUser, globalSearch, navigate, correctAttendance, showToast } = usePortal();
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('2026-12-09');
  const [showCorrection, setShowCorrection] = useState(false);

  const [corrEmpId, setCorrEmpId] = useState('VO-01');
  const [corrStatus, setCorrStatus] = useState<AttendanceRecord['status']>('Present');
  const [corrIn, setCorrIn] = useState('06:15 AM');
  const [corrOut, setCorrOut] = useState('02:30 PM');
  const [corrNote, setCorrNote] = useState('Shift handover verified by supervisor');

  const effectiveSiteId = currentUser?.siteId || state.selectedSiteId;
  const site =
    state.sites.find((s) => s.id === effectiveSiteId && !s.archived) ||
    state.sites.find((s) => !s.archived) ||
    state.sites[0];

  const isStaffRole = currentUser?.role === 'STAFF';

  const selfEmp = useMemo(() => {
    if (!currentUser) return null;
    const uid = currentUser.id.toUpperCase();
    const uname = (currentUser.username || currentUser.id).toUpperCase();
    return (
      state.employees.find(
        (e) =>
          e.siteId === site.id &&
          (e.id.toUpperCase() === uid || (e.username || '').toUpperCase() === uname)
      ) || null
    );
  }, [currentUser, state.employees, site.id]);

  const siteAttendance = useMemo(() => {
    const bySite = state.attendance.filter((r) => r.siteId === site.id);
    if (isStaffRole && currentUser) {
      const targetId = (selfEmp?.id || currentUser.id).toUpperCase();
      return bySite.filter((r) => r.id.toUpperCase() === targetId);
    }
    if (bySite.length > 0) return bySite;
    // Never synthesize fake biometric attendance for Damehdi (SITE-01)
    if (site.id === 'SITE-01') return [];
    // Synthesize initial attendance view from site employee roster if site has no separate log entries yet
    return state.employees
      .filter((e) => e.siteId === site.id && e.status !== 'Archived')
      .slice(0, 12)
      .map((emp, idx) => ({
        id: emp.id,
        siteId: site.id,
        name: emp.name,
        category: emp.category,
        checkIn: idx % 5 === 4 ? '—' : '06:12 AM',
        checkOut: idx % 5 === 4 ? '—' : '02:15 PM',
        hours: idx % 5 === 4 ? '0h' : '8h 03m',
        status: (idx % 5 === 4 ? 'Absent' : 'Present') as AttendanceRecord['status'],
        statusType: (idx % 5 === 4 ? 'critical' : 'success') as AttendanceRecord['statusType'],
        method: 'Face' as const,
        verification: (idx % 5 === 4 ? 'Pending' : 'Verified') as AttendanceRecord['verification'],
      }));
  }, [state.attendance, state.employees, site.id, isStaffRole, currentUser, selfEmp]);

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return siteAttendance.filter((r) => {
      const mq =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q);
      const mc = catFilter === 'all' || r.category === catFilter;
      const ms = statusFilter === 'all' || r.status === statusFilter;
      const mm = methodFilter === 'all' || r.method === methodFilter;
      return mq && mc && ms && mm;
    });
  }, [siteAttendance, globalSearch, catFilter, statusFilter, methodFilter]);

  const totalEmpCount = site.staff;
  const presentCount = site.presentToday;
  const absentCount = Math.max(0, totalEmpCount - presentCount);
  const halfDayCount = siteAttendance.filter((a) => a.status === 'Half Day').length;
  const leaveCount = siteAttendance.filter((a) => a.status === 'Paid Leave').length;
  const pendingVerCount = siteAttendance.filter((a) => a.verification === 'Pending').length;

  const handleExport = () => {
    downloadExcel(
      `${site.name.replace(/[^a-z0-9]/gi, '_')}_Attendance_${dateFilter}`,
      ['Emp ID', 'Name', 'Category', 'Check-In', 'Check-Out', 'Hours', 'Status', 'Method', 'Verification'],
      filtered.map((r) => [r.id, r.name, r.category, r.checkIn, r.checkOut, r.hours, r.status, r.method, r.verification]),
      {
        reportTitle: 'Daily Attendance Register',
        siteScope: `${site.name} (${site.id})`,
        dateRange: dateFilter,
        generatedBy: currentUser?.name || site.incharge,
      }
    );
    showToast(`Exported ${site.name}_Attendance_${dateFilter}.xls`);
  };

  const handleCorrectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    correctAttendance(corrEmpId, corrStatus, corrIn, corrOut, corrNote);
    setShowCorrection(false);
  };

  return (
    <main className="p-6 pb-24 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-light-on-surface-variant mb-1">
            {!isStaffRole ? (
              <button type="button" onClick={() => navigate('site-dashboard')} className="hover:text-light-primary">
                Dashboard
              </button>
            ) : (
              <span>Staff Portal</span>
            )}
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span>{site.name}</span>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span className="font-bold text-light-primary">
              {isStaffRole ? 'My Profile & Attendance' : 'HRMS & Attendance'}
            </span>
          </nav>
          <h1 className="font-headline text-2xl font-semibold text-light-on-surface">
            {isStaffRole ? `My Profile & Attendance — ${site.name}` : t(state.lang, 'att-title')}
          </h1>
          <p className="text-xs text-light-on-surface-variant mt-0.5">
            {isStaffRole
              ? `Employee self-service view · ${dateFilter}`
              : `Site-only view · ${dateFilter} · ${site.id === 'SITE-01' ? 'Live Biometric Attendance' : 'Demonstration Data'}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isStaffRole && (
            <button
              type="button"
              onClick={() => setShowCorrection(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">edit_note</span>
              <span className="font-bold text-sm">Manual Correction</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
            <span className="font-bold text-sm">Download Excel</span>
          </button>
        </div>
      </div>

      {isStaffRole && currentUser ? (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
            <div>
              <h2 className="font-headline text-lg font-semibold text-light-primary">
                {selfEmp?.name || currentUser.name}
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Username: <span className="font-mono font-bold text-light-on-surface">{selfEmp?.username || currentUser.username || currentUser.id}</span> ·{' '}
                {selfEmp?.designation || currentUser.designation || currentUser.roleLabel}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-bold text-xs">
              {selfEmp?.status || 'Active'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <p className="text-light-on-surface-variant font-bold">Site</p>
              <p className="font-semibold text-light-on-surface mt-0.5">{site.name}</p>
            </div>
            <div>
              <p className="text-light-on-surface-variant font-bold">Work Location &amp; Zone</p>
              <p className="font-semibold text-light-on-surface mt-0.5">
                {selfEmp?.workLocation || site.name}
                {selfEmp?.zone ? ` · ${selfEmp.zone}` : ''}
              </p>
            </div>
            <div>
              <p className="text-light-on-surface-variant font-bold">Assigned Duty</p>
              <p className="font-mono font-semibold text-light-primary mt-0.5">
                {selfEmp?.assignedAssetId || 'Site Duty'}
              </p>
            </div>
            <div>
              <p className="text-light-on-surface-variant font-bold">Mobile &amp; DOJ</p>
              <p className="font-mono text-light-on-surface mt-0.5">
                {selfEmp?.mobile || 'Not provided'} · DOJ: {selfEmp?.dateOfJoining || '—'}
              </p>
            </div>
          </div>
        </section>
      ) : (
        /* 10 Attendance KPI Cards */
        <section aria-label="Attendance Summary Cards" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
            <p className="font-bold text-xs text-light-on-surface-variant">Total Employees</p>
            <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">{totalEmpCount}</p>
          </div>
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
            <p className="font-bold text-xs text-success">Present</p>
            <p className="font-headline text-xl font-semibold text-success tabular-nums mt-1">{presentCount}</p>
          </div>
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
            <p className="font-bold text-xs text-critical">Absent</p>
            <p className="font-headline text-xl font-semibold text-critical tabular-nums mt-1">{absentCount}</p>
          </div>
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
            <p className="font-bold text-xs text-warning">Half Day</p>
            <p className="font-headline text-xl font-semibold text-warning tabular-nums mt-1">{halfDayCount}</p>
          </div>
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
            <p className="font-bold text-xs text-accent">On Leave</p>
            <p className="font-headline text-xl font-semibold text-accent tabular-nums mt-1">{leaveCount}</p>
          </div>
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
            <p className="font-bold text-xs text-light-on-surface-variant">Weekly Off</p>
            <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">0</p>
          </div>
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
            <p className="font-bold text-xs text-light-on-surface-variant">Holidays</p>
            <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">0</p>
          </div>
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
            <p className="font-bold text-xs text-warning">Late Arrivals</p>
            <p className="font-headline text-xl font-semibold text-warning tabular-nums mt-1">0</p>
          </div>
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
            <p className="font-bold text-xs text-light-on-surface-variant">Early Departures</p>
            <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">0</p>
          </div>
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
            <p className="font-bold text-xs text-warning">Pending Verification</p>
            <p className="font-headline text-xl font-semibold text-warning tabular-nums mt-1">
              {pendingVerCount}
            </p>
          </div>
        </section>
      )}

      {/* Filters Bar */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label htmlFor="cat-filter" className="block font-bold text-xs text-light-on-surface-variant mb-1">Category</label>
          <select
            id="cat-filter"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 text-sm"
          >
            <option value="all">All Categories</option>
            <option value="Plant Incharge">Plant Incharge</option>
            <option value="Supervisor">Supervisor</option>
            <option value="Pump Operator">Pump Operator</option>
            <option value="Valve Operator">Valve Operator</option>
            <option value="Other Staff">Other Staff</option>
            <option value="Electrician">Electrician</option>
            <option value="Fitter">Fitter</option>
            <option value="Technician">Technician</option>
            <option value="Helper">Helper</option>
            <option value="Cook">Cook</option>
          </select>
        </div>
        <div>
          <label htmlFor="status-filter" className="block font-bold text-xs text-light-on-surface-variant mb-1">Attendance Status</label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="Present">Present</option>
            <option value="On Duty">On Duty</option>
            <option value="Half Day">Half Day</option>
            <option value="Paid Leave">Paid Leave</option>
            <option value="Absent">Absent</option>
            <option value="Pending Verification">Pending Verification</option>
          </select>
        </div>
        <div>
          <label htmlFor="date-filter" className="block font-bold text-xs text-light-on-surface-variant mb-1">Date</label>
          <input
            id="date-filter"
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="method-filter" className="block font-bold text-xs text-light-on-surface-variant mb-1">Capture Method</label>
          <select
            id="method-filter"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 text-sm"
          >
            <option value="all">All Methods</option>
            <option value="Face">Face Recognition</option>
            <option value="Fingerprint">Fingerprint</option>
            <option value="Manual">Manual Entry</option>
          </select>
        </div>
      </section>

      {/* Daily Attendance Register Table */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3 bg-light-surface-container-low">
          <h2 className="font-headline text-base font-semibold text-light-on-surface">
            Daily Attendance Register — Demonstration Data
          </h2>
          <span className="text-xs text-light-on-surface-variant">Showing key site staff categories</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Emp ID</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Name / Role</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Category</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Check-In</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Check-Out</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Hours</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Status</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Method</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-xs text-light-on-surface-variant">
                    {site.id === 'SITE-01'
                      ? 'No biometric punches recorded yet for Damehdi — real punches will appear here once recorded.'
                      : 'No attendance records match the selected filters.'}
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-light-surface-container-low">
                    <td className="px-4 py-3 font-mono text-[13px] text-light-on-surface">{r.id}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-light-on-surface">{r.name}</td>
                    <td className="px-4 py-3 text-xs text-light-on-surface-variant">{r.category}</td>
                    <td className="px-4 py-3 font-mono text-[13px] tabular-nums">{r.checkIn}</td>
                    <td className="px-4 py-3 font-mono text-[13px] tabular-nums">{r.checkOut}</td>
                    <td className="px-4 py-3 font-mono text-[13px] tabular-nums text-light-on-surface-variant">{r.hours}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-0.5 rounded-full ${chipClass(r.statusType)} font-bold text-xs`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">{r.method}</td>
                    <td className="px-4 py-3 font-bold text-xs text-light-on-surface-variant">{r.verification}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Manual Correction Modal */}
      {showCorrection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">Manual Attendance Correction</h2>
              <button type="button" onClick={() => setShowCorrection(false)}>
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <form onSubmit={handleCorrectionSubmit} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Employee</label>
                <select
                  value={corrEmpId}
                  onChange={(e) => setCorrEmpId(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  {siteAttendance.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.id} · {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Corrected Status</label>
                <select
                  value={corrStatus}
                  onChange={(e) => setCorrStatus(e.target.value as AttendanceRecord['status'])}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  <option value="Present">Present</option>
                  <option value="Half Day">Half Day</option>
                  <option value="Paid Leave">Paid Leave</option>
                  <option value="Absent">Absent</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Check-In</label>
                  <input
                    type="text"
                    value={corrIn}
                    onChange={(e) => setCorrIn(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Check-Out</label>
                  <input
                    type="text"
                    value={corrOut}
                    onChange={(e) => setCorrOut(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Audit Trail Reason</label>
                <input
                  type="text"
                  required
                  value={corrNote}
                  onChange={(e) => setCorrNote(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCorrection(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Save Correction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};

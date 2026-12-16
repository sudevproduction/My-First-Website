import React, { useMemo, useState } from 'react';
import { classifyTicketCategory } from '../components/ProblemTrackerBar';
import { usePortal } from '../context/PortalContext';
import { downloadCSV, downloadExcel, ExportMetadata, triggerPrintPDF } from '../utils/exportUtils';

type ReportCategory =
  | 'Operational'
  | 'Attendance'
  | 'Leave'
  | 'Salary'
  | 'Employee Master'
  | 'Maintenance & Alerts';
type ExportFormat = 'Excel (.xlsx)' | 'CSV (.csv)' | 'PDF (.pdf)';

export const ExportCenterView: React.FC = () => {
  const { state, currentUser, showToast } = usePortal();

  const isOrgAdmin =
    currentUser?.role === 'MD' ||
    currentUser?.role === 'CEO' ||
    currentUser?.role === 'OMH' ||
    currentUser?.role === 'HO';
  const isSiteScoped =
    currentUser?.role === 'PI' ||
    currentUser?.role === 'PO' ||
    currentUser?.role === 'VO' ||
    currentUser?.role === 'STAFF';
  const canExportSalary = isOrgAdmin || currentUser?.role === 'PI';
  const defaultSiteScope = isSiteScoped && currentUser?.siteId ? currentUser.siteId : 'ALL';

  const [category, setCategory] = useState<ReportCategory>('Operational');
  const [siteScope, setSiteScope] = useState<string>(defaultSiteScope);
  const [timePeriod, setTimePeriod] = useState<string>('Monthly (December 2026)');
  const [customFrom, setCustomFrom] = useState<string>('2026-12-01');
  const [customTo, setCustomTo] = useState<string>('2026-12-09');
  const [format, setFormat] = useState<ExportFormat>('Excel (.xlsx)');

  const activeSites = useMemo(() => state.sites.filter((s) => !s.archived), [state.sites]);

  const availableSites = useMemo(() => {
    if (isSiteScoped && currentUser?.siteId) {
      return activeSites.filter((s) => s.id === currentUser.siteId);
    }
    return activeSites;
  }, [activeSites, isSiteScoped, currentUser]);

  const siteLabel =
    siteScope === 'ALL'
      ? `All ${activeSites.length} Sites`
      : activeSites.find((s) => s.id === siteScope)?.name || siteScope;

  const rangeLabel =
    timePeriod === 'Custom Date Range'
      ? `${customFrom} to ${customTo}`
      : timePeriod === 'Monthly (December 2026)'
      ? '01 Dec – 09 Dec 2026'
      : timePeriod;

  const reportData = useMemo(() => {
    const filterBySite = <T extends { siteId?: string }>(items: T[]) =>
      siteScope === 'ALL' ? items : items.filter((i) => i.siteId === siteScope);

    if (category === 'Operational') {
      const sites = siteScope === 'ALL' ? activeSites : activeSites.filter((s) => s.id === siteScope);
      const totalMld = sites.reduce((acc, s) => acc + s.capMld, 0);
      const totalOhts = sites.reduce((acc, s) => acc + s.ohtCount, 0);
      const totalSubmitted = sites.reduce((acc, s) => acc + s.ohtSubmitted, 0);
      const totalKwh = sites.reduce((acc, s) => acc + s.kwhNum, 0);
      return {
        title: 'Operational Summary',
        headers: ['Site ID', 'Site Name', 'Capacity (MLD)', 'Plant Incharge', 'OHT Compliance', 'Energy (kWh)', 'Status'],
        rows: sites.map((s) => [
          s.id,
          s.name,
          s.capMld,
          s.incharge,
          `${s.ohtSubmitted}/${s.ohtCount}`,
          s.kwhNum,
          s.status,
        ]),
        summaryRow: ['TOTAL', `${sites.length} Site(s)`, totalMld, '—', `${totalSubmitted}/${totalOhts}`, totalKwh, 'Active'],
      };
    }

    if (category === 'Attendance') {
      const records = filterBySite(state.attendance);
      const presentCount = records.filter((r) => r.status === 'Present' || r.status === 'On Duty').length;
      return {
        title: 'Attendance Register Report',
        headers: ['Emp ID', 'Site ID', 'Staff Name', 'Role / Category', 'Check-In', 'Check-Out', 'Method', 'Status'],
        rows: records.map((r) => [r.id, r.siteId, r.name, r.category, r.checkIn, r.checkOut, r.method, r.status]),
        summaryRow: ['SUMMARY', siteLabel, `${records.length} Staff`, '—', '—', '—', 'Face/Manual', `${presentCount} Present/On Duty`],
      };
    }

    if (category === 'Leave') {
      const leaves = filterBySite(state.leaves);
      const totalDays = leaves.reduce((acc, l) => acc + l.days, 0);
      return {
        title: 'Leave Management Report',
        headers: ['Leave ID', 'Emp ID', 'Employee Name', 'Site ID', 'Leave Type', 'Dates', 'Days', 'Status'],
        rows: leaves.map((l) => [l.id, l.empId, l.empName, l.siteId, l.leaveType, l.dates, l.days, l.status]),
        summaryRow: ['TOTAL', `${leaves.length} Requests`, '—', siteLabel, '—', '—', totalDays, 'Tracked'],
      };
    }

    if (category === 'Salary' && canExportSalary) {
      const payrolls = filterBySite(state.payrolls);
      const totalStaff = payrolls.reduce((acc, p) => acc + p.totalStaff, 0);
      const totalNet = payrolls.reduce((acc, p) => acc + p.netPayable, 0);
      return {
        title: 'Site Payroll & Salary Summary',
        headers: ['Site ID', 'Site Name', 'Total Staff', 'Present Today', 'Attendance %', 'Net Payable (INR)', 'Status', 'Payment Ref'],
        rows: payrolls.map((p) => [
          p.siteId,
          p.siteName,
          p.totalStaff,
          p.presentToday,
          `${p.attendancePct}%`,
          p.netPayable,
          p.status,
          p.paymentRef,
        ]),
        summaryRow: ['TOTAL', `${payrolls.length} Site(s)`, totalStaff, '—', '—', `₹${totalNet.toLocaleString('en-IN')}`, 'Consolidated', '—'],
      };
    }

    if (category === 'Maintenance & Alerts') {
      const siteMap = new Map(activeSites.map((s) => [s.id, s.name]));
      let tickets = filterBySite(state.tickets);
      if (timePeriod === 'Custom Date Range' && customFrom && customTo) {
        tickets = tickets.filter((tk) => {
          const d = tk.reportedDate || tk.reportedAt || '';
          if (!/^\d{4}-\d{2}-\d{2}/.test(d)) return true;
          return d.slice(0, 10) >= customFrom && d.slice(0, 10) <= customTo;
        });
      }
      const openCount = tickets.filter((tk) => tk.status !== 'Resolved' && tk.status !== 'Closed').length;
      const resolvedCount = tickets.length - openCount;
      return {
        title: 'Maintenance, Breakdowns & Site Alerts Report',
        headers: [
          'Ticket ID',
          'Site',
          'Equipment Category',
          'Asset / Unit',
          'Description',
          'Priority',
          'Reported By',
          'Date',
          'Assigned Technician',
          'Status',
        ],
        rows: tickets.map((tk) => [
          tk.id,
          siteMap.get(tk.siteId) || tk.siteName || tk.siteId,
          classifyTicketCategory(tk),
          tk.equipmentId || tk.equipment || 'General Plant',
          tk.description,
          tk.priority,
          tk.reportedByName || tk.reportedById || 'Plant Staff',
          tk.reportedDate || tk.reportedAt,
          tk.assignedTech || 'Pending Assignment',
          tk.status,
        ]),
        summaryRow: [
          'TOTAL',
          siteLabel,
          `${tickets.length} Records`,
          '—',
          `${openCount} Open · ${resolvedCount} Resolved`,
          '—',
          '—',
          rangeLabel,
          '—',
          openCount > 0 ? 'Active Alerts' : 'Clear',
        ],
      };
    }

    const emps = (
      siteScope === 'ALL'
        ? state.employees
        : state.employees.filter((e) => e.siteId === siteScope)
    ).filter((e) => e.status !== 'Archived');
    const siteMap = new Map(activeSites.map((s) => [s.id, s.name]));
    const includeSalaryCols =
      isOrgAdmin || (currentUser?.role === 'PI' && (siteScope === currentUser.siteId || siteScope === 'ALL'));
    const headers = [
      'Emp Code',
      'Username',
      'Display Name',
      'Category',
      'Designation',
      'Mobile',
      'DOJ',
      'Work Location',
      'Zone',
      'Site',
      'Assigned Asset',
      ...(includeSalaryCols ? ['Salary (Monthly)', 'Payment Mode'] : []),
      'Status',
    ];
    const summaryRow = [
      'TOTAL',
      '—',
      `${emps.length} Employees`,
      '9 Categories',
      '—',
      '—',
      '—',
      '—',
      '—',
      siteLabel,
      `${emps.filter((e) => e.status === 'Active').length} Active`,
      ...(includeSalaryCols ? ['—', '—'] : []),
      '—',
    ];
    return {
      title: 'Site Employee Master Directory',
      headers,
      rows: emps.map((e) => [
        e.id,
        e.username || e.id,
        e.name,
        e.category,
        e.designation || e.category,
        e.mobile === '' ? 'Not provided' : e.mobile || '—',
        e.dateOfJoining || '—',
        e.workLocation || '—',
        e.zone || '—',
        siteMap.get(e.siteId) || e.siteId,
        e.assignedAssetId || 'Site Duty',
        ...(includeSalaryCols
          ? [
              e.salaryMonthly === null
                ? 'Salary pending'
                : typeof e.salaryMonthly === 'number'
                ? e.salaryMonthly
                : '—',
              e.paymentMode || '—',
            ]
          : []),
        e.status,
      ]),
      summaryRow,
    };
  }, [
    category,
    canExportSalary,
    isOrgAdmin,
    currentUser,
    siteScope,
    siteLabel,
    state,
    activeSites,
    timePeriod,
    customFrom,
    customTo,
    rangeLabel,
  ]);

  const handleGenerateExport = () => {
    const meta: ExportMetadata = {
      reportTitle: reportData.title,
      siteScope: siteLabel,
      dateRange: rangeLabel,
      generatedBy: currentUser?.name || 'J. Satish K Rao',
    };

    const slug = category.toLowerCase().replace(/\s+/g, '_');
    const baseName = `CMR_${slug}_Dec2026`;

    if (format === 'Excel (.xlsx)') {
      downloadExcel(baseName, reportData.headers, reportData.rows, meta, reportData.summaryRow);
      showToast(`Generated ${baseName}.xls`);
    } else if (format === 'CSV (.csv)') {
      downloadCSV(baseName, reportData.headers, reportData.rows, meta, reportData.summaryRow);
      showToast(`Generated ${baseName}.csv`);
    } else {
      showToast(`Opening PDF print dialog for ${reportData.title}`);
      setTimeout(() => triggerPrintPDF(), 150);
    }
  };

  return (
    <main className="p-6 pb-24 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-light-on-surface-variant no-print">
        <span>Dashboard</span>
        <span className="material-symbols-outlined text-[16px]">chevron_right</span>
        <span className="font-bold text-light-primary">Export Center</span>
      </nav>

      <div className="no-print">
        <h1 className="font-headline text-2xl font-semibold text-light-on-surface">
          Export Center (Excel, CSV, PDF)
        </h1>
        <p className="text-xs text-light-on-surface-variant mt-0.5">
          Generate formatted operational, attendance, leave, and salary reports within your authorized scope
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start no-print">
        {/* Export Builder */}
        <section className="lg:col-span-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
          <h2 className="font-headline text-base font-semibold text-light-on-surface">
            Configure Report Export
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exp-cat" className="block font-bold text-xs text-light-on-surface mb-1">
                Report Category
              </label>
              <select
                id="exp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as ReportCategory)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus:outline-none"
              >
                <option value="Operational">Operational (OHT / Pumps / Electricity)</option>
                <option value="Maintenance & Alerts">Maintenance &amp; Alerts</option>
                <option value="Attendance">Attendance</option>
                <option value="Leave">Leave</option>
                {canExportSalary && <option value="Salary">Salary</option>}
                <option value="Employee Master">Employee Master</option>
              </select>
            </div>

            <div>
              <label htmlFor="exp-site" className="block font-bold text-xs text-light-on-surface mb-1">
                Site Scope
              </label>
              <select
                id="exp-site"
                value={siteScope}
                onChange={(e) => setSiteScope(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus:outline-none"
              >
                {!isSiteScoped && (
                  <option value="ALL">All {activeSites.length} Sites ({currentUser?.roleLabel || 'MD'})</option>
                )}
                {availableSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exp-range" className="block font-bold text-xs text-light-on-surface mb-1">
                Time Period
              </label>
              <select
                id="exp-range"
                value={timePeriod}
                onChange={(e) => setTimePeriod(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus:outline-none"
              >
                <option>Monthly (December 2026)</option>
                <option>Daily (09 Dec 2026)</option>
                <option>Weekly</option>
                <option>Yearly (2026)</option>
                <option>Custom Date Range</option>
              </select>
            </div>

            <div>
              <label htmlFor="exp-fmt" className="block font-bold text-xs text-light-on-surface mb-1">
                File Format
              </label>
              <select
                id="exp-fmt"
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus:outline-none"
              >
                <option value="Excel (.xlsx)">Excel (.xlsx)</option>
                <option value="CSV (.csv)">CSV (.csv)</option>
                <option value="PDF (.pdf)">PDF (.pdf)</option>
              </select>
            </div>
          </div>

          {timePeriod === 'Custom Date Range' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block font-bold text-xs text-light-on-surface mb-1">From Date</label>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-xs text-light-on-surface mb-1">To Date</label>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleGenerateExport}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-bold text-sm"
            >
              <span className="material-symbols-outlined text-[20px]">download</span>
              <span>Generate &amp; Download Report</span>
            </button>
            <span className="text-xs text-light-on-surface-variant">
              {reportData.rows.length} record(s) ready in {format}
            </span>
          </div>
        </section>

        {/* Header Metadata Preview */}
        <aside className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3">
          <h2 className="font-title text-[15px] font-bold text-light-on-surface">
            Included Export Header
          </h2>
          <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-3.5 flex flex-col gap-1.5 text-xs">
            <p>
              <strong className="text-light-primary">Company:</strong> CMR Infrastructure Pvt. Ltd.
            </p>
            <p>
              <strong>Report:</strong> {reportData.title}
            </p>
            <p>
              <strong>Site:</strong> {siteLabel}
            </p>
            <p>
              <strong>Range:</strong> {rangeLabel}
            </p>
            <p>
              <strong>Generated By:</strong> {currentUser?.name || 'J. Satish K Rao'}
            </p>
            <p>
              <strong>Summary Totals:</strong> Included at bottom
            </p>
          </div>
        </aside>
      </div>

      {/* Live Preview & Print Table */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              Report Preview — {reportData.title}
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              CMR Infrastructure Pvt. Ltd. · {siteLabel} · {rangeLabel}
            </p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container font-bold text-xs">
            Demonstration Data
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                {reportData.headers.map((h) => (
                  <th
                    key={h}
                    className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase whitespace-nowrap"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {reportData.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-light-surface-container-low">
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-4 py-2.5 text-sm whitespace-nowrap ${
                        cIdx === 0 ? 'font-mono font-semibold text-light-primary' : ''
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-light-surface-container border-t-2 border-light-outline-variant font-bold">
                {reportData.summaryRow.map((cell, idx) => (
                  <td key={idx} className="px-4 py-2.5 text-xs text-light-primary whitespace-nowrap">
                    {cell}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </main>
  );
};

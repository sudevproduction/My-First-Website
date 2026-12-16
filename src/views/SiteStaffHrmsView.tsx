import React, { useMemo, useState } from 'react';
import { computeNextEmployeeCode, usePortal } from '../context/PortalContext';
import { EmployeeCategory, SiteEmployee } from '../types';
import { downloadExcel } from '../utils/exportUtils';

const ALL_CATEGORIES: EmployeeCategory[] = [
  'Pump Operator',
  'Valve Operator',
  'Electrician',
  'Fitter',
  'Helper',
  'Technician',
  'Supervisor',
  'Plant Incharge',
  'Other Staff',
];

export const SiteStaffHrmsView: React.FC = () => {
  const {
    state,
    currentUser,
    canManageOrgAssets,
    canAssignValveOperator,
    assignOhtValveOperator,
    globalSearch,
    navigate,
    updatePayrollStatus,
    addSiteEmployee,
    updateSiteEmployee,
    archiveOrDeleteSiteEmployee,
    showToast,
  } = usePortal();

  const [payingSiteId, setPayingSiteId] = useState<string | null>(null);
  const [paymentRefInput, setPaymentRefInput] = useState('NEFT-992845');
  const [empSiteFilter, setEmpSiteFilter] = useState<string>('ALL');
  const [empCatFilter, setEmpCatFilter] = useState<string>('ALL');

  const [showAddEmpModal, setShowAddEmpModal] = useState(false);
  const [empSiteId, setEmpSiteId] = useState('SITE-05');
  const [empCategory, setEmpCategory] = useState<EmployeeCategory>('Pump Operator');
  const [empName, setEmpName] = useState('');
  const [editingEmp, setEditingEmp] = useState<SiteEmployee | null>(null);
  const [editEmpName, setEditEmpName] = useState('');
  const [editEmpStatus, setEditEmpStatus] = useState<SiteEmployee['status']>('Active');

  // OHT Valve Operator Assignment Dialog (HO / OMH selects Site -> OHT -> Valve Operator)
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignSiteId, setAssignSiteId] = useState('SITE-05');
  const [assignOhtAssetId, setAssignOhtAssetId] = useState('');
  const [assignOperatorCode, setAssignOperatorCode] = useState('');
  const [assignConfirmStep, setAssignConfirmStep] = useState<'change' | 'remove' | null>(null);

  const activeSites = state.sites.filter((s) => !s.archived);

  const filteredPayrolls = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return state.payrolls;
    return state.payrolls.filter(
      (p) =>
        p.siteName.toLowerCase().includes(q) ||
        p.status.toLowerCase().includes(q) ||
        p.paymentRef.toLowerCase().includes(q)
    );
  }, [state.payrolls, globalSearch]);

  const filteredEmployees = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return state.employees.filter((e) => {
      if (e.status === 'Archived') return false;
      const ms = empSiteFilter === 'ALL' || e.siteId === empSiteFilter;
      const mc = empCatFilter === 'ALL' || e.category === empCatFilter;
      const mq =
        !q ||
        e.id.toLowerCase().includes(q) ||
        (e.username || '').toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.designation || '').toLowerCase().includes(q) ||
        (e.mobile || '').toLowerCase().includes(q);
      return ms && mc && mq;
    });
  }, [state.employees, empSiteFilter, empCatFilter, globalSearch]);

  const nextCodePreview = useMemo(
    () => computeNextEmployeeCode(state.employees, empSiteId, empCategory),
    [state.employees, empSiteId, empCategory]
  );

  const totalStaff = state.payrolls.reduce((s, p) => s + p.totalStaff, 0);
  const totalPresent = state.payrolls.reduce((s, p) => s + p.presentToday, 0);
  const avgPct = totalStaff > 0 ? ((totalPresent / totalStaff) * 100).toFixed(1) : '0.0';
  const totalLiability = state.payrolls.reduce((s, p) => s + p.netPayable, 0);
  const paidLiability = state.payrolls
    .filter((p) => p.status === 'Paid')
    .reduce((s, p) => s + p.netPayable, 0);
  const pendingLiability = totalLiability - paidLiability;
  const pendingApprovalSites = state.payrolls.filter((p) => p.status !== 'Paid').length;

  const handleExport = () => {
    downloadExcel(
      'All_Sites_HRMS_Payroll_Dec2026',
      ['Site', 'Total Staff', 'Present Today', 'Attendance %', 'Net Payable (INR)', 'Payroll Status', 'Payment Ref'],
      filteredPayrolls.map((p) => [
        p.siteName,
        p.totalStaff,
        p.presentToday,
        `${p.attendancePct}%`,
        p.netPayable,
        p.status,
        p.paymentRef,
      ]),
      {
        reportTitle: 'Organisation-Wide Site Staff HRMS & Payroll',
        siteScope: `All ${activeSites.length} Sites`,
        dateRange: 'December 2026',
        generatedBy: currentUser?.name || 'O&M Head',
      },
      ['TOTAL', totalStaff, totalPresent, `${avgPct}%`, totalLiability, '—', '—']
    );
    showToast('Exported All_Sites_HRMS_Payroll_Dec2026.xls');
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    await addSiteEmployee({
      siteId: empSiteId,
      category: empCategory,
      name: empName.trim() || nextCodePreview.defaultName,
    });
    setEmpName('');
    setShowAddEmpModal(false);
  };

  const handleSaveEditEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmp) return;
    await updateSiteEmployee(editingEmp.siteId, editingEmp.id, {
      name: editEmpName.trim() || editingEmp.name,
      status: editEmpStatus,
    });
    setEditingEmp(null);
  };

  const openAssignDialog = (emp?: SiteEmployee) => {
    const targetSiteId = emp?.siteId || (empSiteFilter !== 'ALL' ? empSiteFilter : 'SITE-05');
    const siteOhts = state.assets.filter(
      (a) =>
        a.siteId === targetSiteId &&
        (a.category === 'OHT' || a.category === 'SUMP' || a.category === 'OHMBR') &&
        !a.archived &&
        a.status !== 'Archived'
    );
    const matchedOht =
      (emp?.assignedAssetId ? siteOhts.find((a) => a.name === emp.assignedAssetId) : undefined) ||
      siteOhts.find((a) => !a.assignedOperatorCode) ||
      siteOhts[0];
    setAssignSiteId(targetSiteId);
    setAssignOhtAssetId(matchedOht?.id || '');
    setAssignOperatorCode(emp?.id || matchedOht?.assignedOperatorCode || '');
    setAssignConfirmStep(null);
    setAssignModalOpen(true);
  };

  const handleSaveAssignment = async () => {
    if (!assignSiteId || !assignOhtAssetId) return;
    const targetAsset = state.assets.find((a) => a.id === assignOhtAssetId);
    const existingCode = targetAsset?.assignedOperatorCode || '';

    if (assignConfirmStep !== 'remove' && existingCode && !assignOperatorCode) {
      setAssignConfirmStep('remove');
      return;
    }
    if (
      assignConfirmStep !== 'change' &&
      existingCode &&
      assignOperatorCode &&
      existingCode !== assignOperatorCode
    ) {
      setAssignConfirmStep('change');
      return;
    }

    const ok = await assignOhtValveOperator(assignSiteId, assignOhtAssetId, assignOperatorCode || null);
    if (ok) {
      setAssignModalOpen(false);
      setAssignConfirmStep(null);
    }
  };

  return (
    <main className="p-6 pb-24 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-light-on-surface-variant mb-1">
            <button type="button" onClick={() => navigate('om-dashboard')} className="hover:text-light-primary">
              Dashboard
            </button>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span className="font-bold text-light-primary">Site Staff HRMS Overview</span>
          </nav>
          <h1 className="font-headline text-2xl font-semibold text-light-on-surface">
            Organisation-Wide Site Staff HRMS &amp; Payroll
          </h1>
          <p className="text-xs text-light-on-surface-variant mt-0.5">
            Monitoring and employee register across all {activeSites.length} sites · December 2026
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

      {/* Summary KPIs */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-light-on-surface-variant">Total Site Staff</p>
          <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">{totalStaff}</p>
          <p className="text-xs text-success">{avgPct}% Avg Attendance</p>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-light-on-surface-variant">Present Today</p>
          <p className="font-headline text-xl font-semibold text-success tabular-nums mt-1">{totalPresent}</p>
          <p className="text-xs text-light-on-surface-variant">
            {Math.max(0, totalStaff - totalPresent)} Absent / Leave
          </p>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-light-on-surface-variant">Monthly Liability</p>
          <p className="font-headline text-xl font-semibold text-light-primary tabular-nums mt-1">
            ₹{(totalLiability / 100000).toFixed(1)}L
          </p>
          <p className="text-xs text-light-on-surface-variant">{activeSites.length} Site Payrolls</p>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-light-on-surface-variant">Paid vs Pending</p>
          <p className="font-headline text-xl font-semibold text-warning tabular-nums mt-1">
            ₹{(paidLiability / 100000).toFixed(1)}L / ₹{(pendingLiability / 100000).toFixed(1)}L
          </p>
          <p className="text-xs text-light-on-surface-variant">{pendingApprovalSites} Sites Pending</p>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-light-on-surface-variant">Leave Approvals</p>
          <p className="font-headline text-xl font-semibold text-warning tabular-nums mt-1">
            {state.leaves.filter((l) => l.status === 'Pending').length}
          </p>
          <p className="text-xs text-light-on-surface-variant">Pending Review</p>
        </article>
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="font-bold text-xs text-light-on-surface-variant">Biometric Devices</p>
          <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">
            {state.devices.length}
          </p>
          <p className="text-xs text-warning">Fingerprint Not Configured</p>
        </article>
      </section>

      {/* Site-Wise Payroll Table */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3 bg-light-surface-container-low">
          <div>
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              Site-Wise Payroll Approval &amp; Attendance Summary
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Paid status shown only after payment reference is recorded
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Site</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Staff / Present</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Attendance %</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Net Payable</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Payroll Status</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Payment Ref</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredPayrolls.map((p) => (
                <tr key={p.siteId} className="hover:bg-light-surface-container-low">
                  <td
                    onClick={() => navigate('site-dashboard', { siteId: p.siteId })}
                    className="px-4 py-3 text-sm font-semibold text-light-primary cursor-pointer hover:underline"
                  >
                    {p.siteName}
                  </td>
                  <td className="px-4 py-3 font-mono text-[13px] tabular-nums">
                    {p.totalStaff} / {p.presentToday}
                  </td>
                  <td
                    className={`px-4 py-3 font-mono text-[13px] tabular-nums ${
                      p.attendancePct >= 92 ? 'text-success' : 'text-warning'
                    }`}
                  >
                    {p.attendancePct}%
                  </td>
                  <td className="px-4 py-3 font-mono text-[13px] tabular-nums">
                    ₹{p.netPayable.toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${
                        p.status === 'Paid'
                          ? 'bg-success-container text-on-success-container'
                          : p.status === 'Pending Approval'
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-critical-container text-on-critical-container'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-light-on-surface-variant">
                    {payingSiteId === p.siteId ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={paymentRefInput}
                          onChange={(e) => setPaymentRefInput(e.target.value)}
                          className="w-28 rounded border border-light-outline-variant px-2 py-1 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updatePayrollStatus(p.siteId, 'Paid', paymentRefInput);
                            setPayingSiteId(null);
                          }}
                          className="px-2 py-1 rounded bg-success text-on-success text-xs font-bold"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      p.paymentRef
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {p.status === 'Paid' ? (
                      <button
                        type="button"
                        onClick={() => navigate('salary-leave')}
                        className="font-bold text-xs text-accent hover:underline"
                      >
                        View
                      </button>
                    ) : p.status === 'Pending Approval' ? (
                      <button
                        type="button"
                        onClick={() => setPayingSiteId(p.siteId)}
                        className="px-3 py-1 rounded bg-light-primary text-light-on-primary font-bold text-xs"
                      >
                        Approve &amp; Pay
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updatePayrollStatus(p.siteId, 'Pending Approval', '—')}
                        className="font-bold text-xs text-accent hover:underline"
                      >
                        Clear Hold
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Cross-Site Employee Register (OMH & HO Team) */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              All-Sites Employee Register ({filteredEmployees.length} Records)
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Filter by site or designation · Auto-incrementing reference codes (PO, VO, ELEC, FIT, HELP, TECH, SUP)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter employees by site"
              value={empSiteFilter}
              onChange={(e) => setEmpSiteFilter(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 text-xs font-semibold"
            >
              <option value="ALL">All {activeSites.length} Sites</option>
              {activeSites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.staff})
                </option>
              ))}
            </select>
            <select
              aria-label="Filter employees by category"
              value={empCatFilter}
              onChange={(e) => setEmpCatFilter(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 text-xs font-semibold"
            >
              <option value="ALL">All Categories</option>
              {ALL_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            {canManageOrgAssets && (
              <>
                <button
                  type="button"
                  onClick={() => openAssignDialog()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-accent bg-accent-container text-on-accent-container text-xs font-bold"
                >
                  <span className="material-symbols-outlined text-[16px]">water_drop</span>
                  <span>Assign OHT Operator</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddEmpModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold"
                >
                  <span className="material-symbols-outlined text-[16px]">person_add</span>
                  <span>Add Employee</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0">
              <tr>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Username / Code</th>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Site</th>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Name &amp; Mobile</th>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Designation</th>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Assigned OHT / Asset</th>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">CTC / Status</th>
                {canManageOrgAssets && (
                  <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredEmployees.slice(0, 140).map((emp) => {
                const siteName = activeSites.find((s) => s.id === emp.siteId)?.name || emp.siteId;
                const isVo = emp.category === 'Valve Operator' || emp.additionalRole === 'Valve Operator';
                return (
                  <tr key={`${emp.siteId}-${emp.id}`} className="hover:bg-light-surface-container-low">
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-light-primary">
                      {emp.username || emp.id}
                    </td>
                    <td className="px-4 py-2.5 text-xs">{siteName}</td>
                    <td className="px-4 py-2.5">
                      <div className="text-sm font-semibold">{emp.name}</div>
                      <div className="text-[11px] font-mono text-light-on-surface-variant">
                        {emp.mobile !== undefined
                          ? emp.mobile || 'Not provided'
                          : '—'}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-light-on-surface-variant">
                      <div className="font-semibold text-light-on-surface">{emp.designation || emp.category}</div>
                      {emp.additionalRole && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-accent-container text-on-accent-container text-[10px] font-bold">
                          + {emp.additionalRole}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-light-on-surface-variant">
                      {isVo ? (
                        emp.assignedAssetId ? (
                          <span className="font-bold text-light-primary">{emp.assignedAssetId}</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-critical-container text-on-critical-container font-body text-[11px] font-bold">
                            Unassigned
                          </span>
                        )
                      ) : (
                        emp.assignedAssetId || '—'
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-col gap-1 items-start">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            emp.status === 'Active'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          {emp.status}
                        </span>
                        {emp.salaryMonthly !== undefined && (
                          <span className="font-mono text-[11px] font-semibold text-light-on-surface">
                            {emp.salaryMonthly !== null
                              ? `₹${emp.salaryMonthly.toLocaleString('en-IN')}${emp.paymentMode ? ` · ${emp.paymentMode}` : ''}`
                              : 'Salary pending'}
                          </span>
                        )}
                        {(emp.flags || []).slice(0, 2).map((f) => (
                          <span key={f} className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-semibold">
                            {f}
                          </span>
                        ))}
                      </div>
                    </td>
                    {canManageOrgAssets && (
                      <td className="px-4 py-2.5 text-xs font-bold whitespace-nowrap">
                        {isVo && canAssignValveOperator(emp.siteId) && emp.status === 'Active' && (
                          <button
                            type="button"
                            onClick={() => openAssignDialog(emp)}
                            className="text-light-primary hover:underline mr-2.5"
                          >
                            {emp.assignedAssetId ? 'Change OHT' : 'Assign OHT'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEmp(emp);
                            setEditEmpName(emp.name);
                            setEditEmpStatus(emp.status);
                          }}
                          className="text-accent hover:underline mr-2.5"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            archiveOrDeleteSiteEmployee(
                              emp.siteId,
                              emp.id,
                              emp.status === 'Active' ? 'archive' : 'permanent'
                            )
                          }
                          className="text-critical hover:underline"
                        >
                          {emp.status === 'Active' ? 'Deactivate' : 'Remove'}
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* OHT Valve Operator Assignment Audit Log */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
          <div>
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              OHT Valve Operator Assignment Audit Log ({state.assignmentAuditLog.length})
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Tracks OHT, previous operator, new operator, changed by, and timestamp across all sites
            </p>
          </div>
        </div>
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0">
              <tr>
                <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Date &amp; Time</th>
                <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Site</th>
                <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">OHT</th>
                <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Previous Operator</th>
                <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">New Operator</th>
                <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Changed By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant text-xs">
              {state.assignmentAuditLog.map((entry) => (
                <tr key={entry.id} className="hover:bg-light-surface-container-low">
                  <td className="px-4 py-2.5 font-mono text-light-on-surface-variant whitespace-nowrap">{entry.timestamp}</td>
                  <td className="px-4 py-2.5">{entry.siteName}</td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-light-primary">{entry.ohtName}</td>
                  <td className="px-4 py-2.5">
                    {entry.previousOperatorCode ? `${entry.previousOperatorCode} · ${entry.previousOperatorName}` : 'Unassigned'}
                  </td>
                  <td className="px-4 py-2.5 font-semibold">
                    {entry.newOperatorCode ? `${entry.newOperatorCode} · ${entry.newOperatorName}` : 'Unassigned'}
                  </td>
                  <td className="px-4 py-2.5">
                    {entry.changedByName} <span className="text-light-on-surface-variant">({entry.changedByRole})</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Employee Modal */}
      {showAddEmpModal && canManageOrgAssets && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">Add Site Employee</h2>
              <button type="button" onClick={() => setShowAddEmpModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddEmployee} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Assign to Site</label>
                <select
                  value={empSiteId}
                  onChange={(e) => setEmpSiteId(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  {activeSites.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Category</label>
                <select
                  value={empCategory}
                  onChange={(e) => setEmpCategory(e.target.value as EmployeeCategory)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  {ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="rounded bg-light-surface-container-low p-2.5 text-xs flex justify-between">
                <span>Auto-Generated Code:</span>
                <strong className="font-mono text-light-primary">{nextCodePreview.code}</strong>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Display Name (Editable later)</label>
                <input
                  type="text"
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  placeholder={nextCodePreview.defaultName}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddEmpModal(false)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Add Employee
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Employee Modal */}
      {editingEmp && canManageOrgAssets && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">Edit Employee · {editingEmp.id}</h2>
              <button type="button" onClick={() => setEditingEmp(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveEditEmployee} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Employee Name</label>
                <input
                  type="text"
                  required
                  value={editEmpName}
                  onChange={(e) => setEditEmpName(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Status</label>
                <select
                  value={editEmpStatus}
                  onChange={(e) => setEditEmpStatus(e.target.value as SiteEmployee['status'])}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingEmp(null)} className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Assign Valve Operator Modal (HO / OMH selects Site -> OHT -> Valve Operator) */}
      {assignModalOpen && canManageOrgAssets && (() => {
        const dialogOhts = state.assets.filter(
          (a) =>
            a.siteId === assignSiteId &&
            (a.category === 'OHT' || a.category === 'SUMP' || a.category === 'OHMBR') &&
            !a.archived &&
            a.status !== 'Archived'
        );
        const dialogOht = dialogOhts.find((a) => a.id === assignOhtAssetId) || dialogOhts[0];
        const dialogVos = state.employees.filter(
          (e) =>
            e.siteId === assignSiteId &&
            (e.category === 'Valve Operator' || e.additionalRole === 'Valve Operator') &&
            e.status === 'Active'
        );
        const existingOp = dialogOht?.assignedOperatorCode || '';

        return (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-lg font-semibold">Assign Valve Operator to OHT</h2>
                <button
                  type="button"
                  onClick={() => {
                    setAssignModalOpen(false);
                    setAssignConfirmStep(null);
                  }}
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
              <div className="flex flex-col gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">1. Select Site</label>
                  <select
                    value={assignSiteId}
                    onChange={(e) => {
                      const nextSite = e.target.value;
                      const nextOhts = state.assets.filter(
                        (a) => a.siteId === nextSite && a.category === 'OHT' && !a.archived && a.status !== 'Archived'
                      );
                      const first = nextOhts[0];
                      setAssignSiteId(nextSite);
                      setAssignOhtAssetId(first?.id || '');
                      setAssignOperatorCode(first?.assignedOperatorCode || '');
                      setAssignConfirmStep(null);
                    }}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  >
                    {activeSites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.id})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">2. Select OHT</label>
                  <select
                    value={dialogOht?.id || ''}
                    onChange={(e) => {
                      const nextOht = dialogOhts.find((a) => a.id === e.target.value);
                      setAssignOhtAssetId(e.target.value);
                      setAssignOperatorCode(nextOht?.assignedOperatorCode || '');
                      setAssignConfirmStep(null);
                    }}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  >
                    {dialogOhts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.id}) — {a.assignedOperatorCode || 'Unassigned'}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">3. Select Valve Operator</label>
                  <select
                    value={assignOperatorCode}
                    onChange={(e) => {
                      setAssignOperatorCode(e.target.value);
                      setAssignConfirmStep(null);
                    }}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  >
                    <option value="">Unassigned</option>
                    {dialogVos.map((vo) => (
                      <option key={vo.id} value={vo.id}>
                        {vo.id} · {vo.name} {vo.assignedAssetId ? `(Currently: ${vo.assignedAssetId})` : '(Available)'}
                      </option>
                    ))}
                  </select>
                </div>
                {assignConfirmStep && (
                  <div className="rounded bg-warning-container/40 border border-warning p-3 text-xs text-light-on-surface">
                    {assignConfirmStep === 'remove'
                      ? `Confirm removing ${existingOp} from ${dialogOht?.name}? Historical readings remain preserved.`
                      : `Confirm changing ${dialogOht?.name} from ${existingOp} to ${assignOperatorCode}?`}
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAssignModalOpen(false);
                      setAssignConfirmStep(null);
                    }}
                    className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAssignment}
                    className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold"
                  >
                    {assignConfirmStep ? 'Confirm Save Assignment' : 'Save Assignment'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </main>
  );
};

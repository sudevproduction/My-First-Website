import React, { useState } from 'react';
import { BrandLogo } from '../components/BrandLogo';
import { usePortal } from '../context/PortalContext';
import { triggerPrintPDF } from '../utils/exportUtils';

const PAYSLIP_PROFILES = [
  { id: 'PO-01', name: 'Pump Operator - 01', site: 'Kuthuliya (Rewa)', days: '28 / 30 (Fixed 30)', basic: 12500, hra: 3500, allow: 2000, pf: 1500, esic: 135, unpaid: 0 },
  { id: 'VO-01', name: 'Valve Operator - 01', site: 'Kuthuliya (Rewa)', days: '29 / 30 (Fixed 30)', basic: 11800, hra: 3200, allow: 1800, pf: 1416, esic: 126, unpaid: 0 },
  { id: 'PI-05', name: 'Sanjeev Tripathi', site: 'Kuthuliya (Rewa)', days: '30 / 30 (Fixed 30)', basic: 24500, hra: 7500, allow: 4000, pf: 2940, esic: 0, unpaid: 0 },
];

export const SalaryLeaveView: React.FC = () => {
  const { state, currentUser, updateLeaveStatus, createLeaveRequest, registerPlantInchargeSalary, showToast } = usePortal();
  const [selectedEmpId, setSelectedEmpId] = useState('PO-01');
  const [showApply, setShowApply] = useState(false);
  const [editingPiSiteId, setEditingPiSiteId] = useState<string | null>(null);
  const [piMonthInput, setPiMonthInput] = useState('Nov 2026');
  const [piRefInput, setPiRefInput] = useState('');
  const [piRemarksInput, setPiRemarksInput] = useState('');

  const [leaveType, setLeaveType] = useState('Casual Leave');
  const [dates, setDates] = useState('14–15 Dec 2026');
  const [days, setDays] = useState('2');
  const [reason, setReason] = useState('');

  const activeSiteId = currentUser?.siteId || state.selectedSiteId || 'SITE-05';
  const activeSite =
    state.sites.find((s) => s.id === activeSiteId) ||
    state.sites.find((s) => !s.archived) ||
    state.sites[0];

  const scopedLeaves = currentUser?.siteId
    ? state.leaves.filter((lv) => lv.siteId === currentUser.siteId)
    : state.leaves;

  const canManagePiSalary =
    currentUser?.role === 'MD' ||
    currentUser?.role === 'CEO' ||
    currentUser?.role === 'OMH' ||
    currentUser?.role === 'HO' ||
    currentUser?.role === 'PI';
  const visiblePayrolls = state.payrolls.filter((p) => {
    const site = state.sites.find((s) => s.id === p.siteId && !s.archived);
    if (!site) return false;
    if (currentUser?.role === 'PI' && currentUser.siteId) {
      return p.siteId === currentUser.siteId;
    }
    return true;
  });
  const paidCount = visiblePayrolls.filter((p) => p.piSalaryPaid ?? p.status === 'Paid').length;
  const unpaidCount = visiblePayrolls.length - paidCount;

  const canViewSiteSalaries = Boolean(
    currentUser &&
      (['MD', 'CEO', 'OMH', 'HO'].includes(currentUser.role) ||
        (currentUser.role === 'PI' && currentUser.siteId === activeSite.id))
  );

  const damehdiEmployees =
    activeSite.id === 'SITE-01' && canViewSiteSalaries
      ? state.employees.filter((e) => e.siteId === 'SITE-01' && e.status !== 'Archived')
      : [];

  const payslipOptions =
    damehdiEmployees.length > 0
      ? damehdiEmployees.map((de) => {
          const ctc = de.salaryMonthly ?? 0;
          const basic = Math.round(ctc * 0.6);
          const hra = Math.round(ctc * 0.25);
          const allow = Math.max(0, ctc - basic - hra);
          return {
            id: de.username || de.id,
            name: de.name,
            designation: de.designation || de.category,
            site: activeSite.name,
            days: '30 / 30 (Monthly CTC)',
            basic,
            hra,
            allow,
            pf: 0,
            esic: 0,
            unpaid: 0,
            salaryPending: de.salaryMonthly === null || de.salaryMonthly === undefined,
            paymentMode: de.paymentMode || '',
            dutyNote: de.dutyNote || '',
          };
        })
      : PAYSLIP_PROFILES.map((p) => ({
          ...p,
          designation: p.name,
          salaryPending: false,
          paymentMode: '',
          dutyNote: '',
        }));

  const emp = payslipOptions.find((p) => p.id === selectedEmpId) || payslipOptions[0];
  const displayEmpName =
    damehdiEmployees.length > 0
      ? `${emp.name} (${emp.designation})`
      : emp.id.startsWith('PI-')
      ? activeSite.incharge
      : emp.name;
  const displaySiteName = activeSite.name;
  const gross = emp.basic + emp.hra + emp.allow;
  const totalDed = emp.pf + emp.esic + emp.unpaid;
  const net = gross - totalDed;

  const handleApplyLeave = (e: React.FormEvent) => {
    e.preventDefault();
    createLeaveRequest({
      empId: emp.id,
      empName: displayEmpName,
      siteId: activeSite.id,
      leaveType,
      dates,
      days: parseInt(days, 10) || 1,
      reason: reason.trim() || 'Personal leave request',
    });
    setReason('');
    setShowApply(false);
  };

  return (
    <main className="p-6 pb-24 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Printable Salary Slip Card */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo className="h-9 w-auto object-contain shrink-0" />
            <div className="min-w-0">
              <h1 className="font-bold text-[15px] text-light-primary">Salary Slip — Nov 2026</h1>
              <p className="text-xs text-light-on-surface-variant">
                CMR Infrastructure Pvt. Ltd. · {damehdiEmployees.length > 0 ? 'Damehdi Live Register' : 'Demonstration Data'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 no-print">
            <select
              aria-label="Select Employee Payslip"
              value={emp.id}
              onChange={(e) => setSelectedEmpId(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1.5 text-xs font-mono max-w-[220px]"
            >
              {payslipOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} · {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                showToast(`Preparing SalarySlip_${emp.id}_Nov2026.pdf...`);
                triggerPrintPDF();
              }}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-bold text-xs"
            >
              <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
              <span>Download PDF</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded bg-light-surface-container-low p-3.5 text-xs">
          <p><strong>Employee ID:</strong> <span className="font-mono">{emp.id}</span></p>
          <p><strong>Designation:</strong> {displayEmpName}</p>
          <p><strong>Site:</strong> {displaySiteName}</p>
          <p>
            <strong>Payable Days:</strong> <span className="font-mono tabular-nums">{emp.days}</span>
            {emp.paymentMode ? ` · Mode: ${emp.paymentMode}` : ''}
          </p>
          {emp.dutyNote && (
            <p className="col-span-2 text-light-primary font-semibold">
              Duty Breakdown: {emp.dutyNote}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded border border-light-outline-variant p-3.5">
            <h2 className="font-bold text-xs text-light-primary uppercase mb-2">Earnings</h2>
            <div className="flex justify-between text-xs py-1"><span>Basic Pay</span><span className="font-mono tabular-nums">₹{emp.basic.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between text-xs py-1"><span>HRA</span><span className="font-mono tabular-nums">₹{emp.hra.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between text-xs py-1"><span>Field Allowance</span><span className="font-mono tabular-nums">₹{emp.allow.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between text-sm font-bold border-t border-light-outline-variant pt-2 mt-1"><span>Gross Pay</span><span className="font-mono tabular-nums">₹{gross.toLocaleString('en-IN')}</span></div>
          </div>

          <div className="rounded border border-light-outline-variant p-3.5">
            <h2 className="font-bold text-xs text-critical uppercase mb-2">Deductions</h2>
            <div className="flex justify-between text-xs py-1"><span>PF Contribution</span><span className="font-mono tabular-nums">₹{emp.pf.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between text-xs py-1"><span>ESIC</span><span className="font-mono tabular-nums">₹{emp.esic.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between text-xs py-1"><span>Unpaid Leave (0d)</span><span className="font-mono tabular-nums">₹{emp.unpaid.toLocaleString('en-IN')}</span></div>
            <div className="flex justify-between text-sm font-bold border-t border-light-outline-variant pt-2 mt-1"><span>Total Deductions</span><span className="font-mono tabular-nums">₹{totalDed.toLocaleString('en-IN')}</span></div>
          </div>
        </div>

        {emp.salaryPending ? (
          <div className="rounded bg-amber-100 text-amber-900 border border-amber-300 p-4 flex items-center justify-between">
            <span className="font-headline text-base font-semibold">Monthly CTC Status</span>
            <span className="font-headline text-lg font-bold">Salary pending</span>
          </div>
        ) : (
          <div className="rounded bg-success-container text-on-success-container p-4 flex items-center justify-between">
            <span className="font-headline text-base font-semibold">Net Payable Salary</span>
            <span className="font-headline text-2xl font-semibold tabular-nums">₹{net.toLocaleString('en-IN')}</span>
          </div>
        )}
      </section>

      {/* Leave Balances & Plant Incharge Approval Queue */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-xl font-semibold text-light-on-surface">
            Leave Balances &amp; Site Approvals
          </h2>
          <button
            type="button"
            onClick={() => setShowApply((s) => !s)}
            className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-bold text-light-primary hover:bg-light-surface-container-low"
          >
            {showApply ? 'Close Form' : 'Apply Leave'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded bg-light-surface-container-low p-3 text-center">
            <p className="font-bold text-xs text-light-on-surface-variant">Casual Leave</p>
            <p className="font-headline text-xl font-semibold text-light-primary tabular-nums">6 / 12</p>
          </div>
          <div className="rounded bg-light-surface-container-low p-3 text-center">
            <p className="font-bold text-xs text-light-on-surface-variant">Sick Leave</p>
            <p className="font-headline text-xl font-semibold text-light-primary tabular-nums">5 / 8</p>
          </div>
          <div className="rounded bg-light-surface-container-low p-3 text-center">
            <p className="font-bold text-xs text-light-on-surface-variant">Compensatory</p>
            <p className="font-headline text-xl font-semibold text-success tabular-nums">2</p>
          </div>
        </div>

        {showApply && (
          <form onSubmit={handleApplyLeave} className="rounded border border-accent bg-accent-container/30 p-4 flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-2">
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs"
              >
                <option>Casual Leave</option>
                <option>Sick Leave</option>
                <option>Emergency Leave</option>
              </select>
              <input
                type="text"
                value={dates}
                onChange={(e) => setDates(e.target.value)}
                placeholder="Dates"
                className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min="1"
                value={days}
                onChange={(e) => setDays(e.target.value)}
                placeholder="Days"
                className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for leave..."
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs"
            />
            <button type="submit" className="self-end px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold">
              Submit Leave Request
            </button>
          </form>
        )}

        <div className="flex flex-col gap-3">
          {scopedLeaves.map((lv) => (
            <div key={lv.id} className="rounded border border-light-outline-variant p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-sm text-light-on-surface">
                    {lv.empId} · {lv.empName}
                  </p>
                  <p className="text-xs text-light-on-surface-variant">
                    {lv.leaveType} · {lv.dates} ({lv.days} {lv.days === 1 ? 'Day' : 'Days'}) · {lv.reason}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-bold text-xs shrink-0 ${
                    lv.status === 'Approved'
                      ? 'bg-success-container text-on-success-container'
                      : lv.status === 'Rejected'
                      ? 'bg-critical-container text-on-critical-container'
                      : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  {lv.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => updateLeaveStatus(lv.id, 'Approved')}
                  className="px-3 py-1.5 rounded bg-success text-on-success font-bold text-xs"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => updateLeaveStatus(lv.id, 'Rejected')}
                  className="px-3 py-1.5 rounded bg-critical text-on-critical font-bold text-xs"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => updateLeaveStatus(lv.id, 'Clarification Requested')}
                  className="px-3 py-1.5 rounded border border-light-outline-variant text-light-on-surface font-bold text-xs"
                >
                  Request Clarification
                </button>
                <button
                  type="button"
                  onClick={() => updateLeaveStatus(lv.id, 'Forwarded to HO')}
                  className="px-3 py-1.5 rounded border border-light-outline-variant text-light-primary font-bold text-xs"
                >
                  Forward to HO
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Plant Incharge Salary Payment Register (PI, HO Team, O&M Head) */}
      {canManagePiSalary && (
        <section className="lg:col-span-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="p-5 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-lg font-semibold text-light-on-surface">
                Plant Incharge Salary Register (Paid / Not Paid)
              </h2>
              <p className="text-xs text-light-on-surface-variant mt-0.5">
                Register and track whether each site&apos;s Plant Incharge salary has been paid or not
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-bold text-xs tabular-nums">
                Paid: {paidCount}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-critical-container text-on-critical-container font-bold text-xs tabular-nums">
                Not Paid: {unpaidCount}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Site</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Plant Incharge</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Month</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Salary Status</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Payment Ref / Remarks</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Last Registered</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Register Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {visiblePayrolls.map((p) => {
                  const siteObj = state.sites.find((s) => s.id === p.siteId);
                  const isPaid = p.piSalaryPaid ?? p.status === 'Paid';
                  const isEditing = editingPiSiteId === p.siteId;

                  return (
                    <tr key={p.siteId} className="hover:bg-light-surface-container-low">
                      <td className="px-4 py-3 text-sm font-semibold text-light-primary">
                        {p.siteName}
                        <span className="block font-mono text-[11px] font-normal text-light-on-surface-variant">
                          {p.siteId}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-light-on-surface">
                        {siteObj?.incharge || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-light-on-surface">
                        {isEditing ? (
                          <input
                            type="text"
                            value={piMonthInput}
                            onChange={(e) => setPiMonthInput(e.target.value)}
                            className="w-24 rounded border border-light-outline-variant bg-light-surface-container-lowest px-2 py-1 text-xs font-mono"
                            placeholder="Nov 2026"
                          />
                        ) : (
                          p.piSalaryMonth || 'Nov 2026'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${
                            isPaid
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-critical-container text-on-critical-container'
                          }`}
                        >
                          {isPaid ? 'Paid' : 'Not Paid'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-light-on-surface-variant">
                        {isEditing ? (
                          <div className="flex flex-col gap-1.5 min-w-[180px]">
                            <input
                              type="text"
                              value={piRefInput}
                              onChange={(e) => setPiRefInput(e.target.value)}
                              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2 py-1 text-xs font-mono"
                              placeholder="UTR / Ref No."
                            />
                            <input
                              type="text"
                              value={piRemarksInput}
                              onChange={(e) => setPiRemarksInput(e.target.value)}
                              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2 py-1 text-xs"
                              placeholder="Remarks (optional)"
                            />
                          </div>
                        ) : (
                          <div>
                            <span className="font-mono">{p.piSalaryRef || p.paymentRef || '—'}</span>
                            {p.piSalaryRemarks && (
                              <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                                {p.piSalaryRemarks}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-light-on-surface-variant">
                        {p.piSalaryUpdatedBy ? (
                          <div>
                            <p className="font-semibold text-light-on-surface">{p.piSalaryUpdatedBy}</p>
                            <p className="font-mono">{p.piSalaryUpdatedAt}</p>
                          </div>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                registerPlantInchargeSalary(p.siteId, true, {
                                  month: piMonthInput,
                                  paymentRef: piRefInput,
                                  remarks: piRemarksInput,
                                });
                                setEditingPiSiteId(null);
                              }}
                              className="px-2.5 py-1 rounded bg-success text-on-success font-bold text-xs"
                            >
                              Save Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                registerPlantInchargeSalary(p.siteId, false, {
                                  month: piMonthInput,
                                  paymentRef: piRefInput || '—',
                                  remarks: piRemarksInput,
                                });
                                setEditingPiSiteId(null);
                              }}
                              className="px-2.5 py-1 rounded bg-critical text-on-critical font-bold text-xs"
                            >
                              Save Not Paid
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPiSiteId(null)}
                              className="px-2 py-1 rounded border border-light-outline-variant text-xs font-bold"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPiSiteId(p.siteId);
                                setPiMonthInput(p.piSalaryMonth || 'Nov 2026');
                                setPiRefInput(p.piSalaryRef && p.piSalaryRef !== '—' ? p.piSalaryRef : '');
                                setPiRemarksInput(p.piSalaryRemarks || '');
                              }}
                              className="px-2.5 py-1 rounded border border-light-outline-variant text-light-primary font-bold text-xs hover:bg-light-surface-container-low"
                            >
                              Register / Update
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                registerPlantInchargeSalary(p.siteId, !isPaid, {
                                  month: p.piSalaryMonth || 'Nov 2026',
                                  paymentRef: !isPaid ? p.piSalaryRef : '—',
                                })
                              }
                              className={`px-2.5 py-1 rounded font-bold text-xs ${
                                isPaid
                                  ? 'bg-critical-container text-on-critical-container'
                                  : 'bg-success-container text-on-success-container'
                              }`}
                            >
                              {isPaid ? 'Mark Not Paid' : 'Mark Paid'}
                            </button>
                          </div>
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

      {/* Damehdi Site Staff Salary & Payment Mode Register (Restricted to Admins & Damehdi PI) */}
      {damehdiEmployees.length > 0 && canViewSiteSalaries && (
        <section className="lg:col-span-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="p-5 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-lg font-semibold text-light-on-surface">
                Damehdi Monthly CTC &amp; Payment Mode Register ({damehdiEmployees.length} Personnel)
              </h2>
              <p className="text-xs text-light-on-surface-variant mt-0.5">
                Confidential salary records visible only to MD, CEO, O&amp;M Head, HO Team, and Damehdi Plant Incharge
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-accent-container text-on-accent-container text-xs font-bold tabular-nums">
              Total Monthly CTC: ₹{damehdiEmployees.reduce((s, e) => s + (e.salaryMonthly || 0), 0).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0">
                <tr>
                  <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Username</th>
                  <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Name</th>
                  <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Designation</th>
                  <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Monthly CTC</th>
                  <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Payment Mode</th>
                  <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Notes &amp; Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant text-xs">
                {damehdiEmployees.map((de) => (
                  <tr
                    key={de.id}
                    onClick={() => setSelectedEmpId(de.username || de.id)}
                    className="cursor-pointer hover:bg-light-surface-container-low"
                  >
                    <td className="px-4 py-2.5 font-mono font-bold text-light-primary">{de.username || de.id}</td>
                    <td className="px-4 py-2.5 font-semibold text-sm">{de.name}</td>
                    <td className="px-4 py-2.5">{de.designation || de.category}</td>
                    <td className="px-4 py-2.5 font-mono font-bold tabular-nums">
                      {de.salaryMonthly !== null && de.salaryMonthly !== undefined ? (
                        `₹${de.salaryMonthly.toLocaleString('en-IN')}`
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">Salary pending</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {de.paymentMode === 'Bank' ? (
                        <span>
                          Bank <span className="text-[11px] text-light-on-surface-variant">(Bank details not provided)</span>
                        </span>
                      ) : de.paymentMode === 'Cash' ? (
                        'Cash'
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {de.dutyNote && <div className="text-light-on-surface-variant">{de.dutyNote}</div>}
                      {(de.flags || []).filter((f) => f !== 'Default password – change required').map((f) => (
                        <span key={f} className="inline-block mr-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-semibold">
                          {f}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
};

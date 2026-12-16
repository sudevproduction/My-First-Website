import React, { useMemo, useRef, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { RaBill } from '../types';
import { downloadExcel } from '../utils/exportUtils';

function billBadgeClasses(status: RaBill['status']) {
  switch (status) {
    case 'Completed':
    case 'Submitted':
      return 'bg-success-container text-on-success-container';
    case 'Ready for Review':
      return 'bg-warning-container text-on-warning-container';
    case 'In Progress':
      return 'bg-accent-container text-on-accent-container';
    default:
      return 'bg-light-surface-container text-light-on-surface-variant';
  }
}

export const HoRaBillDashboardView: React.FC = () => {
  const {
    state,
    currentUser,
    isOrgAdminRole,
    globalSearch,
    navigate,
    uploadRaBillWorkbook,
    downloadRaBillExcel,
    updateRaBillStatus,
    addRaBillComment,
    showToast,
  } = usePortal();

  const activeSites = state.sites.filter((s) => !s.archived);
  const [siteId, setSiteId] = useState(activeSites[0]?.id || 'SITE-05');
  const [billName, setBillName] = useState('');
  const [editableMode, setEditableMode] = useState<'all-non-formula' | 'ranges'>('all-non-formula');
  const [editRange, setEditRange] = useState('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [returningBillId, setReturningBillId] = useState<string | null>(null);
  const [returnComment, setReturnComment] = useState('');

  const filteredBills = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return state.raBills;
    return state.raBills.filter(
      (b) =>
        b.siteName.toLowerCase().includes(q) ||
        b.billNumber.toLowerCase().includes(q) ||
        b.namePeriod.toLowerCase().includes(q) ||
        (b.sourceFileName || '').toLowerCase().includes(q)
    );
  }, [state.raBills, globalSearch]);

  const counts = useMemo(() => {
    const total = state.raBills.length;
    const notStarted = state.raBills.filter((b) => b.status === 'Not Started').length;
    const inProgress = state.raBills.filter((b) => b.status === 'In Progress').length;
    const review = state.raBills.filter((b) => b.status === 'Ready for Review').length;
    const completed = state.raBills.filter((b) => b.status === 'Completed').length;
    const submitted = state.raBills.filter((b) => b.status === 'Submitted').length;
    return { total, notStarted, inProgress, review, completed, submitted };
  }, [state.raBills]);

  const activeSiteIds = new Set(activeSites.map((s) => s.id));
  const activeAssets = state.assets.filter((a) => !a.archived && a.status !== 'Archived' && activeSiteIds.has(a.siteId));
  const totalIps = activeAssets.filter((a) => a.category === 'IPS').length;
  const totalOhmbr = activeAssets.filter((a) => a.category === 'OHMBR').length;
  const totalOhts = activeAssets.filter((a) => a.category === 'OHT').length;
  const totalEmployees = state.employees.filter((e) => e.status !== 'Archived' && activeSiteIds.has(e.siteId)).length;

  const handlePublish = async (openInEditor = false) => {
    if (!uploadedFile) {
      showToast('Please select your .xlsx or .xls Excel workbook first.');
      return;
    }
    if (editableMode === 'ranges' && !editRange.trim()) {
      showToast('Enter editable cell range(s) or switch to "All non-formula cells".');
      return;
    }
    setUploading(true);
    const res = await uploadRaBillWorkbook({
      file: uploadedFile,
      siteId,
      namePeriod: billName.trim() || undefined,
      editableMode,
      editableRange: editableMode === 'ranges' ? editRange.trim() : undefined,
    });
    setUploading(false);
    if (res.ok && res.bill) {
      setUploadedFile(null);
      setBillName('');
      setEditRange('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (openInEditor) {
        navigate('ra-bill-editor', { billId: res.bill.id });
      }
    }
  };

  const handleDownloadSummary = () => {
    downloadExcel(
      'Organisation_RA_Bill_Status_Summary',
      ['Bill #', 'Site', 'Workbook / Period', 'Source File', 'Updated By', 'Completion', 'Status'],
      state.raBills.map((b) => [
        b.billNumber,
        b.siteName,
        b.namePeriod,
        b.sourceFileName || '-',
        b.updatedBy,
        `${Math.round((b.mandatoryFilled / Math.max(1, b.mandatoryTotal)) * 100)}% (${b.mandatoryFilled}/${b.mandatoryTotal})`,
        b.status,
      ]),
      {
        reportTitle: 'Centralised RA Bill Status Summary',
        siteScope: `All ${activeSites.length} Sites`,
        dateRange: 'Live Register',
        generatedBy: currentUser?.name || 'HO Admin',
      }
    );
    showToast('Downloading Organisation_RA_Bill_Status_Summary.xls');
  };

  if (!isOrgAdminRole(currentUser?.role)) {
    return (
      <main className="p-6 max-w-lg mx-auto w-full">
        <section className="rounded-md bg-light-surface-container-lowest border border-critical p-6 flex items-start gap-3">
          <span className="material-symbols-outlined text-critical text-[24px]">lock</span>
          <div>
            <h1 className="font-headline text-lg font-semibold text-light-on-surface">
              Access Denied — Site-Wise RA Bill Privacy
            </h1>
            <p className="text-sm text-light-on-surface-variant mt-1">
              Centralised all-sites RA Bill dashboard is restricted to MD, CEO, O&amp;M Head, and HO Team.
              {currentUser?.role === 'PI' && ' Use your own Site Dashboard or RA Bill Editor for your assigned site.'}
            </p>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="p-6 pb-24 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-light-on-surface-variant mb-1">
            <button type="button" onClick={() => navigate('om-dashboard')} className="hover:text-light-primary">
              Dashboard
            </button>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span className="font-bold text-light-primary">Centralised RA Bill Dashboard</span>
          </nav>
          <h1 className="font-headline text-2xl font-semibold text-light-on-surface">
            Centralised RA Bill Management ({activeSites.length} Sites)
          </h1>
          <p className="text-xs text-light-on-surface-variant mt-0.5">
            Upload your exact site Excel workbooks (.xlsx / .xls) — sheets, formulas, merges &amp; formatting preserved natively
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('om-dashboard')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">location_city</span>
            <span className="font-bold text-sm">Manage Sites &amp; Assets ({activeSites.length})</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSummary}
            className="inline-flex items-center gap-2 px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span className="font-bold text-sm">Download Summary</span>
          </button>
        </div>
      </div>

      {/* Live Organisation Asset & Employee Overview Bar */}
      <section className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span><strong className="font-mono text-light-primary">{activeSites.length}</strong> Sites</span>
          <span><strong className="font-mono text-light-primary">{totalIps}</strong> IPS</span>
          <span><strong className="font-mono text-light-primary">{totalOhmbr}</strong> OHMBRs</span>
          <span><strong className="font-mono text-light-primary">{totalOhts}</strong> OHTs</span>
          <span><strong className="font-mono text-light-primary">{totalEmployees}</strong> Site Employees</span>
        </div>
        <button
          type="button"
          onClick={() => navigate('site-staff-hrms')}
          className="font-bold text-accent hover:underline"
        >
          Open All-Sites Employee &amp; Payroll Register →
        </button>
      </section>

      {/* Progress Summary Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
          <p className="font-bold text-xs text-light-on-surface-variant">Total Bills</p>
          <p className="font-headline text-xl font-semibold text-light-on-surface tabular-nums mt-1">{counts.total}</p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
          <p className="font-bold text-xs text-light-on-surface-variant">Not Started</p>
          <p className="font-headline text-xl font-semibold text-light-on-surface-variant tabular-nums mt-1">{counts.notStarted}</p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
          <p className="font-bold text-xs text-accent">In Progress</p>
          <p className="font-headline text-xl font-semibold text-accent tabular-nums mt-1">{counts.inProgress}</p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
          <p className="font-bold text-xs text-warning">Ready for Review</p>
          <p className="font-headline text-xl font-semibold text-warning tabular-nums mt-1">{counts.review}</p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
          <p className="font-bold text-xs text-success">Completed</p>
          <p className="font-headline text-xl font-semibold text-success tabular-nums mt-1">{counts.completed}</p>
        </div>
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5">
          <p className="font-bold text-xs text-success">Submitted</p>
          <p className="font-headline text-xl font-semibold text-success tabular-nums mt-1">{counts.submitted}</p>
        </div>
      </section>

      {/* Upload Exact Excel Workbook + Site Bills */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4">
          <div>
            <h2 className="font-bold text-[15px] text-light-on-surface">Upload Site RA Bill Excel</h2>
            <p className="text-xs text-light-on-surface-variant mt-0.5">
              Portal works strictly on your uploaded Excel sheets without modifying your format.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <div>
              <label htmlFor="bill-site" className="block font-bold text-xs text-light-on-surface mb-1">
                Assign to Site
              </label>
              <select
                id="bill-site"
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm focus:border-accent focus:outline-none"
              >
                {activeSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="bill-name" className="block font-bold text-xs text-light-on-surface mb-1">
                RA Bill Name / Period (Optional)
              </label>
              <input
                id="bill-name"
                type="text"
                value={billName}
                onChange={(e) => setBillName(e.target.value)}
                placeholder="Defaults to uploaded Excel filename"
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <span className="block font-bold text-xs text-light-on-surface mb-1">
                Cell Edit Permission
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setEditableMode('all-non-formula')}
                  className={`px-2.5 py-2 rounded border font-bold text-left ${
                    editableMode === 'all-non-formula'
                      ? 'border-accent bg-accent-container text-on-accent-container'
                      : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant'
                  }`}
                >
                  All Non-Formula Cells
                </button>
                <button
                  type="button"
                  onClick={() => setEditableMode('ranges')}
                  className={`px-2.5 py-2 rounded border font-bold text-left ${
                    editableMode === 'ranges'
                      ? 'border-accent bg-accent-container text-on-accent-container'
                      : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant'
                  }`}
                >
                  Lock Outside Ranges
                </button>
              </div>
            </div>

            {editableMode === 'ranges' && (
              <div>
                <label htmlFor="edit-range" className="block font-bold text-xs text-light-on-surface mb-1">
                  Allowed Excel Ranges (e.g. Sheet1!C6:C25, BOQ!D4:E20)
                </label>
                <input
                  id="edit-range"
                  type="text"
                  value={editRange}
                  onChange={(e) => setEditRange(e.target.value)}
                  placeholder="Sheet1!C6:C25"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-mono text-[13px] focus:border-accent focus:outline-none"
                />
              </div>
            )}

            <label className="cursor-pointer rounded border-2 border-dashed border-accent bg-accent-container p-4 text-center block hover:opacity-95">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setUploadedFile(file);
                    if (!billName.trim()) {
                      setBillName(file.name.replace(/\.(xlsx|xls)$/i, ''));
                    }
                    showToast(`Selected Excel file: ${file.name}`);
                  }
                }}
              />
              <span className="material-symbols-outlined text-[28px] text-on-accent-container">upload_file</span>
              <p className="font-bold text-xs text-on-accent-container mt-1 break-all">
                {uploadedFile ? uploadedFile.name : 'Select your .xlsx / .xls Excel workbook'}
              </p>
              <p className="text-xs text-on-accent-container opacity-80 mt-0.5">
                All sheets, merged cells, styles &amp; formulas preserved intact
              </p>
            </label>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={uploading || !uploadedFile}
                onClick={() => handlePublish(true)}
                className="w-full py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-bold text-sm"
              >
                {uploading ? 'Uploading & Parsing Excel...' : 'Upload & Open in Excel Editor'}
              </button>
              <button
                type="button"
                disabled={uploading || !uploadedFile}
                onClick={() => handlePublish(false)}
                className="w-full py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low disabled:opacity-50 font-bold text-xs"
              >
                Save &amp; Publish to Site
              </button>
            </div>
          </div>
        </section>

        {/* Site-Grouped RA Bills */}
        <section className="lg:col-span-2 flex flex-col gap-4">
          {filteredBills.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-lowest border border-dashed border-light-outline-variant p-8 text-center flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant">table_view</span>
              <h3 className="font-headline text-base font-semibold text-light-on-surface">
                No RA Bill Excel Workbooks Uploaded Yet
              </h3>
              <p className="text-xs text-light-on-surface-variant max-w-md">
                Upload your own site-specific .xlsx or .xls Excel workbook on the left. No preset format is forced — every sheet, column, merge, style, and formula from your file will load directly.
              </p>
            </div>
          ) : (
            filteredBills.map((bill) => {
              const total = Math.max(1, bill.mandatoryTotal || 1);
              const pct = Math.min(100, Math.round(((bill.mandatoryFilled || 0) / total) * 100));
              return (
                <article
                  key={bill.id}
                  className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-headline text-base font-semibold text-light-on-surface">
                        {bill.siteName} · {bill.namePeriod}
                      </h3>
                      <p className="font-mono text-xs text-light-on-surface-variant">
                        Bill #{bill.billNumber} · {bill.sourceFileName || 'Excel Workbook'}
                        {bill.sheetNames?.length ? ` · ${bill.sheetNames.length} Sheet(s): ${bill.sheetNames.join(', ')}` : ''}
                      </p>
                      <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                        Updated by {bill.updatedBy} {bill.uploadedAt ? `· Uploaded ${bill.uploadedAt}` : ''}
                      </p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full font-bold text-xs ${billBadgeClasses(bill.status)}`}>
                      {bill.status}
                    </span>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-bold text-light-on-surface-variant">
                        {bill.editableMode === 'ranges'
                          ? `Editable Range (${bill.editableRange})`
                          : 'Editable Non-Formula Cells Populated'}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-accent">
                        {pct}% ({bill.mandatoryFilled} / {total})
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-light-surface-container overflow-hidden">
                      <div
                        className={`h-full rounded-full ${pct >= 100 ? 'bg-success' : 'bg-accent'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {bill.status !== 'Completed' && bill.status !== 'Submitted' && (
                      <button
                        type="button"
                        onClick={() => updateRaBillStatus(bill.id, 'Completed')}
                        className="px-3 py-1.5 rounded bg-success text-on-success font-bold text-xs"
                      >
                        Approve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReturningBillId(returningBillId === bill.id ? null : bill.id)}
                      className="px-3 py-1.5 rounded border border-light-outline-variant text-light-on-surface font-bold text-xs hover:bg-light-surface-container-low"
                    >
                      Return for Correction
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('ra-bill-editor', { billId: bill.id })}
                      className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-bold text-xs hover:bg-light-primary-container"
                    >
                      Open in Excel Editor
                    </button>
                    {bill.hasWorkbook && (
                      <button
                        type="button"
                        onClick={() => downloadRaBillExcel(bill.id, bill.sourceFileName)}
                        className="px-3 py-1.5 rounded border border-light-outline-variant text-light-primary font-bold text-xs hover:bg-light-surface-container-low inline-flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[15px]">download</span>
                        <span>Download .xlsx</span>
                      </button>
                    )}
                  </div>

                  {returningBillId === bill.id && (
                    <div className="pt-2 flex flex-wrap gap-2 border-t border-light-outline-variant">
                      <input
                        type="text"
                        value={returnComment}
                        onChange={(e) => setReturnComment(e.target.value)}
                        placeholder="Enter HO correction comment..."
                        className="flex-1 min-w-[200px] rounded border border-light-outline-variant px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          addRaBillComment(bill.id, returnComment || 'Returned by HO for cell verification.');
                          updateRaBillStatus(bill.id, 'In Progress');
                          setReturnComment('');
                          setReturningBillId(null);
                        }}
                        className="px-3 py-1.5 rounded bg-warning text-on-warning font-bold text-xs"
                      >
                        Send Back
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      </div>
    </main>
  );
};

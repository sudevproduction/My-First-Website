import React, { useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { ScadaIssueTicket, ScadaSolverStatus, SiteInfo } from '../types';

const SOLVER_STATUSES: ScadaSolverStatus[] = [
  'Reported',
  'Handed Over to SCADA Agency',
  'Under Progress',
  'Resolved',
];

function computeDaysOpen(createdIso: string, resolvedAt?: string): number {
  const start = new Date(createdIso).getTime();
  if (Number.isNaN(start)) return 0;
  const end = resolvedAt ? new Date(`${resolvedAt}T23:59:59`).getTime() : Date.now();
  const diff = Math.max(0, Math.floor((end - start) / (1000 * 60 * 60 * 24)));
  return diff;
}

function solverBadgeClass(status: ScadaSolverStatus): string {
  switch (status) {
    case 'Reported':
      return 'bg-critical-container text-on-critical-container';
    case 'Handed Over to SCADA Agency':
      return 'bg-warning-container text-on-warning-container';
    case 'Under Progress':
      return 'bg-blue-100 text-blue-800';
    case 'Resolved':
      return 'bg-success-container text-on-success-container';
  }
}

function readImageFile(file: File): Promise<{ dataUrl: string; filename: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ dataUrl: String(reader.result || ''), filename: file.name });
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export const SiteScadaOverviewCard: React.FC<{
  site: SiteInfo;
  onOpenFullTab?: () => void;
}> = ({ site, onOpenFullTab }) => {
  const { state, currentUser, submitScadaDailyStatus } = usePortal();
  const todayIso = new Date().toISOString().slice(0, 10);

  const isSitePi = Boolean(currentUser?.role === 'PI' && currentUser.siteId === site.id);
  const todayRecord = useMemo(
    () => state.scadaStatuses.find((s) => s.siteId === site.id && s.date === todayIso),
    [state.scadaStatuses, site.id, todayIso]
  );

  const pendingConfirmTicket = useMemo(
    () =>
      state.scadaTickets.find(
        (t) => t.siteId === site.id && t.problemSolverStatus === 'Resolved' && t.piStatus !== 'Resolved & Confirmed'
      ),
    [state.scadaTickets, site.id]
  );

  const activeOpenTicket = useMemo(
    () =>
      state.scadaTickets.find(
        (t) => t.siteId === site.id && t.piStatus !== 'Resolved & Confirmed'
      ),
    [state.scadaTickets, site.id]
  );

  const [notWorkingFormOpen, setNotWorkingFormOpen] = useState(false);
  const [reasonText, setReasonText] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [photoFilename, setPhotoFilename] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFormError('Photo file size must be under 2 MB.');
      return;
    }
    try {
      const res = await readImageFile(file);
      setPhotoDataUrl(res.dataUrl);
      setPhotoFilename(res.filename);
      setFormError(null);
    } catch {
      setFormError('Unable to read selected image file.');
    }
  };

  const handleWorkingClick = async () => {
    setFormError(null);
    setSubmitting(true);
    const res = await submitScadaDailyStatus(site.id, {
      status: 'Working',
      confirmTicketId: pendingConfirmTicket?.id,
    });
    setSubmitting(false);
    if (res.ok) {
      setNotWorkingFormOpen(false);
      setReasonText('');
      setPhotoDataUrl(undefined);
      setPhotoFilename(undefined);
    } else {
      setFormError(res.error || 'Could not submit Working status.');
    }
  };

  const handleNotWorkingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonText.trim()) {
      setFormError('Reason / Problem Description is mandatory when SCADA is Not Working.');
      return;
    }
    setFormError(null);
    setSubmitting(true);
    const res = await submitScadaDailyStatus(site.id, {
      status: 'Not Working',
      reason: reasonText.trim(),
      photoDataUrl,
      photoFilename,
      reopenTicketId: pendingConfirmTicket?.id,
    });
    setSubmitting(false);
    if (res.ok) {
      setNotWorkingFormOpen(false);
      setReasonText('');
      setPhotoDataUrl(undefined);
      setPhotoFilename(undefined);
    } else {
      setFormError(res.error || 'Could not submit Not Working report.');
    }
  };

  const canClickWorking =
    isSitePi && (Boolean(pendingConfirmTicket) || !todayRecord);
  const canClickNotWorking =
    isSitePi && (Boolean(pendingConfirmTicket) || !todayRecord || todayRecord.status === 'Working');

  return (
    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              SCADA Status – Today ({todayIso})
            </h2>
            {!todayRecord ? (
              <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container text-xs font-bold">
                SCADA Status Pending
              </span>
            ) : todayRecord.status === 'Working' ? (
              <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-xs font-bold">
                WORKING
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-critical-container text-on-critical-container text-xs font-bold">
                NOT WORKING
              </span>
            )}
          </div>
          {todayRecord ? (
            <p className="text-xs text-light-on-surface-variant mt-1">
              Submitted at <strong className="text-light-on-surface">{todayRecord.submittedAt}</strong> by{' '}
              <strong className="text-light-on-surface">{todayRecord.submittedByName}</strong>
              {todayRecord.ticketId ? (
                <>
                  {' '}
                  · Linked Ticket: <span className="font-mono font-bold text-critical">{todayRecord.ticketId}</span>
                </>
              ) : null}
            </p>
          ) : (
            <p className="text-xs text-amber-800 mt-1 font-medium">
              SCADA Status Pending — Plant Incharge must submit daily Working / Not Working status once every day.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSitePi && (
            <>
              <button
                type="button"
                disabled={submitting || !canClickWorking}
                onClick={handleWorkingClick}
                className={`px-4 py-2 rounded text-xs font-bold transition-colors ${
                  canClickWorking
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-emerald-100 text-emerald-700 opacity-60 cursor-not-allowed'
                }`}
              >
                {pendingConfirmTicket ? 'WORKING (Confirm & Close)' : 'WORKING'}
              </button>
              <button
                type="button"
                disabled={submitting || !canClickNotWorking}
                onClick={() => {
                  setNotWorkingFormOpen((o) => !o);
                  setFormError(null);
                }}
                className={`px-4 py-2 rounded text-xs font-bold transition-colors ${
                  canClickNotWorking
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-red-100 text-red-700 opacity-60 cursor-not-allowed'
                }`}
              >
                {pendingConfirmTicket ? 'NOT WORKING (Reopen Ticket)' : 'NOT WORKING'}
              </button>
            </>
          )}
          {onOpenFullTab && (
            <button
              type="button"
              onClick={onOpenFullTab}
              className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-primary hover:bg-light-surface-container"
            >
              SCADA History &amp; Tickets →
            </button>
          )}
        </div>
      </div>

      {pendingConfirmTicket && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
          <div>
            <strong>Verification Required:</strong> HO Team marked ticket{' '}
            <span className="font-mono font-bold">{pendingConfirmTicket.id}</span> as <strong>Resolved</strong>
            {pendingConfirmTicket.hoRemarks ? ` (${pendingConfirmTicket.hoRemarks})` : ''}.{' '}
            {isSitePi
              ? 'Verify SCADA on site and click WORKING to close, or click NOT WORKING to reopen.'
              : 'Awaiting Plant Incharge site verification.'}
          </div>
        </div>
      )}

      {!pendingConfirmTicket && activeOpenTicket && (
        <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-3 text-xs flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-bold text-light-on-surface">Active SCADA Issue:</span>{' '}
            <span className="font-mono font-semibold text-light-primary">{activeOpenTicket.id}</span> —{' '}
            <span>{activeOpenTicket.reason}</span>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${solverBadgeClass(activeOpenTicket.problemSolverStatus)}`}>
            HO Status: {activeOpenTicket.problemSolverStatus}
          </span>
        </div>
      )}

      {todayRecord?.reason && (
        <div className="rounded border border-red-200 bg-red-50/70 p-3 text-xs text-red-950">
          <span className="font-bold">Reported Problem Description:</span> {todayRecord.reason}
        </div>
      )}

      {isSitePi && notWorkingFormOpen && (
        <form
          onSubmit={handleNotWorkingSubmit}
          className="rounded border border-red-300 bg-red-50/50 p-4 flex flex-col gap-3"
        >
          <p className="text-xs font-bold text-red-900">
            {pendingConfirmTicket
              ? `Reopen SCADA Ticket (${pendingConfirmTicket.id}) — Describe why SCADA is still not working:`
              : 'SCADA Not Working Report — Auto-creates an issue ticket for HO Team'}
          </p>
          <div>
            <label className="block text-xs font-bold text-light-on-surface mb-1">
              Reason / Problem Description <span className="text-critical">*</span>
            </label>
            <textarea
              rows={2}
              required
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="Describe PLC fault, RTU power failure, telemetry offline, sensor communication loss..."
              className="w-full rounded border border-light-outline-variant bg-white px-3 py-2 text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="text-xs font-semibold text-light-on-surface-variant flex flex-wrap items-center gap-2">
              <span>Optional Photo Attachment:</span>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoSelect}
                className="text-xs file:mr-2 file:px-2.5 file:py-1 file:rounded file:border file:border-light-outline-variant file:bg-white file:text-xs file:font-bold"
              />
              {photoFilename && <span className="text-success font-bold">Attached: {photoFilename}</span>}
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNotWorkingFormOpen(false)}
                className="px-3 py-1.5 rounded border border-light-outline-variant bg-white text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : pendingConfirmTicket ? 'Reopen Ticket' : 'Submit Not Working & Raise Ticket'}
              </button>
            </div>
          </div>
          {formError && <p className="text-xs font-bold text-critical">{formError}</p>}
        </form>
      )}
      {formError && !notWorkingFormOpen && <p className="text-xs font-bold text-critical">{formError}</p>}
    </section>
  );
};

export const SiteScadaSection: React.FC<{ site: SiteInfo }> = ({ site }) => {
  const {
    state,
    currentUser,
    submitScadaDailyStatus,
    updateScadaSolverStatus,
    escalateScadaTicket,
  } = usePortal();

  const role = currentUser?.role;
  const isHo = role === 'HO';
  const isCeoOrMd = role === 'CEO' || role === 'MD';
  const isSitePi = role === 'PI' && currentUser?.siteId === site.id;
  const isOrgViewer = role === 'HO' || role === 'CEO' || role === 'MD' || role === 'OMH';

  const siteStatuses = useMemo(
    () =>
      state.scadaStatuses
        .filter((s) => s.siteId === site.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.scadaStatuses, site.id]
  );

  const siteTickets = useMemo(
    () => state.scadaTickets.filter((t) => t.siteId === site.id),
    [state.scadaTickets, site.id]
  );

  // Build 14-day calendar strip ending today
  const calendarDays = useMemo(() => {
    const map = new Map(siteStatuses.map((s) => [s.date, s]));
    const list: { date: string; label: string; status: 'Working' | 'Not Working' | 'Pending' }[] = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const rec = map.get(iso);
      list.push({
        date: iso,
        label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        status: rec ? rec.status : 'Pending',
      });
    }
    return list;
  }, [siteStatuses]);

  // All-sites ticket filters for HO / CEO / MD / OMH
  const [filterSiteId, setFilterSiteId] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterDate, setFilterDate] = useState<string>('');

  const filteredAllTickets = useMemo(() => {
    return state.scadaTickets.filter((t) => {
      if (filterSiteId !== 'ALL' && t.siteId !== filterSiteId) return false;
      if (filterStatus !== 'ALL') {
        if (filterStatus === 'Resolved & Confirmed') {
          if (t.piStatus !== 'Resolved & Confirmed') return false;
        } else if (t.problemSolverStatus !== filterStatus) {
          return false;
        }
      }
      if (filterDate && t.date !== filterDate) return false;
      return true;
    });
  }, [state.scadaTickets, filterSiteId, filterStatus, filterDate]);

  // Modals
  const [solverModalTicket, setSolverModalTicket] = useState<ScadaIssueTicket | null>(null);
  const [nextSolverStatus, setNextSolverStatus] = useState<ScadaSolverStatus>('Reported');
  const [solverRemark, setSolverRemark] = useState('');

  const [escalateTicket, setEscalateTicket] = useState<ScadaIssueTicket | null>(null);
  const [escTargetHoId, setEscTargetHoId] = useState('');
  const [escPriority, setEscPriority] = useState<'Urgent' | 'Critical' | 'High'>('Urgent');
  const [escRemark, setEscRemark] = useState('');

  const [detailTicket, setDetailTicket] = useState<ScadaIssueTicket | null>(null);
  const [reopenTicket, setReopenTicket] = useState<ScadaIssueTicket | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const activeHoUsers = useMemo(
    () => state.users.filter((u) => u.role === 'HO' && u.status === 'Active'),
    [state.users]
  );

  const openSolverModal = (tk: ScadaIssueTicket) => {
    setSolverModalTicket(tk);
    setNextSolverStatus(tk.problemSolverStatus);
    setSolverRemark(tk.hoRemarks || '');
  };

  const handleSaveSolverStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!solverModalTicket) return;
    const res = await updateScadaSolverStatus(solverModalTicket.siteId, solverModalTicket.id, {
      problemSolverStatus: nextSolverStatus,
      remark: solverRemark.trim() || undefined,
    });
    if (res.ok) setSolverModalTicket(null);
  };

  const openEscalateModal = (tk: ScadaIssueTicket) => {
    setEscalateTicket(tk);
    setEscTargetHoId(activeHoUsers[0]?.id || '');
    setEscPriority('Urgent');
    setEscRemark('');
  };

  const handleEscalateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!escalateTicket) return;
    const res = await escalateScadaTicket(escalateTicket.siteId, escalateTicket.id, {
      targetHoId: escTargetHoId,
      priority: escPriority,
      remark: escRemark.trim(),
    });
    if (res.ok) setEscalateTicket(null);
  };

  const handleReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenTicket || !reopenReason.trim()) return;
    const res = await submitScadaDailyStatus(reopenTicket.siteId, {
      status: 'Not Working',
      reason: reopenReason.trim(),
      reopenTicketId: reopenTicket.id,
    });
    if (res.ok) {
      setReopenTicket(null);
      setReopenReason('');
    }
  };

  const renderTicketsTable = (tickets: ScadaIssueTicket[], showSiteCol: boolean) => {
    if (tickets.length === 0) {
      return (
        <div className="p-6 text-center text-xs text-light-on-surface-variant">
          No data yet
        </div>
      );
    }

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
            <tr>
              <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Ticket ID</th>
              {showSiteCol && (
                <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Site</th>
              )}
              <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Date / Time</th>
              <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Reason &amp; Raised By</th>
              <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Ageing</th>
              <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Problem Solver Status</th>
              <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">PI Closure Status</th>
              <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Escalations</th>
              <th className="px-4 py-3 text-xs font-bold uppercase text-light-on-surface-variant">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {tickets.map((tk) => {
              const daysOpen = computeDaysOpen(tk.createdAtIso, tk.piStatus === 'Resolved & Confirmed' ? tk.resolvedAt : undefined);
              const isClosed = tk.piStatus === 'Resolved & Confirmed';
              const isOverdue = !isClosed && (daysOpen >= 2 || tk.escalations.length > 0);
              return (
                <tr key={tk.id} className={isOverdue ? 'bg-red-50/70' : 'hover:bg-light-surface-container-low/60'}>
                  <td className="px-4 py-3 font-mono text-xs font-bold text-light-primary whitespace-nowrap">
                    {tk.id}
                  </td>
                  {showSiteCol && (
                    <td className="px-4 py-3 text-xs font-semibold text-light-on-surface whitespace-nowrap">
                      {tk.siteName}
                    </td>
                  )}
                  <td className="px-4 py-3 text-xs text-light-on-surface-variant whitespace-nowrap tabular-nums">
                    {tk.createdAt}
                  </td>
                  <td className="px-4 py-3 text-xs max-w-xs">
                    <p className="font-semibold text-light-on-surface">{tk.reason}</p>
                    <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                      Raised by {tk.raisedByName}
                      {tk.hoRemarks ? ` · HO Remark: ${tk.hoRemarks}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[11px] tabular-nums ${
                        isClosed
                          ? 'bg-success-container text-on-success-container'
                          : isOverdue
                          ? 'bg-red-600 text-white'
                          : 'bg-light-surface-container text-light-on-surface'
                      }`}
                    >
                      {daysOpen} day{daysOpen === 1 ? '' : 's'}
                      {isOverdue ? ' · Overdue' : ''}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">
                    <span className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${solverBadgeClass(tk.problemSolverStatus)}`}>
                      {tk.problemSolverStatus}
                    </span>
                    {tk.hoUpdatedBy && (
                      <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                        {tk.hoUpdatedBy} ({tk.hoUpdatedAt})
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                        tk.piStatus === 'Resolved & Confirmed'
                          ? 'bg-success-container text-on-success-container'
                          : tk.piStatus === 'Reopened'
                          ? 'bg-critical-container text-on-critical-container'
                          : 'bg-warning-container text-on-warning-container'
                      }`}
                    >
                      {tk.piStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">
                    {tk.escalations.length > 0 ? (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-900 font-bold text-[11px]">
                        {tk.escalations.length} Escalation{tk.escalations.length > 1 ? 's' : ''} ({tk.escalations[0].priority})
                      </span>
                    ) : (
                      <span className="text-light-on-surface-variant">None</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">
                    <div className="flex flex-wrap items-center gap-2">
                      {isHo && !isClosed && (
                        <button
                          type="button"
                          onClick={() => openSolverModal(tk)}
                          className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-bold"
                        >
                          Update Status
                        </button>
                      )}
                      {isSitePi && tk.siteId === site.id && tk.problemSolverStatus === 'Resolved' && !isClosed && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              submitScadaDailyStatus(site.id, { status: 'Working', confirmTicketId: tk.id })
                            }
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-bold"
                          >
                            Confirm Working
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReopenTicket(tk);
                              setReopenReason('');
                            }}
                            className="px-2.5 py-1 rounded bg-red-600 text-white text-[11px] font-bold"
                          >
                            Reopen
                          </button>
                        </>
                      )}
                      {isCeoOrMd && !isClosed && (
                        <button
                          type="button"
                          onClick={() => openEscalateModal(tk)}
                          className="px-2.5 py-1 rounded bg-critical text-on-critical text-[11px] font-bold"
                        >
                          Escalate
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailTicket(tk)}
                        className="px-2.5 py-1 rounded border border-light-outline-variant text-[11px] font-bold text-light-primary hover:bg-light-surface-container-low"
                      >
                        Timeline
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Daily Status Submission Card */}
      <SiteScadaOverviewCard site={site} />

      {/* 14-Day Calendar Strip & Day-Wise History */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-headline text-base font-semibold text-light-on-surface">
              Day-Wise SCADA Status History — {site.name}
            </h3>
            <p className="text-xs text-light-on-surface-variant">
              Green = Working · Red = Not Working · Orange = Status Pending / Not Submitted
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Working</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Not Working</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Pending</span>
          </div>
        </div>

        <div className="p-4 border-b border-light-outline-variant">
          <div className="grid grid-cols-7 sm:grid-cols-14 gap-2">
            {calendarDays.map((day) => (
              <div
                key={day.date}
                className={`rounded border p-2 text-center ${
                  day.status === 'Working'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : day.status === 'Not Working'
                    ? 'bg-red-50 border-red-300 text-red-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
                title={`${day.date}: ${day.status}`}
              >
                <p className="text-[10px] font-bold">{day.label}</p>
                <p className="text-[10px] font-mono mt-0.5">
                  {day.status === 'Working' ? 'OK' : day.status === 'Not Working' ? 'DOWN' : 'PEND'}
                </p>
              </div>
            ))}
          </div>
        </div>

        {siteStatuses.length === 0 ? (
          <div className="p-6 text-center text-xs text-light-on-surface-variant">
            No data yet
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[340px]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0">
                <tr>
                  <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Date</th>
                  <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Status</th>
                  <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Submitted Time</th>
                  <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Submitted By</th>
                  <th className="px-4 py-2.5 text-xs font-bold uppercase text-light-on-surface-variant">Reason / Linked Ticket</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {siteStatuses.map((rec) => (
                  <tr key={rec.id} className="hover:bg-light-surface-container-low/50">
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{rec.date}</td>
                    <td className="px-4 py-2.5 text-xs">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                          rec.status === 'Working'
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-critical-container text-on-critical-container'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-light-on-surface-variant">{rec.submittedAt}</td>
                    <td className="px-4 py-2.5 text-xs font-medium">{rec.submittedByName}</td>
                    <td className="px-4 py-2.5 text-xs text-light-on-surface-variant">
                      {rec.ticketId ? <span className="font-mono font-bold text-light-primary mr-2">{rec.ticketId}</span> : null}
                      {rec.reason || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Site SCADA Issue Tickets */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline text-base font-semibold text-light-on-surface">
              SCADA Issue Tickets — {site.name} ({siteTickets.length})
            </h3>
            <p className="text-xs text-light-on-surface-variant">
              Auto-created when SCADA is marked Not Working · Overdue unresolved tickets (&ge; 2 days) highlighted in red
            </p>
          </div>
        </div>
        {renderTicketsTable(siteTickets, false)}
      </section>

      {/* Cross-Site SCADA Issues View for HO / CEO / MD / OMH */}
      {isOrgViewer && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-headline text-base font-semibold text-light-on-surface">
                SCADA Issues — All Sites ({filteredAllTickets.length})
              </h3>
              <p className="text-xs text-light-on-surface-variant">
                {isHo
                  ? 'HO Team can update Problem Solver Status across any site'
                  : isCeoOrMd
                  ? 'CEO & MD view all site SCADA tickets (read-only on Problem Solver Status) and can escalate urgent issues to HO Team'
                  : 'Organization-wide SCADA ticket monitor'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter SCADA issues by site"
                value={filterSiteId}
                onChange={(e) => setFilterSiteId(e.target.value)}
                className="rounded border border-light-outline-variant bg-white px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="ALL">All Sites</option>
                {state.sites
                  .filter((s) => !s.archived)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
              <select
                aria-label="Filter SCADA issues by status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="rounded border border-light-outline-variant bg-white px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="ALL">All Statuses</option>
                {SOLVER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
                <option value="Resolved & Confirmed">Resolved &amp; Confirmed</option>
              </select>
              <input
                type="date"
                aria-label="Filter SCADA issues by date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="rounded border border-light-outline-variant bg-white px-2.5 py-1.5 text-xs font-bold"
              />
              {filterDate && (
                <button
                  type="button"
                  onClick={() => setFilterDate('')}
                  className="text-xs font-bold text-accent hover:underline"
                >
                  Clear Date
                </button>
              )}
            </div>
          </div>
          {renderTicketsTable(filteredAllTickets, true)}
        </section>
      )}

      {/* MODAL: HO UPDATE PROBLEM SOLVER STATUS */}
      {solverModalTicket && isHo && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold">
                Update Problem Solver Status ({solverModalTicket.id})
              </h3>
              <button type="button" onClick={() => setSolverModalTicket(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveSolverStatus} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Problem Solver Status</label>
                <select
                  value={nextSolverStatus}
                  onChange={(e) => setNextSolverStatus(e.target.value as ScadaSolverStatus)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  {SOLVER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">HO Team Remark (Optional)</label>
                <textarea
                  rows={3}
                  value={solverRemark}
                  onChange={(e) => setSolverRemark(e.target.value)}
                  placeholder="Enter SCADA agency reference, technician details, or resolution note..."
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSolverModalTicket(null)}
                  className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold"
                >
                  Save Status
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CEO / MD ESCALATE TICKET */}
      {escalateTicket && isCeoOrMd && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold text-critical">
                Escalate SCADA Ticket ({escalateTicket.id})
              </h3>
              <button type="button" onClick={() => setEscalateTicket(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleEscalateSubmit} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Select HO Team Member *</label>
                <select
                  required
                  value={escTargetHoId}
                  onChange={(e) => setEscTargetHoId(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  {activeHoUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.username || u.id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Escalation Priority *</label>
                <select
                  value={escPriority}
                  onChange={(e) => setEscPriority(e.target.value as 'Urgent' | 'Critical' | 'High')}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                >
                  <option value="Urgent">Urgent</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Escalation Remark *</label>
                <textarea
                  rows={3}
                  required
                  value={escRemark}
                  onChange={(e) => setEscRemark(e.target.value)}
                  placeholder="Instruction or urgency remark for the assigned HO Team member..."
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEscalateTicket(null)}
                  className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-critical text-on-critical text-xs font-bold"
                >
                  Send Urgent Escalation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PI REOPEN TICKET */}
      {reopenTicket && isSitePi && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-base font-semibold text-critical">
                Reopen SCADA Ticket ({reopenTicket.id})
              </h3>
              <button type="button" onClick={() => setReopenTicket(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleReopenSubmit} className="flex flex-col gap-3">
              <p className="text-xs text-light-on-surface-variant">
                HO Team marked this ticket Resolved. Describe why SCADA is still not working on site:
              </p>
              <textarea
                rows={3}
                required
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Mandatory reason for reopening..."
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReopenTicket(null)}
                  className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-critical text-on-critical text-xs font-bold"
                >
                  Confirm Reopen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: TICKET TIMELINE & ESCALATION HISTORY */}
      {detailTicket && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-lg p-6 flex flex-col gap-4 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-headline text-base font-semibold">
                  {detailTicket.id} — {detailTicket.siteName}
                </h3>
                <p className="text-xs text-light-on-surface-variant">{detailTicket.reason}</p>
              </div>
              <button type="button" onClick={() => setDetailTicket(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {detailTicket.photoDataUrl && (
              <div className="rounded border border-light-outline-variant p-2 bg-light-surface-container-low">
                <p className="text-[11px] font-bold mb-1">Attached Photo ({detailTicket.photoFilename || 'Evidence'})</p>
                <img
                  src={detailTicket.photoDataUrl}
                  alt="SCADA problem attachment"
                  className="max-h-48 rounded object-contain mx-auto"
                />
              </div>
            )}

            <div>
              <h4 className="text-xs font-bold uppercase text-light-on-surface-variant mb-2">
                Status &amp; Escalation Timeline
              </h4>
              <div className="space-y-2">
                {detailTicket.statusHistory.map((h, idx) => (
                  <div key={idx} className="rounded border border-light-outline-variant p-2.5 text-xs bg-light-surface-container-low/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-light-on-surface">{h.status}</span>
                      <span className="text-[11px] font-mono text-light-on-surface-variant">{h.changedAt}</span>
                    </div>
                    <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                      By {h.changedByName} ({h.changedByRole})
                      {h.remark ? ` — ${h.remark}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {detailTicket.escalations.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase text-critical mb-2">
                  CEO / MD Escalation History
                </h4>
                <div className="space-y-2">
                  {detailTicket.escalations.map((esc) => (
                    <div key={esc.id} className="rounded border border-red-200 bg-red-50/70 p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-red-900">
                          {esc.priority} → {esc.targetHoName}
                        </span>
                        <span className="text-[11px] font-mono text-red-800">{esc.escalatedAt}</span>
                      </div>
                      <p className="text-[11px] text-red-900 mt-0.5">
                        Escalated by {esc.escalatedByName} ({esc.escalatedByRole}): {esc.remark}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

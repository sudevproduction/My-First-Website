import React, { useMemo, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { downloadExcel } from '../utils/exportUtils';

export const OhtTrackerView: React.FC = () => {
  const {
    state,
    currentUser,
    canAssignValveOperator,
    assignOhtValveOperator,
    navigate,
    showToast,
    submitOhtReading,
  } = usePortal();

  const isValveOperator = currentUser?.role === 'VO';
  const effectiveSiteId = currentUser?.siteId || state.selectedSiteId;
  const site =
    state.sites.find((s) => s.id === effectiveSiteId && !s.archived) ||
    state.sites.find((s) => !s.archived) ||
    state.sites[0];

  const canAssign = canAssignValveOperator(site.id);

  // Assignment modal states
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignOperatorCode, setAssignOperatorCode] = useState<string>('');
  const [confirmAction, setConfirmAction] = useState<'change' | 'remove' | null>(null);

  const siteTrackableAssets = useMemo(
    () =>
      state.assets.filter(
        (a) =>
          a.siteId === site.id &&
          (a.category === 'OHT' || a.category === 'SUMP' || a.category === 'OHMBR') &&
          !a.archived &&
          a.status !== 'Archived'
      ),
    [state.assets, site.id]
  );

  const siteOhtAssets = useMemo(
    () => siteTrackableAssets.filter((a) => a.category === 'OHT'),
    [siteTrackableAssets]
  );

  const activeValveOperators = useMemo(
    () =>
      state.employees.filter(
        (e) =>
          e.siteId === site.id &&
          (e.category === 'Valve Operator' || e.additionalRole === 'Valve Operator') &&
          e.status === 'Active'
      ),
    [state.employees, site.id]
  );

  const siteOhtList = useMemo(() => {
    const readingMap = new Map(state.ohts.filter((o) => o.siteId === site.id).map((o) => [o.id, o]));
    if (siteTrackableAssets.length === 0) return state.ohts.filter((o) => o.siteId === site.id);
    return siteTrackableAssets.map((a, idx) => {
      const existing = readingMap.get(a.name);
      const opCodes = a.assignedOperatorCodes && a.assignedOperatorCodes.length > 0
        ? a.assignedOperatorCodes
        : a.assignedOperatorCode
        ? [a.assignedOperatorCode]
        : [];
      const opNames = a.assignedOperatorNames && a.assignedOperatorNames.length > 0
        ? a.assignedOperatorNames
        : a.assignedOperatorName
        ? [a.assignedOperatorName]
        : [];
      const opCodeDisplay = opCodes.length > 1 ? opCodes.join(' & ') : opCodes[0] || 'Unassigned';
      const opNameDisplay = opNames.length > 1 ? opNames.join(' & ') : opNames[0] || 'Unassigned';
      if (existing) {
        return {
          ...existing,
          assetId: a.id,
          assetCategory: a.category,
          zone: a.location,
          operatorCode: opCodeDisplay,
          operatorCodes: opCodes,
          operatorName: opNameDisplay,
          meterId: a.meterId || existing.meterId,
        };
      }
      return {
        id: a.name,
        assetId: a.id,
        assetCategory: a.category,
        siteId: site.id,
        zone: a.location,
        operatorCode: opCodeDisplay,
        operatorCodes: opCodes,
        operatorName: opNameDisplay,
        meterId: a.meterId || `BFM-${site.id.slice(-2)}-${String(idx + 1).padStart(2, '0')}`,
        minMaxFlow: '110 – 220 kL/day',
        currentReading: null,
        prevReading: 10250 + idx * 110,
        lastSubmitted: 'Pending Shift',
        photoStatus: 'PHOTO NOT SUBMITTED' as const,
        history: [],
      };
    });
  }, [state.ohts, siteTrackableAssets, site.id]);

  // Strict VO enforcement inside OhtTrackerView
  if (isValveOperator) {
    const uid = (currentUser?.id || '').toUpperCase();
    const assignedAsset = siteTrackableAssets.find(
      (a) =>
        a.assignedOperatorCode?.toUpperCase() === uid ||
        (a.assignedOperatorCodes?.some((c) => c.toUpperCase() === uid) ?? false)
    );
    if (!assignedAsset) {
      return (
        <main className="p-6 max-w-lg mx-auto w-full">
          <section className="rounded-md bg-light-surface-container-lowest border border-warning p-6 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-warning text-[36px]">water_drop</span>
            <h1 className="font-headline text-lg font-semibold">
              No OHT assigned. Please contact your Plant Incharge.
            </h1>
          </section>
        </main>
      );
    }
    if (
      state.selectedOhtId &&
      state.selectedOhtId.toUpperCase() !== assignedAsset.name.toUpperCase() &&
      state.selectedOhtId.toUpperCase() !== assignedAsset.id.toUpperCase()
    ) {
      return (
        <main className="p-6 max-w-lg mx-auto w-full">
          <section className="rounded-md bg-light-surface-container-lowest border border-critical p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5 text-critical">
              <span className="material-symbols-outlined text-[28px]">gpp_bad</span>
              <h1 className="font-headline text-lg font-semibold">
                Access Denied – You are not assigned to this OHT
              </h1>
            </div>
            <button
              type="button"
              onClick={() => navigate('valve-operator-form', { ohtId: '' })}
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold self-start"
            >
              Return to My Assigned OHT
            </button>
          </section>
        </main>
      );
    }
  }

  const uidUpper = (currentUser?.id || '').toUpperCase();
  const oht =
    (isValveOperator
      ? siteOhtList.find(
          (o) =>
            o.operatorCode.toUpperCase() === uidUpper ||
            ('operatorCodes' in o && Array.isArray(o.operatorCodes) && o.operatorCodes.some((c) => c.toUpperCase() === uidUpper))
        )
      : siteOhtList.find((o) => o.id === state.selectedOhtId)) ||
    siteOhtList[0] ||
    state.ohts[0];

  const ohtAsset = siteTrackableAssets.find((a) => a.name === oht.id);
  const currentOpCode = ohtAsset?.assignedOperatorCode || (oht.operatorCode !== 'Unassigned' ? oht.operatorCode : '');

  const handleOpenAssignModal = () => {
    setAssignOperatorCode(currentOpCode);
    setConfirmAction(null);
    setAssignModalOpen(true);
  };

  const handleSaveAssignment = async () => {
    if (!ohtAsset) return;
    if (currentOpCode && assignOperatorCode && assignOperatorCode !== currentOpCode && confirmAction !== 'change') {
      setConfirmAction('change');
      return;
    }
    if (!assignOperatorCode && currentOpCode && confirmAction !== 'remove') {
      setConfirmAction('remove');
      return;
    }
    const ok = await assignOhtValveOperator(site.id, ohtAsset.id, assignOperatorCode || null);
    if (ok) {
      setAssignModalOpen(false);
      setConfirmAction(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!ohtAsset) return;
    const ok = await assignOhtValveOperator(site.id, ohtAsset.id, null);
    if (ok) {
      setAssignModalOpen(false);
      setConfirmAction(null);
    }
  };

  const handleExport = () => {
    downloadExcel(
      `${oht.id}_BulkFlow_History`,
      ['Date & Shift', 'Previous (kL)', 'Current (kL)', 'Net Flow (kL)', 'Submitted By', 'Photo Status'],
      oht.history.map((h) => [
        h.dateShift,
        h.prevKl,
        h.currKl !== null ? h.currKl : 'Pending',
        h.netFlowKl !== null ? `+${h.netFlowKl} kL` : '—',
        h.submittedByName ? `${h.submittedBy} (${h.submittedByName})` : h.submittedBy,
        h.photoStatus,
      ]),
      {
        reportTitle: `${oht.id} (${oht.zone}) — Bulk Flow & Photo History`,
        siteScope: `${site.name} (${site.id})`,
        dateRange: '08–09 Dec 2026',
        generatedBy: currentUser?.name || 'Plant Incharge',
      }
    );
    showToast(`Exported ${oht.id}_BulkFlow_History.xls`);
  };

  const todayMorning = oht.history[0];
  const prevEvening = oht.history[1];

  return (
    <main className="p-6 pb-24 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-light-on-surface-variant mb-1">
            {!isValveOperator ? (
              <button type="button" onClick={() => navigate('site-dashboard')} className="hover:text-light-primary">
                {site.name}
              </button>
            ) : (
              <span>{site.name}</span>
            )}
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span>OHT Management</span>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            <span className="font-bold text-light-primary">
              {oht.id} ({oht.zone})
            </span>
          </nav>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-headline text-2xl font-semibold text-light-on-surface">
              {oht.id} ({oht.zone}) — Bulk Flow &amp; Photo Tracker
            </h1>
            {!isValveOperator && (
              <select
                aria-label="Select OHT"
                value={oht.id}
                onChange={(e) => navigate('oht-tracker', { ohtId: e.target.value })}
                className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 font-mono text-xs font-semibold text-light-primary"
              >
                {siteOhtList.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id} ({item.zone}) — {item.photoStatus === 'PHOTO SUBMITTED' ? 'Submitted' : 'Pending'}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm text-light-on-surface-variant mt-1">
            <span>
              Meter ID: <span className="font-mono font-semibold text-light-on-surface">{oht.meterId}</span>
            </span>
            <span>·</span>
            <span>Assigned Valve Operator:</span>
            {currentOpCode ? (
              <strong className="text-light-on-surface">
                {oht.operatorCode} · {oht.operatorName}
              </strong>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-critical-container text-on-critical-container text-xs font-bold">
                Unassigned
              </span>
            )}
            <span>·</span>
            <span>
              Min/Max Flow: <span className="font-mono tabular-nums">{oht.minMaxFlow}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canAssign && ohtAsset && (
            <button
              type="button"
              onClick={handleOpenAssignModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-accent text-on-accent text-xs font-bold hover:opacity-95 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[18px]">person_add</span>
              <span>{currentOpCode ? 'Change Operator' : 'Assign Valve Operator'}</span>
            </button>
          )}
          {canAssign && ohtAsset && currentOpCode && (
            <button
              type="button"
              onClick={() => {
                setAssignOperatorCode('');
                setConfirmAction('remove');
                setAssignModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-critical text-critical bg-light-surface-container-lowest text-xs font-bold hover:bg-critical-container/30 whitespace-nowrap"
            >
              <span>Remove Assignment</span>
            </button>
          )}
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

      {/* Photo Verification Tracker */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <article
          className={`rounded-md bg-light-surface-container-lowest border ${
            oht.photoStatus === 'PHOTO SUBMITTED' ? 'border-success' : 'border-critical'
          } p-5 flex flex-col gap-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              Today — Morning Shift (09 Dec 2026)
            </h2>
            <span
              className={`px-2.5 py-1 rounded-full font-bold text-xs ${
                oht.photoStatus === 'PHOTO SUBMITTED'
                  ? 'bg-success-container text-on-success-container'
                  : 'bg-critical-container text-on-critical-container'
              }`}
            >
              {oht.photoStatus}
            </span>
          </div>

          {oht.photoStatus === 'PHOTO SUBMITTED' ? (
            <div className="h-44 rounded bg-light-primary-container text-light-on-primary-container flex flex-col items-center justify-center gap-2 p-4 text-center">
              {oht.photoDataUrl ? (
                <img
                  src={oht.photoDataUrl}
                  alt={`Meter photo ${oht.meterId}`}
                  className="h-28 w-auto rounded object-cover"
                />
              ) : (
                <span className="material-symbols-outlined text-[40px]">photo_camera</span>
              )}
              <p className="font-mono text-xs font-semibold">
                {oht.photoFilename || `BFM_${oht.id}_09DEC.jpg`}
              </p>
              <p className="text-xs opacity-90">
                Meter Reading: {oht.currentReading?.toLocaleString('en-IN')} kL · {oht.lastSubmitted}
              </p>
            </div>
          ) : (
            <div className="h-44 rounded bg-light-surface-container-low border border-dashed border-critical flex flex-col items-center justify-center gap-2 text-critical p-4 text-center">
              <span className="material-symbols-outlined text-[40px]">no_photography</span>
              <p className="font-bold text-xs">
                {currentOpCode ? `Awaiting meter photo from ${oht.operatorCode}` : 'No Valve Operator assigned'}
              </p>
              <button
                type="button"
                onClick={() =>
                  submitOhtReading(
                    oht.id,
                    Number((oht.prevReading + 112.5).toFixed(1)),
                    'Morning',
                    true,
                    `BFM_${oht.id}_09DEC_VERIFIED.jpg`,
                    'Supervisor verified reading'
                  )
                }
                className="mt-1 px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold"
              >
                Log Field Verification Photo
              </button>
            </div>
          )}
        </article>

        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              Previous — Evening Shift (08 Dec 2026)
            </h2>
            <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-bold text-xs">
              PHOTO SUBMITTED
            </span>
          </div>
          <div className="h-44 rounded bg-light-primary-container text-light-on-primary-container flex flex-col items-center justify-center gap-2 p-4 text-center">
            <span className="material-symbols-outlined text-[40px]">photo_camera</span>
            <p className="font-mono text-xs font-semibold">
              {prevEvening?.photoFilename || `BFM_${oht.id}_08DEC_1815.jpg`}
            </p>
            <p className="text-xs opacity-90">
              Meter Reading: {(prevEvening?.currKl ?? oht.prevReading).toLocaleString('en-IN')} kL · Verified by Plant Incharge
            </p>
          </div>
        </article>
      </section>

      {/* Date-wise Bulk Flow Readings Table (Original Operator Name Preserved) */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
          <div>
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              Daily Bulk Flow Readings History
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Past readings &amp; photographs remain linked to this OHT with the original operator&apos;s name even after reassignment
            </p>
          </div>
          {todayMorning && todayMorning.netFlowKl !== null && (
            <span className="text-xs font-mono font-bold text-success">
              Latest Net Flow: +{todayMorning.netFlowKl} kL
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Date &amp; Shift</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Previous (kL)</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Current (kL)</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Net Flow</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Submitted By (Original Operator)</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Photo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant font-mono text-[13px]">
              {oht.history.map((h, i) => (
                <tr key={i} className="hover:bg-light-surface-container-low">
                  <td className="px-4 py-3 font-body text-sm">{h.dateShift}</td>
                  <td className="px-4 py-3 tabular-nums">{h.prevKl.toLocaleString('en-IN')}</td>
                  <td className={`px-4 py-3 tabular-nums ${h.currKl === null ? 'text-warning' : ''}`}>
                    {h.currKl !== null ? h.currKl.toLocaleString('en-IN') : 'Pending'}
                  </td>
                  <td className={`px-4 py-3 tabular-nums ${h.netFlowKl !== null ? 'text-success font-semibold' : ''}`}>
                    {h.netFlowKl !== null ? `+${h.netFlowKl} kL` : '—'}
                  </td>
                  <td className="px-4 py-3 font-body text-xs">
                    <span className="font-mono font-semibold text-light-primary">{h.submittedBy}</span>
                    {h.submittedByName ? ` · ${h.submittedByName}` : ''}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-body font-bold text-xs ${
                        h.photoStatus === 'PHOTO SUBMITTED'
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-critical-container text-on-critical-container'
                      }`}
                    >
                      {h.photoStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ASSIGN / CHANGE / REMOVE VALVE OPERATOR DIALOG */}
      {assignModalOpen && canAssign && ohtAsset && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">
                {confirmAction === 'remove'
                  ? 'Confirm Remove Assignment'
                  : confirmAction === 'change'
                  ? 'Confirm Operator Change'
                  : 'Assign Valve Operator'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setAssignModalOpen(false);
                  setConfirmAction(null);
                }}
                className="text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {confirmAction === 'remove' ? (
              <>
                <div className="rounded bg-warning-container/40 border border-warning p-3 text-xs text-light-on-surface">
                  Remove <strong>{oht.operatorCode} · {oht.operatorName}</strong> from <strong>{oht.id}</strong>? The operator will immediately lose access to this OHT, while all historical readings and photos remain preserved.
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAssignModalOpen(false);
                      setConfirmAction(null);
                    }}
                    className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRemove}
                    className="px-4 py-2 rounded bg-critical text-on-critical text-xs font-bold"
                  >
                    Confirm Remove Assignment
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">OHT Name &amp; ID</label>
                  <input
                    readOnly
                    value={`${oht.id} (${ohtAsset.id})`}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono text-light-on-surface-variant"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Site</label>
                  <input
                    readOnly
                    value={`${site.name} (${site.id})`}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm text-light-on-surface-variant"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Valve Operator ({site.name} Only)
                  </label>
                  <select
                    value={assignOperatorCode}
                    onChange={(e) => {
                      setAssignOperatorCode(e.target.value);
                      setConfirmAction(null);
                    }}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono"
                  >
                    <option value="">Unassigned</option>
                    {activeValveOperators.map((vo) => (
                      <option key={vo.id} value={vo.id}>
                        {vo.id} · {vo.name} {vo.assignedAssetId ? `(Currently: ${vo.assignedAssetId})` : '(Available)'}
                      </option>
                    ))}
                  </select>
                </div>

                {confirmAction === 'change' && (
                  <div className="rounded bg-warning-container/40 border border-warning p-3 text-xs text-light-on-surface">
                    Confirm changing operator from <strong>{currentOpCode}</strong> to{' '}
                    <strong>{assignOperatorCode}</strong>? Previous operator immediately loses access to {oht.id}.
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAssignModalOpen(false);
                      setConfirmAction(null);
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
                    {confirmAction === 'change' ? 'Confirm Save Assignment' : 'Save Assignment'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
};

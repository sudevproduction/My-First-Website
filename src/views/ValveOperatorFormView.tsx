import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { OhtRecord } from '../types';
import { t } from '../utils/i18n';

function readRequestedOhtFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('ohtId') || params.get('oht') || '';
    if (fromQuery.trim()) return fromQuery.trim();
    const hash = window.location.hash.replace(/^#/, '');
    if (hash.includes('=')) {
      const hashParams = new URLSearchParams(hash);
      return (hashParams.get('ohtId') || hashParams.get('oht') || '').trim();
    }
  } catch {
    // ignore URL parse issues
  }
  return '';
}

export const ValveOperatorFormView: React.FC = () => {
  const { state, currentUser, navigate, submitOhtReading } = usePortal();
  const isValveOperator = currentUser?.role === 'VO';

  const [urlOhtId, setUrlOhtId] = useState<string>(() => readRequestedOhtFromUrl());

  useEffect(() => {
    const onUrlChange = () => setUrlOhtId(readRequestedOhtFromUrl());
    window.addEventListener('popstate', onUrlChange);
    window.addEventListener('hashchange', onUrlChange);
    return () => {
      window.removeEventListener('popstate', onUrlChange);
      window.removeEventListener('hashchange', onUrlChange);
    };
  }, []);

  const operatorSiteId = currentUser?.siteId || state.selectedSiteId;

  // For VO: find the assigned OHT / Sump / MBR asset linked to currentUser.id
  const voEmpRecord = useMemo(
    () =>
      currentUser
        ? state.employees.find(
            (e) =>
              e.siteId === operatorSiteId &&
              (e.id.toUpperCase() === currentUser.id.toUpperCase() ||
                (e.username || '').toUpperCase() === (currentUser.username || currentUser.id).toUpperCase())
          ) || null
        : null,
    [currentUser, state.employees, operatorSiteId]
  );

  const isVoAssetCategory = (cat: string) => cat === 'OHT' || cat === 'SUMP' || cat === 'OHMBR';

  const assignedAsset = useMemo(() => {
    if (!isValveOperator || !currentUser) return null;
    const uid = currentUser.id.toUpperCase();
    return (
      state.assets.find(
        (a) =>
          a.siteId === operatorSiteId &&
          isVoAssetCategory(a.category) &&
          !a.archived &&
          a.status !== 'Archived' &&
          (a.assignedOperatorCode?.toUpperCase() === uid ||
            (a.assignedOperatorCodes?.some((c) => c.toUpperCase() === uid) ?? false) ||
            (voEmpRecord?.assignedAssetId && a.name.toUpperCase() === voEmpRecord.assignedAssetId.toUpperCase()))
      ) || null
    );
  }, [isValveOperator, currentUser, state.assets, operatorSiteId, voEmpRecord]);

  const scopedOhts = useMemo(() => {
    const readingMap = new Map(
      state.ohts.filter((o) => o.siteId === operatorSiteId).map((o) => [o.id, o])
    );
    const siteOhtAssets = state.assets.filter(
      (a) => a.siteId === operatorSiteId && isVoAssetCategory(a.category) && !a.archived && a.status !== 'Archived'
    );
    if (siteOhtAssets.length === 0) {
      return state.ohts.filter((o) => o.siteId === operatorSiteId);
    }
    return siteOhtAssets.map((a, idx) => {
      const existing = readingMap.get(a.name);
      const opCodeDisplay =
        a.assignedOperatorCodes && a.assignedOperatorCodes.length > 1
          ? a.assignedOperatorCodes.join(' & ')
          : a.assignedOperatorCode || 'Unassigned';
      const opNameDisplay =
        a.assignedOperatorNames && a.assignedOperatorNames.length > 1
          ? a.assignedOperatorNames.join(' & ')
          : a.assignedOperatorName || 'Unassigned';
      if (existing) {
        return {
          ...existing,
          zone: a.location,
          operatorCode: opCodeDisplay,
          operatorName: opNameDisplay,
          meterId: a.meterId || existing.meterId,
        };
      }
      return {
        id: a.name,
        siteId: a.siteId,
        zone: a.location,
        operatorCode: opCodeDisplay,
        operatorName: opNameDisplay,
        meterId: a.meterId || `BFM-${a.siteId.slice(-2)}-${String(idx + 1).padStart(2, '0')}`,
        minMaxFlow: '110 – 220 kL/day',
        currentReading: null,
        prevReading: 10250 + idx * 110,
        lastSubmitted: 'Pending Shift',
        photoStatus: 'PHOTO NOT SUBMITTED' as const,
        history: [],
      } satisfies OhtRecord;
    });
  }, [state.ohts, state.assets, operatorSiteId]);

  const assignedOht: OhtRecord | null = useMemo(() => {
    if (!assignedAsset) return null;
    const found = scopedOhts.find((o) => o.id === assignedAsset.name);
    if (found) return found;
    return {
      id: assignedAsset.name,
      siteId: assignedAsset.siteId,
      zone: assignedAsset.location,
      operatorCode: currentUser?.id || '',
      operatorName: currentUser?.name || '',
      meterId: assignedAsset.meterId || `BFM-${assignedAsset.siteId.slice(-2)}-01`,
      minMaxFlow: '110 – 220 kL/day',
      currentReading: null,
      prevReading: 10250,
      lastSubmitted: 'Pending Shift',
      photoStatus: 'PHOTO NOT SUBMITTED',
      history: [],
    };
  }, [assignedAsset, scopedOhts, currentUser]);

  // Detect URL or state tampering when VO attempts to open another OHT
  const requestedOhtParam = urlOhtId || (isValveOperator ? state.selectedOhtId : '');
  const isAccessDeniedForVo =
    isValveOperator &&
    Boolean(requestedOhtParam) &&
    (!assignedAsset ||
      (requestedOhtParam.toUpperCase() !== assignedAsset.name.toUpperCase() &&
        requestedOhtParam.toUpperCase() !== assignedAsset.id.toUpperCase()));

  // Non-VO fallback state
  const fallbackOht = scopedOhts[0] || state.ohts[0];
  const [selectedOhtId, setSelectedOhtId] = useState(fallbackOht?.id || 'OHT-01');
  const oht: OhtRecord | null = isValveOperator
    ? assignedOht
    : scopedOhts.find((o) => o.id === selectedOhtId) || fallbackOht || null;

  const [shift, setShift] = useState<'Morning' | 'Evening'>('Morning');
  const [readingStr, setReadingStr] = useState<string>(
    oht
      ? oht.currentReading !== null
        ? String(oht.currentReading)
        : String(Number((oht.prevReading + 184.2).toFixed(1)))
      : ''
  );
  const [photoSubmitted, setPhotoSubmitted] = useState<boolean>(false);
  const [photoName, setPhotoName] = useState<string>(
    oht ? `IMG_${oht.meterId.replace(/-/g, '_')}_0645.jpg` : 'IMG_BFM_0645.jpg'
  );
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [liveCameraOpen, setLiveCameraOpen] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [remarks, setRemarks] = useState<string>('');
  const [submittedBanner, setSubmittedBanner] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'My OHT' | 'Submit' | 'History'>('Submit');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopLiveStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!oht) return;
    stopLiveStream();
    setLiveCameraOpen(false);
    setCameraError(null);
    setReadingStr(
      oht.currentReading !== null
        ? String(oht.currentReading)
        : String(Number((oht.prevReading + 184.2).toFixed(1)))
    );
    setPhotoName(`IMG_${oht.meterId.replace(/-/g, '_')}_0645.jpg`);
    setPhotoSubmitted(oht.photoStatus === 'PHOTO SUBMITTED');
    setPhotoDataUrl(oht.photoDataUrl);
    setSubmittedBanner(null);
  }, [oht?.id, oht?.siteId, stopLiveStream]);

  useEffect(() => {
    if (!liveCameraOpen) {
      stopLiveStream();
      return;
    }
    let cancelled = false;
    const startCamera = async () => {
      setCameraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Live camera is not supported on this device/browser.');
        setLiveCameraOpen(false);
        return;
      }
      try {
        stopLiveStream();
        let stream: MediaStream;
        if (facingMode === 'environment') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { exact: 'environment' } },
              audio: false,
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: 'environment' } },
              audio: false,
            });
          }
        } else {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode },
            audio: false,
          });
        }
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) {
          setCameraError('Unable to access camera. Please allow camera permission in your browser.');
          setLiveCameraOpen(false);
        }
      }
    };
    startCamera();
    return () => {
      cancelled = true;
      stopLiveStream();
    };
  }, [liveCameraOpen, facingMode, stopLiveStream]);

  useEffect(() => {
    if (mobileTab !== 'Submit') {
      setLiveCameraOpen(false);
      stopLiveStream();
    }
  }, [mobileTab, stopLiveStream]);

  const clearTamperedUrl = () => {
    setUrlOhtId('');
    if (typeof window !== 'undefined' && window.location.search) {
      const cleanUrl = `${window.location.pathname}`;
      window.history.replaceState({}, '', cleanUrl);
    }
    navigate('valve-operator-form', { ohtId: '' });
  };

  // VO Access Denied screen if another OHT ID is requested
  if (isAccessDeniedForVo) {
    return (
      <main className="p-6 max-w-md mx-auto w-full">
        <section className="rounded-md bg-light-surface-container-lowest border border-critical p-6 flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-critical text-[28px]">gpp_bad</span>
            <div>
              <h1 className="font-headline text-lg font-semibold text-critical">
                Access Denied – You are not assigned to this OHT
              </h1>
              <p className="text-xs text-light-on-surface-variant mt-1">
                Requested OHT <span className="font-mono font-bold">{requestedOhtParam}</span> is not assigned to{' '}
                <strong>{currentUser?.id}</strong>. Valve Operators can only view and submit readings for their own assigned OHT.
              </p>
            </div>
          </div>
          {assignedAsset && (
            <button
              type="button"
              onClick={clearTamperedUrl}
              className="mt-1 px-4 py-2.5 rounded bg-light-primary text-light-on-primary text-xs font-bold self-start"
            >
              Open My Assigned OHT ({assignedAsset.name})
            </button>
          )}
        </section>
      </main>
    );
  }

  // VO Empty state if no OHT is assigned
  if (isValveOperator && (!assignedAsset || !oht)) {
    const siteName = state.sites.find((s) => s.id === operatorSiteId)?.name || operatorSiteId;
    return (
      <main className="p-6 max-w-md mx-auto w-full">
        <section className="rounded-md bg-light-surface-container-lowest border border-warning p-6 flex flex-col items-center text-center gap-3">
          <span className="material-symbols-outlined text-warning text-[40px]">water_drop</span>
          <h1 className="font-headline text-lg font-semibold text-light-on-surface">
            No OHT assigned. Please contact your Plant Incharge.
          </h1>
          <p className="text-xs text-light-on-surface-variant">
            Operator ID: <span className="font-mono font-bold">{currentUser?.id}</span> · Site:{' '}
            <strong>{siteName}</strong>
          </p>
          <p className="text-xs text-light-on-surface-variant">
            Once your Plant Incharge or Head Office team assigns an OHT to you, your reading and photo upload dashboard will appear here automatically.
          </p>
        </section>
      </main>
    );
  }

  if (!oht) return null;

  const activeSiteName = state.sites.find((s) => s.id === oht.siteId)?.name || 'Kuthuliya (Rewa)';
  const ohtAssetId =
    assignedAsset?.id ||
    state.assets.find((a) => a.siteId === oht.siteId && isVoAssetCategory(a.category) && a.name === oht.id)?.id ||
    oht.id;

  const handleSelectOht = (id: string) => {
    if (isValveOperator) return;
    setSelectedOhtId(id);
    const next = scopedOhts.find((o) => o.id === id);
    if (next) {
      setReadingStr(
        next.currentReading !== null
          ? String(next.currentReading)
          : String(Number((next.prevReading + 184.2).toFixed(1)))
      );
      setPhotoName(`IMG_${next.meterId.replace(/-/g, '_')}_0645.jpg`);
      setPhotoSubmitted(next.photoStatus === 'PHOTO SUBMITTED');
      setSubmittedBanner(null);
    }
  };

  const numericReading = parseFloat(readingStr) || 0;

  // Filter submission history strictly to the current Valve Operator's own submissions
  const myHistory = isValveOperator
    ? oht.history.filter((h) => h.submittedBy === currentUser?.id)
    : oht.history;

  const handleOpenLiveCamera = () => {
    setCameraError(null);
    setFacingMode('environment');
    setLiveCameraOpen(true);
  };

  const handleCaptureLivePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera stream is still loading. Please wait a moment and try again.');
      return;
    }
    const maxW = 1280;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setPhotoDataUrl(dataUrl);
      const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
      setPhotoName(`LIVE_${oht.meterId.replace(/-/g, '_')}_${stamp}.jpg`);
      setPhotoSubmitted(true);
    }
    setLiveCameraOpen(false);
    stopLiveStream();
  };

  const handleSubmit = () => {
    submitOhtReading(oht.id, numericReading, shift, photoSubmitted, photoName, remarks, photoDataUrl);
    setSubmittedBanner(`Reading & ${photoSubmitted ? 'photo ' : ''}submitted for ${oht.id}!`);
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] pb-24">
      <main className="flex-1 p-4 flex flex-col gap-4 max-w-md mx-auto w-full">
        {mobileTab === 'My OHT' && (
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h1 className="font-headline text-base font-semibold text-light-on-surface">
                My OHT — {oht.id}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-bold text-xs">
                Assigned
              </span>
            </div>

            <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-3.5 flex flex-col gap-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">OHT Name</span>
                <strong className="font-mono text-light-primary">{oht.id}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">OHT Asset ID</span>
                <strong className="font-mono text-light-on-surface">{ohtAssetId}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Site</span>
                <strong className="text-light-on-surface">{activeSiteName}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Location / Zone</span>
                <strong className="text-light-on-surface">{oht.zone}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Bulk Flow Meter ID</span>
                <strong className="font-mono text-light-on-surface">{oht.meterId}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-on-surface-variant">Min / Max Flow</span>
                <strong className="font-mono text-light-on-surface">{oht.minMaxFlow}</strong>
              </div>
              <div className="flex justify-between gap-2 pt-1 border-t border-light-outline-variant">
                <span className="text-light-on-surface-variant">Previous Reading</span>
                <strong className="font-mono text-light-on-surface tabular-nums">
                  {oht.prevReading.toLocaleString('en-IN')} kL
                </strong>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileTab('Submit')}
              className="w-full py-2.5 rounded bg-light-primary text-light-on-primary text-xs font-bold"
            >
              Submit Bulk Flow Reading
            </button>
          </section>
        )}

        {mobileTab === 'History' && (
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
            <h1 className="font-headline text-base font-semibold text-light-on-surface">
              My Submission History · {oht.id}
            </h1>
            {myHistory.length === 0 ? (
              <p className="text-xs text-light-on-surface-variant py-4 text-center">
                No readings submitted by you for {oht.id} yet.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant">
                {myHistory.map((h, idx) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-light-on-surface">{h.dateShift}</p>
                      <p className="font-mono text-light-on-surface-variant">
                        {h.prevKl.toLocaleString('en-IN')} → {h.currKl !== null ? h.currKl.toLocaleString('en-IN') : 'Pending'} kL
                      </p>
                      {h.remarks && (
                        <p className="text-[11px] text-light-on-surface-variant mt-0.5">{h.remarks}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold text-accent">
                        {h.netFlowKl !== null ? `+${h.netFlowKl} kL` : '—'}
                      </p>
                      <p className="text-[11px] text-light-on-surface-variant">
                        {h.photoStatus === 'PHOTO SUBMITTED' ? 'Photo OK' : 'No Photo'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {mobileTab === 'Submit' && (
          <>
            {/* Single Assigned OHT Card (No OHT switcher dropdown for Valve Operator) */}
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-light-on-surface-variant uppercase">
                  {t(state.lang, 'assigned-oht')}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-bold text-xs">
                  Single-OHT Lock
                </span>
              </div>
              <h1 className="font-headline text-xl font-semibold text-light-primary">
                {oht.id} · {oht.zone}
              </h1>
              <p className="text-xs text-light-on-surface-variant">
                {activeSiteName} · Asset ID:{' '}
                <span className="font-mono font-semibold text-light-on-surface">{ohtAssetId}</span>
              </p>
              <p className="text-xs text-light-on-surface-variant">
                Flow Meter:{' '}
                <span className="font-mono font-semibold text-light-on-surface">{oht.meterId}</span> · Range:{' '}
                <span className="font-mono">{oht.minMaxFlow}</span>
              </p>

              {!isValveOperator && (
                <select
                  aria-label="Select OHT"
                  value={oht.id}
                  onChange={(e) => handleSelectOht(e.target.value)}
                  className="mt-1 rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1.5 text-xs font-semibold"
                >
                  {scopedOhts.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.id} · {item.zone} ({item.meterId})
                    </option>
                  ))}
                </select>
              )}

              <div className="pt-2 mt-1 border-t border-light-outline-variant flex items-center justify-between text-xs">
                <span className="text-light-on-surface-variant">Date &amp; Time:</span>
                <span className="font-mono font-semibold text-light-on-surface tabular-nums">
                  09 Dec 2026 · 06:45 AM
                </span>
              </div>
            </section>

            {/* Shift Selector */}
                <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-2.5">
                  <label className="font-bold text-sm text-light-on-surface">
                    {t(state.lang, 'shift-label')}
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setShift('Morning')}
                      className={`min-h-[48px] rounded font-bold text-sm flex items-center justify-center gap-2 ${
                        shift === 'Morning'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'border border-light-outline-variant bg-light-surface-container-low text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">wb_sunny</span>
                      <span>{t(state.lang, 'morning')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShift('Evening')}
                      className={`min-h-[48px] rounded font-bold text-sm flex items-center justify-center gap-2 ${
                        shift === 'Evening'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'border border-light-outline-variant bg-light-surface-container-low text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">nights_stay</span>
                      <span>{t(state.lang, 'evening')}</span>
                    </button>
                  </div>
                </section>

                {/* Bulk Flow Meter Reading */}
                <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <label htmlFor="meter-input" className="font-bold text-sm text-light-on-surface">
                      {t(state.lang, 'reading-label')}
                    </label>
                    <span className="text-xs text-light-on-surface-variant">
                      Prev:{' '}
                      <strong className="font-mono tabular-nums text-light-on-surface">
                        {oht.prevReading.toLocaleString('en-IN')}
                      </strong>
                    </span>
                  </div>
                  <input
                    id="meter-input"
                    type="number"
                    step="0.1"
                    inputMode="decimal"
                    value={readingStr}
                    onChange={(e) => setReadingStr(e.target.value)}
                    className="w-full min-h-12 rounded-md border-2 border-light-secondary-container bg-light-secondary-container/25 px-4 py-3 font-mono text-xl font-bold text-light-primary tabular-nums shadow-xs transition-colors hover:border-accent/60 focus:bg-light-surface-container-lowest focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/30 focus:outline-none"
                  />
                </section>

            {/* Photo Upload */}
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-light-on-surface">
                  {t(state.lang, 'photo-label')}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${
                    photoSubmitted
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-critical-container text-on-critical-container'
                  }`}
                >
                  {photoSubmitted ? 'PHOTO SUBMITTED' : 'PHOTO NOT SUBMITTED'}
                </span>
              </div>

              <div className="grid grid-cols-1">
                <button
                  type="button"
                  onClick={handleOpenLiveCamera}
                  className="min-h-12 rounded border-2 border-dashed border-accent bg-accent-container text-on-accent-container font-bold text-xs flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[20px]">photo_camera</span>
                  <span>{t(state.lang, 'click-live-photo')}</span>
                </button>
              </div>

              {cameraError && (
                <p className="text-xs text-critical font-medium">{cameraError}</p>
              )}

              {liveCameraOpen && (
                <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-3 flex flex-col gap-2.5">
                  <div className="relative rounded overflow-hidden bg-black">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full aspect-[4/3] object-cover"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-critical text-white text-[10px] font-bold uppercase tracking-wider">
                      Live Camera
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCaptureLivePhoto}
                      className="flex-1 py-2.5 rounded bg-light-primary text-light-on-primary font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[18px]">camera</span>
                      <span>Capture Live Photo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                      className="px-3 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface text-xs font-bold flex items-center justify-center"
                      title="Switch Camera"
                      aria-label="Switch Camera"
                    >
                      <span className="material-symbols-outlined text-[18px]">cameraswitch</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLiveCameraOpen(false);
                        stopLiveStream();
                      }}
                      className="px-3 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-critical text-xs font-bold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {photoDataUrl && (
                <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-2 flex flex-col gap-2">
                  <img
                    src={photoDataUrl}
                    alt="Captured meter photo"
                    className="w-full max-h-56 object-cover rounded"
                  />
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-mono text-light-on-surface-variant truncate">
                      {photoName}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoDataUrl(undefined);
                        setPhotoSubmitted(false);
                      }}
                      className="text-critical font-bold text-xs shrink-0 ml-2"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Remarks */}
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-2">
              <label htmlFor="remarks" className="font-bold text-xs text-light-on-surface">
                {t(state.lang, 'remarks-label')}
              </label>
              <textarea
                id="remarks"
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Valve pressure normal, no leakage..."
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm text-light-on-surface focus:bg-light-surface-container-lowest focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus:outline-none"
              />
            </section>

            {/* Primary Submit Button */}
            <button
              type="button"
              onClick={handleSubmit}
              className="w-full min-h-14 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-bold text-sm flex items-center justify-center gap-2 shadow-sm"
            >
              <span className="material-symbols-outlined text-[22px]">check_circle</span>
              <span>{t(state.lang, 'submit-btn')}</span>
            </button>
          </>
        )}

        {submittedBanner && (
          <div
            role="status"
            className="rounded-md bg-success-container border border-success text-on-success-container p-3.5 flex items-center gap-2.5"
          >
            <span className="material-symbols-outlined text-[20px]">check_circle</span>
            <p className="text-sm font-semibold">{submittedBanner}</p>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className={`fixed bottom-0 inset-x-0 ${
          !isValveOperator ? 'lg:left-64' : ''
        } bg-light-surface-container-lowest border-t border-light-outline-variant grid grid-cols-3 py-2 px-2 z-20`}
        aria-label="Operator Mobile Nav"
      >
        <button
          type="button"
          onClick={() => setMobileTab('My OHT')}
          className={`flex flex-col items-center gap-0.5 ${
            mobileTab === 'My OHT' ? 'text-accent' : 'text-light-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]">water_drop</span>
          <span className="font-bold text-xs">My OHT</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('Submit')}
          className={`flex flex-col items-center gap-0.5 ${
            mobileTab === 'Submit' ? 'text-accent' : 'text-light-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]">add_circle</span>
          <span className="font-bold text-xs">Submit</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('History')}
          className={`flex flex-col items-center gap-0.5 ${
            mobileTab === 'History' ? 'text-accent' : 'text-light-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]">history</span>
          <span className="font-bold text-xs">History</span>
        </button>
      </nav>
    </div>
  );
};

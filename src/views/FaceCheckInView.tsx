import React, { useState } from 'react';
import { usePortal } from '../context/PortalContext';

export const FaceCheckInView: React.FC = () => {
  const { state, currentUser, navigate, recordFaceCheckIn } = usePortal();
  const [mode, setMode] = useState<'Check-In' | 'Check-Out'>('Check-In');
  const [consent, setConsent] = useState(true);
  const [verifiedMsg, setVerifiedMsg] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'Check-In' | 'History'>('Check-In');

  const activeSiteId = currentUser?.siteId || state.selectedSiteId || 'SITE-05';
  const empId = currentUser?.id || 'PI-05';
  const myHistory = state.attendance.filter((a) => a.id === empId || a.siteId === activeSiteId).slice(0, 5);

  const handleFaceVerify = () => {
    if (!consent) return;
    recordFaceCheckIn(empId, mode, 'Face');
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setVerifiedMsg(`Verified ${empId} ${mode} at ${nowTime} (Liveness Passed).`);
  };

  const handleManualFallback = () => {
    recordFaceCheckIn(empId, mode, 'Manual');
    setVerifiedMsg(`Manual fallback ${mode} submitted for Plant Incharge approval.`);
  };

  if (
    currentUser?.role === 'MD' ||
    currentUser?.role === 'CEO' ||
    currentUser?.role === 'HO' ||
    currentUser?.role === 'PI'
  ) {
    return (
      <main className="p-6 max-w-lg mx-auto w-full">
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col items-start gap-3">
          <div className="flex items-center gap-2 text-light-primary">
            <span className="material-symbols-outlined text-[24px]">verified_user</span>
            <h1 className="font-headline text-lg font-semibold text-light-on-surface">
              Face Check-In Not Required
            </h1>
          </div>
          <p className="text-xs text-light-on-surface-variant">
            Face Check-In is disabled for {currentUser.roleLabel} accounts. Field attendance is monitored via the Attendance &amp; HRMS views.
          </p>
          <button
            type="button"
            onClick={() =>
              navigate(
                currentUser.role === 'HO'
                  ? 'ho-ra-bills'
                  : currentUser.role === 'PI'
                  ? 'site-dashboard'
                  : 'om-dashboard'
              )
            }
            className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold"
          >
            Return to Dashboard
          </button>
        </section>
      </main>
    );
  }

  return (
    <div className={`flex flex-col min-h-[calc(100vh-4rem)] ${currentUser?.role === 'PO' ? 'pb-8' : 'pb-24'}`}>
      <main className="flex-1 p-4 flex flex-col gap-4 max-w-md mx-auto w-full">
        {currentUser?.role === 'PO' || mobileTab === 'Check-In' ? (
          <>
            {/* Mode Switch: Check-In vs Check-Out */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMode('Check-In')}
                className={`min-h-12 rounded font-bold text-sm flex items-center justify-center gap-2 ${
                  mode === 'Check-In'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">login</span>
                <span>Check-In</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('Check-Out')}
                className={`min-h-12 rounded font-bold text-sm flex items-center justify-center gap-2 ${
                  mode === 'Check-Out'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">logout</span>
                <span>Check-Out</span>
              </button>
            </div>

            {/* Face Recognition Camera Frame */}
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h1 className="font-headline text-base font-semibold text-light-on-surface">
                  Face Recognition Attendance
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-bold text-xs">
                  Liveness Ready
                </span>
              </div>

              {/* Camera Preview Frame */}
              <div className="rounded-md bg-light-primary-container text-light-on-primary-container h-56 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-accent">
                <span className="material-symbols-outlined text-[48px]">face</span>
                <p className="font-bold text-sm">Align face inside frame ({empId})</p>
                <p className="text-xs opacity-90">Blink once for liveness verification</p>
              </div>

              {/* Explicit Consent Toggle */}
              <label className="flex items-start gap-2.5 p-3 rounded bg-light-surface-container-low border border-light-outline-variant cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 rounded-sm border-light-outline-variant text-light-primary focus:ring-accent"
                />
                <span className="text-xs text-light-on-surface">
                  I give explicit consent for facial template verification for CMR Infrastructure Pvt. Ltd. attendance (Demonstration Data).
                </span>
              </label>

              <button
                type="button"
                disabled={!consent}
                onClick={handleFaceVerify}
                className="w-full min-h-12 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-50 font-bold text-sm flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[20px]">verified_user</span>
                <span>Capture &amp; Verify Face ({mode})</span>
              </button>

              {verifiedMsg && (
                <div
                  role="status"
                  className="rounded bg-success-container border border-success text-on-success-container p-3 flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-[20px]">check_circle</span>
                  <p className="text-xs font-semibold">{verifiedMsg}</p>
                </div>
              )}

              <button
                type="button"
                onClick={handleManualFallback}
                className="w-full min-h-11 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[18px]">edit_note</span>
                <span>Camera Failed? Submit Manual Fallback</span>
              </button>
            </section>

            {/* Fingerprint Device Status (Honest Not Configured State) */}
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-base font-semibold text-light-on-surface">
                  Fingerprint Biometric
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-bold text-xs">
                  Not Configured
                </span>
              </div>
              <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-3.5 flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[20px] text-warning mt-0.5">fingerprint</span>
                <div>
                  <p className="font-bold text-xs text-light-on-surface">Integration not configured</p>
                  <p className="text-xs text-light-on-surface-variant mt-0.5">
                    No fingerprint scanner is linked to {activeSiteId} yet. No raw fingerprint images are stored. Contact O&amp;M Head to register a biometric device.
                  </p>
                </div>
              </div>
            </section>
          </>
        ) : (
          <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3">
            <h2 className="font-headline text-base font-semibold">Recent Biometric Check-Ins</h2>
            <div className="divide-y divide-light-outline-variant">
              {myHistory.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold">{item.id} · {item.name}</p>
                    <p className="text-light-on-surface-variant font-mono">
                      In: {item.checkIn} · Out: {item.checkOut} ({item.method})
                    </p>
                  </div>
                  <span className="font-bold text-light-primary">{item.status}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      {currentUser?.role !== 'PO' && (
        <nav
          className="fixed bottom-0 inset-x-0 lg:left-64 bg-light-surface-container-lowest border-t border-light-outline-variant grid-cols-4 grid py-2 px-2 z-20"
          aria-label="Mobile HRMS Nav"
        >
          <button
            type="button"
            onClick={() => setMobileTab('Check-In')}
            className={`flex flex-col items-center gap-0.5 ${mobileTab === 'Check-In' ? 'text-accent' : 'text-light-on-surface-variant'}`}
          >
            <span className="material-symbols-outlined text-[22px]">face</span>
            <span className="font-bold text-xs">Check-In</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('salary-leave')}
            className="flex flex-col items-center gap-0.5 text-light-on-surface-variant"
          >
            <span className="material-symbols-outlined text-[22px]">event_available</span>
            <span className="font-bold text-xs">Leave</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('salary-leave')}
            className="flex flex-col items-center gap-0.5 text-light-on-surface-variant"
          >
            <span className="material-symbols-outlined text-[22px]">receipt</span>
            <span className="font-bold text-xs">Payslip</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('History')}
            className={`flex flex-col items-center gap-0.5 ${mobileTab === 'History' ? 'text-accent' : 'text-light-on-surface-variant'}`}
          >
            <span className="material-symbols-outlined text-[22px]">history</span>
            <span className="font-bold text-xs">History</span>
          </button>
        </nav>
      )}
    </div>
  );
};

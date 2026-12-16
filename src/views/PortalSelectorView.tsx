import React from 'react';
import { BrandLogo } from '../components/BrandLogo';
import { usePortal } from '../context/PortalContext';

export const PortalSelectorView: React.FC = () => {
  const {
    state,
    currentUser,
    setLang,
    enterOmPortal,
    enterProjectPortal,
    logout,
    canGoBack,
    canGoForward,
    goBack,
    goForward,
  } = usePortal();

  const activeSites = state.sites.filter((s) => !s.archived);
  const totalCapMld = activeSites.reduce((sum, s) => sum + s.capMld, 0);
  const totalStaff = state.employees.filter((e) => e.status !== 'Archived').length;
  const totalOhts = activeSites.reduce((sum, s) => sum + s.ohtCount, 0);

  const projectSites = state.projectSites;
  const isHindi = state.lang === 'hi';

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen flex flex-col justify-between">
      {/* Top Bar */}
      <header className="w-full border-b border-light-outline-variant bg-light-surface-container-lowest">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            {(canGoBack || canGoForward) && (
              <div className="inline-flex items-center gap-1 mr-1">
                <button
                  type="button"
                  onClick={goBack}
                  disabled={!canGoBack}
                  aria-label="Go Back"
                  className="p-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                </button>
                <button
                  type="button"
                  onClick={goForward}
                  disabled={!canGoForward}
                  aria-label="Go Forward"
                  className="p-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </button>
              </div>
            )}
            <BrandLogo className="h-9 w-auto object-contain rounded-sm shrink-0" />
            <div className="hidden sm:block pl-3 border-l border-light-outline-variant min-w-0">
              <p className="font-bold text-xs text-light-primary tracking-wide whitespace-nowrap">
                CMR Infrastructure Pvt. Ltd.
              </p>
              <p className="text-xs text-light-on-surface-variant whitespace-nowrap">
                Executive Portal Gateway
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-xs text-light-on-surface-variant pr-3 border-r border-light-outline-variant">
              <div className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-bold text-[11px] overflow-hidden shrink-0">
                {currentUser?.photoDataUrl ? (
                  <img
                    src={currentUser.photoDataUrl}
                    alt={currentUser.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{currentUser?.initials || 'CM'}</span>
                )}
              </div>
              <span className="font-bold text-light-on-surface whitespace-nowrap">
                {currentUser?.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">{currentUser?.roleLabel}</span>
            </div>

            <div
              className="inline-flex items-center rounded border border-light-outline-variant bg-light-surface-container-low p-0.5"
              role="group"
              aria-label="Language selector"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2.5 py-1 rounded-sm font-bold text-xs transition-colors whitespace-nowrap ${
                  state.lang === 'en'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('hi')}
                className={`px-2.5 py-1 rounded-sm font-bold text-xs transition-colors whitespace-nowrap ${
                  state.lang === 'hi'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                हिंदी
              </button>
            </div>

            <button
              type="button"
              onClick={logout}
              className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-xs font-bold text-critical hover:bg-critical-container flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]">logout</span>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Dual-Portal Selection Workspace */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10">
        <div className="w-full max-w-5xl flex flex-col gap-8">
          <div className="text-center max-w-2xl mx-auto flex flex-col gap-2">
            <p className="text-xs font-bold tracking-wide text-light-on-surface-variant">
              {currentUser?.roleLabel} · {currentUser?.username || currentUser?.id}
            </p>
            <h1 className="font-headline text-2xl sm:text-3xl font-semibold text-light-primary">
              {isHindi
                ? 'पोर्टल चुनें (Select Portal Workspace)'
                : 'Select Portal Workspace'}
            </h1>
            <p className="text-sm text-light-on-surface-variant">
              {isHindi
                ? 'कृपया आगे बढ़ने के लिए Project Site या Operation & Maintenance Site (O&M) चुनें।'
                : 'Choose whether to open the Project Site Execution ERP or the Operation & Maintenance Site (O&M) Portal.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* Option 1: Project Site */}
            <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="w-11 h-11 rounded-md bg-light-surface-container-low border border-light-outline-variant flex items-center justify-center text-light-primary shrink-0">
                    <span className="material-symbols-outlined text-[24px]">engineering</span>
                  </div>
                  <span className="text-xs font-mono font-bold text-light-on-surface-variant tabular-nums">
                    Active Projects: {projectSites.length}
                  </span>
                </div>

                <div>
                  <h2 className="font-headline text-xl font-bold text-light-primary">
                    Project Site
                  </h2>
                  <p className="text-xs text-light-on-surface-variant mt-1">
                    {isHindi
                      ? 'प्रोजेक्ट साइट फॉर्मेट · DPR, WBS, BOQ, मटेरियल, मशीनरी, मैनपावर एवं QA/QC'
                      : 'Complete EPC Project Execution ERP · DPR, WBS, BOQ, Material, Machinery, Manpower & QA/QC'}
                  </p>
                </div>

                <p className="text-sm text-light-on-surface leading-relaxed">
                  {isHindi
                    ? 'कंस्ट्रक्शन एवं प्रोजेक्ट साइट का पूरा फॉर्मेट: Daily Progress Report (DPR), WBS माइलस्टोन, BOQ एवं RA बिलिंग, मटेरियल स्टॉक, मशीनरी, मैनपावर और QA/QC ड्रॉइंग्स।'
                    : 'Full execution format for Project Sites: Daily Progress Report (DPR), WBS Milestones, BOQ & RA Billing, Material Stock, Heavy Machinery, Manpower, and QA/QC & GFC Drawings.'}
                </p>

                <div className="pt-4 border-t border-light-outline-variant">
                  <p className="text-[11px] text-light-on-surface-variant">Active Projects</p>
                  <p className="font-mono text-base font-bold text-light-primary tabular-nums mt-0.5">
                    {projectSites.length}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => enterProjectPortal('Overview & DPR')}
                className="w-full py-3 px-4 rounded bg-light-primary text-light-on-primary font-bold text-sm hover:opacity-95 transition-opacity flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <span>Open Project Site</span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </button>
            </section>

            {/* Option 2: Operation & Maintenance Site (O&M) */}
            <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="w-11 h-11 rounded-md bg-light-surface-container-low border border-light-outline-variant flex items-center justify-center text-accent shrink-0">
                    <span className="material-symbols-outlined text-[24px]">water_drop</span>
                  </div>
                  <span className="text-xs font-mono font-bold text-light-on-surface-variant tabular-nums">
                    {activeSites.length} SITES LIVE
                  </span>
                </div>

                <div>
                  <h2 className="font-headline text-xl font-bold text-light-primary">
                    Operation &amp; Maintenance Site (O&amp;M)
                  </h2>
                  <p className="text-xs text-light-on-surface-variant mt-1">
                    {currentUser?.role === 'HO'
                      ? 'HO Central RA Billing Hub & All 9 Sites O&M Operations'
                      : 'Organisation-Wide All 9 Operational Water Supply Sites'}
                  </p>
                </div>

                <p className="text-sm text-light-on-surface leading-relaxed">
                  {isHindi
                    ? 'पहले जैसा पूरा O&M पोर्टल: सभी 9 साइट्स डैशबोर्ड, OHT रीडिंग व फोटो, पंप और बिजली लॉग, HRMS अटेंडेंस, सैलरी, SCADA, मटेरियल, व्हीकल्स, डॉक्यूमेंट्स और RA बिल।'
                    : 'Full O&M Operations portal exactly as configured: All 9 Sites Dashboard, OHT Photo Tracker, Pump & Energy Logs, HRMS & Payroll, SCADA, Documents, and RA Bill Excel Editor.'}
                </p>

                <div className="grid grid-cols-3 gap-3 pt-4 border-t border-light-outline-variant">
                  <div>
                    <p className="text-[11px] text-light-on-surface-variant">Active Sites</p>
                    <p className="font-mono text-base font-bold text-light-primary tabular-nums mt-0.5">
                      {activeSites.length} Sites
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-light-on-surface-variant">Total Capacity</p>
                    <p className="font-mono text-base font-bold text-light-on-surface tabular-nums mt-0.5">
                      {totalCapMld.toFixed(1)} MLD
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-light-on-surface-variant">OHTs / Staff</p>
                    <p className="font-mono text-base font-bold text-light-on-surface tabular-nums mt-0.5">
                      {totalOhts} / {totalStaff}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={enterOmPortal}
                className="w-full py-3 px-4 rounded bg-accent text-on-accent font-bold text-sm hover:opacity-95 transition-opacity flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <span>Open Operation &amp; Maintenance (O&amp;M)</span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </button>
            </section>
          </div>
        </div>
      </main>

      <footer className="w-full border-t border-light-outline-variant py-3.5 px-6 text-center text-xs text-light-on-surface-variant">
        CMR Infrastructure Pvt. Ltd. · Enterprise Resource Planning
      </footer>
    </div>
  );
};

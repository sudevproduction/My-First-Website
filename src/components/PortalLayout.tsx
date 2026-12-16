import React, { useEffect, useRef, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { AppView, ProjectSiteTab } from '../types';
import { t } from '../utils/i18n';
import { BrandLogo } from './BrandLogo';

async function prepareProfilePhotoDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WEBP, or GIF).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image size must be 10 MB or less.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'image/gif' && rawDataUrl.length <= 3_000_000) {
    return rawDataUrl;
  }

  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 320;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const compressed = canvas.toDataURL(outputMime, 0.88);
      resolve(compressed || rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

interface NavItem {
  view: AppView;
  icon: string;
  label: string;
  section?: string;
  projectTab?: ProjectSiteTab;
  onAction?: () => void;
}

export const PortalLayout: React.FC<{
  children: React.ReactNode;
  searchPlaceholder?: string;
}> = ({ children, searchPlaceholder }) => {
  const {
    state,
    currentUser,
    globalSearch,
    setGlobalSearch,
    sidebarCollapsed,
    toggleSidebar,
    toastMessage,
    setLang,
    navigate,
    hasDualPortalChoice,
    enterOmPortal,
    enterProjectPortal,
    openPortalSelector,
    canGoBack,
    canGoForward,
    goBack,
    goForward,
    switchRole,
    logout,
    markNotificationsRead,
    markNotificationRead,
    resetDemoData,
    updateOwnProfilePhoto,
  } = usePortal();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<string | null | undefined>(undefined);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const openPhotoModal = () => {
    setProfileOpen(false);
    setNotifOpen(false);
    setPendingPhoto(undefined);
    setPhotoError(null);
    setPhotoModalOpen(true);
  };

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const dataUrl = await prepareProfilePhotoDataUrl(file);
      setPendingPhoto(dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to process selected photo.');
    }
  };

  const handleSavePhoto = async () => {
    if (pendingPhoto === undefined) {
      setPhotoModalOpen(false);
      return;
    }
    setSavingPhoto(true);
    setPhotoError(null);
    const res = await updateOwnProfilePhoto(pendingPhoto);
    setSavingPhoto(false);
    if (!res.ok) {
      setPhotoError(res.error || 'Could not save profile photo.');
      return;
    }
    setPhotoModalOpen(false);
    setPendingPhoto(undefined);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goForward();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goBack, goForward]);

  const role = currentUser?.role || 'MD';
  const site =
    state.sites.find((s) => s.id === (currentUser?.siteId || state.selectedSiteId)) ||
    state.sites.find((s) => s.id === state.selectedSiteId) ||
    state.sites[0];

  const isProjectMode = state.activeView === 'project-site' && hasDualPortalChoice(role);

  const getNavItems = (): NavItem[] => {
    if (isProjectMode) {
      return [
        { view: 'project-site', projectTab: 'Overview & DPR', icon: 'engineering', label: 'Project Overview & DPR' },
        { view: 'project-site', projectTab: 'WBS & Milestones', icon: 'account_tree', label: 'WBS & Milestones' },
        { view: 'project-site', projectTab: 'BOQ & RA Billing', icon: 'receipt_long', label: 'BOQ & RA Billing' },
        { view: 'project-site', projectTab: 'Procurement', icon: 'shopping_cart', label: 'Procurement & Excel' },
        { view: 'project-site', projectTab: 'Material Stock', icon: 'inventory_2', label: 'Material Stock' },
        { view: 'project-site', projectTab: 'Machinery & Vehicles', icon: 'precision_manufacturing', label: 'Machinery & Vehicles' },
        { view: 'project-site', projectTab: 'Manpower', icon: 'groups', label: 'Site Manpower' },
        { view: 'project-site', projectTab: 'QA/QC & Drawings', icon: 'fact_check', label: 'QA/QC & Drawings' },
        { view: 'project-site', projectTab: 'Hindrance Register', icon: 'report_problem', label: 'Hindrance Register' },
        { view: 'project-site', projectTab: 'Road & Forest NOC', icon: 'forest', label: 'Road & Forest NOC' },
        { view: 'project-site', projectTab: 'Design & Drawings', icon: 'architecture', label: 'Design & Drawing Checklist' },
        { view: 'project-site', projectTab: 'Correspondences', icon: 'mail', label: 'Correspondences' },
        { view: 'project-site', projectTab: 'Agreement & O&M', icon: 'handshake', label: 'Agreement & O&M Handover' },
        {
          view: role === 'HO' ? 'ho-ra-bills' : 'om-dashboard',
          icon: 'water_drop',
          label: 'Switch to O&M Portal',
          section: 'PORTAL SWITCH',
          onAction: enterOmPortal,
        },
        {
          view: 'portal-selector',
          icon: 'apps',
          label: 'Portal Gateway',
          onAction: openPortalSelector,
        },
      ];
    }

    if (role === 'MD' || role === 'CEO' || role === 'OMH' || role === 'HO') {
      const items: NavItem[] = [
        { view: 'om-dashboard', icon: 'dashboard', label: t(state.lang, 'nav-dashboard') },
        { view: 'site-dashboard', icon: 'location_city', label: site?.name || 'Site Dashboard' },
        { view: 'site-staff-hrms', icon: 'groups', label: t(state.lang, 'nav-hrms-overview') },
        ...(role === 'OMH' ? [{ view: 'face-checkin' as AppView, icon: 'face', label: 'Face Check-In' }] : []),
        { view: 'salary-leave', icon: 'payments', label: 'Salary Slip & Leaves' },
        { view: 'ho-ra-bills', icon: 'receipt_long', label: 'HO Central RA Bills' },
        { view: 'ra-bill-editor', icon: 'table_view', label: 'RA Bill Excel Editor' },
        { view: 'oht-tracker', icon: 'water_drop', label: 'OHT Photo Tracker' },
        { view: 'pump-details', icon: 'water_pump', label: 'Pump Performance' },
        { view: 'maintenance', icon: 'build', label: t(state.lang, 'nav-maintenance') },
        { view: 'export-center', icon: 'file_download', label: t(state.lang, 'nav-export') },
        { view: 'user-devices', icon: 'admin_panel_settings', label: t(state.lang, 'nav-users') },
        ...(hasDualPortalChoice(role)
          ? [
              {
                view: 'project-site' as AppView,
                icon: 'engineering',
                label: 'Switch to Project Site',
                section: 'PORTAL SWITCH',
                onAction: () => enterProjectPortal('Overview & DPR'),
              },
              {
                view: 'portal-selector' as AppView,
                icon: 'apps',
                label: 'Portal Gateway',
                onAction: openPortalSelector,
              },
            ]
          : []),
      ];
      return items;
    }

    if (role === 'PI') {
      return [
        { view: 'site-dashboard', icon: 'dashboard', label: 'Site Overview' },
        { view: 'oht-tracker', icon: 'water_drop', label: 'OHT & Flow Meters' },
        { view: 'pump-details', icon: 'water_pump', label: 'Pump Management' },
        { view: 'maintenance', icon: 'build', label: 'Maintenance Register' },
        { view: 'hrms-attendance', icon: 'fact_check', label: 'Attendance Dashboard', section: 'HRMS & ATTENDANCE' },
        { view: 'salary-leave', icon: 'payments', label: 'Salary Slip & Leaves' },
        { view: 'user-devices', icon: 'manage_accounts', label: 'Staff & Biometric Devices' },
        { view: 'ra-bill-editor', icon: 'table_view', label: 'RA Bill Editor', section: 'BILLING & EXPORTS' },
        { view: 'export-center', icon: 'file_download', label: 'Export Center' },
      ];
    }

    if (role === 'PO') {
      return [
        { view: 'face-checkin', icon: 'face', label: 'Face Check-In' },
        { view: 'pump-operator-form', icon: 'water_pump', label: 'Pump Operations' },
      ];
    }

    if (role === 'STAFF') {
      const isSup = `${currentUser?.designation || ''} ${currentUser?.roleLabel || ''}`
        .toLowerCase()
        .includes('supervisor');
      return [
        { view: 'hrms-attendance', icon: 'fact_check', label: 'My Profile & Attendance' },
        ...(isSup ? [{ view: 'site-dashboard' as AppView, icon: 'local_gas_station', label: 'Vehicles & Fuel Log' }] : []),
      ];
    }

    return [
      { view: 'valve-operator-form', icon: 'water_drop', label: 'My Assigned OHT' },
    ];
  };

  const navItems = getNavItems();
  const visibleNotifications = state.notifications.filter((n) => {
    if (n.audienceRoles && !n.audienceRoles.includes(role)) return false;
    if (n.targetUserId && n.targetUserId.toUpperCase() !== currentUser?.id.toUpperCase()) return false;
    if (role === 'PI' && n.siteId && currentUser?.siteId && n.siteId !== currentUser.siteId) return false;
    return true;
  });
  const unreadCount = visibleNotifications.filter((n) => n.unread).length;

  const sidebarSubtitle =
    role === 'MD' || role === 'CEO' || role === 'OMH'
      ? 'Enterprise ERP'
      : role === 'HO'
      ? 'HO Billing Hub'
      : site?.name || 'Site Portal';

  const renderNav = (onSelect?: () => void) => (
    <nav className="p-3 flex flex-col gap-1" aria-label="Main Navigation">
      {navItems.map((item, idx) => {
        const active = item.onAction
          ? false
          : item.projectTab
          ? state.activeView === 'project-site' && (state.selectedProjectTab || 'Overview & DPR') === item.projectTab
          : state.activeView === item.view;
        return (
          <React.Fragment key={`${item.view}-${item.projectTab || idx}`}>
            {item.section && !sidebarCollapsed && (
              <p className="px-3 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-light-on-primary-container opacity-75">
                {item.section}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                if (item.onAction) {
                  item.onAction();
                } else if (item.projectTab) {
                  navigate('project-site', { projectTab: item.projectTab });
                } else {
                  navigate(item.view);
                }
                onSelect?.();
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded text-left transition-colors duration-100 whitespace-nowrap ${
                active
                  ? 'bg-accent text-on-accent'
                  : 'text-light-on-primary-container hover:bg-light-primary-container'
              }`}
              title={item.label}
            >
              <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                {item.icon}
              </span>
              {!sidebarCollapsed && (
                <span className="font-bold text-[13px] truncate">{item.label}</span>
              )}
            </button>
          </React.Fragment>
        );
      })}
    </nav>
  );

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen flex">
      {/* Desktop Collapsible Left Sidebar (hidden for VO single-page flow) */}
      {role !== 'VO' && (
        <aside
          className={`hidden lg:flex ${
            sidebarCollapsed ? 'w-20' : 'w-64'
          } shrink-0 bg-light-primary text-light-on-primary min-h-screen flex-col justify-between transition-all duration-200 sticky top-0 h-screen`}
        >
          <div className="overflow-y-auto">
            <div className="h-16 px-4 flex items-center justify-between border-b border-light-primary-container">
              <button
                type="button"
                onClick={() =>
                  isProjectMode
                    ? navigate('project-site', { projectTab: 'Overview & DPR' })
                    : navigate(
                        role === 'MD' || role === 'CEO' || role === 'OMH'
                          ? 'om-dashboard'
                          : role === 'HO'
                          ? 'ho-ra-bills'
                          : role === 'PO'
                          ? 'pump-operator-form'
                          : role === 'STAFF'
                          ? 'hrms-attendance'
                          : 'site-dashboard'
                      )
                }
                className="flex items-center gap-2.5 overflow-hidden text-left"
              >
                <div className="bg-light-surface-container-lowest rounded-sm p-1 shrink-0">
                  <BrandLogo compact className="h-7 w-auto object-contain" />
                </div>
                {!sidebarCollapsed && (
                  <div className="min-w-0">
                    <p className="font-headline text-xs font-bold leading-snug">CMR Infrastructure Pvt. Ltd.</p>
                    <p className="text-xs text-light-on-primary-container truncate">ERP</p>
                  </div>
                )}
              </button>
            </div>

            {renderNav()}
          </div>

          <div className="p-4 border-t border-light-primary-container">
            {!sidebarCollapsed ? (
              <>
                <p className="text-xs text-light-on-primary-container font-semibold truncate">
                  {currentUser?.roleLabel} · {currentUser?.username || currentUser?.id}
                </p>
                <p className="text-xs text-light-on-primary-container opacity-80 mt-0.5">
                  Demonstration Data
                </p>
              </>
            ) : (
              <p className="text-xs text-center font-mono text-light-on-primary-container">
                {currentUser?.username || currentUser?.id}
              </p>
            )}
          </div>
        </aside>
      )}

      {/* Mobile Drawer */}
      {role !== 'VO' && mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-light-primary text-light-on-primary min-h-screen flex flex-col justify-between z-10 overflow-y-auto">
            <div>
              <div className="h-16 px-4 flex items-center justify-between border-b border-light-primary-container">
                <div className="flex items-center gap-2.5">
                  <div className="bg-light-surface-container-lowest rounded-sm p-1">
                    <BrandLogo compact className="h-7 w-auto object-contain" />
                  </div>
                  <div>
                    <p className="font-headline text-xs font-bold leading-snug">CMR Infrastructure Pvt. Ltd.</p>
                    <p className="text-xs text-light-on-primary-container">{sidebarSubtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation"
                  className="p-1.5 rounded hover:bg-light-primary-container"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
              {renderNav(() => setMobileMenuOpen(false))}
            </div>
            <div className="p-4 border-t border-light-primary-container">
              <p className="text-xs text-light-on-primary-container">
                {currentUser?.name} ({currentUser?.id})
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-light-surface-container-lowest border-b border-light-outline-variant px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {role !== 'VO' && (
              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth < 1024) {
                    setMobileMenuOpen(true);
                  } else {
                    toggleSidebar();
                  }
                }}
                aria-label="Toggle sidebar"
                className="p-2 rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]">menu</span>
              </button>
            )}

            {/* Global Back / Forward Navigation (available on every page) */}
            <div
              className="inline-flex items-center rounded border border-light-outline-variant bg-light-surface-container-low p-0.5 shrink-0"
              role="group"
              aria-label="Page navigation history"
            >
              <button
                type="button"
                onClick={goBack}
                disabled={!canGoBack}
                title={canGoBack ? 'Back 1 page (Alt + ←)' : 'No previous page'}
                aria-label="Go back one page"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-xs font-bold transition-colors ${
                  canGoBack
                    ? 'text-light-on-surface hover:bg-light-surface-container-lowest hover:text-light-primary'
                    : 'text-light-on-surface-variant/40 cursor-not-allowed'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                <span className="hidden sm:inline">Back</span>
              </button>
              <span className="w-px h-4 bg-light-outline-variant" aria-hidden="true" />
              <button
                type="button"
                onClick={goForward}
                disabled={!canGoForward}
                title={canGoForward ? 'Forward 1 page (Alt + →)' : 'No forward page'}
                aria-label="Go forward one page"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-xs font-bold transition-colors ${
                  canGoForward
                    ? 'text-light-on-surface hover:bg-light-surface-container-lowest hover:text-light-primary'
                    : 'text-light-on-surface-variant/40 cursor-not-allowed'
                }`}
              >
                <span className="hidden sm:inline">Forward</span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </button>
            </div>

            {role === 'VO' || role === 'PO' || role === 'STAFF' ? (
              <div className="flex items-center gap-2.5 text-xs font-semibold text-light-on-surface-variant truncate">
                <BrandLogo className="h-7 w-auto object-contain shrink-0" />
                <span className="material-symbols-outlined text-[18px] text-light-primary">
                  {role === 'VO' ? 'water_drop' : role === 'PO' ? 'water_pump' : 'badge'}
                </span>
                <span className="truncate">
                  {site?.name || 'Site'} ·{' '}
                  {role === 'VO'
                    ? 'Valve Operator Portal'
                    : role === 'PO'
                    ? `Pump Operator Portal (${currentUser?.username || currentUser?.id || 'PO'})`
                    : `Site Staff Portal (${currentUser?.username || currentUser?.id || 'STAFF'})`}
                </span>
              </div>
            ) : (
              <div className="relative flex items-center w-full max-w-md">
                <span
                  className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder={searchPlaceholder || 'Search sites, Plant Incharge, ID, or assets...'}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low pl-10 pr-3 py-1.5 text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Language Toggle */}
            <div className="inline-flex items-center rounded border border-light-outline-variant bg-light-surface-container-low p-0.5">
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

            {/* Notification Bell + Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                aria-label={`${unreadCount} unread notifications`}
                className="relative p-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]">notifications</span>
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-critical text-on-critical font-bold text-[11px] tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-md bg-light-surface-container-lowest border border-light-outline-variant shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
                    <p className="font-bold text-sm text-light-on-surface">Operational Alerts ({unreadCount})</p>
                    <button
                      type="button"
                      onClick={markNotificationsRead}
                      className="text-xs font-bold text-accent hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-light-outline-variant">
                    {visibleNotifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-light-on-surface-variant">
                        No alerts for your role.
                      </p>
                    ) : (
                      visibleNotifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            markNotificationRead(n.id);
                            const ticketMatch = `${n.title} ${n.detail}`.match(
                              /\b(CMP-\d+|SCADA-[A-Z0-9-]+|BKD-[A-Z0-9-]+)\b/i
                            );
                            const resolvedTicketId = n.ticketId || ticketMatch?.[1];
                            const matchedTicket = resolvedTicketId
                              ? state.tickets.find((t) => t.id === resolvedTicketId)
                              : undefined;
                            const resolvedSiteId =
                              n.siteId ||
                              matchedTicket?.siteId ||
                              (n.targetView === 'problem-tracker' ? 'SITE-05' : undefined);
                            const resolvedCategory =
                              n.problemCategory ||
                              matchedTicket?.categoryTag ||
                              (n.title.toLowerCase().includes('scada') ||
                              resolvedTicketId?.toUpperCase().startsWith('SCADA-')
                                ? 'IPS'
                                : undefined);
                            const targetView =
                              n.targetView ||
                              (resolvedTicketId
                                ? resolvedSiteId
                                  ? 'problem-tracker'
                                  : 'maintenance'
                                : undefined);
                            if (targetView) {
                              navigate(targetView, {
                                siteId: resolvedSiteId,
                                siteTab: n.siteTab,
                                projectId: n.projectId,
                                projectTab: n.projectTab,
                                ohtId: n.ohtId,
                                pumpId: n.pumpId,
                                billId: n.billId,
                                problemCategory: resolvedCategory,
                                ticketId: resolvedTicketId,
                              });
                            }
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-light-surface-container-low flex items-start gap-3 transition-colors"
                        >
                          <span
                            className={`material-symbols-outlined text-[18px] mt-0.5 ${
                              n.tone === 'critical'
                                ? 'text-critical'
                                : n.tone === 'warning'
                                ? 'text-warning'
                                : n.tone === 'success'
                                ? 'text-success'
                                : 'text-accent'
                            }`}
                          >
                            {n.tone === 'critical' ? 'error' : n.tone === 'warning' ? 'warning' : 'info'}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className={`text-xs font-bold text-light-on-surface ${n.unread ? '' : 'opacity-70'}`}>
                              {n.title}
                            </p>
                            <p className="text-xs text-light-on-surface-variant mt-0.5">{n.detail}</p>
                            <p className="text-[11px] text-light-on-surface-variant mt-1 font-mono">{n.time}</p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile & Role Switcher Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-2 border-l border-light-outline-variant text-left hover:opacity-90"
              >
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    openPhotoModal();
                  }}
                  title="Click to upload or change profile photo"
                  className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-bold text-xs shrink-0 relative overflow-hidden group cursor-pointer ring-1 ring-light-outline-variant"
                >
                  {currentUser?.photoDataUrl ? (
                    <img
                      src={currentUser.photoDataUrl}
                      alt={currentUser.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{currentUser?.initials || 'SR'}</span>
                  )}
                  <span
                    className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    aria-hidden="true"
                  >
                    <span className="material-symbols-outlined text-[15px]">photo_camera</span>
                  </span>
                </div>
                <div className="hidden md:block">
                  <p className="font-bold text-xs text-light-on-surface whitespace-nowrap">
                    {currentUser?.name}
                  </p>
                  <p className="text-xs text-light-on-surface-variant whitespace-nowrap">
                    {currentUser?.roleLabel} · {currentUser?.siteId ? site?.name || currentUser.siteId : 'HQ'}
                  </p>
                </div>
                <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant">
                  expand_more
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-md bg-light-surface-container-lowest border border-light-outline-variant shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden ring-1 ring-light-outline-variant">
                      {currentUser?.photoDataUrl ? (
                        <img
                          src={currentUser.photoDataUrl}
                          alt={currentUser.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{currentUser?.initials || 'SR'}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-light-on-surface truncate">{currentUser?.name}</p>
                      <p className="text-xs text-light-on-surface-variant truncate">{currentUser?.scopeLabel}</p>
                    </div>
                    <button
                      type="button"
                      onClick={openPhotoModal}
                      className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest text-[11px] font-bold text-light-primary hover:bg-light-surface-container shrink-0"
                    >
                      {currentUser?.photoDataUrl ? 'Change' : 'Add Photo'}
                    </button>
                  </div>
                  <div className="p-2 border-b border-light-outline-variant max-h-64 overflow-y-auto">
                    <p className="px-2 py-1 text-[11px] font-bold uppercase text-light-on-surface-variant">
                      Switch Demo Role / User
                    </p>
                    {state.users
                      .filter((u) => u.status === 'Active')
                      .map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            switchRole(u.id);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded text-xs flex items-center justify-between hover:bg-light-surface-container-low ${
                            u.id === currentUser?.id ? 'bg-accent-container text-on-accent-container font-bold' : ''
                          }`}
                        >
                          <span className="truncate">{u.name} · <span className="opacity-75">{u.roleLabel}</span></span>
                          <span className="font-mono text-[11px] ml-2 shrink-0">{u.username || u.id}</span>
                        </button>
                      ))}
                  </div>
                  <div className="p-2 flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        resetDemoData();
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded text-xs text-light-on-surface hover:bg-light-surface-container-low flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-[16px]">restart_alt</span>
                      <span>Reset Demonstration Data</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded text-xs text-critical hover:bg-critical-container flex items-center gap-2 font-bold"
                    >
                      <span className="material-symbols-outlined text-[16px]">logout</span>
                      <span>Sign Out to Login Portal</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* View Content */}
        <div className="flex-1">{children}</div>
      </div>

      {/* Profile Photo Upload Modal */}
      {photoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-photo-modal-title"
            className="w-full max-w-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h2 id="profile-photo-modal-title" className="font-headline text-sm font-bold text-light-on-surface">
                Profile Photo
              </h2>
              <button
                type="button"
                onClick={() => setPhotoModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded text-light-on-surface-variant hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-5 flex flex-col items-center gap-4">
              {(() => {
                const previewSrc =
                  pendingPhoto !== undefined ? pendingPhoto : currentUser?.photoDataUrl || null;
                return (
                  <div className="w-24 h-24 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-bold text-2xl overflow-hidden ring-2 ring-light-outline-variant">
                    {previewSrc ? (
                      <img
                        src={previewSrc}
                        alt={currentUser?.name || 'Profile'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{currentUser?.initials || 'SR'}</span>
                    )}
                  </div>
                );
              })()}

              <div className="text-center">
                <p className="text-sm font-bold text-light-on-surface">{currentUser?.name}</p>
                <p className="text-xs text-light-on-surface-variant">
                  {currentUser?.roleLabel} · {currentUser?.username || currentUser?.id}
                </p>
              </div>

              <input
                ref={uploadInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handlePhotoFileSelected}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={handlePhotoFileSelected}
                className="hidden"
              />

              <div className="w-full grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-on-surface hover:bg-light-surface-container flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">upload</span>
                  <span>Choose Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-on-surface hover:bg-light-surface-container flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                  <span>Take Photo</span>
                </button>
              </div>

              {(pendingPhoto !== undefined ? pendingPhoto : currentUser?.photoDataUrl) && (
                <button
                  type="button"
                  onClick={() => setPendingPhoto(null)}
                  className="text-xs font-bold text-critical hover:underline flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">delete</span>
                  <span>Remove Current Photo</span>
                </button>
              )}

              {photoError && (
                <p className="w-full rounded border border-critical/40 bg-critical-container px-3 py-2 text-xs text-critical text-center">
                  {photoError}
                </p>
              )}
            </div>

            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPhotoModalOpen(false)}
                className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold text-light-on-surface hover:bg-light-surface-container"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingPhoto || pendingPhoto === undefined}
                onClick={handleSavePhoto}
                className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50 hover:opacity-95"
              >
                {savingPhoto ? 'Saving...' : 'Save Photo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 rounded-md bg-light-primary text-light-on-primary px-4 py-3 shadow-lg flex items-center gap-2.5 max-w-md"
        >
          <span className="material-symbols-outlined text-[18px] text-success">check_circle</span>
          <span className="text-sm">{toastMessage}</span>
        </div>
      )}
    </div>
  );
};

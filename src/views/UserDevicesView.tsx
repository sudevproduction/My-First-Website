import React, { useMemo, useState } from 'react';
import { StaffActionModal, StaffActionMode, StaffActionTarget, mapSiteEmployeeToTarget } from '../components/StaffActionModals';
import { usePortal } from '../context/PortalContext';
import {
  BiometricDevice,
  BiometricDeviceType,
  BiometricLocationType,
  EmployeeCategory,
  PortalUser,
  UserRole,
} from '../types';

function mapPortalUserToTarget(u: PortalUser): StaffActionTarget {
  return {
    id: u.id,
    username: u.username || u.id,
    name: u.name,
    designation: u.designation || u.roleLabel,
    status: u.status,
    siteId: u.siteId,
    isPortalOnly: true,
    portalRole: u.role,
  };
}

export const UserDevicesView: React.FC = () => {
  const {
    state,
    currentUser,
    isOrgAdminRole,
    globalSearch,
    createUser,
    toggleUserStatus,
    addBiometricDevice,
    removeBiometricDevice,
    testDeviceConnection,
  } = usePortal();

  const isEnterpriseAdmin = isOrgAdminRole(currentUser?.role);
  const isPlantIncharge = currentUser?.role === 'PI';

  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [addDeviceOpen, setAddDeviceOpen] = useState(false);
  const [confirmRemoveDevice, setConfirmRemoveDevice] = useState<BiometricDevice | null>(null);
  const [auditUser, setAuditUser] = useState<PortalUser | null>(null);
  const [modalState, setModalState] = useState<{ target: StaffActionTarget; mode: StaffActionMode } | null>(null);

  // Filters
  const [staffSiteFilter, setStaffSiteFilter] = useState<string>(
    isPlantIncharge && currentUser?.siteId ? currentUser.siteId : 'ALL'
  );
  const [staffCatFilter, setStaffCatFilter] = useState<string>('ALL');
  const [staffSearch, setStaffSearch] = useState('');
  const [deviceSiteFilter, setDeviceSiteFilter] = useState<string>(
    isPlantIncharge && currentUser?.siteId ? currentUser.siteId : 'ALL'
  );
  const [deviceLocFilter, setDeviceLocFilter] = useState<'ALL' | BiometricLocationType>('ALL');

  // Create User form state
  const [newUserId, setNewUserId] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('PI');
  const [newUserDesignation, setNewUserDesignation] = useState('Plant Incharge');
  const [newUserSiteId, setNewUserSiteId] = useState('SITE-05');
  const [newUserPassword, setNewUserPassword] = useState('');

  // Add Device form state
  const [newDeviceId, setNewDeviceId] = useState('');
  const [newDeviceName, setNewDeviceName] = useState('');
  const [newDeviceSiteId, setNewDeviceSiteId] = useState('SITE-05');
  const [newDeviceLocType, setNewDeviceLocType] = useState<BiometricLocationType>('Intake');
  const [newDevicePlace, setNewDevicePlace] = useState('Intake Pump House Main Gate');
  const [newDeviceType, setNewDeviceType] = useState<BiometricDeviceType>('Face');
  const [newDeviceManufacturer, setNewDeviceManufacturer] = useState('eSSL');
  const [newDeviceModel, setNewDeviceModel] = useState('Face Recognition · AiFace-Mars');

  const activeSites = useMemo(() => state.sites.filter((s) => !s.archived), [state.sites]);
  const siteMap = useMemo(() => new Map(activeSites.map((s) => [s.id, s.name])), [activeSites]);

  if (!isEnterpriseAdmin && !isPlantIncharge) {
    return (
      <main className="p-6 max-w-[1440px] w-full mx-auto">
        <section className="rounded-md bg-light-surface-container-lowest border border-critical p-6 flex items-start gap-3">
          <span className="material-symbols-outlined text-critical text-[24px]">lock</span>
          <div>
            <h1 className="font-headline text-lg font-semibold text-light-on-surface">
              Access Denied — Management &amp; Plant Incharge Only
            </h1>
            <p className="text-sm text-light-on-surface-variant mt-1">
              User credentials, employee work assignments, and biometric device records cannot be accessed by{' '}
              {currentUser?.roleLabel || 'this role'}.
            </p>
          </div>
        </section>
      </main>
    );
  }

  const roleLabels: Record<UserRole, string> = {
    MD: 'MD',
    CEO: 'CEO',
    OMH: 'O&M Head',
    HO: 'HO Team',
    PI: 'Plant Incharge',
    PO: 'Pump Operator',
    VO: 'Valve Operator',
    STAFF: 'Site Staff',
  };

  const q = globalSearch.trim().toLowerCase();
  const sq = staffSearch.trim().toLowerCase();

  // Enterprise users (only visible to MD/CEO/OMH/HO; PI cannot see MD/CEO/OMH/HO/other-site accounts)
  const visiblePortalUsers = state.users.filter((u) => {
    if (!isEnterpriseAdmin) return false;
    if (!q) return true;
    return (
      u.id.toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      u.name.toLowerCase().includes(q) ||
      u.roleLabel.toLowerCase().includes(q) ||
      u.scopeLabel.toLowerCase().includes(q)
    );
  });

  const activeOmhUsers = state.users.filter((u) => u.role === 'OMH' && u.status === 'Active');

  // Site Employees for Credential Edit, Password Reset & Work Reassignment
  const effectiveStaffSite = isPlantIncharge && currentUser?.siteId ? currentUser.siteId : staffSiteFilter;
  const visibleSiteEmployees = state.employees.filter((e) => {
    if (e.status === 'Archived') return false;
    if (isPlantIncharge) {
      if (!currentUser?.siteId || e.siteId !== currentUser.siteId) return false;
      // Plant Incharge cannot edit Plant Incharge or executive accounts
      if (e.category === 'Plant Incharge') return false;
    } else if (effectiveStaffSite !== 'ALL' && e.siteId !== effectiveStaffSite) {
      return false;
    }
    if (staffCatFilter !== 'ALL' && e.category !== staffCatFilter) return false;
    const term = sq || q;
    if (term) {
      const sName = (siteMap.get(e.siteId) || e.siteId).toLowerCase();
      return (
        e.id.toLowerCase().includes(term) ||
        (e.username || '').toLowerCase().includes(term) ||
        e.name.toLowerCase().includes(term) ||
        e.category.toLowerCase().includes(term) ||
        (e.designation || '').toLowerCase().includes(term) ||
        (e.workLocation || '').toLowerCase().includes(term) ||
        (e.zone || '').toLowerCase().includes(term) ||
        (e.assignedAssetId || '').toLowerCase().includes(term) ||
        sName.includes(term)
      );
    }
    return true;
  });

  // Biometric Devices filtered + grouped by site
  const effectiveDeviceSite = isPlantIncharge && currentUser?.siteId ? currentUser.siteId : deviceSiteFilter;
  const filteredDevices = state.devices.filter((d) => {
    if (d.active === false) return false;
    if (isPlantIncharge) {
      if (!currentUser?.siteId || d.siteId !== currentUser.siteId) return false;
    } else if (effectiveDeviceSite !== 'ALL' && d.siteId !== effectiveDeviceSite) {
      return false;
    }
    if (deviceLocFilter !== 'ALL' && d.locationType !== deviceLocFilter) return false;
    if (q) {
      return (
        d.id.toLowerCase().includes(q) ||
        d.deviceName.toLowerCase().includes(q) ||
        (d.siteName || '').toLowerCase().includes(q) ||
        d.exactPlace.toLowerCase().includes(q) ||
        d.manufacturer.toLowerCase().includes(q) ||
        d.model.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const devicesGroupedBySite = activeSites
    .map((site) => ({
      site,
      devices: filteredDevices.filter((d) => d.siteId === site.id),
    }))
    .filter((g) => g.devices.length > 0);

  // Scoped Audit Logs
  const visibleAuditLogs = state.systemAuditLogs.filter((log) => {
    if (isEnterpriseAdmin) return true;
    return !log.siteId || log.siteId === currentUser?.siteId;
  });

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserId.trim() || !newUserName.trim()) return;
    const isEnterpriseRole =
      newUserRole === 'MD' || newUserRole === 'CEO' || newUserRole === 'OMH' || newUserRole === 'HO';
    const siteName = siteMap.get(newUserSiteId) || 'Kuthuliya (Rewa)';
    const scopeLabel = isEnterpriseRole ? 'All 9 Sites · All Modules' : `${siteName} Only`;

    await createUser({
      id: newUserId.trim().toUpperCase(),
      username: newUserId.trim().toUpperCase(),
      name: newUserName.trim(),
      role: newUserRole,
      roleLabel: roleLabels[newUserRole],
      designation: newUserDesignation.trim() || roleLabels[newUserRole],
      scopeLabel,
      siteId: isEnterpriseRole ? undefined : newUserSiteId,
      password: newUserPassword.trim() || undefined,
    });
    setNewUserId('');
    setNewUserName('');
    setNewUserPassword('');
    setCreateUserOpen(false);
  };

  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceId.trim() || !newDeviceName.trim()) return;
    const siteName = siteMap.get(newDeviceSiteId) || newDeviceSiteId;
    await addBiometricDevice({
      id: newDeviceId.trim().toUpperCase(),
      deviceName: newDeviceName.trim(),
      siteId: newDeviceSiteId,
      siteName,
      locationType: newDeviceLocType,
      exactPlace: newDevicePlace.trim() || `${newDeviceLocType} Main Gate`,
      deviceType: newDeviceType,
      manufacturer: newDeviceManufacturer.trim() || (newDeviceType === 'Face' ? 'eSSL' : 'Mantra'),
      siteLocation: `${siteName} · ${newDeviceLocType} (${newDevicePlace.trim()})`,
      model: newDeviceModel.trim(),
    });
    setNewDeviceId('');
    setNewDeviceName('');
    setAddDeviceOpen(false);
  };

  const staffCategoryOptions: EmployeeCategory[] = [
    'Supervisor',
    'Pump Operator',
    'Valve Operator',
    'Electrician',
    'Fitter',
    'Technician',
    'Helper',
    'Other Staff',
  ];

  return (
    <main className="p-6 pb-24 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-light-on-surface-variant">
        <span>Dashboard</span>
        <span className="material-symbols-outlined text-[16px]">chevron_right</span>
        <span className="font-bold text-light-primary">
          {isEnterpriseAdmin
            ? 'User Credentials, Reassignment & Biometric Devices'
            : `${siteMap.get(currentUser?.siteId || '') || 'Site'} Staff Credentials & Biometric Devices`}
        </span>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl font-semibold text-light-on-surface">
            {isEnterpriseAdmin
              ? 'User Credentials, Work Reassignment & Biometric Devices'
              : 'Site Staff Credentials, Work Reassignment & Biometric Terminals'}
          </h1>
          <p className="text-xs text-light-on-surface-variant mt-0.5">
            {isEnterpriseAdmin
              ? 'Manage MD, CEO, O&M Head, HO Team & site staff credentials, work assignments, and Intake/WTP biometric devices across all sites.'
              : `Scoped to ${siteMap.get(currentUser?.siteId || '') || currentUser?.siteId} only. Edit staff usernames, reset passwords, reassign OHT/Pump/Site duties, and inspect site biometric devices.`}
          </p>
        </div>
        {isEnterpriseAdmin && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setAddDeviceOpen(true)}
              className="px-4 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-bold text-sm hover:bg-light-surface-container-low whitespace-nowrap"
            >
              Add Biometric Device
            </button>
            <button
              type="button"
              onClick={() => setCreateUserOpen(true)}
              className="px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-bold text-sm whitespace-nowrap"
            >
              Create User
            </button>
          </div>
        )}
      </div>

      {/* 1. Enterprise Portal Users & O&M Head Slot Status (MD / CEO / OMH / HO ONLY) */}
      {isEnterpriseAdmin && (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-base font-semibold text-light-on-surface">
                Enterprise Portal Accounts &amp; Role Assignments ({visiblePortalUsers.length})
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Edit usernames, reset hashed passwords, update employee profiles, or assign new O&amp;M Head / HO users.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {activeOmhUsers.length === 0 ? (
                <span className="px-3 py-1 rounded bg-light-surface-container border border-light-outline-variant text-xs font-bold text-light-on-surface-variant">
                  O&amp;M Head (OMH) Slot: No user assigned
                </span>
              ) : (
                <span className="px-3 py-1 rounded bg-success-container text-on-success-container text-xs font-bold">
                  O&amp;M Head Active: {activeOmhUsers.length}
                </span>
              )}
            </div>
          </div>

          {activeOmhUsers.length === 0 && (
            <div className="px-4 py-3 bg-light-surface-container-low/60 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-light-on-surface-variant">
                <span className="material-symbols-outlined text-[18px] text-light-primary">person_off</span>
                <span>
                  <strong className="text-light-on-surface">O&amp;M Head Role: No user assigned.</strong>{' '}
                  Former OMH-01 / OMH-02 accounts were migrated to MD (<span className="font-mono">MDJSKRAO</span>) and CEO (<span className="font-mono">CEOSKT</span>) — see Audit Log below.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewUserRole('OMH');
                  setNewUserDesignation('O&M Head');
                  setCreateUserOpen(true);
                }}
                className="text-xs font-bold text-accent hover:underline"
              >
                + Assign O&amp;M Head User
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Account ID</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Login Username</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Name</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Role / Designation</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Assigned Scope</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Status</th>
                  <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Credentials &amp; Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {visiblePortalUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-light-surface-container-low">
                    <td className="px-4 py-3 font-mono text-xs text-light-on-surface-variant">{u.id}</td>
                    <td className="px-4 py-3 font-mono text-[13px] font-bold text-light-primary">
                      {u.username || u.id}
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold">{u.name}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-bold text-light-on-surface">{u.roleLabel}</span>
                      {u.designation && u.designation !== u.roleLabel && (
                        <span className="block text-[11px] text-light-on-surface-variant">{u.designation}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-light-on-surface-variant">{u.scopeLabel}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-bold text-xs ${
                            u.status === 'Active'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-critical-container text-on-critical-container'
                          }`}
                        >
                          {u.status}
                        </span>
                        {(u.defaultPasswordFlag || u.mustChangePassword) && (
                          <span className="px-2 py-0.5 rounded bg-warning-container text-on-warning-container font-bold text-[10px]">
                            Default password – change required
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-bold whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setModalState({ target: mapPortalUserToTarget(u), mode: 'username' })}
                          className="text-light-primary hover:underline"
                        >
                          Edit Username
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalState({ target: mapPortalUserToTarget(u), mode: 'password' })}
                          className="text-accent hover:underline"
                        >
                          Reset PW
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalState({ target: mapPortalUserToTarget(u), mode: 'edit' })}
                          className="text-light-on-surface hover:underline"
                        >
                          Edit Data
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuditUser(u)}
                          className="text-light-on-surface-variant hover:underline"
                        >
                          Audit
                        </button>
                        {u.id !== currentUser?.id && u.role !== 'MD' && (
                          <button
                            type="button"
                            onClick={() => toggleUserStatus(u.id)}
                            className={u.status === 'Active' ? 'text-warning hover:underline' : 'text-success hover:underline'}
                          >
                            {u.status === 'Active' ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 2. Site Employee Credentials & Work Reassignment */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              Employee Credentials &amp; Work Reassignment ({visibleSiteEmployees.length})
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Edit Username, Reset Password, Edit Employee Data, or Reassign Work (OHT, Pump / IPS, Site Duties) with confirmation &amp; audit trail.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isEnterpriseAdmin && (
              <select
                aria-label="Filter employees by site"
                value={staffSiteFilter}
                onChange={(e) => setStaffSiteFilter(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All {activeSites.length} Sites</option>
                {activeSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Filter employees by category"
              value={staffCatFilter}
              onChange={(e) => setStaffCatFilter(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Categories</option>
              {isEnterpriseAdmin && <option value="Plant Incharge">Plant Incharge</option>}
              {staffCategoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="search"
              value={staffSearch}
              onChange={(e) => setStaffSearch(e.target.value)}
              placeholder="Search name, ID, username..."
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs w-48"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0">
              <tr>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Emp ID</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Username</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Employee Name</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Category</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Site</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Assigned OHT / Pump / Duty</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Status</th>
                <th className="px-4 py-3 font-bold text-xs text-light-on-surface-variant uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {visibleSiteEmployees.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-xs text-light-on-surface-variant">
                    No employees match the selected filters.
                  </td>
                </tr>
              ) : (
                visibleSiteEmployees.slice(0, 100).map((emp) => (
                  <tr key={`${emp.siteId}-${emp.id}`} className="hover:bg-light-surface-container-low">
                    <td className="px-4 py-2.5 font-mono text-xs text-light-on-surface-variant">{emp.id}</td>
                    <td className="px-4 py-2.5 font-mono text-xs font-bold text-light-primary">
                      {emp.username || emp.id}
                    </td>
                    <td className="px-4 py-2.5 text-sm font-semibold">
                      {emp.name}
                      {emp.mobile === '' && (
                        <span className="block text-[11px] font-normal text-light-on-surface-variant">
                          Mobile: Not provided
                        </span>
                      )}
                      {emp.mobile && (
                        <span className="block text-[11px] font-mono font-normal text-light-on-surface-variant">
                          {emp.mobile}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <span className="font-semibold">{emp.category}</span>
                      {emp.designation && emp.designation !== emp.category && (
                        <span className="block text-[11px] text-light-on-surface-variant">{emp.designation}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-light-on-surface-variant">
                      {siteMap.get(emp.siteId) || emp.siteId}
                      {emp.workLocation && (
                        <span className="block text-[11px] text-light-on-surface-variant">{emp.workLocation}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <span className="font-mono font-semibold text-light-on-surface">
                        {emp.assignedAssetId || 'Site Duty'}
                      </span>
                      {emp.zone && (
                        <span className="block text-[11px] text-light-on-surface-variant">Zone: {emp.zone}</span>
                      )}
                      {emp.dutyNote && (
                        <span className="block text-[11px] text-light-on-surface-variant">{emp.dutyNote}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                            emp.status === 'Active'
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          {emp.status}
                        </span>
                        {(emp.mustChangePassword ||
                          emp.flags?.includes('Default password – change required')) && (
                          <span className="px-2 py-0.5 rounded bg-warning-container text-on-warning-container font-bold text-[10px]">
                            Default password – change required
                          </span>
                        )}
                        {emp.flags
                          ?.filter((f) => f !== 'Default password – change required')
                          .map((flag) => (
                            <span
                              key={flag}
                              className="px-2 py-0.5 rounded bg-light-surface-container border border-light-outline-variant text-light-on-surface-variant font-semibold text-[10px]"
                            >
                              {flag}
                            </span>
                          ))}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs font-bold whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setModalState({ target: mapSiteEmployeeToTarget(emp), mode: 'username' })}
                          className="text-light-primary hover:underline"
                        >
                          Edit Username
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalState({ target: mapSiteEmployeeToTarget(emp), mode: 'password' })}
                          className="text-accent hover:underline"
                        >
                          Reset PW
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalState({ target: mapSiteEmployeeToTarget(emp), mode: 'edit' })}
                          className="text-light-on-surface hover:underline"
                        >
                          Edit Data
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalState({ target: mapSiteEmployeeToTarget(emp), mode: 'reassign' })}
                          className="text-success hover:underline"
                        >
                          Reassign Work
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Biometric Device Management – Intake & WTP for All Sites */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              Biometric Device Management — Intake &amp; WTP ({filteredDevices.length} Devices)
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              {isEnterpriseAdmin
                ? 'Grouped by site across Intake, WTP, and other gates. Add or remove hardware terminals across all 9 sites.'
                : `Read-only biometric terminal register for ${siteMap.get(currentUser?.siteId || '') || currentUser?.siteId}. Hardware additions are restricted to MD / CEO / O&M Head / HO Team.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isEnterpriseAdmin && (
              <select
                aria-label="Filter devices by site"
                value={deviceSiteFilter}
                onChange={(e) => setDeviceSiteFilter(e.target.value)}
                className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">All {activeSites.length} Sites</option>
                {activeSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Filter devices by location type"
              value={deviceLocFilter}
              onChange={(e) => setDeviceLocFilter(e.target.value as 'ALL' | BiometricLocationType)}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Location Types</option>
              <option value="Intake">Intake</option>
              <option value="WTP">WTP</option>
              <option value="Other">Other</option>
            </select>
            {isEnterpriseAdmin && (
              <button
                type="button"
                onClick={() => setAddDeviceOpen(true)}
                className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:bg-light-primary-container"
              >
                + Add Device
              </button>
            )}
          </div>
        </div>

        {devicesGroupedBySite.length === 0 ? (
          <div className="p-8 text-center text-xs text-light-on-surface-variant">
            No biometric devices match the selected site and location type filters.
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant">
            {devicesGroupedBySite.map(({ site, devices }) => (
              <div key={site.id}>
                <div className="px-4 py-2.5 bg-light-surface-container border-b border-light-outline-variant flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-light-primary">location_city</span>
                    <span className="font-bold text-xs text-light-on-surface">{site.name}</span>
                    <span className="font-mono text-[11px] text-light-on-surface-variant">({site.id})</span>
                  </div>
                  <span className="text-[11px] font-bold text-light-on-surface-variant">
                    {devices.length} Terminal{devices.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th className="px-3 py-2.5 font-bold text-[11px] text-light-on-surface-variant uppercase whitespace-nowrap">Device ID</th>
                        <th className="px-3 py-2.5 font-bold text-[11px] text-light-on-surface-variant uppercase whitespace-nowrap">Device Name</th>
                        <th className="px-3 py-2.5 font-bold text-[11px] text-light-on-surface-variant uppercase whitespace-nowrap">Site</th>
                        <th className="px-3 py-2.5 font-bold text-[11px] text-light-on-surface-variant uppercase whitespace-nowrap">Location Type</th>
                        <th className="px-3 py-2.5 font-bold text-[11px] text-light-on-surface-variant uppercase whitespace-nowrap">Exact Place</th>
                        <th className="px-3 py-2.5 font-bold text-[11px] text-light-on-surface-variant uppercase whitespace-nowrap">Device Type</th>
                        <th className="px-3 py-2.5 font-bold text-[11px] text-light-on-surface-variant uppercase whitespace-nowrap">Manufacturer</th>
                        <th className="px-3 py-2.5 font-bold text-[11px] text-light-on-surface-variant uppercase whitespace-nowrap">Model</th>
                        <th className="px-3 py-2.5 font-bold text-[11px] text-light-on-surface-variant uppercase whitespace-nowrap">Connection Status</th>
                        <th className="px-3 py-2.5 font-bold text-[11px] text-light-on-surface-variant uppercase whitespace-nowrap">Last Sync</th>
                        <th className="px-3 py-2.5 font-bold text-[11px] text-light-on-surface-variant uppercase whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {devices.map((d) => (
                        <tr key={d.id} className="hover:bg-light-surface-container-low">
                          <td className="px-3 py-2.5 font-mono text-xs font-bold text-light-primary whitespace-nowrap">{d.id}</td>
                          <td className="px-3 py-2.5 text-xs font-semibold text-light-on-surface whitespace-nowrap">{d.deviceName}</td>
                          <td className="px-3 py-2.5 text-xs text-light-on-surface-variant whitespace-nowrap">{d.siteName || site.name}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                                d.locationType === 'Intake'
                                  ? 'bg-accent-container text-on-accent-container'
                                  : d.locationType === 'WTP'
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-light-surface-container text-light-on-surface'
                              }`}
                            >
                              {d.locationType}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-light-on-surface">{d.exactPlace}</td>
                          <td className="px-3 py-2.5 text-xs font-semibold whitespace-nowrap">{d.deviceType}</td>
                          <td className="px-3 py-2.5 text-xs text-light-on-surface-variant whitespace-nowrap">{d.manufacturer}</td>
                          <td className="px-3 py-2.5 text-xs text-light-on-surface-variant whitespace-nowrap">{d.model}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-bold text-[11px]">
                              {d.status}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-light-on-surface-variant whitespace-nowrap">
                            {d.lastSync || 'Not configured'}
                          </td>
                          <td className="px-3 py-2.5 text-xs font-bold whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => testDeviceConnection(d.id)}
                                className="text-accent hover:underline"
                              >
                                Test Connection
                              </button>
                              {isEnterpriseAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveDevice(d)}
                                  className="text-critical hover:underline"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. System Credentials, Reassignment & Archive Audit Log */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-base font-semibold text-light-on-surface">
              Credentials, Reassignment &amp; Archive Audit Log ({visibleAuditLogs.length})
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Immutable trail of role shifts, username edits, hashed password resets, work reassignments, and biometric hardware changes.
            </p>
          </div>
          <span className="material-symbols-outlined text-[20px] text-light-primary">verified_user</span>
        </div>
        <div className="overflow-x-auto max-h-[320px]">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0">
              <tr>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Date / Time</th>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Changed By</th>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Target</th>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Action</th>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">Old Value</th>
                <th className="px-4 py-2.5 font-bold text-xs text-light-on-surface-variant uppercase">New Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {visibleAuditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-light-surface-container-low">
                  <td className="px-4 py-2.5 font-mono text-[11px] text-light-on-surface-variant whitespace-nowrap">
                    {log.timestamp}
                  </td>
                  <td className="px-4 py-2.5 text-xs font-semibold whitespace-nowrap">
                    {log.actorName} <span className="font-mono text-[11px] text-light-on-surface-variant">({log.actorId})</span>
                  </td>
                  <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                    {log.targetName} <span className="font-mono text-[11px] text-light-primary">({log.targetId})</span>
                  </td>
                  <td className="px-4 py-2.5 text-xs font-bold text-light-on-surface">{log.action}</td>
                  <td className="px-4 py-2.5 text-xs text-light-on-surface-variant">{log.oldValue}</td>
                  <td className="px-4 py-2.5 text-xs text-light-primary font-semibold">{log.newValue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Staff Credential / Reassignment Modal */}
      {modalState && (
        <StaffActionModal
          target={modalState.target}
          initialMode={modalState.mode}
          onClose={() => setModalState(null)}
        />
      )}

      {/* Create User Modal (Enterprise Admin Only) */}
      {createUserOpen && isEnterpriseAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">Create Portal User</h2>
              <button type="button" onClick={() => setCreateUserOpen(false)} className="text-light-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Username / Employee ID</label>
                <input
                  required
                  value={newUserId}
                  onChange={(e) => setNewUserId(e.target.value)}
                  placeholder="e.g., OMH-03, PI-09, or VO-04"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Full Name</label>
                <input
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="e.g., Rakesh Tiwari"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Portal Role</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => {
                      const r = e.target.value as UserRole;
                      setNewUserRole(r);
                      setNewUserDesignation(roleLabels[r]);
                    }}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  >
                    <option value="MD">MD (Full Enterprise Access)</option>
                    <option value="CEO">CEO (Full Enterprise Access)</option>
                    <option value="OMH">O&amp;M Head (Full Enterprise Access)</option>
                    <option value="HO">HO Team (All Sites)</option>
                    <option value="PI">Plant Incharge (Single Site)</option>
                    <option value="PO">Pump Operator (Mobile Form)</option>
                    <option value="VO">Valve Operator (Mobile Form)</option>
                    <option value="STAFF">Site Staff (Profile &amp; Attendance)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Designation</label>
                  <input
                    value={newUserDesignation}
                    onChange={(e) => setNewUserDesignation(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {newUserRole !== 'MD' && newUserRole !== 'CEO' && newUserRole !== 'OMH' && newUserRole !== 'HO' && (
                <div>
                  <label className="block text-xs font-bold mb-1">Assigned Site</label>
                  <select
                    value={newUserSiteId}
                    onChange={(e) => setNewUserSiteId(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  >
                    {activeSites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold mb-1">Initial Password (optional, min 6 chars)</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="Leave blank for default password"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateUserOpen(false)}
                  className="px-4 py-2 rounded border border-light-outline-variant text-sm font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-sm font-bold"
                >
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Biometric Device Modal (Enterprise Admin Only) */}
      {addDeviceOpen && isEnterpriseAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-lg p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">Add Biometric Device (Intake / WTP / Other)</h2>
              <button type="button" onClick={() => setAddDeviceOpen(false)} className="text-light-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddDevice} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Device ID</label>
                  <input
                    required
                    value={newDeviceId}
                    onChange={(e) => setNewDeviceId(e.target.value)}
                    placeholder="e.g., BIO-KUT-WTP-02"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Device Name</label>
                  <input
                    required
                    value={newDeviceName}
                    onChange={(e) => setNewDeviceName(e.target.value)}
                    placeholder="e.g., Kuthuliya WTP Gate-2"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Site</label>
                  <select
                    value={newDeviceSiteId}
                    onChange={(e) => setNewDeviceSiteId(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  >
                    {activeSites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Location Type</label>
                  <select
                    value={newDeviceLocType}
                    onChange={(e) => setNewDeviceLocType(e.target.value as BiometricLocationType)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  >
                    <option value="Intake">Intake</option>
                    <option value="WTP">WTP</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Exact Place</label>
                <input
                  required
                  value={newDevicePlace}
                  onChange={(e) => setNewDevicePlace(e.target.value)}
                  placeholder="e.g., Intake Pump House Main Gate"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Device Type</label>
                  <select
                    value={newDeviceType}
                    onChange={(e) => setNewDeviceType(e.target.value as BiometricDeviceType)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  >
                    <option value="Face">Face</option>
                    <option value="Fingerprint">Fingerprint</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Manufacturer</label>
                  <input
                    required
                    value={newDeviceManufacturer}
                    onChange={(e) => setNewDeviceManufacturer(e.target.value)}
                    placeholder="eSSL / Mantra / ZKTeco"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Model</label>
                  <input
                    required
                    value={newDeviceModel}
                    onChange={(e) => setNewDeviceModel(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddDeviceOpen(false)}
                  className="px-4 py-2 rounded border border-light-outline-variant text-sm font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-sm font-bold"
                >
                  Register Device
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Remove / Deactivate Device Confirmation */}
      {confirmRemoveDevice && isEnterpriseAdmin && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-critical rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <h2 className="font-headline text-lg font-semibold text-light-on-surface">
              Confirm Remove Biometric Device
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Deactivate and remove <strong>{confirmRemoveDevice.deviceName}</strong> (
              <span className="font-mono">{confirmRemoveDevice.id}</span> · {confirmRemoveDevice.locationType} at{' '}
              {confirmRemoveDevice.siteName})? This action is recorded in the system audit log.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRemoveDevice(null)}
                className="px-4 py-2 rounded border border-light-outline-variant text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await removeBiometricDevice(confirmRemoveDevice.id, 'deactivate');
                  setConfirmRemoveDevice(null);
                }}
                className="px-3 py-2 rounded border border-warning text-warning text-xs font-bold hover:bg-warning-container"
              >
                Deactivate
              </button>
              <button
                type="button"
                onClick={async () => {
                  await removeBiometricDevice(confirmRemoveDevice.id, 'remove');
                  setConfirmRemoveDevice(null);
                }}
                className="px-4 py-2 rounded bg-critical text-on-critical text-xs font-bold"
              >
                Confirm Remove Device
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permissions & Audit Modal */}
      {auditUser && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-lg font-semibold">
                Permissions &amp; Audit · {auditUser.username || auditUser.id}
              </h2>
              <button type="button" onClick={() => setAuditUser(null)} className="text-light-on-surface-variant">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-3.5 text-xs flex flex-col gap-1.5">
              <p><strong>Account ID:</strong> <span className="font-mono">{auditUser.id}</span></p>
              <p><strong>Username:</strong> <span className="font-mono">{auditUser.username || auditUser.id}</span></p>
              <p><strong>Name:</strong> {auditUser.name}</p>
              <p><strong>Role / Designation:</strong> {auditUser.roleLabel} {auditUser.designation ? `(${auditUser.designation})` : ''}</p>
              <p><strong>Scope:</strong> {auditUser.scopeLabel}</p>
              <p><strong>Last Login:</strong> {auditUser.lastLogin}</p>
              <p><strong>Status:</strong> {auditUser.status}</p>
            </div>
            <div className="text-xs text-light-on-surface-variant flex flex-col gap-1">
              <p className="font-bold text-light-on-surface">Role Enforcement Summary:</p>
              <p>• Module visibility strictly scoped to {auditUser.roleLabel} permissions.</p>
              <p>• Passwords are stored exclusively as salted scrypt hashes and never exposed.</p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setAuditUser(null)}
                className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-sm font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

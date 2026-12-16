import React, { useState } from 'react';
import { usePortal } from '../context/PortalContext';
import { EmployeeCategory, PortalUser, SiteEmployee } from '../types';

export type StaffActionMode = 'username' | 'password' | 'edit' | 'reassign';

export interface StaffActionTarget {
  id: string;
  username: string;
  name: string;
  designation: string;
  status: 'Active' | 'Inactive';
  siteId?: string;
  category?: EmployeeCategory;
  assignedAssetId?: string;
  dutyNote?: string;
  isPortalOnly?: boolean;
  portalRole?: PortalUser['role'];
}

interface StaffActionModalProps {
  target: StaffActionTarget;
  initialMode: StaffActionMode;
  onClose: () => void;
}

export const StaffActionModal: React.FC<StaffActionModalProps> = ({
  target,
  initialMode,
  onClose,
}) => {
  const { state, currentUser, canManageOrgAssets, editUserCredentials, reassignStaffWork } = usePortal();

  const [mode, setMode] = useState<StaffActionMode>(initialMode);
  const [username, setUsername] = useState(target.username || target.id);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState(target.name);
  const [designation, setDesignation] = useState(target.designation);
  const [status, setStatus] = useState<'Active' | 'Inactive'>(target.status);

  const [targetSiteId, setTargetSiteId] = useState(target.siteId || currentUser?.siteId || 'SITE-05');
  const [assignedAssetId, setAssignedAssetId] = useState(target.assignedAssetId || '');
  const [dutyNote, setDutyNote] = useState(target.dutyNote || '');
  const [category, setCategory] = useState<EmployeeCategory>(target.category || 'Pump Operator');

  const [confirmStep, setConfirmStep] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const activeSites = state.sites.filter((s) => !s.archived);
  const siteAssets = state.assets.filter(
    (a) => a.siteId === targetSiteId && !a.archived && a.status !== 'Archived'
  );
  const sitePumps = state.pumps.filter((p) => p.siteId === targetSiteId);

  const assetOptions = React.useMemo(() => {
    const opts: { value: string; label: string }[] = [];
    if (category === 'Valve Operator' || !target.category) {
      siteAssets
        .filter((a) => a.category === 'OHT' || a.category === 'SUMP' || a.category === 'OHMBR')
        .forEach((a) => opts.push({ value: a.name, label: `${a.name} · ${a.category} · ${a.location}` }));
    }
    if (category === 'Pump Operator' || !target.category) {
      siteAssets
        .filter((a) => a.category === 'Intake' || a.category === 'WTP' || a.category === 'SUMP' || a.category === 'IPS')
        .forEach((a) => opts.push({ value: a.name, label: `${a.name} · ${a.category} · ${a.location}` }));
      sitePumps.forEach((p) =>
        opts.push({ value: p.id, label: `${p.id} · ${p.station} ${p.pumpName}` })
      );
    }
    if (category !== 'Valve Operator' && category !== 'Pump Operator') {
      siteAssets
        .filter((a) => a.category === 'Intake' || a.category === 'WTP' || a.category === 'SUMP' || a.category === 'IPS' || a.category === 'OHMBR')
        .forEach((a) => opts.push({ value: a.name, label: `${a.name} · ${a.category} · ${a.location}` }));
    }
    return opts;
  }, [category, target.category, siteAssets, sitePumps]);

  const validateAndOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (mode === 'username') {
      const clean = username.trim();
      if (clean.length < 3 || !/^[A-Za-z0-9._-]+$/.test(clean)) {
        setErrorMsg('Username must be at least 3 characters (letters, numbers, ., _, - only).');
        return;
      }
    } else if (mode === 'password') {
      if (newPassword.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    } else if (mode === 'edit') {
      if (!name.trim()) {
        setErrorMsg('Employee name cannot be empty.');
        return;
      }
    }
    setConfirmStep(true);
  };

  const handleConfirmExecute = async () => {
    setSaving(true);
    setErrorMsg('');

    let res: { ok: boolean; error?: string };
    if (mode === 'username') {
      res = await editUserCredentials({
        targetId: target.id,
        siteId: target.siteId,
        username: username.trim().toUpperCase(),
      });
    } else if (mode === 'password') {
      res = await editUserCredentials({
        targetId: target.id,
        siteId: target.siteId,
        newPassword,
      });
    } else if (mode === 'edit') {
      res = await editUserCredentials({
        targetId: target.id,
        siteId: target.siteId,
        name: name.trim(),
        designation: designation.trim(),
        status,
      });
    } else {
      res = await reassignStaffWork({
        siteId: target.siteId || targetSiteId,
        empId: target.id,
        targetSiteId,
        assignedAssetId,
        dutyNote,
        category,
      });
    }

    setSaving(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Operation failed.');
      setConfirmStep(false);
      return;
    }
    onClose();
  };

  const tabOptions: { id: StaffActionMode; label: string; hide?: boolean }[] = [
    { id: 'username', label: 'Edit Username' },
    { id: 'password', label: 'Reset Password' },
    { id: 'edit', label: 'Edit Data' },
    { id: 'reassign', label: 'Reassign Work', hide: target.isPortalOnly && !target.siteId },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-md shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Manage Staff Credentials &amp; Work · {target.name}
            </h3>
            <p className="text-[11px] font-mono text-slate-500">
              ID: {target.id} · Username: {target.username} · {target.designation}
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50/60 px-4 pt-2 gap-1">
          {tabOptions
            .filter((t) => !t.hide)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id);
                  setConfirmStep(false);
                  setErrorMsg('');
                }}
                className={`px-3 py-2 text-xs font-bold rounded-t border-b-2 transition-colors ${
                  mode === t.id
                    ? 'border-sky-600 text-sky-700 bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
        </div>

        <form onSubmit={validateAndOpenConfirm} className="p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 font-semibold">
              {errorMsg}
            </div>
          )}

          {mode === 'username' && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">New Username</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value.toUpperCase())}
                className="w-full border border-slate-300 rounded px-3 py-2 font-mono uppercase"
                placeholder="e.g. PO-01 or CUSTOM_ID"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Internal ID ({target.id}) stays linked to historical logs while login accepts the new username.
              </p>
            </div>
          )}

          {mode === 'password' && (
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">New Password (min 6 characters)</label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full border border-slate-300 rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Confirm New Password</label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full border border-slate-300 rounded px-3 py-2"
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Password is encrypted with salted scrypt before storage and is never displayed in plain text.
              </p>
            </div>
          )}

          {mode === 'edit' && (
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Designation / Title</label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Account Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
                  className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </div>
          )}

          {mode === 'reassign' && (
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Assigned Site</label>
                {canManageOrgAssets ? (
                  <select
                    value={targetSiteId}
                    onChange={(e) => {
                      setTargetSiteId(e.target.value);
                      setAssignedAssetId('');
                    }}
                    className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                  >
                    {activeSites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.id})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    readOnly
                    value={activeSites.find((s) => s.id === targetSiteId)?.name || targetSiteId}
                    className="w-full border border-slate-200 bg-slate-50 rounded px-3 py-2 text-slate-600"
                  />
                )}
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Role / Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EmployeeCategory)}
                  className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                >
                  {canManageOrgAssets && <option value="Plant Incharge">Plant Incharge</option>}
                  <option value="Supervisor">Supervisor</option>
                  <option value="Pump Operator">Pump Operator</option>
                  <option value="Valve Operator">Valve Operator</option>
                  <option value="Electrician">Electrician</option>
                  <option value="Fitter">Fitter</option>
                  <option value="Technician">Technician</option>
                  <option value="Helper">Helper</option>
                  <option value="Other Staff">Other Staff</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Assigned OHT / Pump / IPS Station
                </label>
                <select
                  value={assignedAssetId}
                  onChange={(e) => setAssignedAssetId(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 bg-white font-mono"
                >
                  <option value="">General Site Duty (Unassigned Asset)</option>
                  {assetOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Site Duty / Shift Note</label>
                <input
                  type="text"
                  value={dutyNote}
                  onChange={(e) => setDutyNote(e.target.value)}
                  placeholder="e.g. Morning Intake Shift, WTP Chemical House Duty"
                  className="w-full border border-slate-300 rounded px-3 py-2"
                />
              </div>
            </div>
          )}

          {confirmStep && (
            <div className="p-3 rounded bg-amber-50 border border-amber-300 text-amber-900 space-y-2">
              <p className="font-bold">Confirm Change &amp; Audit Log Recording</p>
              <p>
                {mode === 'username'
                  ? `Update username for ${target.name} from "${target.username}" to "${username.trim().toUpperCase()}"?`
                  : mode === 'password'
                  ? `Reset password for ${target.name} (${target.username})? The change will be hashed and logged in the audit trail.`
                  : mode === 'edit'
                  ? `Save updated employee details for ${target.name} (${target.id})?`
                  : `Reassign ${target.name} to ${
                      activeSites.find((s) => s.id === targetSiteId)?.name || targetSiteId
                    } · ${assignedAssetId || 'General Site Duty'}?`}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 border border-slate-300 rounded font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            {!confirmStep ? (
              <button
                type="submit"
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded"
              >
                Review &amp; Confirm
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmExecute}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Confirm & Save'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

export function mapSiteEmployeeToTarget(emp: SiteEmployee): StaffActionTarget {
  return {
    id: emp.id,
    username: emp.username || emp.id,
    name: emp.name,
    designation: emp.category,
    status: emp.status === 'Inactive' || emp.status === 'Archived' ? 'Inactive' : 'Active',
    siteId: emp.siteId,
    category: emp.category,
    assignedAssetId: emp.assignedAssetId,
    dutyNote: emp.dutyNote,
    isPortalOnly: false,
  };
}

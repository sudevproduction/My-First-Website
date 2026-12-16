import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ProjectAgreementDetails,
  ProjectAgreementRecord,
  ProjectAgreementRecordStatus,
  ProjectAgreementRecordType,
  ProjectCorrespondenceDirection,
  ProjectCorrespondenceDraftDoc,
  ProjectCorrespondenceItem,
  ProjectCorrespondenceOrientation,
  ProjectCorrespondencePageSize,
  ProjectCorrespondenceStatus,
  ProjectCorrespondenceTable,
  ProjectCorrespondenceTextAlign,
  ProjectDesignDrawingItem,
  ProjectDrawingChecklistStatus,
  ProjectDrawingDiscipline,
  ProjectHindranceCategory,
  ProjectHindranceItem,
  ProjectHindranceStatus,
  ProjectPermissionDepartment,
  ProjectPermissionItem,
  ProjectPermissionStatus,
  ProjectSiteData,
} from '../types';
import { downloadFormattedXlsx } from '../utils/exportUtils';
import {
  buildDefaultDraftDoc,
  buildLetterPdfDoc,
  CorrespondenceContextInfo,
  downloadLetterPdf,
  downloadLetterWordDoc,
  LetterRenderInput,
  normalizeBodyAlign,
  normalizeLetterheadSpaceMm,
  normalizeOrientation,
  normalizePageSize,
  sanitizeFileToken,
  splitBodySegments,
} from '../utils/correspondenceExport';
import {
  ComposerHistoryState,
  ComposerSnapshot,
  createInitialHistoryState,
  pushComposerSnapshot,
  stepRedo,
  stepUndo,
} from '../utils/correspondenceHistory';

type UpdateProjectSiteFn = (
  payload: Record<string, unknown>,
  successMsg?: string
) => Promise<{ ok: boolean; error?: string; projectSites?: ProjectSiteData[] }>;

type UploadCorrespondencePdfFn = (payload: {
  projectId: string;
  correspondenceId: string;
  file: File;
}) => Promise<{ ok: boolean; correspondence?: ProjectCorrespondenceItem; error?: string }>;

type FetchCorrespondencePdfBlobFn = (
  projectId: string,
  correspondenceId: string
) => Promise<{ ok: true; blob: Blob; fileName: string } | { ok: false; error: string }>;

export function isSafeCorrespondenceUrl(raw?: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^mailto:[^\s<>]+$/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatInr(amountInr: number): string {
  return `₹${Math.round(amountInr).toLocaleString('en-IN')}`;
}

function formatInrCrore(amountInr: number): string {
  return `₹${(amountInr / 10_000_000).toFixed(2)} Cr`;
}

// =========================================================
// 1. HINDRANCE REGISTER PANEL
// =========================================================
export const HindranceRegisterPanel: React.FC<{
  ps: ProjectSiteData;
  q: string;
  actorName: string;
  updateProjectSite: UpdateProjectSiteFn;
}> = ({ ps, q, actorName, updateProjectSite }) => {
  const items = ps.hindrances ?? [];
  const [statusFilter, setStatusFilter] = useState<'All' | ProjectHindranceStatus>('All');
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectHindranceItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [refNo, setRefNo] = useState('');
  const [loggedDate, setLoggedDate] = useState(new Date().toISOString().slice(0, 10));
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ProjectHindranceCategory>('Land / ROW');
  const [locationOrChainage, setLocationOrChainage] = useState('');
  const [affectedPackage, setAffectedPackage] = useState('');
  const [responsibility, setResponsibility] = useState('Client / Authority');
  const [reportedTo, setReportedTo] = useState('');
  const [daysLost, setDaysLost] = useState('0');
  const [eotImpact, setEotImpact] = useState(true);
  const [targetDate, setTargetDate] = useState('');
  const [remarks, setRemarks] = useState('');

  const [editStatus, setEditStatus] = useState<ProjectHindranceStatus>('In Progress');
  const [editDaysLost, setEditDaysLost] = useState('0');
  const [editEotImpact, setEditEotImpact] = useState(true);
  const [editTargetDate, setEditTargetDate] = useState('');
  const [editRemarks, setEditRemarks] = useState('');

  const filtered = useMemo(
    () =>
      items.filter((h) => {
        if (statusFilter !== 'All' && h.status !== statusFilter) return false;
        if (!q) return true;
        return (
          h.refNo.toLowerCase().includes(q) ||
          h.title.toLowerCase().includes(q) ||
          h.category.toLowerCase().includes(q) ||
          h.locationOrChainage.toLowerCase().includes(q) ||
          h.responsibility.toLowerCase().includes(q)
        );
      }),
    [items, statusFilter, q]
  );

  const openCount = items.filter((h) => h.status !== 'Resolved').length;
  const escalatedCount = items.filter((h) => h.status === 'Escalated').length;
  const resolvedCount = items.filter((h) => h.status === 'Resolved').length;
  const totalDaysLost = items.reduce((s, h) => s + (h.daysLost || 0), 0);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !locationOrChainage.trim()) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'add-hindrance',
        refNo: refNo.trim(),
        loggedDate,
        title: title.trim(),
        category,
        locationOrChainage: locationOrChainage.trim(),
        affectedPackage: affectedPackage.trim() || 'General Execution',
        responsibility: responsibility.trim() || 'Authority / Client',
        reportedTo: reportedTo.trim() || ps.info.client,
        daysLost: Number(daysLost) || 0,
        eotImpact,
        status: 'Open',
        targetDate: targetDate.trim(),
        remarks: remarks.trim(),
      },
      'Hindrance logged in project register.'
    );
    setSaving(false);
    if (res.ok) {
      setAddOpen(false);
      setRefNo('');
      setTitle('');
      setLocationOrChainage('');
      setAffectedPackage('');
      setReportedTo('');
      setDaysLost('0');
      setTargetDate('');
      setRemarks('');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'update-hindrance',
        hindranceId: editing.id,
        status: editStatus,
        daysLost: Number(editDaysLost) || 0,
        eotImpact: editEotImpact,
        targetDate: editTargetDate.trim(),
        remarks: editRemarks.trim(),
      },
      `Updated hindrance ${editing.refNo}.`
    );
    setSaving(false);
    if (res.ok) setEditing(null);
  };

  const handleExport = () => {
    downloadFormattedXlsx(
      `${ps.info.code}_Hindrance_Register`,
      'Hindrance_Register',
      [
        'Ref No',
        'Logged Date',
        'Hindrance Title',
        'Category',
        'Location / Chainage',
        'Affected Package',
        'Responsibility',
        'Reported To',
        'Days Lost',
        'EOT Impact',
        'Status',
        'Target / Resolved Date',
        'Remarks',
      ],
      items.map((h) => [
        h.refNo,
        h.loggedDate,
        h.title,
        h.category,
        h.locationOrChainage,
        h.affectedPackage,
        h.responsibility,
        h.reportedTo,
        h.daysLost,
        h.eotImpact ? 'Yes' : 'No',
        h.status,
        h.resolvedDate || h.targetDate || '—',
        h.remarks || '',
      ]),
      {
        reportTitle: `Project Hindrance Register — ${ps.info.name}`,
        siteScope: `${ps.info.code} · ${ps.info.location}`,
        dateRange: `${items.length} Hindrances · ${totalDaysLost} Total Days Impact`,
        generatedBy: actorName,
      }
    );
  };

  return (
    <section className="flex flex-col gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Total Hindrances</p>
          <p className="font-mono text-lg font-bold text-light-primary tabular-nums mt-1">{items.length}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Open / Escalated</p>
          <p className="font-mono text-lg font-bold text-warning tabular-nums mt-1">
            {openCount} ({escalatedCount} Escalated)
          </p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Resolved / Cleared</p>
          <p className="font-mono text-lg font-bold text-success tabular-nums mt-1">{resolvedCount}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Cumulative Delay Impact</p>
          <p className="font-mono text-lg font-bold text-critical tabular-nums mt-1">{totalDaysLost} Days</p>
        </div>
      </div>

      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-light-outline-variant flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="font-headline text-base font-bold text-light-on-surface">
              Hindrance Register · {ps.info.code}
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Site bottlenecks, utility shifting, RoW holds, EOT impact days & authority resolution tracking.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 bg-light-surface-container-low p-1 rounded border border-light-outline-variant">
              {(['All', 'Open', 'In Progress', 'Escalated', 'Resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap transition-colors ${
                    statusFilter === st
                      ? 'bg-light-primary text-light-on-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-on-surface hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">download</span>
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">add</span>
              <span>Log Hindrance</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                <th className="py-3 px-4 font-bold">Ref &amp; Date</th>
                <th className="py-3 px-4 font-bold">Hindrance &amp; Location</th>
                <th className="py-3 px-4 font-bold">Affected Package</th>
                <th className="py-3 px-4 font-bold">Responsibility / Escalated To</th>
                <th className="py-3 px-4 font-bold text-right">Days Lost</th>
                <th className="py-3 px-4 font-bold">Status</th>
                <th className="py-3 px-4 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-light-on-surface-variant">
                    No hindrances match the current filter. Click "Log Hindrance" to add a new record.
                  </td>
                </tr>
              ) : (
                filtered.map((h) => (
                  <tr key={h.id} className="hover:bg-light-surface-container-low/40">
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <p className="font-mono font-bold text-light-primary">{h.refNo}</p>
                      <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                        {h.loggedDate}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top max-w-sm">
                      <p className="font-semibold text-light-on-surface">{h.title}</p>
                      <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                        {h.category} · {h.locationOrChainage}
                      </p>
                      {h.remarks && (
                        <p className="text-[11px] text-light-on-surface-variant mt-1">{h.remarks}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-light-on-surface-variant">
                      {h.affectedPackage}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <p className="font-semibold text-light-on-surface">{h.responsibility}</p>
                      <p className="text-[11px] text-light-on-surface-variant mt-0.5">{h.reportedTo}</p>
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <p className="font-mono font-bold text-light-on-surface tabular-nums">{h.daysLost} d</p>
                      <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                        {h.eotImpact ? 'EOT Claimable' : 'No EOT'}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span
                        className={`font-bold ${
                          h.status === 'Resolved'
                            ? 'text-success'
                            : h.status === 'Escalated'
                            ? 'text-critical'
                            : h.status === 'In Progress'
                            ? 'text-warning'
                            : 'text-light-primary'
                        }`}
                      >
                        {h.status}
                      </span>
                      {(h.resolvedDate || h.targetDate) && (
                        <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                          {h.resolvedDate ? `Cleared: ${h.resolvedDate}` : `Target: ${h.targetDate}`}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(h);
                            setEditStatus(h.status);
                            setEditDaysLost(String(h.daysLost));
                            setEditEotImpact(h.eotImpact);
                            setEditTargetDate(h.targetDate || '');
                            setEditRemarks(h.remarks || '');
                          }}
                          className="text-xs font-bold text-light-primary hover:underline"
                        >
                          Update
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateProjectSite(
                              { projectId: ps.info.id, action: 'delete-hindrance', hindranceId: h.id },
                              `Removed hindrance ${h.refNo}.`
                            )
                          }
                          className="text-xs font-bold text-critical hover:underline"
                        >
                          Delete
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

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleAdd}
            className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Log Hindrance · {ps.info.code}</h3>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Hindrance Ref No</span>
                  <input type="text" value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder={`HIND/${ps.info.code}/04`} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Logged Date</span>
                  <input type="date" value={loggedDate} onChange={(e) => setLoggedDate(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" required />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Hindrance Title / Issue Description</span>
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" required />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Category</span>
                  <select value={category} onChange={(e) => setCategory(e.target.value as ProjectHindranceCategory)} className="rounded border border-light-outline-variant px-3 py-2">
                    <option value="Land / ROW">Land / ROW</option>
                    <option value="Utility Shifting">Utility Shifting</option>
                    <option value="Forest / Environmental">Forest / Environmental</option>
                    <option value="PWD / NHAI / Railway">PWD / NHAI / Railway</option>
                    <option value="Design / Drawing Delay">Design / Drawing Delay</option>
                    <option value="Local / Village Dispute">Local / Village Dispute</option>
                    <option value="Monsoon / Force Majeure">Monsoon / Force Majeure</option>
                    <option value="Client / Authority">Client / Authority</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Location / Chainage</span>
                  <input type="text" value={locationOrChainage} onChange={(e) => setLocationOrChainage(e.target.value)} placeholder="e.g. Ch. 14+200 / Village..." className="rounded border border-light-outline-variant px-3 py-2" required />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Affected Work Package</span>
                  <input type="text" value={affectedPackage} onChange={(e) => setAffectedPackage(e.target.value)} placeholder="e.g. Raw Water Rising Main" className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Responsibility</span>
                  <input type="text" value={responsibility} onChange={(e) => setResponsibility(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Days Lost</span>
                  <input type="number" min="0" value={daysLost} onChange={(e) => setDaysLost(e.target.value)} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Target Date</span>
                  <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
                <label className="flex items-center gap-2 pt-5 font-bold cursor-pointer">
                  <input type="checkbox" checked={eotImpact} onChange={(e) => setEotImpact(e.target.checked)} />
                  <span>EOT Impact</span>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Reported / Escalated To</span>
                <input type="text" value={reportedTo} onChange={(e) => setReportedTo(e.target.value)} placeholder={`e.g. EE ${ps.info.client}`} className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Remarks</span>
                <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setAddOpen(false)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                {saving ? 'Saving...' : 'Save Hindrance'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveEdit} className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Update Hindrance · {editing.refNo}</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <p className="font-semibold text-light-on-surface">{editing.title}</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Status</span>
                  <select value={editStatus} onChange={(e) => setEditStatus(e.target.value as ProjectHindranceStatus)} className="rounded border border-light-outline-variant px-3 py-2">
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Escalated">Escalated</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Days Lost</span>
                  <input type="number" min="0" value={editDaysLost} onChange={(e) => setEditDaysLost(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Target Resolution Date</span>
                  <input type="date" value={editTargetDate} onChange={(e) => setEditTargetDate(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
                <label className="flex items-center gap-2 pt-5 font-bold cursor-pointer">
                  <input type="checkbox" checked={editEotImpact} onChange={(e) => setEditEotImpact(e.target.checked)} />
                  <span>EOT Claimable</span>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Resolution / Action Remarks</span>
                <input type="text" value={editRemarks} onChange={(e) => setEditRemarks(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

// =========================================================
// 2. ROAD & FOREST PERMISSION TRACKER PANEL
// =========================================================
export const RoadForestPermissionsPanel: React.FC<{
  ps: ProjectSiteData;
  q: string;
  actorName: string;
  updateProjectSite: UpdateProjectSiteFn;
}> = ({ ps, q, actorName, updateProjectSite }) => {
  const items = ps.permissions ?? [];
  const [deptFilter, setDeptFilter] = useState<string>('All');
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectPermissionItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [refNo, setRefNo] = useState('');
  const [department, setDepartment] = useState<ProjectPermissionDepartment>('PWD Road');
  const [permissionType, setPermissionType] = useState('');
  const [stretchOrLocation, setStretchOrLocation] = useState('');
  const [lengthOrArea, setLengthOrArea] = useState('');
  const [applicationDate, setApplicationDate] = useState(new Date().toISOString().slice(0, 10));
  const [submittedTo, setSubmittedTo] = useState('');
  const [feePaidInr, setFeePaidInr] = useState('0');
  const [bgOrSecurityInr, setBgOrSecurityInr] = useState('0');
  const [status, setStatus] = useState<ProjectPermissionStatus>('Submitted');
  const [nocNumber, setNocNumber] = useState('');
  const [remarks, setRemarks] = useState('');

  const [editStatus, setEditStatus] = useState<ProjectPermissionStatus>('Under Scrutiny');
  const [editNocNumber, setEditNocNumber] = useState('');
  const [editFee, setEditFee] = useState('0');
  const [editBg, setEditBg] = useState('0');
  const [editApprovalDate, setEditApprovalDate] = useState('');
  const [editValidTill, setEditValidTill] = useState('');
  const [editRemarks, setEditRemarks] = useState('');

  const filtered = useMemo(
    () =>
      items.filter((p) => {
        if (deptFilter !== 'All' && p.department !== deptFilter) return false;
        if (!q) return true;
        return (
          p.refNo.toLowerCase().includes(q) ||
          p.department.toLowerCase().includes(q) ||
          p.permissionType.toLowerCase().includes(q) ||
          p.stretchOrLocation.toLowerCase().includes(q) ||
          (p.nocNumber || '').toLowerCase().includes(q)
        );
      }),
    [items, deptFilter, q]
  );

  const approvedCount = items.filter((p) => p.status === 'Approved / NOC Issued').length;
  const pendingCount = items.filter((p) => p.status !== 'Approved / NOC Issued' && p.status !== 'Rejected').length;
  const totalFees = items.reduce((s, p) => s + (p.feePaidInr || 0) + (p.bgOrSecurityInr || 0), 0);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissionType.trim() || !stretchOrLocation.trim()) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'add-permission',
        refNo: refNo.trim(),
        department,
        permissionType: permissionType.trim(),
        stretchOrLocation: stretchOrLocation.trim(),
        lengthOrArea: lengthOrArea.trim() || '—',
        applicationDate,
        submittedTo: submittedTo.trim() || department,
        feePaidInr: Number(feePaidInr) || 0,
        bgOrSecurityInr: Number(bgOrSecurityInr) || 0,
        status,
        nocNumber: nocNumber.trim(),
        remarks: remarks.trim(),
      },
      'Road / Forest permission record added.'
    );
    setSaving(false);
    if (res.ok) {
      setAddOpen(false);
      setRefNo('');
      setPermissionType('');
      setStretchOrLocation('');
      setLengthOrArea('');
      setSubmittedTo('');
      setFeePaidInr('0');
      setBgOrSecurityInr('0');
      setNocNumber('');
      setRemarks('');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'update-permission',
        permissionId: editing.id,
        status: editStatus,
        nocNumber: editNocNumber.trim(),
        feePaidInr: Number(editFee) || 0,
        bgOrSecurityInr: Number(editBg) || 0,
        approvalDate: editApprovalDate.trim(),
        validTill: editValidTill.trim(),
        remarks: editRemarks.trim(),
      },
      `Updated permission ${editing.refNo}.`
    );
    setSaving(false);
    if (res.ok) setEditing(null);
  };

  const handleExport = () => {
    downloadFormattedXlsx(
      `${ps.info.code}_Road_Forest_Permissions`,
      'Permissions_NOC',
      [
        'Ref No',
        'Department',
        'Permission Type',
        'Stretch / Location',
        'Length / Area',
        'Application Date',
        'Submitted To',
        'Fee Paid (INR)',
        'BG / Security (INR)',
        'Status',
        'NOC Number',
        'Approval Date',
        'Valid Till',
        'Remarks',
      ],
      items.map((p) => [
        p.refNo,
        p.department,
        p.permissionType,
        p.stretchOrLocation,
        p.lengthOrArea,
        p.applicationDate,
        p.submittedTo,
        p.feePaidInr,
        p.bgOrSecurityInr,
        p.status,
        p.nocNumber || '',
        p.approvalDate || '',
        p.validTill || '',
        p.remarks || '',
      ]),
      {
        reportTitle: `Road & Forest Permission Tracker — ${ps.info.name}`,
        siteScope: `${ps.info.code} · ${ps.info.location}`,
        dateRange: `${approvedCount}/${items.length} NOCs Approved`,
        generatedBy: actorName,
      }
    );
  };

  return (
    <section className="flex flex-col gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Total Clearances / NOCs</p>
          <p className="font-mono text-lg font-bold text-light-primary tabular-nums mt-1">{items.length}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Approved / NOC Issued</p>
          <p className="font-mono text-lg font-bold text-success tabular-nums mt-1">{approvedCount}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Pending / Under Scrutiny</p>
          <p className="font-mono text-lg font-bold text-warning tabular-nums mt-1">{pendingCount}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Fee &amp; BG Deposited</p>
          <p className="font-mono text-lg font-bold text-light-on-surface tabular-nums mt-1">
            {formatInr(totalFees)}
          </p>
        </div>
      </div>

      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-light-outline-variant flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="font-headline text-base font-bold text-light-on-surface">
              Road &amp; Forest Permission / NOC Tracker · {ps.info.code}
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              PWD Road cutting, NHAI / MPRDC crossings, Forest land diversion, Railway &amp; utility clearances.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1.5 text-xs font-bold"
            >
              <option value="All">All Departments</option>
              <option value="PWD Road">PWD Road</option>
              <option value="Forest Dept">Forest Dept</option>
              <option value="NHAI / MPRDC">NHAI / MPRDC</option>
              <option value="Indian Railways">Indian Railways</option>
              <option value="PMGSY / Rural Road">PMGSY / Rural Road</option>
              <option value="WRD / Canal">WRD / Canal</option>
              <option value="Electrical / Discom">Electrical / Discom</option>
              <option value="Other">Other</option>
            </select>
            <button
              type="button"
              onClick={handleExport}
              className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-on-surface hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">download</span>
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">add</span>
              <span>Add Permission / NOC</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                <th className="py-3 px-4 font-bold">Ref &amp; Dept</th>
                <th className="py-3 px-4 font-bold">Permission Type &amp; Stretch</th>
                <th className="py-3 px-4 font-bold">Submitted To</th>
                <th className="py-3 px-4 font-bold text-right">Fee / BG (₹)</th>
                <th className="py-3 px-4 font-bold">NOC No &amp; Validity</th>
                <th className="py-3 px-4 font-bold">Status</th>
                <th className="py-3 px-4 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-light-on-surface-variant">
                    No Road or Forest permissions match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-light-surface-container-low/40">
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <p className="font-mono font-bold text-light-primary">{p.refNo}</p>
                      <p className="text-[11px] font-semibold text-light-on-surface-variant mt-0.5">{p.department}</p>
                    </td>
                    <td className="py-3 px-4 align-top max-w-sm">
                      <p className="font-semibold text-light-on-surface">{p.permissionType}</p>
                      <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                        {p.stretchOrLocation} · {p.lengthOrArea}
                      </p>
                      {p.remarks && <p className="text-[11px] text-light-on-surface-variant mt-1">{p.remarks}</p>}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <p className="text-light-on-surface">{p.submittedTo}</p>
                      <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                        Applied: {p.applicationDate}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap font-mono tabular-nums">
                      <p className="font-bold text-light-on-surface">{formatInr(p.feePaidInr)}</p>
                      <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                        BG: {formatInr(p.bgOrSecurityInr)}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <p className="font-mono font-semibold text-light-on-surface">{p.nocNumber || 'Awaited'}</p>
                      {p.validTill && (
                        <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                          Valid till {p.validTill}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span
                        className={`font-bold ${
                          p.status === 'Approved / NOC Issued'
                            ? 'text-success'
                            : p.status === 'Rejected'
                            ? 'text-critical'
                            : p.status === 'Demand Note Raised'
                            ? 'text-warning'
                            : 'text-light-primary'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(p);
                            setEditStatus(p.status);
                            setEditNocNumber(p.nocNumber || '');
                            setEditFee(String(p.feePaidInr));
                            setEditBg(String(p.bgOrSecurityInr));
                            setEditApprovalDate(p.approvalDate || '');
                            setEditValidTill(p.validTill || '');
                            setEditRemarks(p.remarks || '');
                          }}
                          className="text-xs font-bold text-light-primary hover:underline"
                        >
                          Update
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateProjectSite(
                              { projectId: ps.info.id, action: 'delete-permission', permissionId: p.id },
                              `Removed permission ${p.refNo}.`
                            )
                          }
                          className="text-xs font-bold text-critical hover:underline"
                        >
                          Delete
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

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleAdd} className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Add Road / Forest Permission · {ps.info.code}</h3>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Department</span>
                  <select value={department} onChange={(e) => setDepartment(e.target.value as ProjectPermissionDepartment)} className="rounded border border-light-outline-variant px-3 py-2">
                    <option value="PWD Road">PWD Road</option>
                    <option value="Forest Dept">Forest Dept</option>
                    <option value="NHAI / MPRDC">NHAI / MPRDC</option>
                    <option value="Indian Railways">Indian Railways</option>
                    <option value="PMGSY / Rural Road">PMGSY / Rural Road</option>
                    <option value="WRD / Canal">WRD / Canal</option>
                    <option value="Electrical / Discom">Electrical / Discom</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Ref No</span>
                  <input type="text" value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder={`NOC/${ps.info.code}/04`} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Permission / NOC Type</span>
                <input type="text" value={permissionType} onChange={(e) => setPermissionType(e.target.value)} placeholder="e.g. Road Cutting / Forest Linear Diversion" className="rounded border border-light-outline-variant px-3 py-2" required />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Stretch / Location</span>
                  <input type="text" value={stretchOrLocation} onChange={(e) => setStretchOrLocation(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" required />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Length / Forest Area</span>
                  <input type="text" value={lengthOrArea} onChange={(e) => setLengthOrArea(e.target.value)} placeholder="e.g. 2.5 km / 0.45 Ha" className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Application Date</span>
                  <input type="date" value={applicationDate} onChange={(e) => setApplicationDate(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Submitted To Authority</span>
                  <input type="text" value={submittedTo} onChange={(e) => setSubmittedTo(e.target.value)} placeholder="e.g. DFO / EE PWD" className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Fee Paid (₹)</span>
                  <input type="number" min="0" value={feePaidInr} onChange={(e) => setFeePaidInr(e.target.value)} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">BG / Security (₹)</span>
                  <input type="number" min="0" value={bgOrSecurityInr} onChange={(e) => setBgOrSecurityInr(e.target.value)} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Stage / Status</span>
                  <select value={status} onChange={(e) => setStatus(e.target.value as ProjectPermissionStatus)} className="rounded border border-light-outline-variant px-2 py-2">
                    <option value="Not Applied">Not Applied</option>
                    <option value="Submitted">Submitted</option>
                    <option value="Under Scrutiny">Under Scrutiny</option>
                    <option value="Demand Note Raised">Demand Note Raised</option>
                    <option value="Approved / NOC Issued">Approved / NOC Issued</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">NOC Number (if issued)</span>
                  <input type="text" value={nocNumber} onChange={(e) => setNocNumber(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Remarks</span>
                  <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setAddOpen(false)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                {saving ? 'Saving...' : 'Save Permission'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveEdit} className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Update Permission · {editing.refNo}</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <p className="font-semibold text-light-on-surface">{editing.permissionType}</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Status</span>
                  <select value={editStatus} onChange={(e) => setEditStatus(e.target.value as ProjectPermissionStatus)} className="rounded border border-light-outline-variant px-3 py-2">
                    <option value="Not Applied">Not Applied</option>
                    <option value="Submitted">Submitted</option>
                    <option value="Under Scrutiny">Under Scrutiny</option>
                    <option value="Demand Note Raised">Demand Note Raised</option>
                    <option value="Approved / NOC Issued">Approved / NOC Issued</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">NOC Number</span>
                  <input type="text" value={editNocNumber} onChange={(e) => setEditNocNumber(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Fee Paid (₹)</span>
                  <input type="number" min="0" value={editFee} onChange={(e) => setEditFee(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">BG / Security (₹)</span>
                  <input type="number" min="0" value={editBg} onChange={(e) => setEditBg(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Approval Date</span>
                  <input type="date" value={editApprovalDate} onChange={(e) => setEditApprovalDate(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Valid Till</span>
                  <input type="date" value={editValidTill} onChange={(e) => setEditValidTill(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Remarks</span>
                <input type="text" value={editRemarks} onChange={(e) => setEditRemarks(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

// =========================================================
// 3. DESIGN & DRAWING CHECKLIST PANEL
// =========================================================
export const DesignDrawingChecklistPanel: React.FC<{
  ps: ProjectSiteData;
  q: string;
  actorName: string;
  updateProjectSite: UpdateProjectSiteFn;
}> = ({ ps, q, actorName, updateProjectSite }) => {
  const items = ps.designDrawings ?? [];
  const [discFilter, setDiscFilter] = useState<string>('All');
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [drawingNo, setDrawingNo] = useState('');
  const [title, setTitle] = useState('');
  const [discipline, setDiscipline] = useState<ProjectDrawingDiscipline>('Civil / Structural');
  const [structureOrLocation, setStructureOrLocation] = useState('');
  const [revision, setRevision] = useState('R0');
  const [status, setStatus] = useState<ProjectDrawingChecklistStatus>('Submitted to PMC');
  const [remarks, setRemarks] = useState('');

  const filtered = useMemo(
    () =>
      items.filter((d) => {
        if (discFilter !== 'All' && d.discipline !== discFilter) return false;
        if (!q) return true;
        return (
          d.drawingNo.toLowerCase().includes(q) ||
          d.title.toLowerCase().includes(q) ||
          d.discipline.toLowerCase().includes(q) ||
          d.structureOrLocation.toLowerCase().includes(q)
        );
      }),
    [items, discFilter, q]
  );

  const gfcCount = items.filter((d) => d.gfcIssued).length;
  const approvedCount = items.filter((d) => d.clientApproved || d.gfcIssued).length;
  const pendingCount = items.filter((d) => !d.gfcIssued).length;

  const toggleStage = async (
    item: ProjectDesignDrawingItem,
    field: 'surveyDone' | 'designCalcDone' | 'pmcSubmitted' | 'pmcApproved' | 'clientApproved' | 'gfcIssued'
  ) => {
    const nextVal = !item[field];
    await updateProjectSite({
      projectId: ps.info.id,
      action: 'update-design-drawing',
      drawingId: item.id,
      [field]: nextVal,
    });
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawingNo.trim() || !title.trim()) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'add-design-drawing',
        drawingNo: drawingNo.trim(),
        title: title.trim(),
        discipline,
        structureOrLocation: structureOrLocation.trim() || ps.info.location,
        revision: revision.trim() || 'R0',
        status,
        surveyDone: true,
        designCalcDone: status !== 'Not Started',
        pmcSubmitted: ['Submitted to PMC', 'Comments / Resubmit', 'Approved', 'GFC Issued'].includes(status),
        pmcApproved: ['Approved', 'GFC Issued'].includes(status),
        clientApproved: ['Approved', 'GFC Issued'].includes(status),
        gfcIssued: status === 'GFC Issued',
        remarks: remarks.trim(),
      },
      `Drawing ${drawingNo.trim()} added to checklist.`
    );
    setSaving(false);
    if (res.ok) {
      setAddOpen(false);
      setDrawingNo('');
      setTitle('');
      setStructureOrLocation('');
      setRevision('R0');
      setRemarks('');
    }
  };

  const handleExport = () => {
    downloadFormattedXlsx(
      `${ps.info.code}_Design_Drawing_Checklist`,
      'Drawing_Checklist',
      [
        'Drawing No',
        'Rev',
        'Title',
        'Discipline',
        'Structure / Location',
        'Survey & Soil',
        'Design Calc',
        'PMC Submitted',
        'PMC Approved',
        'Client Approved',
        'GFC Issued',
        'Status',
        'Remarks',
      ],
      items.map((d) => [
        d.drawingNo,
        d.revision,
        d.title,
        d.discipline,
        d.structureOrLocation,
        d.surveyDone ? 'Yes' : 'No',
        d.designCalcDone ? 'Yes' : 'No',
        d.pmcSubmitted ? 'Yes' : 'No',
        d.pmcApproved ? 'Yes' : 'No',
        d.clientApproved ? 'Yes' : 'No',
        d.gfcIssued ? 'Yes' : 'No',
        d.status,
        d.remarks || '',
      ]),
      {
        reportTitle: `Design & Drawing Checklist — ${ps.info.name}`,
        siteScope: `${ps.info.code} · ${ps.info.location}`,
        dateRange: `${gfcCount}/${items.length} GFC Issued`,
        generatedBy: actorName,
      }
    );
  };

  return (
    <section className="flex flex-col gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Total Drawings in Schedule</p>
          <p className="font-mono text-lg font-bold text-light-primary tabular-nums mt-1">{items.length}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">GFC Issued for Construction</p>
          <p className="font-mono text-lg font-bold text-success tabular-nums mt-1">{gfcCount}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Client / PMC Approved</p>
          <p className="font-mono text-lg font-bold text-light-on-surface tabular-nums mt-1">{approvedCount}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Pending GFC Release</p>
          <p className="font-mono text-lg font-bold text-warning tabular-nums mt-1">{pendingCount}</p>
        </div>
      </div>

      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-light-outline-variant flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="font-headline text-base font-bold text-light-on-surface">
              Design &amp; Drawing Approval Checklist · {ps.info.code}
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Click any stage checkbox (Survey → Design → PMC → Client → GFC) to update real-time drawing status.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={discFilter}
              onChange={(e) => setDiscFilter(e.target.value)}
              className="rounded border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1.5 text-xs font-bold"
            >
              <option value="All">All Disciplines</option>
              <option value="Civil / Structural">Civil / Structural</option>
              <option value="Hydraulic / Process">Hydraulic / Process</option>
              <option value="Pipeline / L-Section">Pipeline / L-Section</option>
              <option value="Electro-Mechanical">Electro-Mechanical</option>
              <option value="SCADA / Instrumentation">SCADA / Instrumentation</option>
              <option value="Architectural">Architectural</option>
            </select>
            <button
              type="button"
              onClick={handleExport}
              className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-on-surface hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">download</span>
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">add</span>
              <span>Add Drawing</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                <th className="py-3 px-4 font-bold">Drawing No &amp; Rev</th>
                <th className="py-3 px-4 font-bold">Title &amp; Discipline</th>
                <th className="py-3 px-2 font-bold text-center">Survey</th>
                <th className="py-3 px-2 font-bold text-center">Design</th>
                <th className="py-3 px-2 font-bold text-center">PMC Sub</th>
                <th className="py-3 px-2 font-bold text-center">PMC App</th>
                <th className="py-3 px-2 font-bold text-center">Client</th>
                <th className="py-3 px-2 font-bold text-center">GFC</th>
                <th className="py-3 px-4 font-bold">Status</th>
                <th className="py-3 px-4 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 px-4 text-center text-light-on-surface-variant">
                    No drawings found in checklist.
                  </td>
                </tr>
              ) : (
                filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-light-surface-container-low/40">
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <p className="font-mono font-bold text-light-primary">{d.drawingNo}</p>
                      <p className="font-mono text-[11px] text-light-on-surface-variant mt-0.5">Rev {d.revision}</p>
                    </td>
                    <td className="py-3 px-4 align-top max-w-xs">
                      <p className="font-semibold text-light-on-surface">{d.title}</p>
                      <p className="text-[11px] text-light-on-surface-variant mt-0.5">
                        {d.discipline} · {d.structureOrLocation}
                      </p>
                      {d.remarks && <p className="text-[11px] text-light-on-surface-variant mt-1">{d.remarks}</p>}
                    </td>
                    {(
                      [
                        'surveyDone',
                        'designCalcDone',
                        'pmcSubmitted',
                        'pmcApproved',
                        'clientApproved',
                        'gfcIssued',
                      ] as const
                    ).map((stage) => (
                      <td key={stage} className="py-3 px-2 align-middle text-center">
                        <input
                          type="checkbox"
                          checked={d[stage]}
                          onChange={() => toggleStage(d, stage)}
                          aria-label={`${d.drawingNo} ${stage}`}
                          className="w-4 h-4 accent-light-primary cursor-pointer"
                        />
                      </td>
                    ))}
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span
                        className={`font-bold ${
                          d.status === 'GFC Issued' || d.status === 'Approved'
                            ? 'text-success'
                            : d.status === 'Comments / Resubmit'
                            ? 'text-critical'
                            : 'text-light-primary'
                        }`}
                      >
                        {d.status}
                      </span>
                      {d.submissionDate && (
                        <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums mt-0.5">
                          {d.approvalDate ? `App: ${d.approvalDate}` : `Sub: ${d.submissionDate}`}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          updateProjectSite(
                            { projectId: ps.info.id, action: 'delete-design-drawing', drawingId: d.id },
                            `Removed drawing ${d.drawingNo}.`
                          )
                        }
                        className="text-xs font-bold text-critical hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleAdd} className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Add Design &amp; Drawing Item · {ps.info.code}</h3>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <label className="col-span-2 flex flex-col gap-1">
                  <span className="font-bold">Drawing Number</span>
                  <input type="text" value={drawingNo} onChange={(e) => setDrawingNo(e.target.value)} placeholder={`CMR/${ps.info.code}/STR-01`} className="rounded border border-light-outline-variant px-3 py-2" required />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Revision</span>
                  <input type="text" value={revision} onChange={(e) => setRevision(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Drawing Title</span>
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" required />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Discipline</span>
                  <select value={discipline} onChange={(e) => setDiscipline(e.target.value as ProjectDrawingDiscipline)} className="rounded border border-light-outline-variant px-3 py-2">
                    <option value="Civil / Structural">Civil / Structural</option>
                    <option value="Hydraulic / Process">Hydraulic / Process</option>
                    <option value="Pipeline / L-Section">Pipeline / L-Section</option>
                    <option value="Electro-Mechanical">Electro-Mechanical</option>
                    <option value="SCADA / Instrumentation">SCADA / Instrumentation</option>
                    <option value="Architectural">Architectural</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Initial Status</span>
                  <select value={status} onChange={(e) => setStatus(e.target.value as ProjectDrawingChecklistStatus)} className="rounded border border-light-outline-variant px-3 py-2">
                    <option value="Not Started">Not Started</option>
                    <option value="Under Preparation">Under Preparation</option>
                    <option value="Submitted to PMC">Submitted to PMC</option>
                    <option value="Comments / Resubmit">Comments / Resubmit</option>
                    <option value="Approved">Approved</option>
                    <option value="GFC Issued">GFC Issued</option>
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Structure / Location</span>
                <input type="text" value={structureOrLocation} onChange={(e) => setStructureOrLocation(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Remarks</span>
                <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setAddOpen(false)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                Save Drawing
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

// =========================================================
// 4. CORRESPONDENCES PANEL (INWARD / OUTWARD / WORD COMPOSER)
// =========================================================
function buildMailtoHref(
  recipientOrLink: string | undefined,
  subject: string,
  body: string
): string {
  const trimmed = (recipientOrLink || '').trim();
  const baseEmail = trimmed.toLowerCase().startsWith('mailto:')
    ? trimmed.slice(7).split('?')[0]
    : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
    ? trimmed
    : '';
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  return `mailto:${encodeURIComponent(baseEmail)}?${params.toString()}`.replace(/%40/g, '@');
}

export interface SharedCorrespondencesWorkspaceProps {
  contextInfo: CorrespondenceContextInfo;
  items: ProjectCorrespondenceItem[];
  q: string;
  actorName: string;
  registerTitlePrefix?: string;
  onSaveCorrespondence: (
    payload: Record<string, unknown>,
    successMsg?: string
  ) => Promise<{ ok: boolean; saved?: ProjectCorrespondenceItem; error?: string }>;
  onUpdateCorrespondence: (
    correspondenceId: string,
    payload: Record<string, unknown>,
    successMsg?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteCorrespondence: (
    correspondenceId: string,
    successMsg?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onUploadSignedPdf: (
    correspondenceId: string,
    file: File
  ) => Promise<{ ok: boolean; correspondence?: ProjectCorrespondenceItem; error?: string }>;
  onFetchPdfBlob: (
    correspondenceId: string
  ) => Promise<{ ok: true; blob: Blob; fileName: string } | { ok: false; error: string }>;
  showToast: (msg: string) => void;
}

export const SharedCorrespondencesWorkspace: React.FC<SharedCorrespondencesWorkspaceProps> = ({
  contextInfo,
  items,
  q,
  actorName,
  registerTitlePrefix = 'Correspondences',
  onSaveCorrespondence,
  onUpdateCorrespondence,
  onDeleteCorrespondence,
  onUploadSignedPdf,
  onFetchPdfBlob,
  showToast,
}) => {
  const clientName = contextInfo.client || 'MP Jal Nigam Maryadit (MPJNM)';
  const [dirTab, setDirTab] = useState<'Inward' | 'Outward' | 'E-mail'>('Inward');

  // New / Word Letter Composer Modal State
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<'word-outward' | 'inward-entry'>('word-outward');
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPdfId, setUploadingPdfId] = useState<string | null>(null);

  // Shared Metadata Fields
  const [refNo, setRefNo] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [fromParty, setFromParty] = useState('');
  const [toParty, setToParty] = useState('');
  const [subject, setSubject] = useState('');
  const [letterReference, setLetterReference] = useState('');
  const [category, setCategory] = useState<ProjectCorrespondenceItem['category']>('Technical');
  const [emailLink, setEmailLink] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [status, setStatus] = useState<ProjectCorrespondenceStatus>('Action Pending');
  const [remarks, setRemarks] = useState('');

  // Inbuilt Word Document Fields
  const [draftDoc, setDraftDoc] = useState<ProjectCorrespondenceDraftDoc>(() =>
    buildDefaultDraftDoc(undefined, contextInfo, actorName)
  );
  const [showPrintPortal, setShowPrintPortal] = useState(false);

  // Insert Table Picker State
  const [tablePickerOpen, setTablePickerOpen] = useState(false);
  const [newTableRows, setNewTableRows] = useState(3);
  const [newTableCols, setNewTableCols] = useState(3);
  const [newTableTitle, setNewTableTitle] = useState('');
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Composer Undo / Redo History State
  const historyRef = useRef<ComposerHistoryState | null>(null);
  const isRestoringHistoryRef = useRef(false);
  const [historyCounts, setHistoryCounts] = useState({ canUndo: false, canRedo: false, undoCount: 0, redoCount: 0 });

  // Register-level Undo Stack (for table row updates / deletes outside the composer)
  const [registerUndoStack, setRegisterUndoStack] = useState<
    Array<{ id: string; label: string; run: () => Promise<void> }>
  >([]);
  const [undoingRegister, setUndoingRegister] = useState(false);

  // Row Quick Metadata Update Modal
  const [editing, setEditing] = useState<ProjectCorrespondenceItem | null>(null);
  const [editStatus, setEditStatus] = useState<ProjectCorrespondenceStatus>('Replied');
  const [editLetterReference, setEditLetterReference] = useState('');
  const [editEmailLink, setEditEmailLink] = useState('');
  const [editRecipientEmail, setEditRecipientEmail] = useState('');
  const [editRemarks, setEditRemarks] = useState('');

  // Final Signed PDF Viewer Modal
  const [viewerItem, setViewerItem] = useState<ProjectCorrespondenceItem | null>(null);
  const [viewerBlobUrl, setViewerBlobUrl] = useState<string | null>(null);
  const [viewerFileName, setViewerFileName] = useState('');
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);

  const editorSignedUploadRef = useRef<HTMLInputElement | null>(null);
  const viewerReplaceUploadRef = useRef<HTMLInputElement | null>(null);
  const [rowUploadTargetId, setRowUploadTargetId] = useState<string | null>(null);
  const rowUploadInputRef = useRef<HTMLInputElement | null>(null);

  const syncHistoryCounts = (h: ComposerHistoryState | null) => {
    setHistoryCounts({
      canUndo: Boolean(h && h.past.length > 0),
      canRedo: Boolean(h && h.future.length > 0),
      undoCount: h ? h.past.length : 0,
      redoCount: h ? h.future.length : 0,
    });
  };

  const resetComposerHistory = (snap: ComposerSnapshot) => {
    isRestoringHistoryRef.current = true;
    const initial = createInitialHistoryState(snap);
    historyRef.current = initial;
    syncHistoryCounts(initial);
  };

  const applyComposerSnapshot = (snap: ComposerSnapshot) => {
    isRestoringHistoryRef.current = true;
    setComposerMode(snap.composerMode);
    setRefNo(snap.refNo);
    setDate(snap.date);
    setFromParty(snap.fromParty);
    setToParty(snap.toParty);
    setSubject(snap.subject);
    setLetterReference(snap.letterReference);
    setCategory(snap.category);
    setEmailLink(snap.emailLink);
    setRecipientEmail(snap.recipientEmail);
    setStatus(snap.status);
    setRemarks(snap.remarks);
    setDraftDoc(snap.draftDoc);
  };

  const handleComposerUndo = () => {
    const h = historyRef.current;
    if (!h || h.past.length === 0) return;
    const { state: nextH, restored } = stepUndo(h);
    historyRef.current = nextH;
    syncHistoryCounts(nextH);
    if (restored) {
      applyComposerSnapshot(restored);
    }
  };

  const handleComposerRedo = () => {
    const h = historyRef.current;
    if (!h || h.future.length === 0) return;
    const { state: nextH, restored } = stepRedo(h);
    historyRef.current = nextH;
    syncHistoryCounts(nextH);
    if (restored) {
      applyComposerSnapshot(restored);
    }
  };

  useEffect(() => {
    if (!composerOpen) return;
    const currentSnap: ComposerSnapshot = {
      composerMode,
      refNo,
      date,
      fromParty,
      toParty,
      subject,
      letterReference,
      category,
      emailLink,
      recipientEmail,
      status,
      remarks,
      draftDoc,
    };
    if (!historyRef.current) {
      const initial = createInitialHistoryState(currentSnap);
      historyRef.current = initial;
      syncHistoryCounts(initial);
      isRestoringHistoryRef.current = false;
      return;
    }
    if (isRestoringHistoryRef.current) {
      isRestoringHistoryRef.current = false;
      return;
    }
    const { state: nextH, changed } = pushComposerSnapshot(
      historyRef.current,
      currentSnap,
      Date.now()
    );
    if (changed) {
      historyRef.current = nextH;
      syncHistoryCounts(nextH);
    }
  }, [
    composerOpen,
    composerMode,
    refNo,
    date,
    fromParty,
    toParty,
    subject,
    letterReference,
    category,
    emailLink,
    recipientEmail,
    status,
    remarks,
    draftDoc,
  ]);

  useEffect(() => {
    if (!composerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleComposerUndo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        handleComposerRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [composerOpen]);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-letter');
      setShowPrintPortal(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-letter');
    };
  }, []);

  useEffect(() => {
    return () => {
      if (viewerBlobUrl) URL.revokeObjectURL(viewerBlobUrl);
    };
  }, [viewerBlobUrl]);

  const inwardCount = items.filter((c) => c.direction === 'Inward').length;
  const outwardCount = items.filter((c) => c.direction === 'Outward').length;
  const emailCount = items.filter((c) => c.direction === 'E-mail' || Boolean(c.emailLink)).length;
  const signedUploadedCount = items.filter((c) => c.hasFinalCopy).length;

  const filtered = useMemo(
    () =>
      items.filter((c) => {
        if (dirTab === 'Inward' && c.direction !== 'Inward') return false;
        if (dirTab === 'Outward' && c.direction !== 'Outward') return false;
        if (dirTab === 'E-mail' && c.direction !== 'E-mail' && !c.emailLink) return false;
        if (!q) return true;
        return (
          c.refNo.toLowerCase().includes(q) ||
          (c.fromParty || '').toLowerCase().includes(q) ||
          (c.toParty || '').toLowerCase().includes(q) ||
          c.party.toLowerCase().includes(q) ||
          c.subject.toLowerCase().includes(q) ||
          (c.letterReference || c.replyRef || '').toLowerCase().includes(q)
        );
      }),
    [items, dirTab, q]
  );

  const suggestNextOutwardRef = () => {
    const nextNum = String(outwardCount + 101).padStart(3, '0');
    return `CMR/${contextInfo.code}/OUT/2026/${nextNum}`;
  };

  const suggestNextInwardRef = () => {
    const nextNum = String(inwardCount + 101).padStart(3, '0');
    return `MPJNM/${contextInfo.code}/IN/2026/${nextNum}`;
  };

  const openNewWordComposer = (preferredMode: 'word-outward' | 'inward-entry' = 'word-outward') => {
    const today = new Date().toISOString().slice(0, 10);
    const nextRef = preferredMode === 'word-outward' ? suggestNextOutwardRef() : suggestNextInwardRef();
    const nextFrom =
      preferredMode === 'word-outward'
        ? `CMR Infrastructure (${contextInfo.code})`
        : `Executive Engineer, ${clientName}`;
    const nextTo =
      preferredMode === 'word-outward'
        ? `Executive Engineer, ${clientName}`
        : `CMR Infrastructure (${contextInfo.code})`;
    const initialDraft = buildDefaultDraftDoc(undefined, contextInfo, actorName);

    setEditingDraftId(null);
    setComposerMode(preferredMode);
    setDate(today);
    setRefNo(nextRef);
    setFromParty(nextFrom);
    setToParty(nextTo);
    setSubject('');
    setLetterReference('');
    setCategory('Technical');
    setEmailLink('');
    setRecipientEmail('');
    setStatus('Action Pending');
    setRemarks('');
    setDraftDoc(initialDraft);
    resetComposerHistory({
      composerMode: preferredMode,
      refNo: nextRef,
      date: today,
      fromParty: nextFrom,
      toParty: nextTo,
      subject: '',
      letterReference: '',
      category: 'Technical',
      emailLink: '',
      recipientEmail: '',
      status: 'Action Pending',
      remarks: '',
      draftDoc: initialDraft,
    });
    setComposerOpen(true);
  };

  const openExistingDraftEditor = (c: ProjectCorrespondenceItem) => {
    const nextFrom = c.fromParty || `CMR Infrastructure (${contextInfo.code})`;
    const nextTo = c.toParty || c.party || `Executive Engineer, ${clientName}`;
    const nextRef = c.letterReference || c.replyRef || '';
    const initialDraft = buildDefaultDraftDoc(c, contextInfo, actorName);

    setEditingDraftId(c.id);
    setComposerMode('word-outward');
    setRefNo(c.refNo);
    setDate(c.date);
    setFromParty(nextFrom);
    setToParty(nextTo);
    setSubject(c.subject);
    setLetterReference(nextRef);
    setCategory(c.category);
    setEmailLink(c.emailLink || '');
    setRecipientEmail(c.recipientEmail || '');
    setStatus(c.status);
    setRemarks(c.remarks || '');
    setDraftDoc(initialDraft);
    resetComposerHistory({
      composerMode: 'word-outward',
      refNo: c.refNo,
      date: c.date,
      fromParty: nextFrom,
      toParty: nextTo,
      subject: c.subject,
      letterReference: nextRef,
      category: c.category,
      emailLink: c.emailLink || '',
      recipientEmail: c.recipientEmail || '',
      status: c.status,
      remarks: c.remarks || '',
      draftDoc: initialDraft,
    });
    setComposerOpen(true);
  };

  const activePageSize = normalizePageSize(draftDoc.pageSize);
  const activeOrientation = normalizeOrientation(draftDoc.orientation);
  const activeBodyAlign = normalizeBodyAlign(draftDoc.bodyAlign);
  const activeLhSpaceMm = normalizeLetterheadSpaceMm(draftDoc.letterheadSpaceMm);

  const handleInsertTable = () => {
    const rCount = Math.min(20, Math.max(1, Math.round(Number(newTableRows) || 3)));
    const cCount = Math.min(10, Math.max(1, Math.round(Number(newTableCols) || 3)));
    const nextIdx = (draftDoc.tables?.length || 0) + 1;
    const tag = `[[TABLE:${nextIdx}]]`;
    const newTbl: ProjectCorrespondenceTable = {
      id: `TBL-${nextIdx}`,
      title: newTableTitle.trim() || undefined,
      headers: Array.from({ length: cCount }, (_, i) => `Col ${i + 1}`),
      rows: Array.from({ length: rCount }, () => Array.from({ length: cCount }, () => '')),
    };

    const ta = bodyTextareaRef.current;
    const selStart = ta && typeof ta.selectionStart === 'number' ? ta.selectionStart : null;
    const selEnd = ta && typeof ta.selectionEnd === 'number' ? ta.selectionEnd : null;

    setDraftDoc((d) => {
      const existingText = d.bodyText || '';
      let nextBody = existingText;
      if (selStart !== null && selEnd !== null) {
        const before = existingText.slice(0, selStart);
        const after = existingText.slice(selEnd);
        const lead = before.length === 0 || before.endsWith('\n') ? '' : '\n';
        const trail = after.length === 0 || after.startsWith('\n') ? '' : '\n';
        nextBody = `${before}${lead}${tag}${trail}${after}`;
      } else {
        nextBody = existingText.trim() ? `${existingText.trimEnd()}\n\n${tag}\n` : `${tag}\n`;
      }
      return {
        ...d,
        bodyText: nextBody,
        tables: [...(d.tables || []), newTbl],
      };
    });

    setTablePickerOpen(false);
    setNewTableTitle('');
    showToast(`Inserted ${rCount}×${cCount} table (${tag}). Edit cells below.`);
  };

  const updateTableField = (
    tIdx: number,
    updater: (tbl: ProjectCorrespondenceTable) => ProjectCorrespondenceTable
  ) => {
    setDraftDoc((d) => {
      const nextTables = [...(d.tables || [])];
      if (!nextTables[tIdx]) return d;
      nextTables[tIdx] = updater(nextTables[tIdx]);
      return { ...d, tables: nextTables };
    });
  };

  const handleRemoveTable = (tIdx: number) => {
    setDraftDoc((d) => {
      const currentTables = d.tables || [];
      if (!currentTables[tIdx]) return d;
      const nextTables = currentTables.filter((_, idx) => idx !== tIdx);
      let nextBody = d.bodyText || '';
      // Remove target marker and renumber subsequent [[TABLE:N]] markers
      nextBody = nextBody.replace(new RegExp(`\\n?\\[\\[TABLE:${tIdx + 1}\\]\\]`, 'gi'), '');
      for (let i = tIdx + 2; i <= currentTables.length; i++) {
        nextBody = nextBody.replace(
          new RegExp(`\\[\\[TABLE:${i}\\]\\]`, 'gi'),
          `[[TABLE:${i - 1}]]`
        );
      }
      return {
        ...d,
        bodyText: nextBody.replace(/^\n+/, ''),
        tables: nextTables,
      };
    });
  };

  const currentLetterInput = (): LetterRenderInput => ({
    refNo: refNo.trim() || 'DRAFT',
    date,
    fromParty: fromParty.trim() || `CMR Infrastructure (${contextInfo.code})`,
    toParty: toParty.trim() || `Executive Engineer, ${clientName}`,
    subject: subject.trim() || 'Official Correspondence',
    letterReference: letterReference.trim(),
    draftDoc: {
      ...draftDoc,
      pageSize: activePageSize,
      orientation: activeOrientation,
      bodyAlign: activeBodyAlign,
      letterheadSpaceMm: activeLhSpaceMm,
    },
    projectInfo: contextInfo,
  });

  const handlePrintCurrentLetter = () => {
    setShowPrintPortal(true);
    document.body.classList.add('printing-letter');
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-letter');
        setShowPrintPortal(false);
      }, 800);
    }, 80);
  };

  const handlePrintSavedItem = (c: ProjectCorrespondenceItem) => {
    const built = buildDefaultDraftDoc(c, contextInfo, actorName);
    setRefNo(c.refNo);
    setDate(c.date);
    setFromParty(c.fromParty || `CMR Infrastructure (${contextInfo.code})`);
    setToParty(c.toParty || c.party);
    setSubject(c.subject);
    setLetterReference(c.letterReference || c.replyRef || '');
    setDraftDoc(built);
    setShowPrintPortal(true);
    document.body.classList.add('printing-letter');
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-letter');
        setShowPrintPortal(false);
      }, 800);
    }, 80);
  };

  const handleDownloadPdf = () => {
    const fname = downloadLetterPdf(currentLetterInput());
    showToast(`Downloaded PDF "${fname}".`);
  };

  const handleDownloadWord = () => {
    const fname = downloadLetterWordDoc(currentLetterInput());
    showToast(`Downloaded Word file "${fname}".`);
  };

  const handleSaveDraft = async (): Promise<ProjectCorrespondenceItem | null> => {
    const cleanRef = refNo.trim();
    const cleanSubj = subject.trim();
    if (!cleanRef || !cleanSubj) {
      showToast('Please enter both Letter No. and Subject before saving.');
      return null;
    }
    setSaving(true);
    const derivedEmailLink =
      emailLink.trim() ||
      (recipientEmail.trim()
        ? buildMailtoHref(recipientEmail.trim(), `${cleanRef}: ${cleanSubj}`, draftDoc.bodyText.slice(0, 400))
        : '');
    const res = await onSaveCorrespondence(
      {
        action: 'save-correspondence-draft',
        correspondenceId: editingDraftId || undefined,
        direction: 'Outward',
        refNo: cleanRef,
        date,
        fromParty: fromParty.trim() || `CMR Infrastructure (${contextInfo.code})`,
        toParty: toParty.trim() || draftDoc.recipientDesignation || `Executive Engineer, ${clientName}`,
        party: toParty.trim() || draftDoc.recipientDesignation || clientName,
        subject: cleanSubj,
        letterReference: letterReference.trim(),
        replyRef: letterReference.trim(),
        category,
        emailLink: derivedEmailLink,
        recipientEmail: recipientEmail.trim(),
        status,
        remarks: remarks.trim(),
        draftDoc,
      },
      `Draft "${cleanRef}" saved to Outward Drafts.`
    );
    setSaving(false);
    if (!res.ok) return null;
    const saved = res.saved || null;
    if (saved) {
      setEditingDraftId(saved.id);
    }
    setDirTab('Outward');
    return saved;
  };

  const handleSaveInwardEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refNo.trim() || !fromParty.trim() || !subject.trim()) return;
    setSaving(true);
    const res = await onSaveCorrespondence(
      {
        action: 'add-correspondence',
        direction: 'Inward',
        refNo: refNo.trim(),
        date,
        fromParty: fromParty.trim(),
        toParty: toParty.trim() || `CMR Infrastructure (${contextInfo.code})`,
        party: fromParty.trim(),
        subject: subject.trim(),
        letterReference: letterReference.trim(),
        replyRef: letterReference.trim(),
        category,
        emailLink: emailLink.trim(),
        recipientEmail: recipientEmail.trim(),
        status,
        remarks: remarks.trim(),
      },
      `Inward letter ${refNo.trim()} saved.`
    );
    setSaving(false);
    if (res.ok) {
      setDirTab('Inward');
      setComposerOpen(false);
    }
  };

  const openFinalPdfViewer = async (c: ProjectCorrespondenceItem) => {
    setViewerItem(c);
    setViewerError(null);
    setViewerLoading(true);
    if (viewerBlobUrl) {
      URL.revokeObjectURL(viewerBlobUrl);
      setViewerBlobUrl(null);
    }
    const res = await onFetchPdfBlob(c.id);
    setViewerLoading(false);
    if (res.ok === false) {
      setViewerError(res.error);
      return;
    }
    const url = URL.createObjectURL(res.blob);
    setViewerBlobUrl(url);
    setViewerFileName(c.finalPdfFileName || res.fileName);
  };

  const closeViewer = () => {
    if (viewerBlobUrl) URL.revokeObjectURL(viewerBlobUrl);
    setViewerBlobUrl(null);
    setViewerItem(null);
    setViewerError(null);
  };

  const handleUploadSignedPdfForItem = async (
    targetItem: ProjectCorrespondenceItem,
    file: File
  ) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      showToast('Please select a valid .pdf signed & sealed scan.');
      return;
    }
    setUploadingPdfId(targetItem.id);
    const res = await onUploadSignedPdf(targetItem.id, file);
    setUploadingPdfId(null);
    if (res.ok && res.correspondence) {
      await openFinalPdfViewer(res.correspondence);
    }
  };

  const handleUploadSignedPdfInsideComposer = async (file: File | null) => {
    if (!file) return;
    let targetId = editingDraftId;
    let targetObj: ProjectCorrespondenceItem | null =
      (targetId ? items.find((c) => c.id === targetId) : null) || null;
    if (!targetId) {
      const saved = await handleSaveDraft();
      if (!saved) return;
      targetId = saved.id;
      targetObj = saved;
    }
    setUploadingPdfId(targetId);
    const res = await onUploadSignedPdf(targetId, file);
    setUploadingPdfId(null);
    if (res.ok && res.correspondence) {
      setComposerOpen(false);
      await openFinalPdfViewer(res.correspondence);
    } else if (res.ok && targetObj) {
      setComposerOpen(false);
      await openFinalPdfViewer(targetObj);
    }
  };

  const handleDownloadFinalPdfItem = async (c: ProjectCorrespondenceItem) => {
    const res = await onFetchPdfBlob(c.id);
    if (res.ok === false) {
      showToast(res.error);
      return;
    }
    const url = URL.createObjectURL(res.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = c.finalPdfFileName || res.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(`Downloaded signed PDF "${c.finalPdfFileName || res.fileName}".`);
  };

  const handleAttachToEmail = async (c: ProjectCorrespondenceItem) => {
    let pdfBlob: Blob;
    let fileName: string;
    if (c.hasFinalCopy) {
      const res = await onFetchPdfBlob(c.id);
      if (res.ok === false) {
        showToast(res.error);
        return;
      }
      pdfBlob = res.blob;
      fileName = c.finalPdfFileName || res.fileName;
    } else {
      const built = buildLetterPdfDoc({
        refNo: c.refNo,
        date: c.date,
        fromParty: c.fromParty || `CMR Infrastructure (${contextInfo.code})`,
        toParty: c.toParty || c.party,
        subject: c.subject,
        letterReference: c.letterReference || c.replyRef,
        draftDoc: buildDefaultDraftDoc(c, contextInfo, actorName),
        projectInfo: contextInfo,
      });
      pdfBlob = built.blob;
      fileName = built.fileName;
    }

    const emailSubject = `${c.refNo} — ${c.subject} (${contextInfo.code})`;
    const emailBody = [
      `Dear ${c.toParty || c.party || 'Sir / Madam'},`,
      '',
      `Please find attached our official correspondence ${c.refNo} dated ${c.date} regarding "${c.subject}" for ${contextInfo.name}.`,
      c.letterReference || c.replyRef ? `Reference: ${c.letterReference || c.replyRef}` : '',
      `Attachment: ${fileName}${c.hasFinalCopy ? ' (Signed & Sealed Copy)' : ' (Draft PDF)'}`,
      '',
      'Regards,',
      `${c.fromParty || `CMR Infrastructure · ${contextInfo.code}`}`,
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
      try {
        const fileObj = new File([pdfBlob], fileName, { type: 'application/pdf' });
        if (navigator.canShare({ files: [fileObj] })) {
          await navigator.share({
            title: emailSubject,
            text: emailBody,
            files: [fileObj],
          });
          showToast(`Prepared email & shared "${fileName}".`);
          return;
        }
      } catch {
        // Fall through to standard download + mailto compose
      }
    }

    const url = URL.createObjectURL(pdfBlob);
    const dlLink = document.createElement('a');
    dlLink.href = url;
    dlLink.download = fileName;
    document.body.appendChild(dlLink);
    dlLink.click();
    dlLink.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);

    const mailtoHref = buildMailtoHref(c.recipientEmail || c.emailLink, emailSubject, emailBody);
    const mailAnchor = document.createElement('a');
    mailAnchor.href = mailtoHref;
    mailAnchor.style.display = 'none';
    document.body.appendChild(mailAnchor);
    mailAnchor.click();
    mailAnchor.remove();

    showToast(`Email compose opened & "${fileName}" downloaded — attach the downloaded PDF in your mail client.`);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const prevSnapshot = editing;
    setSaving(true);
    const res = await onUpdateCorrespondence(
      editing.id,
      {
        status: editStatus,
        letterReference: editLetterReference.trim(),
        replyRef: editLetterReference.trim(),
        emailLink: editEmailLink.trim(),
        recipientEmail: editRecipientEmail.trim(),
        remarks: editRemarks.trim(),
      },
      `Updated correspondence ${editing.refNo}.`
    );
    setSaving(false);
    if (res.ok) {
      setRegisterUndoStack((prev) =>
        [
          ...prev,
          {
            id: `undo-upd-${Date.now()}`,
            label: `Edit ${prevSnapshot.refNo}`,
            run: async () => {
              await onUpdateCorrespondence(
                prevSnapshot.id,
                {
                  status: prevSnapshot.status,
                  letterReference: prevSnapshot.letterReference || prevSnapshot.replyRef || '',
                  replyRef: prevSnapshot.letterReference || prevSnapshot.replyRef || '',
                  emailLink: prevSnapshot.emailLink || '',
                  recipientEmail: prevSnapshot.recipientEmail || '',
                  remarks: prevSnapshot.remarks || '',
                },
                `Undid update to ${prevSnapshot.refNo}.`
              );
            },
          },
        ].slice(-15)
      );
      setEditing(null);
    }
  };

  const handleDeleteRow = async (c: ProjectCorrespondenceItem) => {
    const backupItem = structuredClone(c);
    const res = await onDeleteCorrespondence(c.id, `Removed correspondence ${c.refNo}.`);
    if (res.ok) {
      setRegisterUndoStack((prev) =>
        [
          ...prev,
          {
            id: `undo-del-${Date.now()}`,
            label: `Delete ${backupItem.refNo}`,
            run: async () => {
              const restoreAction =
                backupItem.hasDraft || backupItem.draftDoc
                  ? 'save-correspondence-draft'
                  : 'add-correspondence';
              await onSaveCorrespondence(
                {
                  action: restoreAction,
                  direction: backupItem.direction,
                  refNo: backupItem.refNo,
                  date: backupItem.date,
                  fromParty: backupItem.fromParty || '',
                  toParty: backupItem.toParty || '',
                  party: backupItem.party,
                  subject: backupItem.subject,
                  letterReference: backupItem.letterReference || backupItem.replyRef || '',
                  replyRef: backupItem.letterReference || backupItem.replyRef || '',
                  category: backupItem.category,
                  emailLink: backupItem.emailLink || '',
                  recipientEmail: backupItem.recipientEmail || '',
                  status: backupItem.status,
                  remarks: backupItem.remarks || '',
                  draftDoc: backupItem.draftDoc,
                },
                backupItem.hasFinalCopy
                  ? `Restored ${backupItem.refNo} (re-upload signed PDF if needed).`
                  : `Restored ${backupItem.refNo}.`
              );
            },
          },
        ].slice(-15)
      );
    }
  };

  const handleUndoRegisterAction = async () => {
    if (registerUndoStack.length === 0 || undoingRegister) return;
    const latest = registerUndoStack[registerUndoStack.length - 1];
    setUndoingRegister(true);
    try {
      await latest.run();
      setRegisterUndoStack((prev) => prev.slice(0, -1));
    } finally {
      setUndoingRegister(false);
    }
  };

  const handleExport = () => {
    downloadFormattedXlsx(
      `${contextInfo.code}_Correspondences_${dirTab}`,
      'Correspondences',
      [
        'S.No.',
        'Date',
        'Letter No.',
        'Direction',
        'From',
        'To',
        'Subject',
        'Letter Reference',
        'Email Link',
        'Draft Available',
        'Final Signed PDF',
        'Status',
      ],
      filtered.map((c, idx) => [
        idx + 1,
        c.date,
        c.refNo,
        c.direction,
        c.fromParty || (c.direction === 'Inward' ? c.party : `CMR Infrastructure (${contextInfo.code})`),
        c.toParty || (c.direction === 'Inward' ? `CMR Infrastructure (${contextInfo.code})` : c.party),
        c.subject,
        c.letterReference || c.replyRef || '',
        c.emailLink || c.recipientEmail || '',
        c.hasDraft || c.draftDoc ? 'Yes' : 'No',
        c.hasFinalCopy ? c.finalPdfFileName || 'Uploaded' : 'Pending',
        c.status,
      ]),
      {
        reportTitle: `${registerTitlePrefix} (${dirTab}) — ${contextInfo.name}`,
        siteScope: `${contextInfo.code} · ${contextInfo.location}`,
        dateRange: `${inwardCount} Inward · ${outwardCount} Outward · ${signedUploadedCount} Signed PDFs`,
        generatedBy: actorName,
      }
    );
  };

  const getDisplayFrom = (c: ProjectCorrespondenceItem) =>
    c.fromParty || (c.direction === 'Inward' ? c.party : `CMR Infrastructure (${contextInfo.code})`);

  const getDisplayTo = (c: ProjectCorrespondenceItem) =>
    c.toParty || (c.direction === 'Inward' ? `CMR Infrastructure (${contextInfo.code})` : c.party);

  return (
    <section className="flex flex-col gap-5">
      {/* Hidden shared file input for row-level Signed PDF upload */}
      <input
        ref={rowUploadInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f || !rowUploadTargetId) return;
          const target = items.find((c) => c.id === rowUploadTargetId);
          setRowUploadTargetId(null);
          if (target) await handleUploadSignedPdfForItem(target, f);
        }}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Inward Letters</p>
          <p className="font-mono text-lg font-bold text-light-primary tabular-nums mt-1">{inwardCount}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Outward Letters &amp; Drafts</p>
          <p className="font-mono text-lg font-bold text-light-on-surface tabular-nums mt-1">{outwardCount}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">Signed &amp; Sealed PDFs</p>
          <p className="font-mono text-lg font-bold text-success tabular-nums mt-1">{signedUploadedCount}</p>
        </div>
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4">
          <p className="text-[11px] text-light-on-surface-variant">E-mail Linked Threads</p>
          <p className="font-mono text-lg font-bold text-accent tabular-nums mt-1">{emailCount}</p>
        </div>
      </div>

      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-light-outline-variant flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="font-headline text-base font-bold text-light-on-surface">
              Correspondences Register · {contextInfo.code}
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Inward receipt register, Outward inbuilt Word letter composer (Print / PDF / Word), signed copy upload &amp; email attach.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 bg-light-surface-container-low p-1 rounded border border-light-outline-variant">
              {(['Inward', 'Outward', 'E-mail'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirTab(dir)}
                  className={`px-3 py-1 rounded text-xs font-bold whitespace-nowrap transition-colors ${
                    dirTab === dir
                      ? 'bg-light-primary text-light-on-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {dir} (
                  {dir === 'Inward' ? inwardCount : dir === 'Outward' ? outwardCount : emailCount})
                </button>
              ))}
            </div>
            {registerUndoStack.length > 0 && (
              <button
                type="button"
                disabled={undoingRegister}
                onClick={() => void handleUndoRegisterAction()}
                title={`Undo last action: ${registerUndoStack[registerUndoStack.length - 1].label}`}
                className="px-3 py-1.5 rounded border border-amber-300 bg-amber-50 text-xs font-bold text-amber-900 hover:bg-amber-100 flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[15px]">undo</span>
                <span>
                  {undoingRegister
                    ? 'Undoing...'
                    : `Undo (${registerUndoStack[registerUndoStack.length - 1].label})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExport}
              className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-on-surface hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">download</span>
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => openNewWordComposer(dirTab === 'Inward' ? 'word-outward' : 'word-outward')}
              className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]">edit_document</span>
              <span>+ New</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                <th className="py-3 px-3 font-bold whitespace-nowrap">S.No.</th>
                <th className="py-3 px-3 font-bold whitespace-nowrap">Date</th>
                <th className="py-3 px-3 font-bold whitespace-nowrap">Letter No.</th>
                <th className="py-3 px-3 font-bold">From</th>
                <th className="py-3 px-3 font-bold">To</th>
                <th className="py-3 px-3 font-bold">Subject</th>
                <th className="py-3 px-3 font-bold">Letter Reference</th>
                <th className="py-3 px-3 font-bold whitespace-nowrap">Email Link</th>
                {dirTab !== 'Inward' && (
                  <th className="py-3 px-3 font-bold whitespace-nowrap">Draft (View/Edit)</th>
                )}
                <th className="py-3 px-3 font-bold whitespace-nowrap">Final Copy (View/Download)</th>
                <th className="py-3 px-3 font-bold text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={dirTab !== 'Inward' ? 11 : 10}
                    className="py-8 px-4 text-center text-light-on-surface-variant"
                  >
                    No {dirTab} correspondence records found. Click &ldquo;+ New&rdquo; to compose a letter or log an entry.
                  </td>
                </tr>
              ) : (
                filtered.map((c, idx) => {
                  const refVal = c.letterReference || c.replyRef || '';
                  const isUploadingThis = uploadingPdfId === c.id;
                  return (
                    <tr key={c.id} className="hover:bg-light-surface-container-low/40">
                      <td className="py-3 px-3 align-top font-mono tabular-nums text-light-on-surface-variant whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3 align-top font-mono tabular-nums whitespace-nowrap text-light-on-surface">
                        {c.date}
                      </td>
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <p className="font-mono font-bold text-light-primary">{c.refNo}</p>
                        <p className="text-[10px] text-light-on-surface-variant mt-0.5">{c.status}</p>
                      </td>
                      <td className="py-3 px-3 align-top min-w-[140px] text-light-on-surface">
                        {getDisplayFrom(c)}
                      </td>
                      <td className="py-3 px-3 align-top min-w-[140px] text-light-on-surface">
                        {getDisplayTo(c)}
                      </td>
                      <td className="py-3 px-3 align-top max-w-xs">
                        <p className="font-semibold text-light-on-surface">{c.subject}</p>
                        {c.remarks && (
                          <p className="text-[11px] text-light-on-surface-variant mt-0.5">{c.remarks}</p>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top font-mono text-[11px] text-light-on-surface-variant min-w-[110px]">
                        {refVal || '—'}
                      </td>
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <div className="flex flex-col gap-1 items-start">
                          {isSafeCorrespondenceUrl(c.emailLink) ? (
                            <a
                              href={c.emailLink}
                              target={c.emailLink?.startsWith('mailto:') ? undefined : '_blank'}
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-light-primary hover:underline"
                            >
                              <span className="material-symbols-outlined text-[14px]">mail</span>
                              <span>Open Link</span>
                            </a>
                          ) : c.recipientEmail ? (
                            <span className="font-mono text-[11px] text-light-on-surface-variant">
                              {c.recipientEmail}
                            </span>
                          ) : (
                            <span className="text-light-on-surface-variant">—</span>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleAttachToEmail(c)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:underline"
                          >
                            <span className="material-symbols-outlined text-[13px]">attach_email</span>
                            <span>Attach to Email</span>
                          </button>
                        </div>
                      </td>

                      {dirTab !== 'Inward' && (
                        <td className="py-3 px-3 align-top whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openExistingDraftEditor(c)}
                              className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-low text-[11px] font-bold text-light-primary hover:bg-light-surface-container"
                            >
                              {c.hasDraft || c.draftDoc ? 'View / Edit' : 'Compose'}
                            </button>
                            <button
                              type="button"
                              title="Direct Print Letter"
                              onClick={() => handlePrintSavedItem(c)}
                              className="p-1 rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container"
                            >
                              <span className="material-symbols-outlined text-[14px]">print</span>
                            </button>
                          </div>
                        </td>
                      )}

                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        {c.hasFinalCopy ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void openFinalPdfViewer(c)}
                              className="px-2 py-1 rounded bg-success text-white text-[11px] font-bold hover:opacity-95"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadFinalPdfItem(c)}
                              className="px-2 py-1 rounded border border-light-outline-variant text-[11px] font-bold text-light-primary hover:bg-light-surface-container"
                            >
                              Download
                            </button>
                            <button
                              type="button"
                              disabled={isUploadingThis}
                              onClick={() => {
                                setRowUploadTargetId(c.id);
                                rowUploadInputRef.current?.click();
                              }}
                              className="text-[11px] font-bold text-light-on-surface-variant hover:text-light-primary"
                            >
                              {isUploadingThis ? 'Uploading...' : 'Replace'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isUploadingThis}
                            onClick={() => {
                              setRowUploadTargetId(c.id);
                              rowUploadInputRef.current?.click();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-dashed border-light-primary text-[11px] font-bold text-light-primary hover:bg-light-primary/5 disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[14px]">upload_file</span>
                            <span>{isUploadingThis ? 'Uploading...' : 'Upload Signed PDF'}</span>
                          </button>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(c);
                              setEditStatus(c.status);
                              setEditLetterReference(c.letterReference || c.replyRef || '');
                              setEditEmailLink(c.emailLink || '');
                              setEditRecipientEmail(c.recipientEmail || '');
                              setEditRemarks(c.remarks || '');
                            }}
                            className="text-xs font-bold text-light-primary hover:underline"
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteRow(c)}
                            className="text-xs font-bold text-critical hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* MODAL: Inbuilt Word File Letter Editor OR Inward Receipt Entry */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4">
          <div className="w-full max-w-6xl rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
            {/* Top Modal Header + Mode Switcher */}
            <div className="px-4 sm:px-5 py-3 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="material-symbols-outlined text-[22px] text-light-primary">description</span>
                <div className="min-w-0">
                  <h3 className="font-headline text-sm font-bold text-light-on-surface truncate">
                    {composerMode === 'word-outward'
                      ? editingDraftId
                        ? `Inbuilt Word Editor · ${refNo}`
                        : `New Official Letter (Inbuilt Word Document) · ${contextInfo.code}`
                      : `Log Inward Letter · ${contextInfo.code}`}
                  </h3>
                  <p className="text-[11px] text-light-on-surface-variant truncate">
                    {contextInfo.name}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!editingDraftId && (
                  <div className="inline-flex items-center rounded border border-light-outline-variant bg-light-surface-container-lowest p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMode('word-outward');
                        setRefNo(suggestNextOutwardRef());
                        setFromParty(`CMR Infrastructure (${contextInfo.code})`);
                        setToParty(`Executive Engineer, ${clientName}`);
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap ${
                        composerMode === 'word-outward'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      Word Letter (Outward)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerMode('inward-entry');
                        setRefNo(suggestNextInwardRef());
                        setFromParty(`Executive Engineer, ${clientName}`);
                        setToParty(`CMR Infrastructure (${contextInfo.code})`);
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap ${
                        composerMode === 'inward-entry'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      Inward Receipt Entry
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="p-1.5 rounded hover:bg-light-surface-container"
                  aria-label="Close composer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </div>

            {composerMode === 'word-outward' ? (
              <>
                {/* Word-style Formatting, Undo/Redo, Page Layout, Alignment & Insert Table Ribbon */}
                <div className="px-4 sm:px-5 py-2.5 border-b border-light-outline-variant bg-light-surface-container-lowest flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {/* Undo / Redo Group */}
                    <div className="inline-flex items-center rounded border border-light-outline-variant bg-light-surface-container-low p-0.5">
                      <button
                        type="button"
                        disabled={!historyCounts.canUndo}
                        onClick={handleComposerUndo}
                        title="Undo last change (Ctrl+Z)"
                        aria-label="Undo"
                        className="px-2 py-1 rounded text-xs font-bold flex items-center gap-1 text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:pointer-events-none"
                      >
                        <span className="material-symbols-outlined text-[15px]">undo</span>
                        <span>Undo</span>
                        {historyCounts.undoCount > 0 && (
                          <span className="text-[10px] font-mono opacity-75">
                            ({historyCounts.undoCount})
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={!historyCounts.canRedo}
                        onClick={handleComposerRedo}
                        title="Redo (Ctrl+Y)"
                        aria-label="Redo"
                        className="px-2 py-1 rounded text-xs font-bold flex items-center gap-1 text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:pointer-events-none"
                      >
                        <span className="material-symbols-outlined text-[15px]">redo</span>
                        <span>Redo</span>
                      </button>
                    </div>

                    <span className="hidden sm:inline-block h-4 w-px bg-light-outline-variant mx-0.5" />

                    <label className="inline-flex items-center gap-1">
                      <span className="font-bold text-[11px] text-light-on-surface-variant">Font:</span>
                      <select
                        value={draftDoc.fontFamily || 'Times New Roman'}
                        onChange={(e) =>
                          setDraftDoc((d) => ({
                            ...d,
                            fontFamily: e.target.value as ProjectCorrespondenceDraftDoc['fontFamily'],
                          }))
                        }
                        className="rounded border border-light-outline-variant px-2 py-1 text-xs bg-light-surface-container-low"
                      >
                        <option value="Times New Roman">Times New Roman</option>
                        <option value="Calibri">Calibri</option>
                        <option value="Arial">Arial</option>
                        <option value="Georgia">Georgia</option>
                        <option value="Mulish">Mulish</option>
                      </select>
                    </label>

                    <label className="inline-flex items-center gap-1">
                      <span className="font-bold text-[11px] text-light-on-surface-variant">Size:</span>
                      <select
                        value={draftDoc.fontSizePt || 12}
                        onChange={(e) =>
                          setDraftDoc((d) => ({ ...d, fontSizePt: Number(e.target.value) || 12 }))
                        }
                        className="rounded border border-light-outline-variant px-1.5 py-1 text-xs bg-light-surface-container-low"
                      >
                        <option value={10}>10 pt</option>
                        <option value={11}>11 pt</option>
                        <option value={12}>12 pt</option>
                        <option value={13}>13 pt</option>
                        <option value={14}>14 pt</option>
                      </select>
                    </label>

                    <span className="hidden sm:inline-block h-4 w-px bg-light-outline-variant mx-0.5" />

                    {/* Page Size */}
                    <label className="inline-flex items-center gap-1">
                      <span className="font-bold text-[11px] text-light-on-surface-variant">Page:</span>
                      <select
                        aria-label="Page Size"
                        value={activePageSize}
                        onChange={(e) =>
                          setDraftDoc((d) => ({
                            ...d,
                            pageSize: e.target.value as ProjectCorrespondencePageSize,
                          }))
                        }
                        className="rounded border border-light-outline-variant px-2 py-1 text-xs bg-light-surface-container-low"
                      >
                        <option value="A4">A4</option>
                        <option value="Letter">Letter</option>
                        <option value="Legal">Legal</option>
                      </select>
                    </label>

                    {/* Orientation */}
                    <label className="inline-flex items-center gap-1">
                      <span className="font-bold text-[11px] text-light-on-surface-variant">Orientation:</span>
                      <select
                        aria-label="Page Orientation"
                        value={activeOrientation}
                        onChange={(e) =>
                          setDraftDoc((d) => ({
                            ...d,
                            orientation: e.target.value as ProjectCorrespondenceOrientation,
                          }))
                        }
                        className="rounded border border-light-outline-variant px-2 py-1 text-xs bg-light-surface-container-low"
                      >
                        <option value="portrait">Portrait</option>
                        <option value="landscape">Landscape</option>
                      </select>
                    </label>

                    {/* Reserved Letterhead Space (Page 1) */}
                    <label className="inline-flex items-center gap-1" title="Empty top clearance reserved on Page 1 for pre-printed letterhead">
                      <span className="font-bold text-[11px] text-light-on-surface-variant">LH Space:</span>
                      <select
                        aria-label="First Page Letterhead Space"
                        value={[34, 38, 45, 51, 57, 64].includes(activeLhSpaceMm) ? activeLhSpaceMm : 'custom'}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v !== 'custom') {
                            setDraftDoc((d) => ({ ...d, letterheadSpaceMm: Number(v) }));
                          }
                        }}
                        className="rounded border border-light-outline-variant px-1.5 py-1 text-xs bg-light-surface-container-low"
                      >
                        <option value={34}>34 mm (1.3 in)</option>
                        <option value={38}>38 mm (1.5 in)</option>
                        <option value={45}>45 mm (1.75 in)</option>
                        <option value={51}>2 in (51 mm)</option>
                        <option value={57}>57 mm (2.25 in)</option>
                        <option value={64}>64 mm (2.5 in)</option>
                        {![34, 38, 45, 51, 57, 64].includes(activeLhSpaceMm) && (
                          <option value="custom">{activeLhSpaceMm} mm</option>
                        )}
                      </select>
                    </label>

                    <span className="hidden sm:inline-block h-4 w-px bg-light-outline-variant mx-0.5" />

                    {/* Alignment Toggle Group */}
                    <div
                      className="inline-flex items-center rounded border border-light-outline-variant bg-light-surface-container-low p-0.5"
                      role="group"
                      aria-label="Text Alignment"
                    >
                      {(
                        [
                          { val: 'left', icon: 'format_align_left', label: 'Align Left' },
                          { val: 'center', icon: 'format_align_center', label: 'Align Center' },
                          { val: 'right', icon: 'format_align_right', label: 'Align Right' },
                          { val: 'justify', icon: 'format_align_justify', label: 'Justify' },
                        ] as { val: ProjectCorrespondenceTextAlign; icon: string; label: string }[]
                      ).map((al) => (
                        <button
                          key={al.val}
                          type="button"
                          title={al.label}
                          aria-label={al.label}
                          aria-pressed={activeBodyAlign === al.val}
                          onClick={() => setDraftDoc((d) => ({ ...d, bodyAlign: al.val }))}
                          className={`p-1 rounded transition-colors ${
                            activeBodyAlign === al.val
                              ? 'bg-light-primary text-light-on-primary'
                              : 'text-light-on-surface-variant hover:text-light-on-surface'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[15px]">{al.icon}</span>
                        </button>
                      ))}
                    </div>

                    {/* Insert Table Trigger + Popover */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setTablePickerOpen((o) => !o)}
                        className={`px-2.5 py-1 rounded border text-xs font-bold flex items-center gap-1 whitespace-nowrap ${
                          tablePickerOpen
                            ? 'bg-light-primary text-light-on-primary border-light-primary'
                            : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]">table_chart</span>
                        <span>Insert Table</span>
                      </button>

                      {tablePickerOpen && (
                        <div className="absolute left-0 top-full mt-1.5 z-30 w-64 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl p-3 flex flex-col gap-2.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-headline font-bold text-light-primary">
                              Insert Table (Rows × Cols)
                            </span>
                            <button
                              type="button"
                              onClick={() => setTablePickerOpen(false)}
                              className="p-0.5 rounded hover:bg-light-surface-container"
                              aria-label="Close table menu"
                            >
                              <span className="material-symbols-outlined text-[14px]">close</span>
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-[11px]">Rows (1–20)</span>
                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={newTableRows}
                                onChange={(e) => setNewTableRows(Number(e.target.value) || 1)}
                                className="rounded border border-light-outline-variant px-2 py-1"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-[11px]">Columns (1–10)</span>
                              <input
                                type="number"
                                min={1}
                                max={10}
                                value={newTableCols}
                                onChange={(e) => setNewTableCols(Number(e.target.value) || 1)}
                                className="rounded border border-light-outline-variant px-2 py-1"
                              />
                            </label>
                          </div>
                          <label className="flex flex-col gap-1">
                            <span className="font-bold text-[11px]">Table Title (Optional)</span>
                            <input
                              type="text"
                              value={newTableTitle}
                              onChange={(e) => setNewTableTitle(e.target.value)}
                              placeholder="e.g. Village-wise Pump Status"
                              className="rounded border border-light-outline-variant px-2 py-1"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={handleInsertTable}
                            className="w-full py-1.5 rounded bg-light-primary text-light-on-primary font-bold hover:opacity-95"
                          >
                            Insert {Math.min(20, Math.max(1, newTableRows || 1))} × {Math.min(10, Math.max(1, newTableCols || 1))} Table
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePrintCurrentLetter}
                      className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-on-surface hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[15px]">print</span>
                      <span>Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-critical hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[15px]">picture_as_pdf</span>
                      <span>Download PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadWord}
                      className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-accent hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[15px]">article</span>
                      <span>Download Word (.doc)</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveDraft()}
                      className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[15px]">save</span>
                      <span>{saving ? 'Saving...' : 'Save to Draft'}</span>
                    </button>

                    <input
                      ref={editorSignedUploadRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        e.target.value = '';
                        void handleUploadSignedPdfInsideComposer(f);
                      }}
                    />
                    <button
                      type="button"
                      disabled={saving || Boolean(uploadingPdfId)}
                      onClick={() => editorSignedUploadRef.current?.click()}
                      className="px-3.5 py-1.5 rounded bg-success text-white text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[15px]">upload_file</span>
                      <span>{uploadingPdfId ? 'Uploading...' : 'Upload Signed & Sealed PDF'}</span>
                    </button>
                  </div>
                </div>

                {/* Split Workspace: Metadata Controls + A4 Editable Word Sheet */}
                <div className="flex-1 overflow-y-auto bg-light-surface-container p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left Metadata Sidebar */}
                  <div className="lg:col-span-4 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3 text-xs h-fit">
                    <p className="font-headline text-xs font-bold text-light-primary uppercase tracking-wide">
                      Register Metadata
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="flex flex-col gap-1">
                        <span className="font-bold">Letter No. *</span>
                        <input
                          type="text"
                          value={refNo}
                          onChange={(e) => setRefNo(e.target.value)}
                          className="rounded border border-light-outline-variant px-2.5 py-1.5 font-mono"
                          required
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-bold">Date *</span>
                        <input
                          type="date"
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          className="rounded border border-light-outline-variant px-2.5 py-1.5"
                          required
                        />
                      </label>
                    </div>
                    <label className="flex flex-col gap-1">
                      <span className="font-bold">From</span>
                      <input
                        type="text"
                        value={fromParty}
                        onChange={(e) => setFromParty(e.target.value)}
                        className="rounded border border-light-outline-variant px-2.5 py-1.5"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-bold">To</span>
                      <input
                        type="text"
                        value={toParty}
                        onChange={(e) => {
                          setToParty(e.target.value);
                          setDraftDoc((d) => ({ ...d, recipientDesignation: e.target.value }));
                        }}
                        className="rounded border border-light-outline-variant px-2.5 py-1.5"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-bold">Letter Reference (Prev Ref)</span>
                      <input
                        type="text"
                        value={letterReference}
                        onChange={(e) => setLetterReference(e.target.value)}
                        placeholder="e.g. MPJNM/SEH/2026/412"
                        className="rounded border border-light-outline-variant px-2.5 py-1.5"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="flex flex-col gap-1">
                        <span className="font-bold">Category</span>
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value as ProjectCorrespondenceItem['category'])}
                          className="rounded border border-light-outline-variant px-2 py-1.5"
                        >
                          <option value="Technical">Technical</option>
                          <option value="Billing">Billing</option>
                          <option value="Hindrance">Hindrance</option>
                          <option value="Permission / NOC">Permission / NOC</option>
                          <option value="Contract / Extension">Contract / Extension</option>
                          <option value="General">General</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-bold">Status</span>
                        <select
                          value={status}
                          onChange={(e) => setStatus(e.target.value as ProjectCorrespondenceStatus)}
                          className="rounded border border-light-outline-variant px-2 py-1.5"
                        >
                          <option value="Action Pending">Action Pending</option>
                          <option value="Replied">Replied</option>
                          <option value="Closed">Closed</option>
                          <option value="For Record">For Record</option>
                        </select>
                      </label>
                    </div>
                    <label className="flex flex-col gap-1">
                      <span className="font-bold">Recipient Email (for Attach to Email)</span>
                      <input
                        type="email"
                        value={recipientEmail}
                        onChange={(e) => setRecipientEmail(e.target.value)}
                        placeholder="ee.mpjnm@mp.gov.in"
                        className="rounded border border-light-outline-variant px-2.5 py-1.5"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-bold">E-mail Link (https://... or mailto:...)</span>
                      <input
                        type="text"
                        value={emailLink}
                        onChange={(e) => setEmailLink(e.target.value)}
                        placeholder="Auto-filled from email or paste thread link"
                        className="rounded border border-light-outline-variant px-2.5 py-1.5"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-bold">Remarks</span>
                      <input
                        type="text"
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder="Internal note..."
                        className="rounded border border-light-outline-variant px-2.5 py-1.5"
                      />
                    </label>
                  </div>

                  {/* Right Word-Style Letter Document Canvas */}
                  <div className="lg:col-span-8 flex justify-center overflow-x-auto">
                    <div
                      className={`w-full bg-white text-slate-900 border border-slate-300 shadow-md rounded-sm px-6 pb-8 sm:px-10 sm:pb-10 pt-0 flex flex-col gap-4 transition-all ${
                        activeOrientation === 'landscape' ? 'max-w-[980px]' : 'max-w-[740px]'
                      }`}
                      style={{
                        fontFamily: draftDoc.fontFamily || 'Times New Roman',
                        fontSize: `${draftDoc.fontSizePt || 12}pt`,
                      }}
                    >
                      {/* Completely empty 2-inch first-page space for pre-printed letterhead — nothing written here */}
                      <div
                        aria-hidden="true"
                        style={{
                          height: activeLhSpaceMm === 51 ? '2in' : `${activeLhSpaceMm}mm`,
                          flexShrink: 0,
                        }}
                      />

                      {/* Ref No & Date Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold">
                        <span>Ref No.: {refNo || 'DRAFT'}</span>
                        <span>Date: {date}</span>
                      </div>

                      {/* To Address Block */}
                      <div className="flex flex-col gap-1.5 text-sm">
                        <span className="font-bold">To,</span>
                        <input
                          type="text"
                          value={draftDoc.recipientDesignation}
                          onChange={(e) => {
                            setDraftDoc((d) => ({ ...d, recipientDesignation: e.target.value }));
                            setToParty(e.target.value);
                          }}
                          placeholder="Recipient Designation"
                          className="font-bold bg-slate-50/70 border border-slate-200 focus:border-accent rounded px-2.5 py-1 focus:outline-none"
                        />
                        <textarea
                          rows={2}
                          value={draftDoc.recipientAddress}
                          onChange={(e) =>
                            setDraftDoc((d) => ({ ...d, recipientAddress: e.target.value }))
                          }
                          placeholder="Department / Office Address..."
                          className="text-sm bg-slate-50/70 border border-slate-200 focus:border-accent rounded px-2.5 py-1 focus:outline-none resize-y"
                        />
                      </div>

                      {/* Subject & Ref */}
                      <div className="flex flex-col gap-2 text-sm">
                        <label className="flex items-start gap-2">
                          <span className="font-bold pt-1 shrink-0">Subject:</span>
                          <input
                            type="text"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder="Enter formal letter subject..."
                            className="flex-1 font-bold bg-slate-50/70 border border-slate-200 focus:border-accent rounded px-2.5 py-1 focus:outline-none"
                          />
                        </label>
                        {letterReference && (
                          <p className="text-xs sm:text-sm text-slate-700">
                            <strong>Ref.:</strong> {letterReference}
                          </p>
                        )}
                      </div>

                      {/* Salutation */}
                      <input
                        type="text"
                        value={draftDoc.salutation}
                        onChange={(e) =>
                          setDraftDoc((d) => ({ ...d, salutation: e.target.value }))
                        }
                        className="text-sm bg-slate-50/70 border border-slate-200 focus:border-accent rounded px-2.5 py-1 w-64 focus:outline-none"
                      />

                      {/* Body Content with live alignment */}
                      <textarea
                        ref={bodyTextareaRef}
                        rows={10}
                        value={draftDoc.bodyText}
                        onChange={(e) =>
                          setDraftDoc((d) => ({ ...d, bodyText: e.target.value }))
                        }
                        placeholder="Type the complete letter text here. Use 'Insert Table' above to place a table tag like [[TABLE:1]] anywhere in your letter..."
                        style={{ textAlign: activeBodyAlign }}
                        className="w-full text-sm leading-relaxed bg-slate-50/70 border border-slate-200 focus:border-accent rounded px-3 py-2.5 focus:outline-none resize-y min-h-[200px]"
                      />

                      {/* Embedded Interactive Tables Editor */}
                      {(draftDoc.tables?.length || 0) > 0 && (
                        <div className="flex flex-col gap-3 rounded border border-slate-300 bg-slate-50/70 p-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#001F34]">
                              Inserted Letter Tables ({draftDoc.tables?.length})
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">
                              Keep [[TABLE:1]], [[TABLE:2]] in letter text to control position
                            </span>
                          </div>
                          {draftDoc.tables?.map((tbl, tIdx) => (
                            <div
                              key={tbl.id}
                              className="rounded border border-slate-300 bg-white p-2.5 flex flex-col gap-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                                  <span className="px-1.5 py-0.5 rounded bg-slate-200 font-mono text-[10px] font-bold text-slate-700">
                                    [[TABLE:{tIdx + 1}]]
                                  </span>
                                  <input
                                    type="text"
                                    value={tbl.title || ''}
                                    onChange={(e) =>
                                      updateTableField(tIdx, (prev) => ({
                                        ...prev,
                                        title: e.target.value,
                                      }))
                                    }
                                    placeholder={`Table ${tIdx + 1} Title (optional)`}
                                    className="flex-1 text-xs font-bold border border-slate-200 rounded px-2 py-0.5 focus:border-accent focus:outline-none"
                                  />
                                </div>
                                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateTableField(tIdx, (prev) => ({
                                        ...prev,
                                        rows: [
                                          ...prev.rows,
                                          Array.from({ length: prev.headers.length }, () => ''),
                                        ],
                                      }))
                                    }
                                    className="px-2 py-0.5 rounded border border-slate-300 bg-slate-50 font-semibold hover:bg-slate-100"
                                  >
                                    + Row
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateTableField(tIdx, (prev) => {
                                        if (prev.headers.length >= 10) return prev;
                                        return {
                                          ...prev,
                                          headers: [...prev.headers, `Col ${prev.headers.length + 1}`],
                                          rows: prev.rows.map((r) => [...r, '']),
                                        };
                                      })
                                    }
                                    className="px-2 py-0.5 rounded border border-slate-300 bg-slate-50 font-semibold hover:bg-slate-100"
                                  >
                                    + Col
                                  </button>
                                  {tbl.headers.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateTableField(tIdx, (prev) => ({
                                          ...prev,
                                          headers: prev.headers.slice(0, -1),
                                          rows: prev.rows.map((r) => r.slice(0, -1)),
                                        }))
                                      }
                                      className="px-2 py-0.5 rounded border border-slate-300 bg-slate-50 font-semibold hover:bg-slate-100"
                                    >
                                      - Col
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveTable(tIdx)}
                                    className="px-2 py-0.5 rounded border border-red-200 text-red-700 font-semibold hover:bg-red-50"
                                  >
                                    Delete Table
                                  </button>
                                </div>
                              </div>

                              <div className="overflow-x-auto">
                                <table className="w-full border-collapse text-xs">
                                  <thead>
                                    <tr>
                                      {tbl.headers.map((h, cIdx) => (
                                        <th
                                          key={cIdx}
                                          className="border border-slate-300 bg-slate-100 p-1 min-w-[90px]"
                                        >
                                          <input
                                            type="text"
                                            value={h}
                                            onChange={(e) =>
                                              updateTableField(tIdx, (prev) => {
                                                const nextH = [...prev.headers];
                                                nextH[cIdx] = e.target.value;
                                                return { ...prev, headers: nextH };
                                              })
                                            }
                                            className="w-full bg-transparent font-bold text-slate-900 px-1 py-0.5 focus:outline-none focus:bg-white rounded"
                                          />
                                        </th>
                                      ))}
                                      <th className="border border-slate-300 bg-slate-100 w-7" />
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {tbl.rows.map((row, rIdx) => (
                                      <tr key={rIdx}>
                                        {tbl.headers.map((_, cIdx) => (
                                          <td key={cIdx} className="border border-slate-300 p-1">
                                            <input
                                              type="text"
                                              value={row[cIdx] ?? ''}
                                              onChange={(e) =>
                                                updateTableField(tIdx, (prev) => {
                                                  const nextRows = prev.rows.map((rr, idx) =>
                                                    idx === rIdx
                                                      ? rr.map((cell, ci) =>
                                                          ci === cIdx ? e.target.value : cell
                                                        )
                                                      : rr
                                                  );
                                                  return { ...prev, rows: nextRows };
                                                })
                                              }
                                              placeholder="Cell..."
                                              className="w-full bg-transparent text-slate-800 px-1 py-0.5 focus:outline-none focus:bg-slate-50 rounded"
                                            />
                                          </td>
                                        ))}
                                        <td className="border border-slate-300 p-0.5 text-center">
                                          <button
                                            type="button"
                                            title="Remove row"
                                            onClick={() =>
                                              updateTableField(tIdx, (prev) => ({
                                                ...prev,
                                                rows:
                                                  prev.rows.length > 1
                                                    ? prev.rows.filter((_, idx) => idx !== rIdx)
                                                    : prev.rows,
                                              }))
                                            }
                                            className="text-slate-400 hover:text-red-600 p-0.5"
                                          >
                                            <span className="material-symbols-outlined text-[14px]">delete</span>
                                          </button>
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

                      {/* Enclosures */}
                      <label className="flex flex-col gap-1 text-xs">
                        <span className="font-bold text-slate-700">Enclosures (Optional)</span>
                        <input
                          type="text"
                          value={draftDoc.enclosures}
                          onChange={(e) =>
                            setDraftDoc((d) => ({ ...d, enclosures: e.target.value }))
                          }
                          placeholder="e.g. 1. Site Measurement Sheet · 2. Joint Inspection Report"
                          className="text-xs sm:text-sm bg-slate-50/70 border border-slate-200 focus:border-accent rounded px-2.5 py-1.5 focus:outline-none"
                        />
                      </label>

                      {/* Signatory & CC Block */}
                      <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                        <label className="flex flex-col gap-1 text-xs">
                          <span className="font-bold text-slate-700">Copy to (CC)</span>
                          <textarea
                            rows={2}
                            value={draftDoc.ccList}
                            onChange={(e) =>
                              setDraftDoc((d) => ({ ...d, ccList: e.target.value }))
                            }
                            className="text-xs bg-slate-50/70 border border-slate-200 focus:border-accent rounded px-2.5 py-1.5 focus:outline-none"
                          />
                        </label>
                        <div className="flex flex-col items-end gap-1.5 text-right text-xs">
                          <span className="text-slate-700">Yours faithfully,</span>
                          <span className="font-bold text-slate-900">
                            For {fromParty || 'CMR Infrastructure'}
                          </span>
                          <input
                            type="text"
                            value={draftDoc.signatoryName}
                            onChange={(e) =>
                              setDraftDoc((d) => ({ ...d, signatoryName: e.target.value }))
                            }
                            placeholder="Signatory Name"
                            className="w-56 text-right font-bold bg-slate-50/70 border border-slate-200 focus:border-accent rounded px-2 py-1 mt-3 focus:outline-none"
                          />
                          <input
                            type="text"
                            value={draftDoc.signatoryDesignation}
                            onChange={(e) =>
                              setDraftDoc((d) => ({ ...d, signatoryDesignation: e.target.value }))
                            }
                            placeholder="Designation"
                            className="w-56 text-right bg-slate-50/70 border border-slate-200 focus:border-accent rounded px-2 py-1 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              /* INWARD RECEIPT FORM */
              <form onSubmit={handleSaveInwardEntry} className="p-5 flex flex-col gap-3 text-xs overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-bold">Letter No. *</span>
                    <input
                      type="text"
                      value={refNo}
                      onChange={(e) => setRefNo(e.target.value)}
                      required
                      className="rounded border border-light-outline-variant px-2.5 py-2 font-mono"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-bold">Date *</span>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      required
                      className="rounded border border-light-outline-variant px-2.5 py-2"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-bold">Category</span>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as ProjectCorrespondenceItem['category'])}
                      className="rounded border border-light-outline-variant px-2.5 py-2"
                    >
                      <option value="Technical">Technical</option>
                      <option value="Billing">Billing</option>
                      <option value="Hindrance">Hindrance</option>
                      <option value="Permission / NOC">Permission / NOC</option>
                      <option value="Contract / Extension">Contract / Extension</option>
                      <option value="General">General</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-bold">From *</span>
                    <input
                      type="text"
                      value={fromParty}
                      onChange={(e) => setFromParty(e.target.value)}
                      required
                      className="rounded border border-light-outline-variant px-3 py-2"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-bold">To *</span>
                    <input
                      type="text"
                      value={toParty}
                      onChange={(e) => setToParty(e.target.value)}
                      required
                      className="rounded border border-light-outline-variant px-3 py-2"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-bold">Subject *</span>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    required
                    className="rounded border border-light-outline-variant px-3 py-2"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-bold">Letter Reference</span>
                    <input
                      type="text"
                      value={letterReference}
                      onChange={(e) => setLetterReference(e.target.value)}
                      placeholder="Previous ref / notice no."
                      className="rounded border border-light-outline-variant px-3 py-2"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-bold">Status</span>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as ProjectCorrespondenceStatus)}
                      className="rounded border border-light-outline-variant px-3 py-2"
                    >
                      <option value="Action Pending">Action Pending</option>
                      <option value="Replied">Replied</option>
                      <option value="Closed">Closed</option>
                      <option value="For Record">For Record</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-bold">Sender Email</span>
                    <input
                      type="email"
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      placeholder="sender@domain.com"
                      className="rounded border border-light-outline-variant px-3 py-2"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-bold">E-mail Link (https://... or mailto:...)</span>
                    <input
                      type="text"
                      value={emailLink}
                      onChange={(e) => setEmailLink(e.target.value)}
                      className="rounded border border-light-outline-variant px-3 py-2"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-bold">Remarks</span>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="rounded border border-light-outline-variant px-3 py-2"
                  />
                </label>

                <div className="pt-3 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center rounded border border-light-outline-variant bg-light-surface-container-low p-0.5">
                    <button
                      type="button"
                      disabled={!historyCounts.canUndo}
                      onClick={handleComposerUndo}
                      title="Undo (Ctrl+Z)"
                      className="px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="material-symbols-outlined text-[15px]">undo</span>
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      disabled={!historyCounts.canRedo}
                      onClick={handleComposerRedo}
                      title="Redo (Ctrl+Y)"
                      className="px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <span className="material-symbols-outlined text-[15px]">redo</span>
                      <span>Redo</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setComposerOpen(false)}
                      className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save Inward Letter'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Update Row Status / Letter Reference / Email Link */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveEdit} className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Update Correspondence · {editing.refNo}</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <p className="font-semibold text-light-on-surface">{editing.subject}</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Status</span>
                  <select value={editStatus} onChange={(e) => setEditStatus(e.target.value as ProjectCorrespondenceStatus)} className="rounded border border-light-outline-variant px-3 py-2">
                    <option value="Action Pending">Action Pending</option>
                    <option value="Replied">Replied</option>
                    <option value="Closed">Closed</option>
                    <option value="For Record">For Record</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Letter Reference</span>
                  <input type="text" value={editLetterReference} onChange={(e) => setEditLetterReference(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Recipient / Sender Email</span>
                <input type="email" value={editRecipientEmail} onChange={(e) => setEditRecipientEmail(e.target.value)} placeholder="name@domain.com" className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold">E-mail Link (https://... or mailto:...)</span>
                <input type="text" value={editEmailLink} onChange={(e) => setEditEmailLink(e.target.value)} placeholder="https://... or mailto:..." className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Remarks</span>
                <input type="text" value={editRemarks} onChange={(e) => setEditRemarks(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Final Signed & Sealed PDF Viewer + Attach to Email */}
      {viewerItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-5">
          <div className="w-full max-w-5xl h-[90vh] rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl overflow-hidden flex flex-col">
            <div className="px-4 sm:px-5 py-3 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="font-headline text-sm font-bold text-light-on-surface truncate">
                  Final Signed Copy · {viewerItem.refNo}
                </h3>
                <p className="text-[11px] text-light-on-surface-variant truncate">
                  {viewerFileName || viewerItem.finalPdfFileName || 'Signed PDF'} · {viewerItem.subject}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={viewerReplaceUploadRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f && viewerItem) await handleUploadSignedPdfForItem(viewerItem, f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleDownloadFinalPdfItem(viewerItem)}
                  className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-xs font-bold text-light-primary hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[15px]">download</span>
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => viewerReplaceUploadRef.current?.click()}
                  className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-xs font-bold text-light-on-surface hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[15px]">upload_file</span>
                  <span>Replace PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleAttachToEmail(viewerItem)}
                  className="px-3.5 py-1.5 rounded bg-accent text-on-accent text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[15px]">attach_email</span>
                  <span>Attach to Email</span>
                </button>
                <button
                  type="button"
                  onClick={closeViewer}
                  className="p-1.5 rounded hover:bg-light-surface-container"
                  aria-label="Close PDF viewer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 flex items-center justify-center overflow-hidden">
              {viewerLoading ? (
                <p className="text-xs font-semibold text-light-on-surface-variant">
                  Loading Signed PDF Document...
                </p>
              ) : viewerError ? (
                <div className="p-6 text-center text-xs text-critical font-semibold">
                  {viewerError}
                </div>
              ) : viewerBlobUrl ? (
                <iframe
                  src={viewerBlobUrl}
                  title={`Final Copy ${viewerItem.refNo}`}
                  className="w-full h-full border-0 bg-white"
                />
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* DEDICATED PRINT PORTAL FOR DIRECT SYSTEM / DEVICE PRINTER OUTPUT */}
      {showPrintPortal &&
        createPortal(
          <div
            id="correspondence-print-portal"
            className="hidden print:block bg-white text-black"
            style={{
              fontFamily: draftDoc.fontFamily || 'Times New Roman',
              fontSize: `${draftDoc.fontSizePt || 12}pt`,
              lineHeight: 1.55,
            }}
          >
            <style>{`@page { size: ${activePageSize} ${activeOrientation}; margin: 14mm; }`}</style>

            {draftDoc.letterhead && draftDoc.letterhead.trim() ? (
              <div style={{ textAlign: 'center', borderBottom: '2px solid #001F34', paddingBottom: '10px', marginBottom: '18px' }}>
                <h1 style={{ fontSize: '15pt', fontWeight: 700, color: '#001F34', margin: 0 }}>
                  {draftDoc.letterhead}
                </h1>
                {draftDoc.letterSubhead && (
                  <p style={{ fontSize: '9.5pt', color: '#42474D', margin: '4px 0 0 0' }}>
                    {draftDoc.letterSubhead}
                  </p>
                )}
              </div>
            ) : (
              /* Reserved blank space on first page for pre-printed letterhead — 50.8mm = 2 inches total from top */
              <div style={{ height: `${Math.max(0, (activeLhSpaceMm === 51 ? 50.8 : activeLhSpaceMm) - 14)}mm` }} />
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: '14px', fontSize: '10.5pt' }}>
              <span>Ref No.: {refNo || sanitizeFileToken(contextInfo.code)}</span>
              <span>Date: {date}</span>
            </div>
            {fromParty && (
              <p style={{ margin: '0 0 10px 0', fontSize: '10pt', color: '#42474D' }}>
                <strong>From:</strong> {fromParty}
              </p>
            )}
            <div style={{ marginBottom: '14px' }}>
              <div><strong>To,</strong></div>
              <div><strong>{draftDoc.recipientDesignation || toParty}</strong></div>
              {draftDoc.recipientAddress && (
                <div style={{ whiteSpace: 'pre-line' }}>{draftDoc.recipientAddress}</div>
              )}
            </div>
            <div style={{ fontWeight: 700, margin: '10px 0 6px 0' }}>
              Subject: {subject}
            </div>
            {letterReference && (
              <div style={{ marginBottom: '10px' }}>
                <strong>Ref.:</strong> {letterReference}
              </div>
            )}
            <p style={{ margin: '10px 0' }}>{draftDoc.salutation}</p>

            <div style={{ marginBottom: '18px' }}>
              {splitBodySegments(draftDoc.bodyText || '', draftDoc.tables || []).map((seg, sIdx) => {
                if (seg.type === 'blank') {
                  return <div key={sIdx} style={{ height: '8px' }} />;
                }
                if (seg.type === 'table') {
                  return (
                    <div key={sIdx} style={{ margin: '10px 0 14px 0', breakInside: 'avoid' }}>
                      {seg.table.title && (
                        <p style={{ fontWeight: 700, margin: '0 0 4px 0', fontSize: '10.5pt', color: '#001F34' }}>
                          {seg.table.title}
                        </p>
                      )}
                      <table
                        style={{
                          width: '100%',
                          borderCollapse: 'collapse',
                          fontSize: '10pt',
                          textAlign: 'left',
                        }}
                      >
                        <thead>
                          <tr>
                            {seg.table.headers.map((h, cIdx) => (
                              <th
                                key={cIdx}
                                style={{
                                  border: '1px solid #94A3B8',
                                  backgroundColor: '#F1F5F9',
                                  padding: '5px 7px',
                                  fontWeight: 700,
                                }}
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {seg.table.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {seg.table.headers.map((_, cIdx) => (
                                <td
                                  key={cIdx}
                                  style={{
                                    border: '1px solid #CBD5E1',
                                    padding: '5px 7px',
                                    verticalAlign: 'top',
                                  }}
                                >
                                  {row[cIdx] ?? ''}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }
                return (
                  <p key={sIdx} style={{ margin: '0 0 8px 0', textAlign: activeBodyAlign }}>
                    {seg.text}
                  </p>
                );
              })}
            </div>

            {draftDoc.enclosures && (
              <p style={{ margin: '10px 0' }}>
                <strong>Enclosures:</strong> {draftDoc.enclosures}
              </p>
            )}
            <div style={{ textAlign: 'right', marginTop: '34px' }}>
              <div>Yours faithfully,</div>
              <div style={{ fontWeight: 700 }}>For {fromParty || 'CMR Infrastructure'}</div>
              <div style={{ height: '44px' }} />
              <div style={{ fontWeight: 700 }}>{draftDoc.signatoryName}</div>
              <div>{draftDoc.signatoryDesignation}</div>
            </div>
            {draftDoc.ccList && (
              <div style={{ marginTop: '24px', fontSize: '10pt', whiteSpace: 'pre-line' }}>
                <strong>Copy to for kind information:</strong>
                {'\n'}
                {draftDoc.ccList}
              </div>
            )}
          </div>,
          document.body
        )}
    </section>
  );
};

export const CorrespondencesPanel: React.FC<{
  ps: ProjectSiteData;
  q: string;
  actorName: string;
  updateProjectSite: UpdateProjectSiteFn;
  uploadProjectCorrespondencePdf: UploadCorrespondencePdfFn;
  fetchProjectCorrespondencePdfBlob: FetchCorrespondencePdfBlobFn;
  showToast: (msg: string) => void;
}> = ({
  ps,
  q,
  actorName,
  updateProjectSite,
  uploadProjectCorrespondencePdf,
  fetchProjectCorrespondencePdfBlob,
  showToast,
}) => {
  const items = ps.correspondences ?? [];
  return (
    <SharedCorrespondencesWorkspace
      contextInfo={ps.info}
      items={items}
      q={q}
      actorName={actorName}
      registerTitlePrefix="Project Correspondences"
      onSaveCorrespondence={async (payload, successMsg) => {
        const corId = typeof payload.correspondenceId === 'string' ? payload.correspondenceId : '';
        const res = await updateProjectSite({ ...payload, projectId: ps.info.id }, successMsg);
        if (!res.ok) return { ok: false, error: res.error };
        const updatedProject = res.projectSites?.find((p) => p.info.id === ps.info.id);
        const saved =
          (corId
            ? updatedProject?.correspondences?.find((c) => c.id === corId)
            : updatedProject?.correspondences?.[0]) || undefined;
        return { ok: true, saved };
      }}
      onUpdateCorrespondence={async (correspondenceId, payload, successMsg) => {
        const res = await updateProjectSite(
          {
            ...payload,
            projectId: ps.info.id,
            action: 'update-correspondence',
            correspondenceId,
          },
          successMsg
        );
        return { ok: res.ok, error: res.error };
      }}
      onDeleteCorrespondence={async (correspondenceId, successMsg) => {
        const res = await updateProjectSite(
          {
            projectId: ps.info.id,
            action: 'delete-correspondence',
            correspondenceId,
          },
          successMsg
        );
        return { ok: res.ok, error: res.error };
      }}
      onUploadSignedPdf={(correspondenceId, file) =>
        uploadProjectCorrespondencePdf({
          projectId: ps.info.id,
          correspondenceId,
          file,
        })
      }
      onFetchPdfBlob={(correspondenceId) =>
        fetchProjectCorrespondencePdfBlob(ps.info.id, correspondenceId)
      }
      showToast={showToast}
    />
  );
};

// =========================================================
// 5. AGREEMENT & CONTRACT + TRANSFER TO O&M PHASE PANEL
// =========================================================
export const AgreementAndOmHandoverPanel: React.FC<{
  ps: ProjectSiteData;
  q: string;
  actorName: string;
  updateProjectSite: UpdateProjectSiteFn;
  onOpenTransferModal: () => void;
  onOpenTransferredOmSite: (siteId: string) => void;
}> = ({ ps, q, actorName, updateProjectSite, onOpenTransferModal, onOpenTransferredOmSite }) => {
  const details: ProjectAgreementDetails = ps.agreementDetails || {
    agreementNo: ps.info.contractNo,
    signingDate: ps.info.startDate,
    workOrderNo: ps.info.contractNo,
    workOrderDate: ps.info.startDate,
    originalCompletionDate: ps.info.targetCompletionDate,
    defectLiabilityMonths: 12,
    omPeriodYears: 10,
    pbgAmountInr: 0,
    pbgBankAndRef: '—',
    pbgValidTill: '—',
    carPolicyNo: '—',
    carValidTill: '—',
    labourLicenseNo: '—',
    labourLicenseValidTill: '—',
    escalationClause: 'As per Agreement',
  };
  const records = ps.agreementRecords ?? [];

  const [editDetailsOpen, setEditDetailsOpen] = useState(false);
  const [formDetails, setFormDetails] = useState<ProjectAgreementDetails>(details);
  const [addRecordOpen, setAddRecordOpen] = useState(false);
  const [recRefNo, setRecRefNo] = useState('');
  const [recType, setRecType] = useState<ProjectAgreementRecordType>('Contract Clause');
  const [recTitle, setRecTitle] = useState('');
  const [recDate, setRecDate] = useState(new Date().toISOString().slice(0, 10));
  const [recValidTill, setRecValidTill] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recStatus, setRecStatus] = useState<ProjectAgreementRecordStatus>('Active');
  const [recRemarks, setRecRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const filteredRecords = useMemo(
    () =>
      records.filter(
        (r) =>
          !q ||
          r.refNo.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.type.toLowerCase().includes(q)
      ),
    [records, q]
  );

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'update-agreement-details',
        ...formDetails,
      },
      'Agreement details updated.'
    );
    setSaving(false);
    if (res.ok) setEditDetailsOpen(false);
  };

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recRefNo.trim() || !recTitle.trim()) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'add-agreement-record',
        refNo: recRefNo.trim(),
        type: recType,
        title: recTitle.trim(),
        issueDate: recDate,
        validTill: recValidTill.trim(),
        amountInr: recAmount ? Number(recAmount) : undefined,
        status: recStatus,
        remarks: recRemarks.trim(),
      },
      'Agreement record added.'
    );
    setSaving(false);
    if (res.ok) {
      setAddRecordOpen(false);
      setRecRefNo('');
      setRecTitle('');
      setRecValidTill('');
      setRecAmount('');
      setRecRemarks('');
    }
  };

  const handleMarkComplete = async () => {
    await updateProjectSite(
      { projectId: ps.info.id, action: 'mark-project-complete' },
      `${ps.info.code} marked Completed (100%). Ready for Transfer to O&M Phase.`
    );
  };

  const handleExport = () => {
    downloadFormattedXlsx(
      `${ps.info.code}_Agreement_Register`,
      'Agreement_Contract',
      ['Ref No', 'Type', 'Title / Clause', 'Issue Date', 'Valid Till', 'Amount (INR)', 'Status', 'Remarks'],
      records.map((r) => [
        r.refNo,
        r.type,
        r.title,
        r.issueDate,
        r.validTill || '—',
        r.amountInr ?? '—',
        r.status,
        r.remarks || '',
      ]),
      {
        reportTitle: `Agreement & Contract Register — ${ps.info.name}`,
        siteScope: `${details.agreementNo} · WO ${details.workOrderNo}`,
        dateRange: `Completion: ${details.revisedCompletionDate || details.originalCompletionDate}`,
        generatedBy: actorName,
      }
    );
  };

  return (
    <section className="flex flex-col gap-6">
      {/* Project Completion & Transfer to O&M Phase Card */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-light-primary">
            Project Completion &amp; O&amp;M Handover Workflow
          </p>
          {ps.info.transferredToOm && ps.info.transferredOmSiteId ? (
            <>
              <h2 className="font-headline text-base font-bold text-success mt-1">
                Transferred to O&amp;M Phase · {ps.info.transferredOmSiteName} ({ps.info.transferredOmSiteId})
              </h2>
              <p className="text-xs text-light-on-surface-variant mt-1">
                Transferred on {ps.info.transferredAt} by {ps.info.transferredBy}
                {ps.info.completionCertificateNo ? ` · Completion Cert: ${ps.info.completionCertificateNo}` : ''}
              </p>
              {ps.info.handoverRemarks && (
                <p className="text-xs text-light-on-surface mt-1">{ps.info.handoverRemarks}</p>
              )}
            </>
          ) : (
            <>
              <h2 className="font-headline text-base font-bold text-light-on-surface mt-1">
                Status: {ps.info.status} · Physical Progress {ps.info.physicalProgressPct.toFixed(1)}%
              </h2>
              <p className="text-xs text-light-on-surface-variant mt-1">
                Once project execution &amp; trial run are complete, transfer this site directly into the live Operation &amp; Maintenance (O&amp;M) Portal.
              </p>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {ps.info.transferredToOm && ps.info.transferredOmSiteId ? (
            <button
              type="button"
              onClick={() => onOpenTransferredOmSite(ps.info.transferredOmSiteId!)}
              className="px-4 py-2 rounded bg-accent text-on-accent text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]">water_drop</span>
              <span>Open in O&amp;M Portal</span>
            </button>
          ) : (
            <>
              {ps.info.status !== 'Completed' && (
                <button
                  type="button"
                  onClick={handleMarkComplete}
                  className="px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-on-surface hover:bg-light-surface-container whitespace-nowrap"
                >
                  Mark Project Complete (100%)
                </button>
              )}
              <button
                type="button"
                onClick={onOpenTransferModal}
                className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[16px]">swap_horiz</span>
                <span>Transfer to O&amp;M Phase</span>
              </button>
            </>
          )}
        </div>
      </section>

      {/* Agreement Master Summary */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-base font-bold text-light-on-surface">
              Agreement &amp; Contract Master · {details.agreementNo}
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Work Order, PBG Security, CAR Insurance, Labour License &amp; Defect Liability / O&amp;M Period terms.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFormDetails(details);
              setEditDetailsOpen(true);
            }}
            className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold hover:bg-light-surface-container whitespace-nowrap"
          >
            Edit Agreement Terms
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-light-outline-variant text-xs">
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Agreement No &amp; Signing Date</p>
            <p className="font-mono font-bold text-light-primary mt-0.5">{details.agreementNo}</p>
            <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">{details.signingDate}</p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Work Order No &amp; Date</p>
            <p className="font-mono font-bold text-light-on-surface mt-0.5">{details.workOrderNo}</p>
            <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">{details.workOrderDate}</p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Completion Schedule (Orig / Rev)</p>
            <p className="font-mono font-bold text-light-on-surface tabular-nums mt-0.5">
              {details.originalCompletionDate}
            </p>
            <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
              Revised: {details.revisedCompletionDate || details.originalCompletionDate}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">DLP &amp; Post-Completion O&amp;M</p>
            <p className="font-mono font-bold text-light-primary tabular-nums mt-0.5">
              {details.defectLiabilityMonths} Months DLP · {details.omPeriodYears} Yrs O&amp;M
            </p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Performance BG (PBG)</p>
            <p className="font-mono font-bold text-light-on-surface tabular-nums mt-0.5">
              {formatInrCrore(details.pbgAmountInr)}
            </p>
            <p className="text-[11px] text-light-on-surface-variant">
              {details.pbgBankAndRef} · Valid {details.pbgValidTill}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">CAR Insurance Policy</p>
            <p className="font-mono font-bold text-light-on-surface mt-0.5">{details.carPolicyNo}</p>
            <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
              Valid till {details.carValidTill}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Labour License (CLRA)</p>
            <p className="font-mono font-bold text-light-on-surface mt-0.5">{details.labourLicenseNo}</p>
            <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
              Valid till {details.labourLicenseValidTill}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-light-on-surface-variant">Price Variation / Escalation</p>
            <p className="text-light-on-surface font-semibold mt-0.5">{details.escalationClause}</p>
          </div>
        </div>
      </section>

      {/* Agreement Clauses / Guarantees / EOT Table */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-base font-bold text-light-on-surface">
              Agreement Guarantees, Policies, Clauses &amp; EOT Register
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Track PBG validity, insurance renewals, EOT amendments, and contractual handover conditions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-xs font-bold text-light-on-surface hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">download</span>
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => setAddRecordOpen(true)}
              className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[15px]">add</span>
              <span>Add Agreement Record</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                <th className="py-3 px-4 font-bold">Ref No</th>
                <th className="py-3 px-4 font-bold">Type</th>
                <th className="py-3 px-4 font-bold">Title / Clause Description</th>
                <th className="py-3 px-4 font-bold">Issue / Valid Till</th>
                <th className="py-3 px-4 font-bold text-right">Amount (₹)</th>
                <th className="py-3 px-4 font-bold">Status</th>
                <th className="py-3 px-4 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredRecords.map((r) => (
                <tr key={r.id} className="hover:bg-light-surface-container-low/40">
                  <td className="py-3 px-4 align-top font-mono font-bold text-light-primary whitespace-nowrap">
                    {r.refNo}
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap font-semibold text-light-on-surface-variant">
                    {r.type}
                  </td>
                  <td className="py-3 px-4 align-top max-w-md">
                    <p className="font-semibold text-light-on-surface">{r.title}</p>
                    {r.remarks && <p className="text-[11px] text-light-on-surface-variant mt-0.5">{r.remarks}</p>}
                  </td>
                  <td className="py-3 px-4 align-top font-mono text-[11px] tabular-nums whitespace-nowrap">
                    <p>{r.issueDate}</p>
                    {r.validTill && <p className="text-light-on-surface-variant">Valid: {r.validTill}</p>}
                  </td>
                  <td className="py-3 px-4 align-top text-right font-mono font-bold tabular-nums whitespace-nowrap">
                    {r.amountInr !== undefined ? formatInr(r.amountInr) : '—'}
                  </td>
                  <td className="py-3 px-4 align-top whitespace-nowrap">
                    <span
                      className={`font-bold ${
                        r.status === 'Active' || r.status === 'Valid' || r.status === 'Approved'
                          ? 'text-success'
                          : r.status === 'Expired'
                          ? 'text-critical'
                          : 'text-warning'
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        updateProjectSite(
                          { projectId: ps.info.id, action: 'delete-agreement-record', recordId: r.id },
                          `Removed agreement record ${r.refNo}.`
                        )
                      }
                      className="text-xs font-bold text-critical hover:underline"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editDetailsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSaveDetails} className="w-full max-w-xl rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Edit Agreement Details · {ps.info.code}</h3>
              <button type="button" onClick={() => setEditDetailsOpen(false)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Agreement No</span>
                  <input type="text" value={formDetails.agreementNo} onChange={(e) => setFormDetails({ ...formDetails, agreementNo: e.target.value })} className="rounded border border-light-outline-variant px-3 py-2" required />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Work Order No</span>
                  <input type="text" value={formDetails.workOrderNo} onChange={(e) => setFormDetails({ ...formDetails, workOrderNo: e.target.value })} className="rounded border border-light-outline-variant px-3 py-2" required />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Original Completion Date</span>
                  <input type="text" value={formDetails.originalCompletionDate} onChange={(e) => setFormDetails({ ...formDetails, originalCompletionDate: e.target.value })} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Revised / EOT Completion Date</span>
                  <input type="text" value={formDetails.revisedCompletionDate || ''} onChange={(e) => setFormDetails({ ...formDetails, revisedCompletionDate: e.target.value })} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">PBG Amount (₹)</span>
                  <input type="number" min="0" value={formDetails.pbgAmountInr} onChange={(e) => setFormDetails({ ...formDetails, pbgAmountInr: Number(e.target.value) || 0 })} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">PBG Valid Till</span>
                  <input type="text" value={formDetails.pbgValidTill} onChange={(e) => setFormDetails({ ...formDetails, pbgValidTill: e.target.value })} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">O&amp;M Period (Yrs)</span>
                  <input type="number" min="0" value={formDetails.omPeriodYears} onChange={(e) => setFormDetails({ ...formDetails, omPeriodYears: Number(e.target.value) || 0 })} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">PBG Bank &amp; Reference</span>
                <input type="text" value={formDetails.pbgBankAndRef} onChange={(e) => setFormDetails({ ...formDetails, pbgBankAndRef: e.target.value })} className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">CAR Policy No &amp; Validity</span>
                  <input type="text" value={formDetails.carPolicyNo} onChange={(e) => setFormDetails({ ...formDetails, carPolicyNo: e.target.value })} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">CAR Valid Till</span>
                  <input type="text" value={formDetails.carValidTill} onChange={(e) => setFormDetails({ ...formDetails, carValidTill: e.target.value })} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Escalation / Price Variation Clause</span>
                <input type="text" value={formDetails.escalationClause} onChange={(e) => setFormDetails({ ...formDetails, escalationClause: e.target.value })} className="rounded border border-light-outline-variant px-3 py-2" />
              </label>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setEditDetailsOpen(false)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                Save Agreement Terms
              </button>
            </div>
          </form>
        </div>
      )}

      {addRecordOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleAddRecord} className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
              <h3 className="font-headline text-sm font-bold">Add Agreement Record · {ps.info.code}</h3>
              <button type="button" onClick={() => setAddRecordOpen(false)} className="p-1 rounded hover:bg-light-surface-container">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Type</span>
                  <select value={recType} onChange={(e) => setRecType(e.target.value as ProjectAgreementRecordType)} className="rounded border border-light-outline-variant px-3 py-2">
                    <option value="Contract Clause">Contract Clause</option>
                    <option value="Bank Guarantee">Bank Guarantee</option>
                    <option value="Insurance Policy">Insurance Policy</option>
                    <option value="EOT / Amendment">EOT / Amendment</option>
                    <option value="Statutory License">Statutory License</option>
                    <option value="Milestone / Payment Term">Milestone / Payment Term</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Ref No</span>
                  <input type="text" value={recRefNo} onChange={(e) => setRecRefNo(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" required />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Title / Clause Summary</span>
                <input type="text" value={recTitle} onChange={(e) => setRecTitle(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" required />
              </label>
              <div className="grid grid-cols-3 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Issue Date</span>
                  <input type="date" value={recDate} onChange={(e) => setRecDate(e.target.value)} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Valid Till</span>
                  <input type="date" value={recValidTill} onChange={(e) => setRecValidTill(e.target.value)} className="rounded border border-light-outline-variant px-2.5 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Status</span>
                  <select value={recStatus} onChange={(e) => setRecStatus(e.target.value as ProjectAgreementRecordStatus)} className="rounded border border-light-outline-variant px-2 py-2">
                    <option value="Active">Active</option>
                    <option value="Valid">Valid</option>
                    <option value="Approved">Approved</option>
                    <option value="Expiring Soon">Expiring Soon</option>
                    <option value="Pending">Pending</option>
                    <option value="Expired">Expired</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Amount (₹ optional)</span>
                  <input type="number" min="0" value={recAmount} onChange={(e) => setRecAmount(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-bold">Remarks</span>
                  <input type="text" value={recRemarks} onChange={(e) => setRecRemarks(e.target.value)} className="rounded border border-light-outline-variant px-3 py-2" />
                </label>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
              <button type="button" onClick={() => setAddRecordOpen(false)} className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50">
                Save Record
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

// =========================================================
// 6. TRANSFER TO O&M PHASE MODAL
// =========================================================
export const TransferToOmModal: React.FC<{
  ps: ProjectSiteData;
  defaultIncharge: string;
  onClose: () => void;
  updateProjectSite: UpdateProjectSiteFn;
  onTransferred: () => void;
}> = ({ ps, defaultIncharge, onClose, updateProjectSite, onTransferred }) => {
  const defaultSiteName = ps.info.name.split(',')[0].trim().slice(0, 48) || ps.info.code;
  const [omSiteName, setOmSiteName] = useState(defaultSiteName);
  const [group, setGroup] = useState<'Independent' | 'Rewa'>('Independent');
  const [capMld, setCapMld] = useState(ps.info.id === 'PRJ-SEHORE-01' ? '50' : '25');
  const [incharge, setIncharge] = useState(ps.info.projectManager || defaultIncharge);
  const [ohtCount, setOhtCount] = useState(ps.info.id === 'PRJ-SEHORE-01' ? '22' : '9');
  const [pumpsCount, setPumpsCount] = useState('4');
  const [certNo, setCertNo] = useState(`CC/${ps.info.code}/2026`);
  const [handoverRemarks, setHandoverRemarks] = useState(
    'Project works & 90-day trial run completed. Handed over for O&M Phase operations.'
  );
  const [confirmed, setConfirmed] = useState(ps.info.status === 'Completed' || ps.info.physicalProgressPct >= 100);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmed || !omSiteName.trim()) return;
    setSaving(true);
    const res = await updateProjectSite(
      {
        projectId: ps.info.id,
        action: 'transfer-to-om',
        omSiteName: omSiteName.trim(),
        group,
        capMld: Number(capMld) || 10,
        incharge: incharge.trim(),
        ohtCount: Number(ohtCount) || 10,
        pumpsCount: Number(pumpsCount) || 4,
        completionCertificateNo: certNo.trim(),
        handoverRemarks: handoverRemarks.trim(),
      },
      `Site "${omSiteName.trim()}" transferred to O&M Phase!`
    );
    setSaving(false);
    if (res.ok) {
      onTransferred();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-5 py-3.5 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between">
          <div>
            <h3 className="font-headline text-sm font-bold text-light-on-surface">
              Project Completion &amp; Transfer to O&amp;M Phase
            </h3>
            <p className="text-[11px] text-light-on-surface-variant">{ps.info.code} · {ps.info.location}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-light-surface-container">
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-5 flex flex-col gap-3 text-xs overflow-y-auto">
          <div className="p-3 rounded border border-light-outline-variant bg-light-surface-container-low">
            <p className="font-bold text-light-on-surface">What happens when you transfer:</p>
            <p className="text-light-on-surface-variant mt-1">
              This project will be marked 100% Completed (Transferred to O&amp;M) and automatically created as a live operational site inside the Operation &amp; Maintenance (O&amp;M) Portal with OHTs, pumps, and biometric devices ready.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-bold">O&amp;M Site Name</span>
              <input
                type="text"
                value={omSiteName}
                onChange={(e) => setOmSiteName(e.target.value)}
                className="rounded border border-light-outline-variant px-3 py-2"
                required
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold">O&amp;M Cluster / Group</span>
              <select
                value={group}
                onChange={(e) => setGroup(e.target.value as 'Independent' | 'Rewa')}
                className="rounded border border-light-outline-variant px-3 py-2"
              >
                <option value="Independent">Independent</option>
                <option value="Rewa">Rewa</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-bold">WTP Capacity (MLD)</span>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={capMld}
                onChange={(e) => setCapMld(e.target.value)}
                className="rounded border border-light-outline-variant px-2.5 py-2"
                required
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold">Total OHTs</span>
              <input
                type="number"
                min="1"
                max="60"
                value={ohtCount}
                onChange={(e) => setOhtCount(e.target.value)}
                className="rounded border border-light-outline-variant px-2.5 py-2"
                required
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold">Total Pumps</span>
              <input
                type="number"
                min="1"
                max="16"
                value={pumpsCount}
                onChange={(e) => setPumpsCount(e.target.value)}
                className="rounded border border-light-outline-variant px-2.5 py-2"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-bold">Assigned Plant Incharge</span>
              <input
                type="text"
                value={incharge}
                onChange={(e) => setIncharge(e.target.value)}
                className="rounded border border-light-outline-variant px-3 py-2"
                required
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold">Completion Certificate No</span>
              <input
                type="text"
                value={certNo}
                onChange={(e) => setCertNo(e.target.value)}
                className="rounded border border-light-outline-variant px-3 py-2"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-bold">Handover Remarks</span>
            <input
              type="text"
              value={handoverRemarks}
              onChange={(e) => setHandoverRemarks(e.target.value)}
              className="rounded border border-light-outline-variant px-3 py-2"
            />
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded border border-light-outline-variant bg-light-surface-container-low cursor-pointer">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5"
              required
            />
            <span className="font-semibold text-light-on-surface">
              Confirm project works &amp; commissioning are complete (100%) and authorize transfer to the live O&amp;M Portal.
            </span>
          </label>
        </div>

        <div className="px-5 py-3 border-t border-light-outline-variant bg-light-surface-container-low flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!confirmed || saving}
            className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50"
          >
            {saving ? 'Transferring...' : 'Confirm & Transfer to O&M Phase'}
          </button>
        </div>
      </form>
    </div>
  );
};

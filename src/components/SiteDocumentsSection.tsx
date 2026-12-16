import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePortal } from '../context/PortalContext';
import {
  SiteDocument,
  SiteDocumentCategory,
  SiteDocumentPreviewPayload,
  SiteInfo,
} from '../types';

const DOCUMENT_CATEGORIES: SiteDocumentCategory[] = [
  'Work Order',
  'Drawing / Map',
  'WTP / Lab Report',
  'RA Bill / Agreement',
  'SCADA / Electrical',
  'Statutory / NOC',
  'O&M Checklist',
  'General',
];

const ACCEPTED_FILE_EXTENSIONS =
  '.pdf,.png,.jpg,.jpeg,.gif,.webp,.xlsx,.xls,.csv,.txt,.doc,.docx';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileBadgeMeta(ext: string): { label: string; badgeClass: string; icon: string } {
  const clean = ext.toLowerCase();
  if (clean === '.pdf') {
    return { label: 'PDF', badgeClass: 'bg-red-100 text-red-800 border-red-200', icon: 'picture_as_pdf' };
  }
  if (['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(clean)) {
    return { label: clean.slice(1).toUpperCase(), badgeClass: 'bg-purple-100 text-purple-800 border-purple-200', icon: 'image' };
  }
  if (['.xlsx', '.xls', '.csv'].includes(clean)) {
    return { label: clean.slice(1).toUpperCase(), badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: 'table_view' };
  }
  if (['.doc', '.docx'].includes(clean)) {
    return { label: clean.slice(1).toUpperCase(), badgeClass: 'bg-blue-100 text-blue-800 border-blue-200', icon: 'description' };
  }
  return { label: clean.slice(1).toUpperCase() || 'FILE', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200', icon: 'draft' };
}

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  for (const line of lines.slice(0, 250)) {
    if (!line.trim()) continue;
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    rows.push(cells);
  }
  return rows;
}

interface UploadModalProps {
  site: SiteInfo;
  onClose: () => void;
}

const SiteDocumentUploadModal: React.FC<UploadModalProps> = ({ site, onClose }) => {
  const { uploadSiteDocument } = usePortal();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SiteDocumentCategory>('General');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setErrorMsg(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size <= 0) {
      setErrorMsg('Document file cannot be empty.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      const noExt = file.name.replace(/\.[^.]+$/, '');
      setTitle(noExt);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Please choose a file to upload.');
      return;
    }
    setErrorMsg(null);
    setUploading(true);
    const res = await uploadSiteDocument(site.id, {
      file: selectedFile,
      title: title.trim() || undefined,
      category,
      notes: notes.trim() || undefined,
    });
    setUploading(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Upload failed.');
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-lg p-5 flex flex-col gap-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
          <div>
            <h3 className="font-headline text-base font-semibold text-light-on-surface">
              Upload Document — {site.name}
            </h3>
            <p className="text-[11px] text-light-on-surface-variant">
              Stored permanently inside {site.name} for future viewing &amp; download (no size limit)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-light-on-surface-variant hover:text-light-on-surface"
            aria-label="Close upload dialog"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <label className="block text-xs font-bold text-light-on-surface mb-1">
              Select File (PDF, Image, Excel, Word, CSV, TXT) *
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_FILE_EXTENSIONS}
              onChange={handleFileChange}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:font-bold file:bg-light-primary file:text-light-on-primary"
              required
            />
            {selectedFile && (
              <p className="text-[11px] text-light-on-surface-variant mt-1">
                Selected: <strong className="text-light-on-surface">{selectedFile.name}</strong> ({formatBytes(selectedFile.size)})
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-light-on-surface mb-1">
                Document Title
              </label>
              <input
                type="text"
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. WTP Pipe Layout / Work Order"
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-light-on-surface mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SiteDocumentCategory)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-semibold"
              >
                {DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-light-on-surface mb-1">
              Notes / Reference (Optional)
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any reference number, validity date, or remarks for future site teams..."
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
            />
          </div>

          {errorMsg && (
            <div className="rounded border border-critical/40 bg-critical-container px-3 py-2 text-xs font-semibold text-on-critical-container">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={onClose}
              disabled={uploading}
              className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-bold text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">upload_file</span>
              {uploading ? 'Uploading...' : 'Upload Document'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ViewerModalProps {
  doc: SiteDocument;
  onClose: () => void;
}

const SiteDocumentViewerModal: React.FC<ViewerModalProps> = ({ doc, onClose }) => {
  const { fetchSiteDocumentPreview, fetchSiteDocumentBlobUrl, downloadSiteDocument } = usePortal();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<SiteDocumentPreviewPayload | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [csvTableMode, setCsvTableMode] = useState(true);
  const [imageZoom, setImageZoom] = useState<'fit' | 'actual'>('fit');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let createdBlobUrl: string | null = null;

    const load = async () => {
      setLoading(true);
      setErrorMsg(null);
      setPreview(null);
      setBlobUrl(null);
      setActiveSheetIdx(0);

      const res = await fetchSiteDocumentPreview(doc.siteId, doc.id);
      if (cancelled) return;
      if (!res.ok) {
        setErrorMsg(res.error);
        setLoading(false);
        return;
      }
      setPreview(res.preview);

      if (res.preview.previewType === 'pdf' || res.preview.previewType === 'image') {
        const blobRes = await fetchSiteDocumentBlobUrl(doc.siteId, doc.id);
        if (cancelled) {
          if (blobRes.ok) URL.revokeObjectURL(blobRes.blobUrl);
          return;
        }
        if (!blobRes.ok) {
          setErrorMsg(blobRes.error);
          setLoading(false);
          return;
        }
        createdBlobUrl = blobRes.blobUrl;
        setBlobUrl(blobRes.blobUrl);
      }

      setLoading(false);
    };

    load();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [doc.id, doc.siteId, fetchSiteDocumentBlobUrl, fetchSiteDocumentPreview, onClose]);

  const handleDownload = async () => {
    setDownloading(true);
    await downloadSiteDocument(doc);
    setDownloading(false);
  };

  const badge = fileBadgeMeta(doc.fileExt);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 bg-light-surface-container-low border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 mt-0.5 ${badge.badgeClass}`}>
              {badge.label}
            </span>
            <div className="min-w-0">
              <h3 className="font-headline text-sm sm:text-base font-semibold text-light-on-surface truncate">
                {doc.title}
              </h3>
              <p className="text-[11px] text-light-on-surface-variant truncate">
                {doc.fileName} · {formatBytes(doc.fileSize)} · {doc.category} · Uploaded by {doc.uploadedByName} on {doc.uploadedAt}
              </p>
              {doc.notes && (
                <p className="text-[11px] text-light-primary mt-0.5">{doc.notes}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {preview?.previewType === 'image' && (
              <button
                type="button"
                onClick={() => setImageZoom((z) => (z === 'fit' ? 'actual' : 'fit'))}
                className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-xs font-bold text-light-on-surface hover:bg-light-surface-container-low"
              >
                {imageZoom === 'fit' ? 'Zoom 100%' : 'Fit Screen'}
              </button>
            )}
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              {downloading ? 'Downloading...' : 'Download'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 rounded border border-light-outline-variant text-xs font-bold text-light-on-surface-variant hover:bg-light-surface-container-low inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
              Close
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-4 bg-light-surface-container-low/40">
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-2 text-light-on-surface-variant">
              <span className="material-symbols-outlined animate-spin text-2xl">progress_activity</span>
              <p className="text-xs font-semibold">Loading document preview...</p>
            </div>
          ) : errorMsg ? (
            <div className="rounded border border-critical/40 bg-critical-container p-4 text-xs text-on-critical-container flex flex-col gap-3">
              <p className="font-semibold">{errorMsg}</p>
              <div>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  Download Instead
                </button>
              </div>
            </div>
          ) : preview?.previewType === 'pdf' && blobUrl ? (
            <div className="flex flex-col gap-2">
              <iframe
                title={doc.title}
                src={blobUrl}
                className="w-full h-[70vh] rounded border border-light-outline-variant bg-white"
              />
              <p className="text-[11px] text-light-on-surface-variant text-center">
                If your browser restricts embedded PDF viewing, click <strong>Download</strong> above to save and view the file.
              </p>
            </div>
          ) : preview?.previewType === 'image' && blobUrl ? (
            <div className="overflow-auto max-h-[72vh] flex items-center justify-center p-2 bg-white rounded border border-light-outline-variant">
              <img
                src={blobUrl}
                alt={doc.title}
                className={
                  imageZoom === 'fit'
                    ? 'max-h-[68vh] max-w-full object-contain'
                    : 'max-w-none'
                }
              />
            </div>
          ) : preview?.previewType === 'excel' ? (
            <div className="flex flex-col gap-3">
              {preview.sheets.length === 0 ? (
                <p className="text-xs text-light-on-surface-variant">This workbook has no readable sheets.</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {preview.sheets.map((sh, idx) => (
                      <button
                        key={sh.name}
                        type="button"
                        onClick={() => setActiveSheetIdx(idx)}
                        className={`px-3 py-1 rounded text-xs font-bold border ${
                          activeSheetIdx === idx
                            ? 'bg-light-primary text-light-on-primary border-light-primary'
                            : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:bg-light-surface-container-low'
                        }`}
                      >
                        {sh.name} ({sh.totalRows} rows)
                      </button>
                    ))}
                  </div>
                  {(() => {
                    const sheet = preview.sheets[activeSheetIdx] || preview.sheets[0];
                    if (!sheet || sheet.rows.length === 0) {
                      return <p className="text-xs text-light-on-surface-variant">Sheet is empty.</p>;
                    }
                    const maxCols = Math.max(1, ...sheet.rows.map((r) => r.length));
                    return (
                      <div className="border border-light-outline-variant rounded bg-white overflow-auto max-h-[64vh]">
                        <table className="w-full border-collapse text-xs">
                          <thead className="bg-light-surface-container-low sticky top-0">
                            <tr>
                              <th className="border border-light-outline-variant px-2 py-1 text-[10px] font-bold text-light-on-surface-variant w-10">
                                #
                              </th>
                              {Array.from({ length: maxCols }).map((_, cIdx) => (
                                <th
                                  key={cIdx}
                                  className="border border-light-outline-variant px-2.5 py-1.5 text-left font-bold text-light-on-surface whitespace-nowrap"
                                >
                                  {sheet.rows[0]?.[cIdx] || `Col ${cIdx + 1}`}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {sheet.rows.slice(1).map((row, rIdx) => (
                              <tr key={rIdx} className="hover:bg-light-surface-container-low/50">
                                <td className="border border-light-outline-variant px-2 py-1 text-[10px] text-light-on-surface-variant tabular-nums bg-light-surface-container-low/30">
                                  {rIdx + 2}
                                </td>
                                {Array.from({ length: maxCols }).map((_, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className="border border-light-outline-variant px-2.5 py-1 text-light-on-surface whitespace-nowrap"
                                  >
                                    {row[cIdx] ?? ''}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {sheet.truncated && (
                          <div className="px-3 py-2 text-[11px] bg-amber-50 text-amber-800 border-t border-amber-200 font-semibold">
                            Showing first 250 of {sheet.totalRows} rows in preview. Download the file for the complete workbook.
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          ) : preview?.previewType === 'text' ? (
            <div className="flex flex-col gap-2">
              {preview.isCsv && (
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-light-on-surface-variant font-semibold">
                    CSV Document Preview
                  </span>
                  <button
                    type="button"
                    onClick={() => setCsvTableMode((m) => !m)}
                    className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest text-xs font-bold text-light-primary"
                  >
                    {csvTableMode ? 'View Raw Text' : 'View as Table'}
                  </button>
                </div>
              )}
              {preview.isCsv && csvTableMode ? (
                <div className="border border-light-outline-variant rounded bg-white overflow-auto max-h-[66vh]">
                  {(() => {
                    const parsedRows = parseCsvLines(preview.textContent);
                    if (parsedRows.length === 0) {
                      return <p className="p-4 text-xs text-light-on-surface-variant">Empty CSV file.</p>;
                    }
                    const maxCols = Math.max(1, ...parsedRows.map((r) => r.length));
                    return (
                      <table className="w-full border-collapse text-xs">
                        <thead className="bg-light-surface-container-low sticky top-0">
                          <tr>
                            {Array.from({ length: maxCols }).map((_, idx) => (
                              <th
                                key={idx}
                                className="border border-light-outline-variant px-2.5 py-1.5 text-left font-bold whitespace-nowrap"
                              >
                                {parsedRows[0]?.[idx] || `Col ${idx + 1}`}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {parsedRows.slice(1).map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-light-surface-container-low/40">
                              {Array.from({ length: maxCols }).map((_, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="border border-light-outline-variant px-2.5 py-1 whitespace-nowrap"
                                >
                                  {row[cIdx] ?? ''}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    );
                  })()}
                </div>
              ) : (
                <pre className="p-4 rounded border border-light-outline-variant bg-white text-xs font-mono whitespace-pre-wrap break-words max-h-[68vh] overflow-auto text-light-on-surface">
                  {preview.textContent}
                </pre>
              )}
              {preview.truncated && (
                <p className="text-[11px] text-amber-800 font-semibold">
                  Preview truncated for large text file. Click Download for the full file.
                </p>
              )}
            </div>
          ) : (
            <div className="h-60 flex flex-col items-center justify-center gap-3 bg-white rounded border border-light-outline-variant p-6 text-center">
              <span className="material-symbols-outlined text-4xl text-light-primary">{badge.icon}</span>
              <div>
                <p className="text-sm font-semibold text-light-on-surface">{doc.fileName}</p>
                <p className="text-xs text-light-on-surface-variant mt-1 max-w-md">
                  {preview?.previewType === 'download-only'
                    ? preview.reason
                    : 'Click Download below to open this document on your device.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                {downloading ? 'Downloading...' : 'Download File'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const SiteDocumentsOverviewCard: React.FC<{
  site: SiteInfo;
  onOpenFullTab: () => void;
}> = ({ site, onOpenFullTab }) => {
  const { state, downloadSiteDocument } = usePortal();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [viewingDoc, setViewingDoc] = useState<SiteDocument | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const siteDocs = useMemo(
    () => state.siteDocuments.filter((d) => d.siteId === site.id),
    [state.siteDocuments, site.id]
  );

  const recentDocs = useMemo(() => siteDocs.slice(0, 5), [siteDocs]);

  const handleDownload = async (doc: SiteDocument) => {
    setDownloadingId(doc.id);
    await downloadSiteDocument(doc);
    setDownloadingId(null);
  };

  return (
    <>
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="px-4 py-3 bg-light-surface-container-low border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-light-primary text-[20px]">folder_open</span>
            <div>
              <h2 className="font-headline text-sm font-semibold text-light-on-surface">
                Site Documents — {site.name} ({siteDocs.length})
              </h2>
              <p className="text-[11px] text-light-on-surface-variant">
                Upload drawings, work orders, lab reports, agreements &amp; records — view inline or download anytime
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-bold inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">upload_file</span>
              Upload Document
            </button>
            <button
              type="button"
              onClick={onOpenFullTab}
              className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-xs font-bold text-light-primary hover:bg-light-surface-container-low"
            >
              View All ({siteDocs.length}) →
            </button>
          </div>
        </div>

        {recentDocs.length === 0 ? (
          <div className="p-5 flex flex-wrap items-center justify-between gap-3 text-xs text-light-on-surface-variant">
            <p>
              No documents uploaded for <strong className="text-light-on-surface">{site.name}</strong> yet.
              Upload PDFs, drawings, images, Excel sheets, or Word files so anyone opening this site can view or download them immediately.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-light-outline-variant bg-light-surface-container-low/60 text-light-on-surface-variant">
                  <th className="py-2.5 px-4 font-bold">Document</th>
                  <th className="py-2.5 px-3 font-bold">Category</th>
                  <th className="py-2.5 px-3 font-bold">Type / Size</th>
                  <th className="py-2.5 px-3 font-bold">Uploaded By</th>
                  <th className="py-2.5 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {recentDocs.map((doc) => {
                  const badge = fileBadgeMeta(doc.fileExt);
                  return (
                    <tr key={doc.id} className="hover:bg-light-surface-container-low/40">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-light-on-surface">{doc.title}</p>
                        <p className="text-[11px] text-light-on-surface-variant truncate max-w-xs">
                          {doc.fileName}
                          {doc.notes ? ` · ${doc.notes}` : ''}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant text-[11px] font-semibold text-light-on-surface">
                          {doc.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold mr-1.5 ${badge.badgeClass}`}>
                          {badge.label}
                        </span>
                        <span className="text-light-on-surface-variant tabular-nums">{formatBytes(doc.fileSize)}</span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p className="font-medium text-light-on-surface">{doc.uploadedByName}</p>
                        <p className="text-[11px] text-light-on-surface-variant">{doc.uploadedAt}</p>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingDoc(doc)}
                            className="px-2.5 py-1 rounded border border-light-primary/40 bg-light-surface-container-lowest text-light-primary text-xs font-bold hover:bg-light-primary/5 inline-flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[15px]">visibility</span>
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(doc)}
                            disabled={downloadingId === doc.id}
                            className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[15px]">download</span>
                            {downloadingId === doc.id ? '...' : 'Download'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {uploadOpen && <SiteDocumentUploadModal site={site} onClose={() => setUploadOpen(false)} />}
      {viewingDoc && <SiteDocumentViewerModal doc={viewingDoc} onClose={() => setViewingDoc(null)} />}
    </>
  );
};

export const SiteDocumentsTabSection: React.FC<{ site: SiteInfo }> = ({ site }) => {
  const { state, downloadSiteDocument, deleteSiteDocument } = usePortal();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [viewingDoc, setViewingDoc] = useState<SiteDocument | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<SiteDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | SiteDocumentCategory>('All');

  const siteDocs = useMemo(
    () => state.siteDocuments.filter((d) => d.siteId === site.id),
    [state.siteDocuments, site.id]
  );

  const filteredDocs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return siteDocs.filter((d) => {
      if (categoryFilter !== 'All' && d.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.fileName.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.uploadedByName.toLowerCase().includes(q) ||
        (d.notes && d.notes.toLowerCase().includes(q))
      );
    });
  }, [siteDocs, searchTerm, categoryFilter]);

  const handleDownload = async (doc: SiteDocument) => {
    setDownloadingId(doc.id);
    await downloadSiteDocument(doc);
    setDownloadingId(null);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteDoc) return;
    setDeleting(true);
    const res = await deleteSiteDocument(site.id, confirmDeleteDoc.id);
    setDeleting(false);
    if (res.ok) {
      setConfirmDeleteDoc(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-lg font-semibold text-light-on-surface">
              Site Document Repository — {site.name} ({siteDocs.length})
            </h2>
            <p className="text-xs text-light-on-surface-variant">
              Upload, open inline, and download documents specific to {site.name}. Supported formats: PDF, PNG, JPG, GIF, WEBP, XLSX, XLS, CSV, TXT, DOC, DOCX (no size limit).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-bold inline-flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]">upload_file</span>
            Upload Document
          </button>
        </div>

        {/* Search & Category Filter */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by document title, filename, notes, or uploader..."
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs"
            />
          </div>
          <div>
            <select
              aria-label="Filter documents by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | SiteDocumentCategory)}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-3 py-2 text-xs font-semibold"
            >
              <option value="All">All Categories ({siteDocs.length})</option>
              {DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        {filteredDocs.length === 0 ? (
          <div className="rounded border border-dashed border-light-outline-variant p-8 text-center text-xs text-light-on-surface-variant">
            {siteDocs.length === 0
              ? `No data yet — no documents have been uploaded for ${site.name}. Click "Upload Document" to add site records.`
              : 'No documents match your current search or category filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto border border-light-outline-variant rounded">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-light-on-surface-variant">
                  <th className="py-2.5 px-3 font-bold w-10">#</th>
                  <th className="py-2.5 px-3 font-bold">Document Title &amp; File</th>
                  <th className="py-2.5 px-3 font-bold">Category</th>
                  <th className="py-2.5 px-3 font-bold">Format / Size</th>
                  <th className="py-2.5 px-3 font-bold">Uploaded By</th>
                  <th className="py-2.5 px-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredDocs.map((doc, idx) => {
                  const badge = fileBadgeMeta(doc.fileExt);
                  return (
                    <tr key={doc.id} className="hover:bg-light-surface-container-low/40">
                      <td className="py-3 px-3 text-light-on-surface-variant tabular-nums">{idx + 1}</td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-light-on-surface">{doc.title}</p>
                        <p className="text-[11px] text-light-on-surface-variant">{doc.fileName}</p>
                        {doc.notes && (
                          <p className="text-[11px] text-light-primary mt-0.5">{doc.notes}</p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant text-[11px] font-semibold">
                          {doc.category}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold mr-1.5 ${badge.badgeClass}`}>
                          {badge.label}
                        </span>
                        <span className="text-light-on-surface-variant tabular-nums">{formatBytes(doc.fileSize)}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-medium text-light-on-surface">{doc.uploadedByName}</p>
                        <p className="text-[11px] text-light-on-surface-variant">
                          {doc.uploadedByRole} · {doc.uploadedAt}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingDoc(doc)}
                            className="px-2.5 py-1 rounded border border-light-primary/40 bg-light-surface-container-lowest text-light-primary text-xs font-bold hover:bg-light-primary/5 inline-flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[15px]">visibility</span>
                            Open / View
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(doc)}
                            disabled={downloadingId === doc.id}
                            className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[15px]">download</span>
                            {downloadingId === doc.id ? '...' : 'Download'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDoc(doc)}
                            className="px-2 py-1 rounded border border-critical/30 text-critical text-xs font-bold hover:bg-critical-container"
                            title="Delete document"
                          >
                            <span className="material-symbols-outlined text-[15px]">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {uploadOpen && <SiteDocumentUploadModal site={site} onClose={() => setUploadOpen(false)} />}
      {viewingDoc && <SiteDocumentViewerModal doc={viewingDoc} onClose={() => setViewingDoc(null)} />}

      {confirmDeleteDoc && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-5 flex flex-col gap-4 shadow-xl">
            <h3 className="font-headline text-base font-semibold text-light-on-surface">
              Remove Site Document?
            </h3>
            <p className="text-xs text-light-on-surface-variant">
              Are you sure you want to permanently remove{' '}
              <strong className="text-light-on-surface">{confirmDeleteDoc.title}</strong> ({confirmDeleteDoc.fileName}) from{' '}
              <strong className="text-light-on-surface">{site.name}</strong>? This action will be recorded in the system audit log.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDoc(null)}
                disabled={deleting}
                className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-1.5 rounded bg-critical text-white text-xs font-bold disabled:opacity-50"
              >
                {deleting ? 'Removing...' : 'Yes, Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import {
  colIndexToLetter,
  evaluateWorkbookFormulas,
  isCellInEditableRanges,
  parseA1Ref,
  parseEditableRanges,
  validateSafeSpreadsheetFormula,
} from './src/utils/excelFormula.ts';
import {
  INITIAL_ASSETS,
  INITIAL_ASSIGNMENT_AUDIT,
  INITIAL_ATTENDANCE,
  INITIAL_DEVICES,
  INITIAL_ELECTRICITY_LOGS,
  INITIAL_EMPLOYEES,
  INITIAL_LEAVES,
  INITIAL_NOTIFICATIONS,
  INITIAL_OHTS,
  INITIAL_PUMPS,
  INITIAL_PUMP_APPROVAL_AUDIT,
  INITIAL_PUMP_OPERATIONS,
  INITIAL_RA_BILLS,
  INITIAL_SITE_PAYROLL,
  INITIAL_SITES,
  INITIAL_SYSTEM_AUDIT,
  INITIAL_TICKETS,
  INITIAL_USERS,
  TODAY_ISO,
  buildDefaultAssetsForSite,
  buildDefaultBiometricDevices,
  buildDefaultEmployeesForSite,
  buildDefaultPumpsForSite,
  buildDefaultSiteCorrespondences,
} from './src/data/mockData.ts';
import {
  DAMEHDI_DEFAULT_PASSWORD,
  DAMEHDI_IMPORT_AUDIT_ENTRY,
  DAMEHDI_IMPORT_SUMMARY,
  DAMEHDI_IMPORT_VERSION,
  DAMEHDI_SITE_ID,
  buildDamehdiAssets,
  buildDamehdiEmployees,
  buildDamehdiOhts,
  buildDamehdiPayrollSummary,
  buildDamehdiPumps,
} from './src/data/damehdiData.ts';
import { INITIAL_PROJECT_SITES_DATA } from './src/data/projectSiteData.ts';
import { parseProcurementWorkbookData } from './src/utils/procurementExcel.ts';
import type {
  AssetRecord,
  AttendanceRecord,
  BiometricDevice,
  BiometricDeviceType,
  BiometricLocationType,
  DamehdiImportSummary,
  ElectricityDailyLog,
  EmployeeCategory,
  FuelLogEntry,
  LeaveRequest,
  MaintenanceTicket,
  MaterialCategory,
  MaterialItem,
  MaterialLedgerEntry,
  OhtAssignmentAuditEntry,
  OhtRecord,
  PortalNotification,
  PortalUser,
  ProblemCategory,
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
  ProjectDrawingChecklistStatus,
  ProjectDrawingDiscipline,
  ProjectHindranceCategory,
  ProjectHindranceStatus,
  ProjectPermissionDepartment,
  ProjectPermissionStatus,
  ProjectProcurementItem,
  ProjectProcurementStatus,
  ProjectSiteData,
  PumpApprovalAuditEntry,
  PumpDailyOperation,
  PumpRecord,
  RaBill,
  RaWorkbookCell,
  RaWorkbookCellStyle,
  RaWorkbookMerge,
  RaWorkbookSheet,
  ScadaDailyStatus,
  ScadaIssueTicket,
  ScadaSolverStatus,
  SiteCorrespondenceItem,
  SiteDocument,
  SiteDocumentCategory,
  SiteDocumentPreviewPayload,
  SiteEmployee,
  SiteInfo,
  SitePayrollSummary,
  SystemAuditEntry,
  UserRole,
  VehicleFuelType,
  VehicleRecord,
  VehicleStatus,
  VehicleType,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');
const RA_WORKBOOKS_DIR = path.resolve(DATA_DIR, 'ra_workbooks');
const SITE_DOCS_DIR = path.resolve(DATA_DIR, 'site_documents');
const CORRESPONDENCE_DOCS_DIR = path.resolve(DATA_DIR, 'correspondence_docs');
const DB_FILE = path.join(DATA_DIR, 'portal_db.json');

const MAX_CORRESPONDENCE_PDF_BYTES = 12 * 1024 * 1024;

function resolveCorrespondencePdfPath(projectId: string, correspondenceId: string): string | null {
  const safeProj = String(projectId || '').trim();
  const safeCor = String(correspondenceId || '').trim();
  if (!/^[A-Za-z0-9_-]{2,80}$/.test(safeProj) || !/^[A-Za-z0-9_-]{2,80}$/.test(safeCor)) {
    return null;
  }
  const resolved = path.resolve(CORRESPONDENCE_DOCS_DIR, `${safeProj}__${safeCor}.pdf`);
  if (!resolved.startsWith(CORRESPONDENCE_DOCS_DIR + path.sep)) return null;
  return resolved;
}

function sanitizeDraftDocInput(raw: unknown, actorName: string): ProjectCorrespondenceDraftDoc | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const bodyText = String(r.bodyText ?? '').slice(0, 20000);
  const allowedFonts = ['Times New Roman', 'Calibri', 'Arial', 'Georgia', 'Mulish'] as const;
  const fontFamily = (allowedFonts as readonly string[]).includes(String(r.fontFamily))
    ? (String(r.fontFamily) as (typeof allowedFonts)[number])
    : 'Times New Roman';
  const rawSize = Number(r.fontSizePt);
  const fontSizePt = Number.isFinite(rawSize) ? Math.min(16, Math.max(9, Math.round(rawSize))) : 11;

  const allowedPageSizes: readonly ProjectCorrespondencePageSize[] = ['A4', 'Letter', 'Legal'];
  const pageSize: ProjectCorrespondencePageSize = allowedPageSizes.includes(
    String(r.pageSize) as ProjectCorrespondencePageSize
  )
    ? (String(r.pageSize) as ProjectCorrespondencePageSize)
    : 'A4';

  const allowedOrientations: readonly ProjectCorrespondenceOrientation[] = ['portrait', 'landscape'];
  const orientation: ProjectCorrespondenceOrientation = allowedOrientations.includes(
    String(r.orientation) as ProjectCorrespondenceOrientation
  )
    ? (String(r.orientation) as ProjectCorrespondenceOrientation)
    : 'portrait';

  const allowedAligns: readonly ProjectCorrespondenceTextAlign[] = ['left', 'center', 'right', 'justify'];
  const bodyAlign: ProjectCorrespondenceTextAlign = allowedAligns.includes(
    String(r.bodyAlign) as ProjectCorrespondenceTextAlign
  )
    ? (String(r.bodyAlign) as ProjectCorrespondenceTextAlign)
    : 'justify';

  const rawLhSpace = Number(r.letterheadSpaceMm);
  const letterheadSpaceMm = Number.isFinite(rawLhSpace)
    ? Math.min(80, Math.max(15, Math.round(rawLhSpace)))
    : 51;

  const tables: ProjectCorrespondenceTable[] = Array.isArray(r.tables)
    ? r.tables
        .slice(0, 15)
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
        .map((t, idx) => {
          const rawHeaders = Array.isArray(t.headers) ? t.headers.slice(0, 12) : [];
          const colCount = Math.max(1, rawHeaders.length || 2);
          const headers =
            rawHeaders.length > 0
              ? rawHeaders.map((h, cIdx) => String(h ?? `Column ${cIdx + 1}`).trim().slice(0, 120))
              : Array.from({ length: colCount }, (_, cIdx) => `Column ${cIdx + 1}`);
          const rawRows = Array.isArray(t.rows) ? t.rows.slice(0, 60) : [];
          const rows = rawRows.map((row) => {
            const arr = Array.isArray(row) ? row : [];
            return Array.from({ length: headers.length }, (_, cIdx) =>
              String(arr[cIdx] ?? '').trim().slice(0, 300)
            );
          });
          const idToken = String(t.id ?? `TBL-${idx + 1}`).trim().slice(0, 40) || `TBL-${idx + 1}`;
          const title = String(t.title ?? '').trim().slice(0, 160);
          return {
            id: idToken,
            title: title || undefined,
            headers,
            rows,
          };
        })
    : [];

  return {
    letterhead: String(r.letterhead ?? '').trim().slice(0, 160),
    letterSubhead: String(r.letterSubhead ?? '').trim().slice(0, 240) || undefined,
    recipientDesignation: String(r.recipientDesignation ?? '').trim().slice(0, 180),
    recipientAddress: String(r.recipientAddress ?? '').trim().slice(0, 500),
    salutation: String(r.salutation ?? 'Sir / Madam,').trim().slice(0, 80) || 'Sir / Madam,',
    bodyText,
    enclosures: String(r.enclosures ?? '').trim().slice(0, 600) || undefined,
    signatoryName: String(r.signatoryName ?? actorName).trim().slice(0, 120) || actorName,
    signatoryDesignation: String(r.signatoryDesignation ?? 'Project Manager, CMR Infrastructure Pvt. Ltd.').trim().slice(0, 140),
    ccList: String(r.ccList ?? '').trim().slice(0, 600) || undefined,
    fontFamily,
    fontSizePt,
    pageSize,
    orientation,
    bodyAlign,
    letterheadSpaceMm,
    tables,
    updatedAt: currentIsoDate(),
    updatedBy: actorName,
  };
}

function validateSafeEmailLink(raw: string): boolean {
  if (!raw) return true;
  if (/^mailto:[^\s<>]+$/i.test(raw)) return true;
  try {
    const parsedUrl = new URL(raw);
    return parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:';
  } catch {
    return false;
  }
}

interface PortalDatabase {
  users: PortalUser[];
  sites: SiteInfo[];
  assets: AssetRecord[];
  employees: SiteEmployee[];
  ohts: OhtRecord[];
  pumps: PumpRecord[];
  pumpOperations: PumpDailyOperation[];
  electricityLogs: ElectricityDailyLog[];
  pumpApprovalLogs: PumpApprovalAuditEntry[];
  tickets: MaintenanceTicket[];
  raBills: RaBill[];
  attendance: AttendanceRecord[];
  payrolls: SitePayrollSummary[];
  leaves: LeaveRequest[];
  devices: BiometricDevice[];
  notifications: PortalNotification[];
  assignmentAuditLog: OhtAssignmentAuditEntry[];
  systemAuditLogs: SystemAuditEntry[];
  scadaStatuses: ScadaDailyStatus[];
  scadaTickets: ScadaIssueTicket[];
  materials: MaterialItem[];
  materialMovements: MaterialLedgerEntry[];
  vehicles: VehicleRecord[];
  fuelLogs: FuelLogEntry[];
  siteDocuments: SiteDocument[];
  siteCorrespondences: SiteCorrespondenceItem[];
  projectSites: ProjectSiteData[];
  passwordHashes: Record<string, string>;
  damehdiImportVersion?: number;
  damehdiImportSummary?: DamehdiImportSummary;
}

interface FirstLoginChallenge {
  targetType: 'user' | 'emp';
  userId: string;
  siteId?: string;
  username: string;
  name: string;
  roleLabel: string;
  siteName?: string;
  expiresAt: number;
}

const firstLoginChallenges = new Map<string, FirstLoginChallenge>();

const DEFAULT_DEMO_PASSWORD = process.env.DEFAULT_PORTAL_PASSWORD || 'cmr@2026';

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash?: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function ensurePasswordHashes(
  existing: Record<string, string> | undefined,
  users: PortalUser[],
  employees: SiteEmployee[]
): Record<string, string> {
  const hashes: Record<string, string> = { ...(existing || {}) };
  const defaultHash = hashPassword(DEFAULT_DEMO_PASSWORD);
  for (const u of users) {
    const k = u.id.toUpperCase();
    if (!hashes[k]) hashes[k] = defaultHash;
  }
  for (const e of employees) {
    const k = `${e.siteId}::${e.id}`.toUpperCase();
    const shortKey = e.id.toUpperCase();
    if (!hashes[shortKey] && !hashes[k]) {
      hashes[k] = defaultHash;
    }
  }
  return hashes;
}

function serializeForClient(database: PortalDatabase): Omit<PortalDatabase, 'passwordHashes'> {
  const { passwordHashes: _omitted, ...safeDb } = database;
  return {
    ...safeDb,
    raBills: safeDb.raBills.map(({ workbookSheets, ...rest }) => ({
      ...rest,
      sheetNames: rest.sheetNames || workbookSheets?.map((s) => s.name),
    })),
  };
}

function resolveWorkbookPath(billId: string): string | null {
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(billId)) return null;
  const resolved = path.resolve(RA_WORKBOOKS_DIR, `${billId}.xlsx`);
  if (!resolved.startsWith(RA_WORKBOOKS_DIR + path.sep)) return null;
  return resolved;
}

const SITE_DOC_CATEGORIES: ReadonlySet<SiteDocumentCategory> = new Set([
  'Work Order',
  'Drawing / Map',
  'WTP / Lab Report',
  'RA Bill / Agreement',
  'SCADA / Electrical',
  'Statutory / NOC',
  'O&M Checklist',
  'General',
]);

const SITE_DOC_MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
};

function resolveSiteDocPath(docId: string, ext: string): string | null {
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(docId)) return null;
  const cleanExt = ext.toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(SITE_DOC_MIME_BY_EXT, cleanExt)) return null;
  const resolved = path.resolve(SITE_DOCS_DIR, `${docId}${cleanExt}`);
  if (!resolved.startsWith(SITE_DOCS_DIR + path.sep)) return null;
  return resolved;
}

function sanitizeDownloadFilename(name: string): string {
  const base = path.basename(String(name || 'document')).replace(/[^\w.\- ()]/g, '_').trim();
  return base || 'document';
}

function decodeHeaderValue(rawHeader: string | string[] | undefined): string {
  const val = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (!val) return '';
  try {
    return decodeURIComponent(String(val));
  } catch {
    return String(val);
  }
}

function validateSiteDocumentSignature(
  headBuf: Buffer,
  fileSize: number,
  fileExt: string,
  fullBuf?: Buffer
): { ok: true; mimeType: string } | { ok: false; error: string } {
  const ext = fileExt.toLowerCase();
  const mimeType = SITE_DOC_MIME_BY_EXT[ext];
  if (!mimeType) {
    return {
      ok: false,
      error:
        'Unsupported file type. Allowed formats: PDF, PNG, JPG, GIF, WEBP, XLSX, XLS, CSV, TXT, DOC, DOCX.',
    };
  }
  if (fileSize <= 0) {
    return { ok: false, error: 'Document file cannot be empty.' };
  }
  if (ext === '.pdf') {
    if (headBuf.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return { ok: false, error: 'Invalid PDF file signature.' };
    }
  } else if (ext === '.png') {
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (!sig.every((b, idx) => headBuf[idx] === b)) {
      return { ok: false, error: 'Invalid PNG image signature.' };
    }
  } else if (ext === '.jpg' || ext === '.jpeg') {
    if (headBuf[0] !== 0xff || headBuf[1] !== 0xd8 || headBuf[2] !== 0xff) {
      return { ok: false, error: 'Invalid JPEG image signature.' };
    }
  } else if (ext === '.gif') {
    const head = headBuf.subarray(0, 6).toString('ascii');
    if (head !== 'GIF87a' && head !== 'GIF89a') {
      return { ok: false, error: 'Invalid GIF image signature.' };
    }
  } else if (ext === '.webp') {
    if (
      headBuf.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      headBuf.subarray(8, 12).toString('ascii') !== 'WEBP'
    ) {
      return { ok: false, error: 'Invalid WEBP image signature.' };
    }
  } else if (ext === '.xlsx' || ext === '.docx') {
    if (headBuf[0] !== 0x50 || headBuf[1] !== 0x4b) {
      return { ok: false, error: `Invalid ${ext.toUpperCase()} document archive.` };
    }
  } else if (ext === '.xls' || ext === '.doc') {
    const isOle2 =
      headBuf[0] === 0xd0 && headBuf[1] === 0xcf && headBuf[2] === 0x11 && headBuf[3] === 0xe0;
    const isRtf = ext === '.doc' && headBuf.subarray(0, 5).toString('ascii') === '{\\rtf';
    let isValidXlsFallback = false;
    if (!isOle2 && ext === '.xls' && fullBuf && fullBuf.length <= 25 * 1024 * 1024) {
      try {
        const wb = XLSX.read(fullBuf, { type: 'buffer' });
        isValidXlsFallback = Array.isArray(wb.SheetNames) && wb.SheetNames.length > 0;
      } catch {
        isValidXlsFallback = false;
      }
    }
    if (!isOle2 && !isRtf && !isValidXlsFallback) {
      return { ok: false, error: `Invalid ${ext.toUpperCase()} document signature.` };
    }
  } else if ((ext === '.txt' || ext === '.csv') && fullBuf) {
    if (fullBuf.includes(0x00)) {
      return { ok: false, error: 'Text/CSV document cannot contain binary NUL bytes.' };
    }
  }
  return { ok: true, mimeType };
}

function validateSiteDocumentBuffer(
  rawBuf: Buffer,
  fileExt: string
): { ok: true; mimeType: string } | { ok: false; error: string } {
  return validateSiteDocumentSignature(rawBuf.subarray(0, 64), rawBuf.length, fileExt, rawBuf);
}

function argbToCssHex(argb?: string): string | undefined {
  if (!argb || typeof argb !== 'string') return undefined;
  const clean = argb.trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{8}$/.test(clean)) {
    const alpha = clean.slice(0, 2).toUpperCase();
    if (alpha === '00') return undefined;
    return `#${clean.slice(2).toUpperCase()}`;
  }
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return undefined;
}

function normalizeExcelScalar(raw: unknown): string | number | boolean | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'boolean') return raw;
  if (raw instanceof Date) return raw.toISOString().slice(0, 10);
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((rt) => String((rt as { text?: unknown }).text || '')).join('');
    }
    if ('text' in obj && typeof obj.text === 'string') return obj.text;
    if ('result' in obj) return normalizeExcelScalar(obj.result);
    if ('error' in obj) return String(obj.error || '');
    return '';
  }
  return String(raw);
}

function computeWorkbookCompletion(
  sheets: RaWorkbookSheet[],
  editableMode: 'all-non-formula' | 'ranges',
  editableRange: string
): { filled: number; total: number } {
  const sheetNames = sheets.map((s) => s.name);
  const ranges = editableMode === 'ranges' ? parseEditableRanges(editableRange, sheetNames) : [];

  if (editableMode === 'ranges' && ranges.length > 0) {
    let total = 0;
    let filled = 0;
    for (const sh of sheets) {
      const slaveSet = new Set<string>();
      for (const m of sh.merges) {
        for (let r = m.startRow; r <= m.endRow; r += 1) {
          for (let c = m.startCol; c <= m.endCol; c += 1) {
            if (r !== m.startRow || c !== m.startCol) {
              slaveSet.add(`${colIndexToLetter(c)}${r}`);
            }
          }
        }
      }
      for (let r = 1; r <= sh.rowCount; r += 1) {
        for (let c = 1; c <= sh.colCount; c += 1) {
          if (!isCellInEditableRanges(ranges, sh.name, r, c)) continue;
          const ref = `${colIndexToLetter(c)}${r}`;
          if (slaveSet.has(ref)) continue;
          const cell = sh.cells[ref];
          if (cell?.formula) continue;
          total += 1;
          if (cell && cell.value !== null && cell.value !== undefined && String(cell.value).trim() !== '') {
            filled += 1;
          }
        }
      }
    }
    return { filled, total: Math.max(1, total) };
  }

  let nonEmpty = 0;
  for (const sh of sheets) {
    for (const cell of Object.values(sh.cells)) {
      if (!cell.formula && cell.value !== null && cell.value !== undefined && String(cell.value).trim() !== '') {
        nonEmpty += 1;
      }
    }
  }
  return { filled: nonEmpty, total: Math.max(1, nonEmpty) };
}

async function parseExcelBufferToWorkbook(
  rawBuffer: Buffer,
  fileName: string,
  editableMode: 'all-non-formula' | 'ranges',
  editableRange: string
): Promise<{ xlsxBuffer: Buffer; sheets: RaWorkbookSheet[] }> {
  const isZipXlsx = rawBuffer.length >= 4 && rawBuffer[0] === 0x50 && rawBuffer[1] === 0x4b;
  const isOleXls =
    rawBuffer.length >= 4 &&
    rawBuffer[0] === 0xd0 &&
    rawBuffer[1] === 0xcf &&
    rawBuffer[2] === 0x11 &&
    rawBuffer[3] === 0xe0;

  let xlsxBuffer: Buffer;
  if (isZipXlsx) {
    xlsxBuffer = rawBuffer;
  } else if (isOleXls || fileName.toLowerCase().endsWith('.xls')) {
    try {
      const legacyWb = XLSX.read(rawBuffer, { type: 'buffer', cellFormula: true, cellNF: true, cellStyles: true });
      if (!legacyWb.SheetNames || legacyWb.SheetNames.length === 0) {
        throw new Error('No worksheets found.');
      }
      const out = XLSX.write(legacyWb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      xlsxBuffer = Buffer.isBuffer(out) ? out : Buffer.from(out);
    } catch {
      throw new Error('Unable to read .xls workbook. Please save as .xlsx or valid Excel .xls file.');
    }
  } else {
    throw new Error('Invalid Excel file format. Only valid .xlsx and .xls workbooks are accepted.');
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsxBuffer as unknown as ArrayBuffer);
  if (!wb.worksheets || wb.worksheets.length === 0) {
    throw new Error('Uploaded Excel workbook contains no sheets.');
  }

  const sheetNames = wb.worksheets.map((ws) => ws.name);
  const ranges = editableMode === 'ranges' ? parseEditableRanges(editableRange, sheetNames) : [];

  const MAX_ROWS = 500;
  const MAX_COLS = 60;
  const sheets: RaWorkbookSheet[] = [];

  for (const ws of wb.worksheets) {
    const mergeStrings: string[] = Array.isArray((ws.model as { merges?: unknown }).merges)
      ? ((ws.model as { merges: string[] }).merges)
      : [];
    const parsedMerges: RaWorkbookMerge[] = [];
    let maxMergeRow = 0;
    let maxMergeCol = 0;

    for (const mStr of mergeStrings) {
      const [aRaw, bRaw] = String(mStr).split(':');
      const a = parseA1Ref(aRaw || '');
      const b = parseA1Ref(bRaw || '');
      if (!a || !b) continue;
      const startRow = Math.min(a.row, b.row);
      const endRow = Math.min(MAX_ROWS, Math.max(a.row, b.row));
      const startCol = Math.min(a.col, b.col);
      const endCol = Math.min(MAX_COLS, Math.max(a.col, b.col));
      if (startRow <= MAX_ROWS && startCol <= MAX_COLS) {
        parsedMerges.push({ startRow, startCol, endRow, endCol });
        maxMergeRow = Math.max(maxMergeRow, endRow);
        maxMergeCol = Math.max(maxMergeCol, endCol);
      }
    }

    let maxRangeRow = 0;
    let maxRangeCol = 0;
    for (const r of ranges) {
      if (r.sheetName === null || r.sheetName.toLowerCase() === ws.name.toLowerCase()) {
        maxRangeRow = Math.max(maxRangeRow, Math.min(MAX_ROWS, r.endRow));
        maxRangeCol = Math.max(maxRangeCol, Math.min(MAX_COLS, r.endCol));
      }
    }

    const rowCount = Math.min(
      MAX_ROWS,
      Math.max(1, ws.actualRowCount || 0, ws.rowCount || 0, maxMergeRow, maxRangeRow)
    );
    const colCount = Math.min(
      MAX_COLS,
      Math.max(1, ws.actualColumnCount || 0, ws.columnCount || 0, maxMergeCol, maxRangeCol)
    );

    const colWidths: number[] = [];
    for (let c = 1; c <= colCount; c += 1) {
      const w = ws.getColumn(c).width;
      colWidths.push(typeof w === 'number' && Number.isFinite(w) ? Math.min(60, Math.max(6, w)) : 14);
    }

    const rowHeights: Record<number, number> = {};
    for (let r = 1; r <= rowCount; r += 1) {
      const h = ws.getRow(r).height;
      if (typeof h === 'number' && Number.isFinite(h) && h > 0) {
        rowHeights[r] = Math.min(180, Math.max(16, h));
      }
    }

    const cells: Record<string, RaWorkbookCell> = {};
    for (let r = 1; r <= rowCount; r += 1) {
      const rowObj = ws.getRow(r);
      for (let c = 1; c <= colCount; c += 1) {
        const cell = rowObj.getCell(c);
        const ref = `${colIndexToLetter(c)}${r}`;
        const isMergedSlave = Boolean(cell.isMerged && cell.master && cell.master.address !== cell.address);
        const valObj =
          cell.value && typeof cell.value === 'object' && !(cell.value instanceof Date)
            ? (cell.value as unknown as Record<string, unknown>)
            : null;
        const formulaStr = String(
          cell.formula || (typeof valObj?.formula === 'string' ? valObj.formula : '')
        )
          .trim()
          .replace(/^=/, '');

        const font = cell.font;
        const fill = cell.fill as { type?: string; pattern?: string; fgColor?: { argb?: string } } | undefined;
        const align = cell.alignment;
        const border = cell.border;

        const style: RaWorkbookCellStyle = {};
        if (font?.bold) style.bold = true;
        if (font?.italic) style.italic = true;
        if (font?.underline) style.underline = true;
        if (typeof font?.size === 'number') style.fontSize = font.size;
        const fc = argbToCssHex(font?.color?.argb);
        if (fc) style.fontColor = fc;
        if (fill?.type === 'pattern' && fill.pattern === 'solid') {
          const bg = argbToCssHex(fill.fgColor?.argb);
          if (bg && bg !== '#FFFFFF') style.fillColor = bg;
        }
        if (align?.horizontal === 'left' || align?.horizontal === 'center' || align?.horizontal === 'right') {
          style.align = align.horizontal;
        }
        if (align?.vertical === 'top' || align?.vertical === 'middle' || align?.vertical === 'bottom') {
          style.valign = align.vertical;
        }
        if (align?.wrapText) style.wrapText = true;
        if (cell.numFmt && cell.numFmt !== 'General') style.numFmt = String(cell.numFmt);
        if (border?.top?.style) style.borderTop = true;
        if (border?.right?.style) style.borderRight = true;
        if (border?.bottom?.style) style.borderBottom = true;
        if (border?.left?.style) style.borderLeft = true;

        const hasStyle = Object.keys(style).length > 0;
        const inEditRange =
          !isMergedSlave &&
          !formulaStr &&
          (editableMode === 'all-non-formula' || isCellInEditableRanges(ranges, ws.name, r, c));

        if (formulaStr) {
          cells[ref] = {
            ref,
            row: r,
            col: c,
            value: null,
            formula: formulaStr,
            cachedResult: normalizeExcelScalar(cell.result !== undefined ? cell.result : valObj?.result),
            dataType: 'formula',
            editable: false,
            ...(hasStyle ? { style } : {}),
          };
          continue;
        }

        const normVal = normalizeExcelScalar(cell.value);
        const isEmpty = normVal === null || normVal === '';
        if (!isEmpty || hasStyle || (editableMode === 'ranges' && inEditRange)) {
          let dataType: RaWorkbookCell['dataType'] = 'empty';
          if (cell.value instanceof Date) dataType = 'date';
          else if (typeof normVal === 'number') dataType = 'number';
          else if (typeof normVal === 'boolean') dataType = 'boolean';
          else if (typeof normVal === 'string' && normVal !== '') dataType = 'string';

          cells[ref] = {
            ref,
            row: r,
            col: c,
            value: normVal,
            dataType,
            editable: inEditRange,
            ...(hasStyle ? { style } : {}),
          };
        }
      }
    }

    sheets.push({
      name: ws.name,
      rowCount,
      colCount,
      colWidths,
      rowHeights,
      merges: parsedMerges,
      cells,
    });
  }

  return { xlsxBuffer, sheets };
}

function applyDamehdiSiteData(db: PortalDatabase): void {
  if (db.damehdiImportVersion === DAMEHDI_IMPORT_VERSION) return;

  // Incremental migration from v1 -> v2: add Vatan Singh (VATA123B) as Valve Operator for Koylari OHT
  // without resetting any live readings, tickets, or edits already saved in the database.
  if (db.damehdiImportVersion === 1 && DAMEHDI_IMPORT_VERSION === 2) {
    const builtEmps = buildDamehdiEmployees();
    const vatanCook = builtEmps.find((e) => e.id === 'VATA123');
    const vatanVo = builtEmps.find((e) => e.id === 'VATA123B');

    if (vatanCook) {
      db.employees = db.employees.map((e) =>
        e.siteId === DAMEHDI_SITE_ID && e.id === 'VATA123'
          ? {
              ...e,
              zone: undefined,
              assignedAssetId: undefined,
              additionalRole: undefined,
              additionalAssignments: undefined,
              salaryMonthly: 7800,
              dutyNote: undefined,
              flags: (e.flags || []).filter((f) => !f.startsWith('Dual role merged')),
            }
          : e
      );
    }

    if (vatanVo && !db.employees.some((e) => e.siteId === DAMEHDI_SITE_ID && e.id === 'VATA123B')) {
      const insertIdx = db.employees.findIndex(
        (e) => e.siteId === DAMEHDI_SITE_ID && e.id === 'RAMK123B'
      );
      if (insertIdx >= 0) {
        db.employees.splice(insertIdx + 1, 0, vatanVo);
      } else {
        db.employees.unshift(vatanVo);
      }
      const pwHash = hashPassword(DAMEHDI_DEFAULT_PASSWORD);
      db.passwordHashes[`${DAMEHDI_SITE_ID}::${vatanVo.id}`.toUpperCase()] = pwHash;
      db.passwordHashes[vatanVo.id.toUpperCase()] = pwHash;
      if (vatanVo.username) {
        db.passwordHashes[vatanVo.username.toUpperCase()] = pwHash;
      }
    }

    db.assets = db.assets.map((a) =>
      a.siteId === DAMEHDI_SITE_ID && a.category === 'OHT' && a.name === 'Koylari'
        ? {
            ...a,
            assignedOperatorCode: 'VATA123B',
            assignedOperatorName: 'Vatan Singh',
            assignedOperatorCodes: ['VATA123B'],
            assignedOperatorNames: ['Vatan Singh'],
          }
        : a
    );

    db.ohts = db.ohts.map((o) =>
      o.siteId === DAMEHDI_SITE_ID && o.id === 'Koylari'
        ? {
            ...o,
            operatorCode: 'VATA123B',
            operatorName: 'Vatan Singh',
            operatorCodes: ['VATA123B'],
            operatorNames: ['Vatan Singh'],
          }
        : o
    );

    const damehdiPayroll = buildDamehdiPayrollSummary();
    db.payrolls = db.payrolls.map((p) =>
      p.siteId === DAMEHDI_SITE_ID ? { ...p, totalStaff: damehdiPayroll.totalStaff } : p
    );
    db.sites = db.sites.map((s) =>
      s.id === DAMEHDI_SITE_ID
        ? { ...s, staff: db.employees.filter((e) => e.siteId === DAMEHDI_SITE_ID).length }
        : s
    );

    if (!db.systemAuditLogs.some((a) => a.id === 'SYS-IMP-DAMEHDI-02')) {
      db.systemAuditLogs = [
        {
          id: 'SYS-IMP-DAMEHDI-02',
          category: 'Site Data Import',
          actorId: 'SYSTEM',
          actorName: 'Damehdi Roster Update',
          actorRole: 'Enterprise Data Migration',
          targetId: 'VATA123B',
          targetName: 'Vatan Singh (Valve Operator · Koylari OHT)',
          siteId: DAMEHDI_SITE_ID,
          action: 'Added Valve Operator Vatan Singh (VATA123B) for Koylari OHT',
          oldValue: 'Merged under VATA123 (Cook)',
          newValue: 'VATA123B · Valve Operator · Koylari OHT · ₹6,000 (Cash) · DOJ 14-01-2021',
          timestamp: formatAuditTimestamp(),
        },
        ...db.systemAuditLogs,
      ];
    }

    db.damehdiImportSummary = DAMEHDI_IMPORT_SUMMARY;
    db.damehdiImportVersion = DAMEHDI_IMPORT_VERSION;
    return;
  }

  const damehdiEmployees = buildDamehdiEmployees();
  const damehdiAssets = buildDamehdiAssets();
  const damehdiPumps = buildDamehdiPumps();
  const damehdiOhts = buildDamehdiOhts();
  const damehdiPayroll = buildDamehdiPayrollSummary();

  // Replace ONLY SITE-01 (Damehdi) site info, keeping SITE-02..SITE-09 untouched
  db.sites = db.sites.map((site) =>
    site.id === DAMEHDI_SITE_ID
      ? {
          ...site,
          name: 'Damehdi',
          cap: '10.5 MLD',
          capMld: 10.5,
          incharge: 'Amit Kumar Singh',
          staff: damehdiEmployees.length,
          presentToday: 0,
          ohtCount: 37,
          ohtSubmitted: 0,
          ohmbrCount: 1,
          ipsCount: 1,
          pumpsCount: damehdiPumps.length,
          motorsCount: damehdiPumps.length,
          kwh: '0 kWh',
          kwhNum: 0,
          status: 'Running',
          statusType: 'success',
        }
      : site
  );

  db.assets = [...damehdiAssets, ...db.assets.filter((a) => a.siteId !== DAMEHDI_SITE_ID)];
  db.pumps = [...damehdiPumps, ...db.pumps.filter((p) => p.siteId !== DAMEHDI_SITE_ID)];
  db.ohts = [...damehdiOhts, ...db.ohts.filter((o) => o.siteId !== DAMEHDI_SITE_ID)];
  db.employees = [...damehdiEmployees, ...db.employees.filter((e) => e.siteId !== DAMEHDI_SITE_ID)];
  // Do NOT fabricate biometric attendance timestamps for Damehdi
  db.attendance = db.attendance.filter((a) => a.siteId !== DAMEHDI_SITE_ID);
  db.payrolls = [damehdiPayroll, ...db.payrolls.filter((p) => p.siteId !== DAMEHDI_SITE_ID)];
  db.raBills = db.raBills.map((b) =>
    b.siteId === DAMEHDI_SITE_ID && b.updatedBy === 'Amit Kumar'
      ? { ...b, updatedBy: 'Amit Kumar Singh' }
      : b
  );

  // Update PI-01 user cleanly without creating duplicate Plant Incharge
  db.users = db.users.map((u) =>
    u.id === 'PI-01'
      ? {
          ...u,
          username: 'AMIT123',
          name: 'Amit Kumar Singh',
          initials: 'AS',
          designation: 'Plant Manager',
          scopeLabel: 'Damehdi Only',
          mustChangePassword: true,
          defaultPasswordFlag: true,
          lastLogin: 'Never Logged In',
        }
      : u
  );

  // Hash CMR@XYZ default placeholder once during initial seed (forced individual change on first login)
  const defaultDamehdiHash = hashPassword(DAMEHDI_DEFAULT_PASSWORD);
  for (const emp of damehdiEmployees) {
    db.passwordHashes[`${DAMEHDI_SITE_ID}::${emp.id}`.toUpperCase()] = defaultDamehdiHash;
    db.passwordHashes[emp.id.toUpperCase()] = defaultDamehdiHash;
    if (emp.username) {
      db.passwordHashes[emp.username.toUpperCase()] = defaultDamehdiHash;
    }
  }

  if (!db.systemAuditLogs.some((a) => a.id === DAMEHDI_IMPORT_AUDIT_ENTRY.id)) {
    db.systemAuditLogs = [DAMEHDI_IMPORT_AUDIT_ENTRY, ...db.systemAuditLogs];
  }

  db.damehdiImportSummary = DAMEHDI_IMPORT_SUMMARY;
  db.damehdiImportVersion = DAMEHDI_IMPORT_VERSION;
}

function createSeedDatabase(): PortalDatabase {
  const users = structuredClone(INITIAL_USERS);
  const employees = structuredClone(INITIAL_EMPLOYEES);
  const seeded: PortalDatabase = {
    users,
    sites: structuredClone(INITIAL_SITES),
    assets: structuredClone(INITIAL_ASSETS),
    employees,
    ohts: structuredClone(INITIAL_OHTS),
    pumps: structuredClone(INITIAL_PUMPS),
    pumpOperations: structuredClone(INITIAL_PUMP_OPERATIONS),
    electricityLogs: structuredClone(INITIAL_ELECTRICITY_LOGS),
    pumpApprovalLogs: structuredClone(INITIAL_PUMP_APPROVAL_AUDIT),
    tickets: structuredClone(INITIAL_TICKETS),
    raBills: structuredClone(INITIAL_RA_BILLS),
    attendance: structuredClone(INITIAL_ATTENDANCE),
    payrolls: structuredClone(INITIAL_SITE_PAYROLL),
    leaves: structuredClone(INITIAL_LEAVES),
    devices: structuredClone(INITIAL_DEVICES),
    notifications: structuredClone(INITIAL_NOTIFICATIONS),
    assignmentAuditLog: structuredClone(INITIAL_ASSIGNMENT_AUDIT),
    systemAuditLogs: structuredClone(INITIAL_SYSTEM_AUDIT),
    scadaStatuses: [],
    scadaTickets: [],
    materials: [],
    materialMovements: [],
    vehicles: [],
    fuelLogs: [],
    siteDocuments: [],
    siteCorrespondences: buildDefaultSiteCorrespondences(INITIAL_SITES),
    projectSites: structuredClone(INITIAL_PROJECT_SITES_DATA),
    passwordHashes: ensurePasswordHashes(undefined, users, employees),
  };
  applyDamehdiSiteData(seeded);
  return seeded;
}

function recalculateSiteAggregates(db: PortalDatabase): void {
  db.sites = db.sites.map((site) => {
    const activeAssets = db.assets.filter((a) => a.siteId === site.id && !a.archived && a.status !== 'Archived');
    const activeEmps = db.employees.filter((e) => e.siteId === site.id && e.status !== 'Archived');
    const activeOnlyEmps = activeEmps.filter((e) => e.status === 'Active');

    const ipsCount = activeAssets.filter((a) => a.category === 'IPS').length;
    const ohmbrCount = activeAssets.filter((a) => a.category === 'OHMBR').length;
    const ohtCount = activeAssets.filter((a) => a.category === 'OHT').length;
    const staffCount = activeEmps.length;
    const sitePumps = db.pumps.filter((p) => p.siteId === site.id);
    const realPresent = db.attendance.filter(
      (a) => a.siteId === site.id && (a.status === 'Present' || a.status === 'On Duty' || a.status === 'Half Day')
    ).length;
    const presentToday =
      site.id === DAMEHDI_SITE_ID
        ? realPresent
        : Math.min(staffCount, Math.max(0, activeOnlyEmps.length - Math.min(2, Math.floor(activeOnlyEmps.length * 0.06))));

    return {
      ...site,
      ipsCount,
      ohmbrCount,
      ohtCount,
      ohtSubmitted: Math.min(ohtCount, site.ohtSubmitted),
      pumpsCount: site.id === DAMEHDI_SITE_ID ? sitePumps.length : site.pumpsCount,
      motorsCount: site.id === DAMEHDI_SITE_ID ? sitePumps.length : site.motorsCount,
      staff: staffCount,
      presentToday,
    };
  });

  // Sync payroll summary rows dynamically for active sites
  db.payrolls = db.sites
    .filter((s) => !s.archived)
    .map((site) => {
      const existing = db.payrolls.find((p) => p.siteId === site.id);
      const pct = site.staff > 0 ? Number(((site.presentToday / site.staff) * 100).toFixed(1)) : 0;
      if (existing) {
        return {
          ...existing,
          siteName: site.name,
          totalStaff: site.staff,
          presentToday: site.presentToday,
          attendancePct: pct,
        };
      }
      return {
        siteId: site.id,
        siteName: site.name,
        totalStaff: site.staff,
        presentToday: site.presentToday,
        attendancePct: pct,
        netPayable: site.staff * 15200,
        status: 'Pending Approval',
        paymentRef: '—',
      };
    });
}

function loadDatabase(): PortalDatabase {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8').replace(/Dhamedi/g, 'Damehdi');
      const parsed = JSON.parse(raw) as Partial<PortalDatabase>;
      if (parsed && Array.isArray(parsed.sites) && Array.isArray(parsed.assets) && Array.isArray(parsed.employees)) {
        const existingPumps = parsed.pumps ?? structuredClone(INITIAL_PUMPS);
        const mergedPumps = [...existingPumps];
        for (const site of parsed.sites) {
          if (site.archived) continue;
          const sitePumps = mergedPumps.filter((p) => p.siteId === site.id);
          if (sitePumps.length === 0) {
            mergedPumps.push(...buildDefaultPumpsForSite(site));
          } else if (site.id === 'SITE-05' && !sitePumps.some((p) => p.id === 'PMP-KUT-04')) {
            const kut4 = buildDefaultPumpsForSite(site).find((p) => p.id === 'PMP-KUT-04');
            if (kut4) mergedPumps.push(kut4);
          }
        }
        // Migrate OMH-01 / OMH-02 out, ensure MDJSKRAO & CEOSKT exist, backfill usernames
        let mergedUsers = [...(parsed.users ?? INITIAL_USERS)].filter(
          (u) => u.id !== 'OMH-01' && u.id !== 'OMH-02'
        );
        for (const requiredId of ['MDJSKRAO', 'CEOSKT', 'PO-02']) {
          const reqUser = INITIAL_USERS.find((u) => u.id === requiredId);
          if (reqUser && !mergedUsers.some((u) => u.id === requiredId)) {
            mergedUsers.unshift(structuredClone(reqUser));
          }
        }
        mergedUsers = mergedUsers.map((u) => ({
          ...u,
          username: u.username || u.id,
          designation: u.designation || u.roleLabel,
        }));

        const migratedEmployees = parsed.employees.map((e) => ({
          ...e,
          username: e.username || e.id,
        }));

        // Normalize & backfill Intake/WTP biometric devices across all active sites
        const normalizedDevices: BiometricDevice[] = (parsed.devices ?? []).map((d) => {
          const siteObj = parsed.sites!.find((s) => s.id === d.siteId);
          const inferredLoc: BiometricLocationType =
            d.locationType ||
            (d.siteLocation?.toLowerCase().includes('intake')
              ? 'Intake'
              : d.siteLocation?.toLowerCase().includes('wtp')
              ? 'WTP'
              : 'Other');
          const inferredType: BiometricDeviceType =
            d.deviceType || (d.model?.toLowerCase().includes('face') ? 'Face' : 'Fingerprint');
          return {
            ...d,
            deviceName: d.deviceName || `${siteObj?.name || d.siteId} ${inferredLoc} Terminal`,
            siteName: d.siteName || siteObj?.name || d.siteId,
            locationType: inferredLoc,
            exactPlace: d.exactPlace || d.siteLocation || `${inferredLoc} Gate`,
            deviceType: inferredType,
            manufacturer: d.manufacturer || (inferredType === 'Face' ? 'eSSL' : 'Mantra'),
            lastSync: d.lastSync || 'Not configured',
            active: d.active ?? true,
          };
        });
        const defaultDevices = buildDefaultBiometricDevices(parsed.sites.filter((s) => !s.archived));
        for (const defDev of defaultDevices) {
          const hasSiteLoc = normalizedDevices.some(
            (d) => d.siteId === defDev.siteId && d.locationType === defDev.locationType
          );
          if (!hasSiteLoc) {
            normalizedDevices.push(defDev);
          }
        }

        const mergedAuditLogs = [...(parsed.systemAuditLogs ?? [])];
        for (const arc of INITIAL_SYSTEM_AUDIT) {
          if (!mergedAuditLogs.some((a) => a.id === arc.id)) {
            mergedAuditLogs.push(structuredClone(arc));
          }
        }

        const LEGACY_MOCK_RA_IDS = new Set(['BILL-01', 'BILL-02', 'BILL-03']);
        const cleanedRaBills = (parsed.raBills ?? structuredClone(INITIAL_RA_BILLS)).filter(
          (b) => b.hasWorkbook || !LEGACY_MOCK_RA_IDS.has(b.id)
        );
        const cleanedNotifications = (parsed.notifications ?? structuredClone(INITIAL_NOTIFICATIONS))
          .filter(
            (n) => !(n.id === 'N2' && n.title === 'RA Bill-1 Ready for Review' && cleanedRaBills.length === 0)
          )
          .map((n) => {
            const seedN = INITIAL_NOTIFICATIONS.find((sn) => sn.id === n.id);
            const extractedTicket =
              n.ticketId ||
              seedN?.ticketId ||
              (String(`${n.title} ${n.detail}`).match(/\b(CMP-\d+|SCADA-[A-Z0-9-]+|TKT-[A-Z0-9-]+)\b/i)?.[1]?.toUpperCase());
            return {
              ...n,
              ticketId: extractedTicket || undefined,
              problemCategory: n.problemCategory || seedN?.problemCategory,
              siteTab: n.siteTab || seedN?.siteTab,
              ohtId: n.ohtId || seedN?.ohtId,
            };
          });

        const db: PortalDatabase = {
          users: mergedUsers,
          sites: parsed.sites,
          assets: parsed.assets,
          employees: migratedEmployees,
          ohts: parsed.ohts ?? structuredClone(INITIAL_OHTS),
          pumps: mergedPumps,
          pumpOperations: parsed.pumpOperations ?? structuredClone(INITIAL_PUMP_OPERATIONS),
          electricityLogs: parsed.electricityLogs ?? structuredClone(INITIAL_ELECTRICITY_LOGS),
          pumpApprovalLogs: parsed.pumpApprovalLogs ?? structuredClone(INITIAL_PUMP_APPROVAL_AUDIT),
          tickets: parsed.tickets ?? structuredClone(INITIAL_TICKETS),
          raBills: cleanedRaBills,
          attendance: parsed.attendance ?? structuredClone(INITIAL_ATTENDANCE),
          payrolls: parsed.payrolls ?? structuredClone(INITIAL_SITE_PAYROLL),
          leaves: parsed.leaves ?? structuredClone(INITIAL_LEAVES),
          devices: normalizedDevices,
          notifications: cleanedNotifications,
          assignmentAuditLog: parsed.assignmentAuditLog ?? structuredClone(INITIAL_ASSIGNMENT_AUDIT),
          systemAuditLogs: mergedAuditLogs,
          scadaStatuses: Array.isArray(parsed.scadaStatuses) ? parsed.scadaStatuses : [],
          scadaTickets: Array.isArray(parsed.scadaTickets) ? parsed.scadaTickets : [],
          materials: Array.isArray(parsed.materials) ? parsed.materials : [],
          materialMovements: Array.isArray(parsed.materialMovements) ? parsed.materialMovements : [],
          vehicles: Array.isArray(parsed.vehicles) ? parsed.vehicles : [],
          fuelLogs: Array.isArray(parsed.fuelLogs) ? parsed.fuelLogs : [],
          siteDocuments: Array.isArray(parsed.siteDocuments) ? parsed.siteDocuments : [],
          siteCorrespondences: (
            Array.isArray(parsed.siteCorrespondences)
              ? parsed.siteCorrespondences
              : buildDefaultSiteCorrespondences(parsed.sites.filter((s) => !s.archived))
          ).map((sc) => {
            if (!sc.draftDoc) return sc;
            const lh = String(sc.draftDoc.letterhead || '').trim();
            const isLegacyDefault =
              lh === 'CMR INFRASTRUCTURE PVT. LTD.' ||
              lh === 'CMR INFRASTRUCTURE PVT. LTD. — O&M DIVISION' ||
              lh === 'CMR INFRASTRUCTURE & WATER PROJECTS DIVISION';
            return {
              ...sc,
              draftDoc: {
                ...sc.draftDoc,
                letterhead: isLegacyDefault ? '' : lh,
                letterSubhead: isLegacyDefault ? '' : sc.draftDoc.letterSubhead,
                pageSize: sc.draftDoc.pageSize || 'A4',
                orientation: sc.draftDoc.orientation || 'portrait',
                bodyAlign: sc.draftDoc.bodyAlign || 'justify',
                letterheadSpaceMm:
                  sc.draftDoc.letterheadSpaceMm && sc.draftDoc.letterheadSpaceMm !== 34
                    ? sc.draftDoc.letterheadSpaceMm
                    : 51,
                tables: Array.isArray(sc.draftDoc.tables) ? sc.draftDoc.tables : [],
              },
            };
          }),
          projectSites: (
            Array.isArray(parsed.projectSites) &&
            parsed.projectSites.some((p) => p.info?.id === 'PRJ-SEHORE-01') &&
            parsed.projectSites.some((p) => p.info?.id === 'PRJ-GWALIOR-02')
              ? parsed.projectSites
              : structuredClone(INITIAL_PROJECT_SITES_DATA)
          ).map((proj) => {
            const seedMatch = INITIAL_PROJECT_SITES_DATA.find((s) => s.info.id === proj.info?.id);
            const rawCors = Array.isArray(proj.correspondences)
              ? proj.correspondences
              : structuredClone(seedMatch?.correspondences ?? []);
            const mergedCors = rawCors.map((c) => {
              const seedCor = seedMatch?.correspondences?.find((sc) => sc.id === c.id);
              const fromParty =
                c.fromParty ||
                seedCor?.fromParty ||
                (c.direction === 'Outward' ? 'CMR Infrastructure Pvt. Ltd.' : c.party);
              const toParty =
                c.toParty ||
                seedCor?.toParty ||
                (c.direction === 'Outward' ? c.party : 'Project Manager, CMR Infrastructure Pvt. Ltd.');
              const rawDraft = c.draftDoc || (seedCor?.draftDoc ? structuredClone(seedCor.draftDoc) : undefined);
              let cleanedDraft = rawDraft;
              if (rawDraft) {
                const lh = String(rawDraft.letterhead || '').trim();
                const isLegacyDefault =
                  lh === 'CMR INFRASTRUCTURE PVT. LTD.' ||
                  lh === 'CMR INFRASTRUCTURE PVT. LTD. — O&M DIVISION' ||
                  lh === 'CMR INFRASTRUCTURE & WATER PROJECTS DIVISION';
                cleanedDraft = {
                  ...rawDraft,
                  letterhead: isLegacyDefault ? '' : lh,
                  letterSubhead: isLegacyDefault ? '' : rawDraft.letterSubhead,
                  pageSize: rawDraft.pageSize || 'A4',
                  orientation: rawDraft.orientation || 'portrait',
                  bodyAlign: rawDraft.bodyAlign || 'justify',
                  letterheadSpaceMm:
                    rawDraft.letterheadSpaceMm && rawDraft.letterheadSpaceMm !== 34
                      ? rawDraft.letterheadSpaceMm
                      : 51,
                  tables: Array.isArray(rawDraft.tables) ? rawDraft.tables : [],
                };
              }
              return {
                ...c,
                fromParty,
                toParty,
                letterReference: c.letterReference || c.replyRef || seedCor?.letterReference,
                recipientEmail: c.recipientEmail || seedCor?.recipientEmail,
                hasDraft: c.hasDraft ?? (Boolean(cleanedDraft) || seedCor?.hasDraft),
                draftDoc: cleanedDraft,
              };
            });
            return {
              ...proj,
              procurementItems: Array.isArray(proj.procurementItems)
                ? proj.procurementItems
                : structuredClone(seedMatch?.procurementItems ?? []),
              procurementImports: Array.isArray(proj.procurementImports) ? proj.procurementImports : [],
              hindrances: Array.isArray(proj.hindrances)
                ? proj.hindrances
                : structuredClone(seedMatch?.hindrances ?? []),
              permissions: Array.isArray(proj.permissions)
                ? proj.permissions
                : structuredClone(seedMatch?.permissions ?? []),
              designDrawings: Array.isArray(proj.designDrawings)
                ? proj.designDrawings
                : structuredClone(seedMatch?.designDrawings ?? []),
              correspondences: mergedCors,
              agreementDetails: proj.agreementDetails
                ? proj.agreementDetails
                : structuredClone(seedMatch?.agreementDetails),
              agreementRecords: Array.isArray(proj.agreementRecords)
                ? proj.agreementRecords
                : structuredClone(seedMatch?.agreementRecords ?? []),
            };
          }),
          passwordHashes: ensurePasswordHashes(parsed.passwordHashes, mergedUsers, migratedEmployees),
          damehdiImportVersion: parsed.damehdiImportVersion,
          damehdiImportSummary: parsed.damehdiImportSummary,
        };
        applyDamehdiSiteData(db);
        recalculateSiteAggregates(db);
        saveDatabase(db);
        return db;
      }
    }
  } catch {
    // Fallback to fresh seed if JSON is unreadable
  }
  const fresh = createSeedDatabase();
  recalculateSiteAggregates(fresh);
  saveDatabase(fresh);
  return fresh;
}

function saveDatabase(db: PortalDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

function getCategoryPrefix(category: EmployeeCategory): { prefix: string; label: string } {
  switch (category) {
    case 'Pump Operator':
      return { prefix: 'PO', label: 'Pump Operator' };
    case 'Valve Operator':
      return { prefix: 'VO', label: 'Valve Operator' };
    case 'Plant Incharge':
      return { prefix: 'PI', label: 'Plant Incharge' };
    case 'Electrician':
      return { prefix: 'ELEC', label: 'Electrician' };
    case 'Fitter':
      return { prefix: 'FIT', label: 'Fitter' };
    case 'Helper':
      return { prefix: 'HELP', label: 'Helper' };
    case 'Technician':
      return { prefix: 'TECH', label: 'Technician' };
    case 'Supervisor':
      return { prefix: 'SUP', label: 'Supervisor' };
    case 'Other Staff':
      return { prefix: 'STAFF', label: 'Other Staff' };
  }
}

function nextEmployeeCode(employees: SiteEmployee[], siteId: string, category: EmployeeCategory): { code: string; defaultName: string } {
  const { prefix, label } = getCategoryPrefix(category);
  const siteEmps = employees.filter((e) => e.siteId === siteId && e.id.startsWith(`${prefix}-`));
  let maxNum = 0;
  for (const e of siteEmps) {
    const suffix = parseInt(e.id.slice(prefix.length + 1), 10);
    if (!Number.isNaN(suffix) && suffix > maxNum) maxNum = suffix;
  }
  const nextNum = String(maxNum + 1).padStart(2, '0');
  return {
    code: `${prefix}-${nextNum}`,
    defaultName: `${label} - ${nextNum}`,
  };
}

let db: PortalDatabase = loadDatabase();

function isAssetAssignedToUser(asset: AssetRecord, userId: string): boolean {
  const uid = userId.trim().toUpperCase();
  if (Array.isArray(asset.assignedOperatorCodes) && asset.assignedOperatorCodes.some((c) => c.toUpperCase() === uid)) {
    return true;
  }
  if (asset.assignedOperatorCode) {
    return asset.assignedOperatorCode.split(',').some((c) => c.trim().toUpperCase() === uid);
  }
  return false;
}

function isPumpAssignedToUser(pump: PumpRecord, userId: string): boolean {
  const uid = userId.trim().toUpperCase();
  if (Array.isArray(pump.operatorCodes) && pump.operatorCodes.some((c) => c.toUpperCase() === uid)) {
    return true;
  }
  return pump.operatorCode.split(',').some((c) => c.trim().toUpperCase() === uid);
}

function isVoAccessibleAssetCategory(category: AssetRecord['category']): boolean {
  return category === 'OHT' || category === 'SUMP' || category === 'OHMBR';
}

function mapEmployeeToPortalRole(emp: SiteEmployee): { role: UserRole; roleLabel: string; initials: string } {
  if (emp.category === 'Plant Incharge') {
    return { role: 'PI', roleLabel: 'Plant Incharge', initials: 'PI' };
  }
  if (emp.category === 'Pump Operator') {
    return { role: 'PO', roleLabel: 'Pump Operator', initials: 'PO' };
  }
  if (emp.category === 'Valve Operator' || emp.additionalRole === 'Valve Operator') {
    return {
      role: 'VO',
      roleLabel: emp.additionalRole ? `${emp.designation || emp.category} / Valve Operator` : 'Valve Operator',
      initials: 'VO',
    };
  }
  return {
    role: 'STAFF',
    roleLabel: emp.designation || emp.category,
    initials: emp.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join(''),
  };
}

function buildPortalUserFromEmployee(emp: SiteEmployee, lastLogin = 'Active Session'): PortalUser {
  const siteName = db.sites.find((s) => s.id === emp.siteId)?.name || emp.siteId;
  const mapped = mapEmployeeToPortalRole(emp);
  return {
    id: emp.id,
    username: emp.username || emp.id,
    name: emp.name,
    initials: mapped.initials,
    role: mapped.role,
    roleLabel: mapped.roleLabel,
    designation: emp.designation || emp.category,
    scopeLabel: `${siteName} · ${emp.assignedAssetId || emp.workLocation || 'Site Staff'}`,
    siteId: emp.siteId,
    status: emp.status === 'Active' ? 'Active' : 'Inactive',
    mustChangePassword: emp.mustChangePassword,
    defaultPasswordFlag: emp.flags?.includes('Default password – change required'),
    photoDataUrl: emp.photoDataUrl,
    lastLogin,
  };
}

function stripSalariesFromEmployees(employees: SiteEmployee[]): SiteEmployee[] {
  return employees.map(({ salaryMonthly: _s, paymentMode: _pm, bankAccountDetails: _ba, ...rest }) => rest);
}

function resolveRequestUser(req: express.Request): PortalUser | null {
  const userId = String(req.header('x-user-id') || '').trim().toUpperCase();
  if (!userId) return null;
  const user = db.users.find(
    (u) =>
      (u.id.toUpperCase() === userId || (u.username && u.username.toUpperCase() === userId)) &&
      u.status === 'Active'
  );
  if (user) return user;
  // Support any active site employee code or username logging in directly
  const emp = db.employees.find(
    (e) =>
      (e.id.toUpperCase() === userId || (e.username && e.username.toUpperCase() === userId)) &&
      e.status === 'Active'
  );
  if (emp) {
    return buildPortalUserFromEmployee(emp, 'Active Session');
  }
  return null;
}

function isOrgAdmin(user: PortalUser | null): boolean {
  return Boolean(user && ['MD', 'CEO', 'OMH', 'HO'].includes(user.role));
}

function isSupervisorUser(user: PortalUser | null): boolean {
  if (!user || user.role !== 'STAFF') return false;
  const label = `${user.designation || ''} ${user.roleLabel || ''}`.toLowerCase();
  return label.includes('supervisor');
}

function canAccessFuelModule(user: PortalUser | null, siteId: string): boolean {
  if (!user) return false;
  if (user.role === 'PI' && user.siteId === siteId) return true;
  if (isSupervisorUser(user) && user.siteId === siteId) return true;
  return false;
}

function isValidImageDataUrl(val: unknown): boolean {
  if (val === undefined || val === null || val === '') return true;
  if (typeof val !== 'string') return false;
  if (val.length > 3_500_000) return false;
  return /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);(base64,|utf8,)/i.test(val);
}

function currentIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function pushSystemAudit(
  entry: Omit<SystemAuditEntry, 'id' | 'timestamp'>
): void {
  db.systemAuditLogs.unshift({
    ...entry,
    id: `SYS-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    timestamp: formatAuditTimestamp(),
  });
}

function pushPortalNotification(
  notif: Omit<PortalNotification, 'id' | 'time' | 'unread'>
): void {
  if (notif.dedupeKey && db.notifications.some((n) => n.dedupeKey === notif.dedupeKey)) {
    return;
  }
  db.notifications.unshift({
    ...notif,
    id: `N-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    time: formatTimeOnly(),
    unread: true,
  });
}

const VALID_MATERIAL_CATEGORIES: MaterialCategory[] = [
  'Chemicals',
  'Consumables',
  'Electrical',
  'Mechanical',
  'Others',
  'Pipes & Fittings',
  'Safety',
  'Spares',
  'Stationery',
  'Tools',
  'Valves',
];

const VALID_SOLVER_STATUSES: ScadaSolverStatus[] = [
  'Reported',
  'Handed Over to SCADA Agency',
  'Under Progress',
  'Resolved',
];

const VALID_VEHICLE_TYPES: VehicleType[] = ['Car', 'Jeep', 'Bike', 'JCB', 'Tractor', 'Other'];
const VALID_FUEL_TYPES: VehicleFuelType[] = ['Diesel', 'Petrol', 'CNG', 'Electric'];
const VALID_VEHICLE_STATUSES: VehicleStatus[] = ['Active', 'Under Repair', 'Returned'];

function canAssignOhtOperator(user: PortalUser | null, siteId: string): boolean {
  if (!user) return false;
  if (isOrgAdmin(user)) return true;
  return user.role === 'PI' && user.siteId === siteId;
}

function formatAuditTimestamp(): string {
  const now = new Date();
  return now.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTimeOnly(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function computeAutoRunningHours(
  startTime: string | null,
  stopTime: string | null
): { isOvernight: boolean; runningHoursAuto: number; runningDurationLabel: string } {
  if (!startTime) {
    return { isOvernight: false, runningHoursAuto: 0, runningDurationLabel: 'Not Started' };
  }
  if (!stopTime) {
    return { isOvernight: false, runningHoursAuto: 0, runningDurationLabel: 'Running Now' };
  }
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = stopTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) {
    return { isOvernight: false, runningHoursAuto: 0, runningDurationLabel: 'Invalid Time' };
  }
  const startTotal = sh * 60 + sm;
  const stopTotal = eh * 60 + em;
  const isOvernight = stopTotal < startTotal;
  const diffMinutes = isOvernight ? 24 * 60 - startTotal + stopTotal : stopTotal - startTotal;
  const hours = Number((diffMinutes / 60).toFixed(2));
  const hPart = String(Math.floor(diffMinutes / 60)).padStart(2, '0');
  const mPart = String(diffMinutes % 60).padStart(2, '0');
  return {
    isOvernight,
    runningHoursAuto: hours,
    runningDurationLabel: `${hPart}h ${mPart}m${isOvernight ? ' (Overnight)' : ''}`,
  };
}

function isValidTimeStr(val: unknown): val is string {
  return typeof val === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(val.trim());
}

function createEmptyPumpOperation(pump: PumpRecord, dateStr: string, siteName: string): PumpDailyOperation {
  return {
    id: `${dateStr}__${pump.id}`,
    date: dateStr,
    siteId: pump.siteId,
    plantName: siteName,
    station: pump.station,
    pumpId: pump.id,
    pumpName: pump.pumpName,
    operatorCode: pump.operatorCode,
    operatorName: pump.operatorName,
    startTime: null,
    startLocked: false,
    stopTime: null,
    stopLocked: false,
    isOvernight: false,
    runningHoursAuto: 0,
    runningDurationLabel: 'Not Started',
    flowMeter: {
      reading: null,
      locked: false,
      status: 'Not Submitted',
      history: [],
    },
    bulkMeter: {
      reading: null,
      locked: false,
      status: 'Not Submitted',
      history: [],
    },
    updatedAt: `${dateStr} ${formatTimeOnly()}`,
  };
}

function applyOhtValveAssignment(params: {
  actingUser: PortalUser;
  siteId: string;
  ohtAssetId: string;
  operatorCode: string | null;
}): { ok: true; asset: AssetRecord; auditEntry: OhtAssignmentAuditEntry } | { ok: false; status: number; error: string } {
  const { actingUser, siteId, ohtAssetId, operatorCode } = params;
  const site = db.sites.find((s) => s.id === siteId && !s.archived);
  if (!site) {
    return { ok: false, status: 404, error: 'Target site not found.' };
  }

  const targetAsset = db.assets.find(
    (a) =>
      a.siteId === siteId &&
      a.category === 'OHT' &&
      !a.archived &&
      a.status !== 'Archived' &&
      (a.id === ohtAssetId || a.name === ohtAssetId)
  );
  if (!targetAsset) {
    return { ok: false, status: 404, error: 'Target OHT asset not found at this site.' };
  }

  const trimmedCode = operatorCode?.trim() || null;
  let newOp: SiteEmployee | undefined;
  if (trimmedCode) {
    newOp = db.employees.find(
      (e) =>
        e.siteId === siteId &&
        e.id.toUpperCase() === trimmedCode.toUpperCase() &&
        e.category === 'Valve Operator' &&
        e.status === 'Active'
    );
    if (!newOp) {
      return {
        ok: false,
        status: 400,
        error: 'Selected operator must be an active Valve Operator belonging to this site.',
      };
    }
  }

  const prevCode = targetAsset.assignedOperatorCode || null;
  const prevName = targetAsset.assignedOperatorName || null;
  const newCode = newOp ? newOp.id : null;
  const newName = newOp ? newOp.name : null;

  if (prevCode === newCode) {
    return {
      ok: true,
      asset: targetAsset,
      auditEntry: {
        id: `AUD-${Date.now().toString().slice(-6)}`,
        siteId,
        siteName: site.name,
        ohtAssetId: targetAsset.id,
        ohtName: targetAsset.name,
        previousOperatorCode: prevCode,
        previousOperatorName: prevName,
        newOperatorCode: newCode,
        newOperatorName: newName,
        changedById: actingUser.id,
        changedByName: actingUser.name,
        changedByRole: actingUser.roleLabel,
        timestamp: formatAuditTimestamp(),
        action: newCode ? (prevCode ? 'Reassigned' : 'Assigned') : 'Removed',
      },
    };
  }

  // Enforce 1-to-1: if new operator was previously assigned to a different OHT on this site, clear that old OHT
  if (newCode) {
    const previousOhtForOperator = db.assets.find(
      (a) =>
        a.siteId === siteId &&
        a.category === 'OHT' &&
        !a.archived &&
        a.status !== 'Archived' &&
        a.id !== targetAsset.id &&
        a.assignedOperatorCode === newCode
    );
    if (previousOhtForOperator) {
      db.assets = db.assets.map((a) =>
        a.id === previousOhtForOperator.id
          ? { ...a, assignedOperatorCode: undefined, assignedOperatorName: undefined, assignedOperatorCodes: [], assignedOperatorNames: [] }
          : a
      );
      db.ohts = db.ohts.map((o) =>
        o.siteId === siteId && o.id === previousOhtForOperator.name
          ? { ...o, operatorCode: 'Unassigned', operatorName: 'Unassigned', operatorCodes: [], operatorNames: [] }
          : o
      );
      db.assignmentAuditLog = [
        {
          id: `AUD-${Date.now().toString().slice(-5)}A`,
          siteId,
          siteName: site.name,
          ohtAssetId: previousOhtForOperator.id,
          ohtName: previousOhtForOperator.name,
          previousOperatorCode: newCode,
          previousOperatorName: newName,
          newOperatorCode: null,
          newOperatorName: null,
          changedById: actingUser.id,
          changedByName: actingUser.name,
          changedByRole: actingUser.roleLabel,
          timestamp: formatAuditTimestamp(),
          action: 'Removed',
        },
        ...db.assignmentAuditLog,
      ];
    }
  }

  // Update target OHT asset
  const updatedAsset: AssetRecord = {
    ...targetAsset,
    assignedOperatorCode: newCode || undefined,
    assignedOperatorName: newName || undefined,
    assignedOperatorCodes: newCode ? [newCode] : [],
    assignedOperatorNames: newName ? [newName] : [],
  };
  db.assets = db.assets.map((a) => (a.id === targetAsset.id ? updatedAsset : a));

  // Clear previous operator's assignedAssetId & assign target OHT to new operator
  db.employees = db.employees.map((e) => {
    if (e.siteId !== siteId) return e;
    if (prevCode && e.id === prevCode) {
      return { ...e, assignedAssetId: undefined };
    }
    if (newCode && e.id === newCode) {
      return { ...e, assignedAssetId: targetAsset.name };
    }
    return e;
  });

  // Update current assigned operator on OhtRecord WITHOUT modifying historical readings/photos
  db.ohts = db.ohts.map((o) =>
    o.siteId === siteId && o.id === targetAsset.name
      ? {
          ...o,
          operatorCode: newCode || 'Unassigned',
          operatorName: newName || 'Unassigned',
          operatorCodes: newCode ? [newCode] : [],
          operatorNames: newName ? [newName] : [],
        }
      : o
  );

  // Keep portal user scopeLabel synced
  db.users = db.users.map((u) => {
    if (u.role !== 'VO' || u.siteId !== siteId) return u;
    if (prevCode && u.id === prevCode && prevCode !== newCode) {
      return { ...u, scopeLabel: `${site.name} · Unassigned` };
    }
    if (newCode && u.id === newCode) {
      return { ...u, scopeLabel: `${site.name} · ${targetAsset.name}` };
    }
    return u;
  });

  const action: OhtAssignmentAuditEntry['action'] = !newCode
    ? 'Removed'
    : prevCode
    ? 'Reassigned'
    : 'Assigned';

  const auditEntry: OhtAssignmentAuditEntry = {
    id: `AUD-${Date.now().toString().slice(-6)}`,
    siteId,
    siteName: site.name,
    ohtAssetId: targetAsset.id,
    ohtName: targetAsset.name,
    previousOperatorCode: prevCode,
    previousOperatorName: prevName,
    newOperatorCode: newCode,
    newOperatorName: newName,
    changedById: actingUser.id,
    changedByName: actingUser.name,
    changedByRole: actingUser.roleLabel,
    timestamp: formatAuditTimestamp(),
    action,
  };

  db.assignmentAuditLog = [auditEntry, ...db.assignmentAuditLog];

  // Notify Plant Incharge and HO Team
  const prevDesc = prevCode ? `${prevCode} (${prevName})` : 'Unassigned';
  const newDesc = newCode ? `${newCode} (${newName})` : 'Unassigned';
  db.notifications = [
    {
      id: `N-${Date.now().toString().slice(-6)}`,
      title: `OHT Assignment ${action} · ${targetAsset.name} (${site.name})`,
      detail: `${prevDesc} → ${newDesc} · Changed by ${actingUser.name}`,
      time: 'Just Now',
      tone: action === 'Removed' ? 'warning' : 'accent',
      unread: true,
      targetView: 'oht-tracker',
      audienceRoles: ['PI', 'MD', 'CEO', 'HO', 'OMH'],
      siteId,
    },
    ...db.notifications,
  ];

  return { ok: true, asset: updatedAsset, auditEntry };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100mb' }));

  // Auth login endpoint (verifies scrypt hashed passwords, enforces first-login change for CMR@XYZ, never exposes hashes)
  app.post('/api/auth/login', (req, res) => {
    const { identifier, password } = req.body as { identifier?: string; password?: string };
    const cleanId = String(identifier || '').trim().toUpperCase();
    const rawPw = String(password || '');
    if (!cleanId || !rawPw) {
      res.status(400).json({ error: 'Username/Employee ID and Password are required.' });
      return;
    }

    const portalUser = db.users.find(
      (u) => u.id.toUpperCase() === cleanId || (u.username && u.username.toUpperCase() === cleanId)
    );
    if (portalUser) {
      if (portalUser.status !== 'Active') {
        res.status(403).json({ error: 'This account is inactive. Contact MD, CEO, O&M Head, or HO Team.' });
        return;
      }
      const storedHash =
        db.passwordHashes[portalUser.id.toUpperCase()] ||
        (portalUser.username ? db.passwordHashes[portalUser.username.toUpperCase()] : undefined);
      if (!verifyPassword(rawPw, storedHash)) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }
      const linkedEmp = db.employees.find(
        (e) =>
          (e.id === portalUser.id || (e.username && portalUser.username && e.username.toUpperCase() === portalUser.username.toUpperCase())) &&
          (!portalUser.siteId || e.siteId === portalUser.siteId)
      );
      if (portalUser.mustChangePassword || linkedEmp?.mustChangePassword) {
        const token = crypto.randomBytes(24).toString('hex');
        const siteName = portalUser.siteId ? db.sites.find((s) => s.id === portalUser.siteId)?.name : undefined;
        firstLoginChallenges.set(token, {
          targetType: 'user',
          userId: portalUser.id,
          siteId: portalUser.siteId,
          username: portalUser.username || portalUser.id,
          name: portalUser.name,
          roleLabel: portalUser.roleLabel,
          siteName,
          expiresAt: Date.now() + 10 * 60 * 1000,
        });
        res.json({
          ok: true,
          requiresPasswordChange: true,
          challengeToken: token,
          pendingUser: {
            id: portalUser.id,
            username: portalUser.username || portalUser.id,
            name: portalUser.name,
            roleLabel: portalUser.roleLabel,
            siteName,
          },
        });
        return;
      }
      portalUser.lastLogin = formatAuditTimestamp();
      saveDatabase(db);
      res.json({ ok: true, user: portalUser });
      return;
    }

    const emp = db.employees.find(
      (e) => e.id.toUpperCase() === cleanId || (e.username && e.username.toUpperCase() === cleanId)
    );
    if (emp) {
      if (emp.status !== 'Active') {
        res.status(403).json({ error: 'This employee account is inactive.' });
        return;
      }
      const key1 = `${emp.siteId}::${emp.id}`.toUpperCase();
      const key2 = emp.id.toUpperCase();
      const key3 = emp.username ? emp.username.toUpperCase() : '';
      const storedHash = db.passwordHashes[key1] || db.passwordHashes[key2] || (key3 ? db.passwordHashes[key3] : undefined);
      if (!verifyPassword(rawPw, storedHash)) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }
      const siteName = db.sites.find((s) => s.id === emp.siteId)?.name || emp.siteId;
      if (emp.mustChangePassword) {
        const token = crypto.randomBytes(24).toString('hex');
        const mapped = mapEmployeeToPortalRole(emp);
        firstLoginChallenges.set(token, {
          targetType: 'emp',
          userId: emp.id,
          siteId: emp.siteId,
          username: emp.username || emp.id,
          name: emp.name,
          roleLabel: mapped.roleLabel,
          siteName,
          expiresAt: Date.now() + 10 * 60 * 1000,
        });
        res.json({
          ok: true,
          requiresPasswordChange: true,
          challengeToken: token,
          pendingUser: {
            id: emp.id,
            username: emp.username || emp.id,
            name: emp.name,
            roleLabel: mapped.roleLabel,
            siteName,
          },
        });
        return;
      }
      const empUser = buildPortalUserFromEmployee(emp, formatAuditTimestamp());
      res.json({ ok: true, user: empUser });
      return;
    }

    res.status(401).json({ error: 'Invalid username or password.' });
  });

  // Mandatory first-login password change endpoint
  app.post('/api/auth/change-first-password', (req, res) => {
    const { challengeToken, newPassword } = req.body as { challengeToken?: string; newPassword?: string };
    if (!challengeToken || !newPassword) {
      res.status(400).json({ error: 'Challenge token and new password are required.' });
      return;
    }
    const challenge = firstLoginChallenges.get(challengeToken);
    if (!challenge || challenge.expiresAt < Date.now()) {
      firstLoginChallenges.delete(challengeToken);
      res.status(401).json({ error: 'Password change session expired. Please sign in again.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      return;
    }
    if (newPassword === DAMEHDI_DEFAULT_PASSWORD) {
      res.status(400).json({ error: 'You cannot reuse the default password. Choose a personal password.' });
      return;
    }

    const newHash = hashPassword(newPassword);
    const stamp = formatAuditTimestamp();
    let authedUser: PortalUser | null = null;

    const targetPortalUser = db.users.find((u) => u.id === challenge.userId);
    const targetEmp = db.employees.find(
      (e) => e.id === challenge.userId && (!challenge.siteId || e.siteId === challenge.siteId)
    );

    if (targetPortalUser) {
      db.passwordHashes[targetPortalUser.id.toUpperCase()] = newHash;
      if (targetPortalUser.username) db.passwordHashes[targetPortalUser.username.toUpperCase()] = newHash;
      targetPortalUser.mustChangePassword = false;
      targetPortalUser.defaultPasswordFlag = false;
      targetPortalUser.lastLogin = stamp;
      authedUser = targetPortalUser;
    }

    if (targetEmp) {
      db.passwordHashes[`${targetEmp.siteId}::${targetEmp.id}`.toUpperCase()] = newHash;
      db.passwordHashes[targetEmp.id.toUpperCase()] = newHash;
      if (targetEmp.username) db.passwordHashes[targetEmp.username.toUpperCase()] = newHash;
      targetEmp.mustChangePassword = false;
      if (Array.isArray(targetEmp.flags)) {
        targetEmp.flags = targetEmp.flags.filter((f) => f !== 'Default password – change required');
      }
      if (!authedUser) {
        authedUser = buildPortalUserFromEmployee(targetEmp, stamp);
      }
    }

    if (!authedUser) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    db.systemAuditLogs.unshift({
      id: `SYS-FLPW-${Date.now().toString().slice(-6)}`,
      category: 'Credential',
      actorId: authedUser.id,
      actorName: authedUser.name,
      actorRole: authedUser.roleLabel,
      targetId: authedUser.id,
      targetName: authedUser.name,
      siteId: authedUser.siteId,
      action: 'First-Login Default Password Changed',
      oldValue: 'Default password (CMR@XYZ) · ••••••••',
      newValue: 'Personal password set (Default flag cleared)',
      timestamp: stamp,
    });

    firstLoginChallenges.delete(challengeToken);
    saveDatabase(db);
    res.json({ ok: true, user: authedUser });
  });

  // Health & DB state read (strictly scoped for VO / PO / STAFF / PI, never returns passwordHashes or unauthorized salaries)
  app.get('/api/state', (req, res) => {
    const user = resolveRequestUser(req);
    recalculateSiteAggregates(db);
    const safeDb = serializeForClient(db);

    if (!user) {
      res.json({
        ...safeDb,
        employees: stripSalariesFromEmployees(safeDb.employees),
        payrolls: [],
        scadaStatuses: [],
        scadaTickets: [],
        materials: [],
        materialMovements: [],
        vehicles: [],
        fuelLogs: [],
        siteDocuments: [],
        siteCorrespondences: [],
        projectSites: undefined,
        damehdiImportSummary: undefined,
      });
      return;
    }

    if (user.role === 'VO' && user.siteId) {
      const assignedSiteId = user.siteId;
      const assignedAssets = db.assets.filter(
        (a) =>
          a.siteId === assignedSiteId &&
          isVoAccessibleAssetCategory(a.category) &&
          !a.archived &&
          a.status !== 'Archived' &&
          isAssetAssignedToUser(a, user.id)
      );
      const assignedNames = new Set(assignedAssets.map((a) => a.name));
      res.json({
        ...safeDb,
        users: safeDb.users.some((u) => u.id === user.id)
          ? safeDb.users.filter((u) => u.id === user.id)
          : [user],
        sites: safeDb.sites.filter((s) => s.id === assignedSiteId),
        assets: assignedAssets,
        employees: stripSalariesFromEmployees(
          safeDb.employees.filter((e) => e.siteId === assignedSiteId && e.id === user.id)
        ),
        ohts: safeDb.ohts.filter((o) => o.siteId === assignedSiteId && assignedNames.has(o.id)),
        pumps: [],
        pumpOperations: [],
        electricityLogs: [],
        pumpApprovalLogs: [],
        tickets: [],
        raBills: [],
        attendance: [],
        payrolls: [],
        leaves: [],
        devices: [],
        notifications: [],
        assignmentAuditLog: [],
        systemAuditLogs: [],
        scadaStatuses: [],
        scadaTickets: [],
        materials: [],
        materialMovements: [],
        vehicles: [],
        fuelLogs: [],
        siteDocuments: [],
        siteCorrespondences: [],
        projectSites: undefined,
        damehdiImportSummary: undefined,
      });
      return;
    }

    if (user.role === 'PO' && user.siteId) {
      const assignedSiteId = user.siteId;
      const assignedPumps = db.pumps.filter(
        (p) => p.siteId === assignedSiteId && isPumpAssignedToUser(p, user.id)
      );
      const assignedPumpIds = new Set(assignedPumps.map((p) => p.id));
      res.json({
        ...safeDb,
        users: safeDb.users.some((u) => u.id === user.id)
          ? safeDb.users.filter((u) => u.id === user.id)
          : [user],
        sites: safeDb.sites.filter((s) => s.id === assignedSiteId),
        assets: safeDb.assets.filter(
          (a) =>
            a.siteId === assignedSiteId &&
            ['IPS', 'Intake', 'WTP', 'SUMP'].includes(a.category) &&
            !a.archived &&
            isAssetAssignedToUser(a, user.id)
        ),
        employees: stripSalariesFromEmployees(
          safeDb.employees.filter((e) => e.siteId === assignedSiteId && e.id.toUpperCase() === user.id.toUpperCase())
        ),
        ohts: [],
        pumps: assignedPumps,
        pumpOperations: safeDb.pumpOperations.filter(
          (op) =>
            op.siteId === assignedSiteId &&
            (assignedPumpIds.has(op.pumpId) || op.operatorCode.toUpperCase() === user.id.toUpperCase())
        ),
        electricityLogs: safeDb.electricityLogs.filter(
          (el) => el.siteId === assignedSiteId && el.operatorCode.toUpperCase() === user.id.toUpperCase()
        ),
        pumpApprovalLogs: safeDb.pumpApprovalLogs.filter(
          (al) =>
            al.siteId === assignedSiteId &&
            (assignedPumpIds.has(al.targetId) || al.operatorCode.toUpperCase() === user.id.toUpperCase())
        ),
        tickets: safeDb.tickets.filter(
          (t) =>
            t.siteId === assignedSiteId &&
            (t.reportedById?.toUpperCase() === user.id.toUpperCase() ||
              (t.equipmentId && assignedPumpIds.has(t.equipmentId)))
        ),
        raBills: [],
        attendance: safeDb.attendance.filter((a) => a.siteId === assignedSiteId && a.id.toUpperCase() === user.id.toUpperCase()),
        payrolls: [],
        leaves: [],
        devices: [],
        notifications: [],
        assignmentAuditLog: [],
        systemAuditLogs: [],
        scadaStatuses: [],
        scadaTickets: [],
        materials: [],
        materialMovements: [],
        vehicles: [],
        fuelLogs: [],
        siteDocuments: [],
        siteCorrespondences: [],
        projectSites: undefined,
        damehdiImportSummary: undefined,
      });
      return;
    }

    if (user.role === 'STAFF' && user.siteId) {
      const assignedSiteId = user.siteId;
      const isSup = isSupervisorUser(user);
      res.json({
        ...safeDb,
        users: safeDb.users.some((u) => u.id === user.id)
          ? safeDb.users.filter((u) => u.id === user.id)
          : [user],
        sites: safeDb.sites.filter((s) => s.id === assignedSiteId),
        assets: [],
        employees: stripSalariesFromEmployees(
          safeDb.employees.filter((e) => e.siteId === assignedSiteId && e.id.toUpperCase() === user.id.toUpperCase())
        ),
        ohts: [],
        pumps: [],
        pumpOperations: [],
        electricityLogs: [],
        pumpApprovalLogs: [],
        tickets: [],
        raBills: [],
        attendance: safeDb.attendance.filter((a) => a.siteId === assignedSiteId && a.id.toUpperCase() === user.id.toUpperCase()),
        payrolls: [],
        leaves: safeDb.leaves.filter((l) => l.siteId === assignedSiteId && l.empId.toUpperCase() === user.id.toUpperCase()),
        devices: [],
        notifications: [],
        assignmentAuditLog: [],
        systemAuditLogs: [],
        scadaStatuses: [],
        scadaTickets: [],
        materials: [],
        materialMovements: [],
        vehicles: isSup ? safeDb.vehicles.filter((v) => v.siteId === assignedSiteId) : [],
        fuelLogs: isSup ? safeDb.fuelLogs.filter((f) => f.siteId === assignedSiteId) : [],
        siteDocuments: [],
        siteCorrespondences: [],
        projectSites: undefined,
        damehdiImportSummary: undefined,
      });
      return;
    }

    if (user.role === 'PI' && user.siteId) {
      const assignedSiteId = user.siteId;
      const todayStr = currentIsoDate();
      const hasTodayScada = db.scadaStatuses.some(
        (s) => s.siteId === assignedSiteId && s.date === todayStr
      );
      if (!hasTodayScada) {
        const siteName = db.sites.find((s) => s.id === assignedSiteId)?.name || assignedSiteId;
        const dedupeKey = `scada-pending-${assignedSiteId}-${todayStr}`;
        if (!db.notifications.some((n) => n.dedupeKey === dedupeKey)) {
          pushPortalNotification({
            title: `SCADA Status Pending Today · ${siteName}`,
            detail: `Daily SCADA Working / Not Working status has not been submitted for ${siteName} (${todayStr}).`,
            tone: 'warning',
            targetView: 'site-dashboard',
            audienceRoles: ['PI'],
            siteId: assignedSiteId,
            dedupeKey,
          });
          saveDatabase(db);
        }
      }
      const refreshedSafe = serializeForClient(db);
      res.json({
        ...refreshedSafe,
        // PI sees only own account + staff of their own site (never MD, CEO, OMH, HO, or other sites)
        users: refreshedSafe.users.filter(
          (u) => u.id === user.id || (u.siteId === assignedSiteId && (u.role === 'PO' || u.role === 'VO' || u.role === 'STAFF'))
        ),
        sites: refreshedSafe.sites.filter((s) => s.id === assignedSiteId),
        assets: refreshedSafe.assets.filter((a) => a.siteId === assignedSiteId),
        employees: refreshedSafe.employees.filter((e) => e.siteId === assignedSiteId),
        ohts: refreshedSafe.ohts.filter((o) => o.siteId === assignedSiteId),
        pumps: refreshedSafe.pumps.filter((p) => p.siteId === assignedSiteId),
        pumpOperations: refreshedSafe.pumpOperations.filter((op) => op.siteId === assignedSiteId),
        electricityLogs: refreshedSafe.electricityLogs.filter((el) => el.siteId === assignedSiteId),
        pumpApprovalLogs: refreshedSafe.pumpApprovalLogs.filter((al) => al.siteId === assignedSiteId),
        tickets: refreshedSafe.tickets.filter((t) => t.siteId === assignedSiteId),
        raBills: refreshedSafe.raBills.filter((b) => b.siteId === assignedSiteId),
        attendance: refreshedSafe.attendance.filter((a) => a.siteId === assignedSiteId),
        payrolls: refreshedSafe.payrolls.filter((p) => p.siteId === assignedSiteId),
        leaves: refreshedSafe.leaves.filter((l) => l.siteId === assignedSiteId),
        devices: refreshedSafe.devices.filter((d) => d.siteId === assignedSiteId),
        assignmentAuditLog: refreshedSafe.assignmentAuditLog.filter((a) => a.siteId === assignedSiteId),
        systemAuditLogs: refreshedSafe.systemAuditLogs.filter((a) => a.siteId === assignedSiteId),
        scadaStatuses: refreshedSafe.scadaStatuses.filter((s) => s.siteId === assignedSiteId),
        scadaTickets: refreshedSafe.scadaTickets.filter((t) => t.siteId === assignedSiteId),
        materials: refreshedSafe.materials.filter((m) => m.siteId === assignedSiteId),
        materialMovements: refreshedSafe.materialMovements.filter((m) => m.siteId === assignedSiteId),
        vehicles: refreshedSafe.vehicles.filter((v) => v.siteId === assignedSiteId),
        fuelLogs: refreshedSafe.fuelLogs.filter((f) => f.siteId === assignedSiteId),
        siteDocuments: refreshedSafe.siteDocuments.filter((d) => d.siteId === assignedSiteId),
        siteCorrespondences: refreshedSafe.siteCorrespondences.filter((c) => c.siteId === assignedSiteId),
        projectSites: undefined,
        damehdiImportSummary: assignedSiteId === DAMEHDI_SITE_ID ? refreshedSafe.damehdiImportSummary : undefined,
      });
      return;
    }

    res.json({
      ...safeDb,
      projectSites: ['MD', 'CEO', 'HO'].includes(user.role) ? safeDb.projectSites : undefined,
    });
  });

  // Project Site Portal actions (strictly restricted to MD, CEO, HO Team)
  app.patch('/api/project-site', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!['MD', 'CEO', 'HO'].includes(user.role)) {
      res.status(403).json({ error: 'Access Denied: Project Site portal is restricted to MD, CEO, and HO Team.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const action = String(body.action || '');
    const projectId = String(body.projectId || '').trim();
    const ps = db.projectSites.find((p) => p.info.id === projectId) || db.projectSites[0];
    if (!ps) {
      res.status(404).json({ error: 'Project site record not found.' });
      return;
    }

    if (action === 'add-dpr') {
      const date = String(body.date || currentIsoDate()).trim();
      const weather = (['Clear', 'Cloudy', 'Rainy'].includes(String(body.weather))
        ? String(body.weather)
        : 'Clear') as 'Clear' | 'Cloudy' | 'Rainy';
      const workSummary = String(body.workSummary || '').trim();
      if (!workSummary) {
        res.status(400).json({ error: 'Work summary is required for DPR.' });
        return;
      }
      const concretePouredCum = Math.max(0, Number(body.concretePouredCum) || 0);
      const pipeLaidMtr = Math.max(0, Number(body.pipeLaidMtr) || 0);
      const manpowerDeployed = Math.max(0, Math.round(Number(body.manpowerDeployed) || 0));
      const equipmentActive = Math.max(0, Math.round(Number(body.equipmentActive) || 0));
      const hindrances = String(body.hindrances || '').trim() || 'None';
      ps.dprs.unshift({
        id: `DPR-${date.replace(/-/g, '')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        date,
        weather,
        workSummary,
        concretePouredCum,
        pipeLaidMtr,
        manpowerDeployed,
        equipmentActive,
        hindrances,
        submittedBy: `${user.name} (${user.roleLabel})`,
      });
    } else if (action === 'update-wbs') {
      const wbsId = String(body.wbsId || '');
      const pkg = ps.workPackages.find((w) => w.id === wbsId);
      if (!pkg) {
        res.status(404).json({ error: 'Work package not found.' });
        return;
      }
      const completedQty = Math.min(pkg.scopeQty, Math.max(0, Number(body.completedQty) || 0));
      pkg.completedQty = Number(completedQty.toFixed(2));
      pkg.progressPct = pkg.scopeQty > 0 ? Number(((pkg.completedQty / pkg.scopeQty) * 100).toFixed(1)) : 0;
      if (['Completed', 'In Progress', 'Delayed', 'Planned'].includes(String(body.status))) {
        pkg.status = String(body.status) as typeof pkg.status;
      } else if (pkg.progressPct >= 100) {
        pkg.status = 'Completed';
      }
      const totalWeight = ps.workPackages.reduce((sum, w) => sum + w.weightagePct, 0) || 100;
      const weighted = ps.workPackages.reduce((sum, w) => sum + (w.progressPct * w.weightagePct) / totalWeight, 0);
      ps.info.physicalProgressPct = Number(weighted.toFixed(1));
    } else if (action === 'update-boq') {
      const boqId = String(body.boqId || '');
      const item = ps.boqItems.find((b) => b.id === boqId);
      if (!item) {
        res.status(404).json({ error: 'BOQ item not found.' });
        return;
      }
      const executedQty = Math.min(item.boqQty, Math.max(0, Number(body.executedQty) || 0));
      item.executedQty = Number(executedQty.toFixed(2));
      if (typeof body.remarks === 'string') {
        item.remarks = body.remarks.trim();
      }
      const totalContract = ps.boqItems.reduce((acc, b) => acc + b.boqQty * b.rateInr, 0);
      const totalExec = ps.boqItems.reduce((acc, b) => acc + b.executedQty * b.rateInr, 0);
      if (totalContract > 0) {
        ps.info.billedValueCr = Number((totalExec / 10_000_000).toFixed(2));
        ps.info.financialProgressPct = Number(((totalExec / totalContract) * 100).toFixed(1));
      }
    } else if (action === 'adjust-material') {
      const matId = String(body.matId || '');
      const mat = ps.materials.find((m) => m.id === matId);
      if (!mat) {
        res.status(404).json({ error: 'Material item not found.' });
        return;
      }
      const mode = String(body.mode || 'receive');
      const qty = Math.max(0, Number(body.qty) || 0);
      if (qty <= 0) {
        res.status(400).json({ error: 'Quantity must be greater than zero.' });
        return;
      }
      if (mode === 'consume') {
        const balance = mat.receivedQty - mat.consumedQty;
        if (qty > balance) {
          res.status(400).json({ error: `Cannot issue ${qty} ${mat.unit}; only ${balance} ${mat.unit} in stock.` });
          return;
        }
        mat.consumedQty = Number((mat.consumedQty + qty).toFixed(2));
      } else {
        mat.receivedQty = Number((mat.receivedQty + qty).toFixed(2));
      }
      mat.lastUpdated = formatAuditTimestamp().slice(0, 11);
    } else if (action === 'toggle-machinery') {
      const eqId = String(body.eqId || '');
      const eq = ps.machinery.find((m) => m.id === eqId);
      if (!eq) {
        res.status(404).json({ error: 'Machinery item not found.' });
        return;
      }
      const nextStatus = String(body.status || '');
      if (!['Working', 'Standby', 'Under Maintenance'].includes(nextStatus)) {
        res.status(400).json({ error: 'Invalid machinery status.' });
        return;
      }
      eq.status = nextStatus as typeof eq.status;
      if (body.hoursToday !== undefined) {
        eq.hoursToday = Math.max(0, Math.min(24, Number(body.hoursToday) || 0));
      }
    } else if (action === 'add-qa-item') {
      const title = String(body.title || '').trim();
      const locationOrElement = String(body.locationOrElement || '').trim();
      if (!title || !locationOrElement) {
        res.status(400).json({ error: 'Title and location/element are required.' });
        return;
      }
      const type = (['Cube Test', 'Hydro Test', 'RFI', 'Safety / TBT', 'Drawing / GFC'].includes(String(body.type))
        ? String(body.type)
        : 'RFI') as 'Cube Test' | 'Hydro Test' | 'RFI' | 'Safety / TBT' | 'Drawing / GFC';
      const resultOrStatus = (['Approved', 'Passed', 'Open', 'Issued', 'Observation'].includes(String(body.resultOrStatus))
        ? String(body.resultOrStatus)
        : 'Open') as 'Approved' | 'Passed' | 'Open' | 'Issued' | 'Observation';
      ps.qaSafetyItems.unshift({
        id: `QA-${Date.now().toString().slice(-5)}`,
        refNo: String(body.refNo || `REF-${Date.now().toString().slice(-4)}`).trim(),
        date: currentIsoDate(),
        type,
        title,
        locationOrElement,
        resultOrStatus,
        inspectorName: String(body.inspectorName || user.name).trim(),
        remarks: String(body.remarks || '').trim() || undefined,
      });
    } else if (action === 'add-procurement-item') {
      const itemName = String(body.itemName || '').trim().slice(0, 240);
      const supplier = String(body.supplier || '').trim().slice(0, 140);
      if (!itemName || !supplier) {
        res.status(400).json({ error: 'Item name and supplier are required.' });
        return;
      }
      const orderedQty = Math.max(0, Number(body.orderedQty) || 0);
      const receivedQty = Math.max(0, Number(body.receivedQty) || 0);
      const unitRateInr = Math.max(0, Number(body.unitRateInr) || 0);
      const totalValueInr = Number((orderedQty * unitRateInr).toFixed(2));
      const allowedStatuses: ProjectProcurementStatus[] = [
        'Ordered',
        'Partially Received',
        'Delivered',
        'Pending Dispatch',
        'Cancelled',
      ];
      const reqStatus = String(body.status || '') as ProjectProcurementStatus;
      const status: ProjectProcurementStatus = allowedStatuses.includes(reqStatus)
        ? reqStatus
        : orderedQty > 0 && receivedQty >= orderedQty
        ? 'Delivered'
        : receivedQty > 0
        ? 'Partially Received'
        : 'Ordered';
      if (!Array.isArray(ps.procurementItems)) ps.procurementItems = [];
      ps.procurementItems.unshift({
        id: `PROC-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        poNumber: String(body.poNumber || `PO/${ps.info.code}/${Date.now().toString().slice(-4)}`).trim().slice(0, 60),
        itemCode: String(body.itemCode || `MAT-${Date.now().toString().slice(-4)}`).trim().slice(0, 60),
        itemName,
        category: String(body.category || 'General').trim().slice(0, 80) || 'General',
        unit: String(body.unit || 'Nos').trim().slice(0, 24) || 'Nos',
        orderedQty: Number(orderedQty.toFixed(2)),
        receivedQty: Number(receivedQty.toFixed(2)),
        unitRateInr: Number(unitRateInr.toFixed(2)),
        totalValueInr,
        supplier,
        orderDate: String(body.orderDate || currentIsoDate()).trim().slice(0, 32),
        expectedDelivery: String(body.expectedDelivery || 'TBD').trim().slice(0, 32) || 'TBD',
        status,
        remarks: String(body.remarks || '').trim().slice(0, 240) || undefined,
      });
    } else if (action === 'update-procurement-receipt') {
      const procId = String(body.procurementId || '').trim();
      const list = Array.isArray(ps.procurementItems) ? ps.procurementItems : [];
      const item = list.find((p) => p.id === procId);
      if (!item) {
        res.status(404).json({ error: 'Procurement item not found.' });
        return;
      }
      if (body.receivedQty !== undefined) {
        item.receivedQty = Number(Math.max(0, Number(body.receivedQty) || 0).toFixed(2));
      }
      const allowedStatuses: ProjectProcurementStatus[] = [
        'Ordered',
        'Partially Received',
        'Delivered',
        'Pending Dispatch',
        'Cancelled',
      ];
      if (allowedStatuses.includes(String(body.status) as ProjectProcurementStatus)) {
        item.status = String(body.status) as ProjectProcurementStatus;
      } else if (item.orderedQty > 0 && item.receivedQty >= item.orderedQty) {
        item.status = 'Delivered';
      } else if (item.receivedQty > 0) {
        item.status = 'Partially Received';
      }
      if (typeof body.expectedDelivery === 'string' && body.expectedDelivery.trim()) {
        item.expectedDelivery = body.expectedDelivery.trim().slice(0, 32);
      }
      if (typeof body.remarks === 'string') {
        item.remarks = body.remarks.trim().slice(0, 240) || undefined;
      }
    } else if (action === 'delete-procurement-item') {
      const procId = String(body.procurementId || '').trim();
      ps.procurementItems = (ps.procurementItems || []).filter((p) => p.id !== procId);
    } else if (action === 'add-hindrance') {
      const title = String(body.title || '').trim().slice(0, 240);
      const locationOrChainage = String(body.locationOrChainage || '').trim().slice(0, 160);
      if (!title || !locationOrChainage) {
        res.status(400).json({ error: 'Hindrance title and location/chainage are required.' });
        return;
      }
      const allowedCats: ProjectHindranceCategory[] = [
        'Land / ROW',
        'Utility Shifting',
        'Forest / Environmental',
        'PWD / NHAI / Railway',
        'Design / Drawing Delay',
        'Local / Village Dispute',
        'Monsoon / Force Majeure',
        'Client / Authority',
        'Other',
      ];
      const category = allowedCats.includes(String(body.category) as ProjectHindranceCategory)
        ? (String(body.category) as ProjectHindranceCategory)
        : 'Other';
      const allowedStatuses: ProjectHindranceStatus[] = ['Open', 'In Progress', 'Escalated', 'Resolved'];
      const status = allowedStatuses.includes(String(body.status) as ProjectHindranceStatus)
        ? (String(body.status) as ProjectHindranceStatus)
        : 'Open';
      if (!Array.isArray(ps.hindrances)) ps.hindrances = [];
      ps.hindrances.unshift({
        id: `HIND-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        refNo: String(body.refNo || `HIND/${ps.info.code}/${ps.hindrances.length + 1}`).trim().slice(0, 60),
        loggedDate: String(body.loggedDate || currentIsoDate()).trim().slice(0, 32),
        title,
        category,
        locationOrChainage,
        affectedPackage: String(body.affectedPackage || 'General Execution').trim().slice(0, 160),
        responsibility: String(body.responsibility || 'Authority / Client').trim().slice(0, 120),
        reportedTo: String(body.reportedTo || ps.info.client).trim().slice(0, 160),
        daysLost: Math.max(0, Math.round(Number(body.daysLost) || 0)),
        eotImpact: Boolean(body.eotImpact),
        status,
        targetDate: String(body.targetDate || '').trim().slice(0, 32) || undefined,
        resolvedDate: status === 'Resolved' ? String(body.resolvedDate || currentIsoDate()).trim().slice(0, 32) : undefined,
        remarks: String(body.remarks || '').trim().slice(0, 300) || undefined,
      });
    } else if (action === 'update-hindrance') {
      const hindId = String(body.hindranceId || '').trim();
      const list = Array.isArray(ps.hindrances) ? ps.hindrances : [];
      const item = list.find((h) => h.id === hindId);
      if (!item) {
        res.status(404).json({ error: 'Hindrance record not found.' });
        return;
      }
      const allowedStatuses: ProjectHindranceStatus[] = ['Open', 'In Progress', 'Escalated', 'Resolved'];
      if (allowedStatuses.includes(String(body.status) as ProjectHindranceStatus)) {
        item.status = String(body.status) as ProjectHindranceStatus;
      }
      if (body.daysLost !== undefined) {
        item.daysLost = Math.max(0, Math.round(Number(body.daysLost) || 0));
      }
      if (body.eotImpact !== undefined) {
        item.eotImpact = Boolean(body.eotImpact);
      }
      if (typeof body.targetDate === 'string') {
        item.targetDate = body.targetDate.trim().slice(0, 32) || undefined;
      }
      if (item.status === 'Resolved') {
        item.resolvedDate = String(body.resolvedDate || item.resolvedDate || currentIsoDate()).trim().slice(0, 32);
      } else {
        item.resolvedDate = undefined;
      }
      if (typeof body.remarks === 'string') {
        item.remarks = body.remarks.trim().slice(0, 300) || undefined;
      }
    } else if (action === 'delete-hindrance') {
      const hindId = String(body.hindranceId || '').trim();
      ps.hindrances = (ps.hindrances || []).filter((h) => h.id !== hindId);
    } else if (action === 'add-permission') {
      const permissionType = String(body.permissionType || '').trim().slice(0, 180);
      const stretchOrLocation = String(body.stretchOrLocation || '').trim().slice(0, 180);
      if (!permissionType || !stretchOrLocation) {
        res.status(400).json({ error: 'Permission type and stretch/location are required.' });
        return;
      }
      const allowedDepts: ProjectPermissionDepartment[] = [
        'PWD Road',
        'NHAI / MPRDC',
        'Forest Dept',
        'Indian Railways',
        'PMGSY / Rural Road',
        'WRD / Canal',
        'Electrical / Discom',
        'Other',
      ];
      const department = allowedDepts.includes(String(body.department) as ProjectPermissionDepartment)
        ? (String(body.department) as ProjectPermissionDepartment)
        : 'PWD Road';
      const allowedStatuses: ProjectPermissionStatus[] = [
        'Not Applied',
        'Submitted',
        'Under Scrutiny',
        'Demand Note Raised',
        'Approved / NOC Issued',
        'Rejected',
      ];
      const status = allowedStatuses.includes(String(body.status) as ProjectPermissionStatus)
        ? (String(body.status) as ProjectPermissionStatus)
        : 'Submitted';
      if (!Array.isArray(ps.permissions)) ps.permissions = [];
      ps.permissions.unshift({
        id: `NOC-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        refNo: String(body.refNo || `NOC/${ps.info.code}/${ps.permissions.length + 1}`).trim().slice(0, 60),
        department,
        permissionType,
        stretchOrLocation,
        lengthOrArea: String(body.lengthOrArea || '—').trim().slice(0, 60),
        applicationDate: String(body.applicationDate || currentIsoDate()).trim().slice(0, 32),
        submittedTo: String(body.submittedTo || department).trim().slice(0, 140),
        feePaidInr: Math.max(0, Number(body.feePaidInr) || 0),
        bgOrSecurityInr: Math.max(0, Number(body.bgOrSecurityInr) || 0),
        status,
        nocNumber: String(body.nocNumber || '').trim().slice(0, 80) || undefined,
        approvalDate: String(body.approvalDate || '').trim().slice(0, 32) || undefined,
        validTill: String(body.validTill || '').trim().slice(0, 32) || undefined,
        remarks: String(body.remarks || '').trim().slice(0, 300) || undefined,
      });
    } else if (action === 'update-permission') {
      const permId = String(body.permissionId || '').trim();
      const list = Array.isArray(ps.permissions) ? ps.permissions : [];
      const item = list.find((p) => p.id === permId);
      if (!item) {
        res.status(404).json({ error: 'Permission / NOC record not found.' });
        return;
      }
      const allowedStatuses: ProjectPermissionStatus[] = [
        'Not Applied',
        'Submitted',
        'Under Scrutiny',
        'Demand Note Raised',
        'Approved / NOC Issued',
        'Rejected',
      ];
      if (allowedStatuses.includes(String(body.status) as ProjectPermissionStatus)) {
        item.status = String(body.status) as ProjectPermissionStatus;
      }
      if (body.feePaidInr !== undefined) item.feePaidInr = Math.max(0, Number(body.feePaidInr) || 0);
      if (body.bgOrSecurityInr !== undefined) item.bgOrSecurityInr = Math.max(0, Number(body.bgOrSecurityInr) || 0);
      if (typeof body.nocNumber === 'string') item.nocNumber = body.nocNumber.trim().slice(0, 80) || undefined;
      if (typeof body.approvalDate === 'string') item.approvalDate = body.approvalDate.trim().slice(0, 32) || undefined;
      if (typeof body.validTill === 'string') item.validTill = body.validTill.trim().slice(0, 32) || undefined;
      if (typeof body.remarks === 'string') item.remarks = body.remarks.trim().slice(0, 300) || undefined;
    } else if (action === 'delete-permission') {
      const permId = String(body.permissionId || '').trim();
      ps.permissions = (ps.permissions || []).filter((p) => p.id !== permId);
    } else if (action === 'add-design-drawing') {
      const drawingNo = String(body.drawingNo || '').trim().slice(0, 80);
      const title = String(body.title || '').trim().slice(0, 220);
      if (!drawingNo || !title) {
        res.status(400).json({ error: 'Drawing number and title are required.' });
        return;
      }
      const allowedDisciplines: ProjectDrawingDiscipline[] = [
        'Civil / Structural',
        'Hydraulic / Process',
        'Pipeline / L-Section',
        'Electro-Mechanical',
        'SCADA / Instrumentation',
        'Architectural',
      ];
      const discipline = allowedDisciplines.includes(String(body.discipline) as ProjectDrawingDiscipline)
        ? (String(body.discipline) as ProjectDrawingDiscipline)
        : 'Civil / Structural';
      const allowedStatuses: ProjectDrawingChecklistStatus[] = [
        'Not Started',
        'Under Preparation',
        'Submitted to PMC',
        'Comments / Resubmit',
        'Approved',
        'GFC Issued',
      ];
      const gfcIssued = Boolean(body.gfcIssued);
      const clientApproved = Boolean(body.clientApproved) || gfcIssued;
      const pmcApproved = Boolean(body.pmcApproved) || clientApproved;
      const pmcSubmitted = Boolean(body.pmcSubmitted) || pmcApproved;
      const designCalcDone = Boolean(body.designCalcDone) || pmcSubmitted;
      const surveyDone = Boolean(body.surveyDone) || designCalcDone;
      const reqStatus = String(body.status || '') as ProjectDrawingChecklistStatus;
      const status: ProjectDrawingChecklistStatus = allowedStatuses.includes(reqStatus)
        ? reqStatus
        : gfcIssued
        ? 'GFC Issued'
        : clientApproved
        ? 'Approved'
        : pmcSubmitted
        ? 'Submitted to PMC'
        : 'Under Preparation';
      if (!Array.isArray(ps.designDrawings)) ps.designDrawings = [];
      ps.designDrawings.unshift({
        id: `DRG-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        drawingNo,
        title,
        discipline,
        structureOrLocation: String(body.structureOrLocation || ps.info.location).trim().slice(0, 140),
        revision: String(body.revision || 'R0').trim().slice(0, 16) || 'R0',
        surveyDone,
        designCalcDone,
        pmcSubmitted,
        pmcApproved,
        clientApproved,
        gfcIssued,
        submissionDate: String(body.submissionDate || currentIsoDate()).trim().slice(0, 32) || undefined,
        approvalDate: gfcIssued || clientApproved ? String(body.approvalDate || currentIsoDate()).trim().slice(0, 32) : undefined,
        status,
        remarks: String(body.remarks || '').trim().slice(0, 260) || undefined,
      });
    } else if (action === 'update-design-drawing') {
      const drgId = String(body.drawingId || '').trim();
      const list = Array.isArray(ps.designDrawings) ? ps.designDrawings : [];
      const item = list.find((d) => d.id === drgId);
      if (!item) {
        res.status(404).json({ error: 'Design & drawing checklist item not found.' });
        return;
      }
      if (body.surveyDone !== undefined) item.surveyDone = Boolean(body.surveyDone);
      if (body.designCalcDone !== undefined) item.designCalcDone = Boolean(body.designCalcDone);
      if (body.pmcSubmitted !== undefined) item.pmcSubmitted = Boolean(body.pmcSubmitted);
      if (body.pmcApproved !== undefined) item.pmcApproved = Boolean(body.pmcApproved);
      if (body.clientApproved !== undefined) item.clientApproved = Boolean(body.clientApproved);
      if (body.gfcIssued !== undefined) item.gfcIssued = Boolean(body.gfcIssued);
      if (typeof body.revision === 'string' && body.revision.trim()) {
        item.revision = body.revision.trim().slice(0, 16);
      }
      const allowedStatuses: ProjectDrawingChecklistStatus[] = [
        'Not Started',
        'Under Preparation',
        'Submitted to PMC',
        'Comments / Resubmit',
        'Approved',
        'GFC Issued',
      ];
      if (allowedStatuses.includes(String(body.status) as ProjectDrawingChecklistStatus)) {
        item.status = String(body.status) as ProjectDrawingChecklistStatus;
      } else {
        item.status = item.gfcIssued
          ? 'GFC Issued'
          : item.clientApproved
          ? 'Approved'
          : item.pmcSubmitted
          ? 'Submitted to PMC'
          : item.designCalcDone || item.surveyDone
          ? 'Under Preparation'
          : 'Not Started';
      }
      if ((item.gfcIssued || item.clientApproved) && !item.approvalDate) {
        item.approvalDate = currentIsoDate();
      }
      if (typeof body.remarks === 'string') {
        item.remarks = body.remarks.trim().slice(0, 260) || undefined;
      }
    } else if (action === 'delete-design-drawing') {
      const drgId = String(body.drawingId || '').trim();
      ps.designDrawings = (ps.designDrawings || []).filter((d) => d.id !== drgId);
    } else if (action === 'add-correspondence' || action === 'save-correspondence-draft') {
      const corId = String(body.correspondenceId || '').trim();
      const refNo = String(body.refNo || '').trim().slice(0, 80);
      const fromParty = String(body.fromParty || '').trim().slice(0, 160);
      const toParty = String(body.toParty || '').trim().slice(0, 160);
      const party = String(body.party || (body.direction === 'Outward' ? toParty : fromParty) || '').trim().slice(0, 160);
      const subject = String(body.subject || '').trim().slice(0, 240);
      if (!refNo || !party || !subject) {
        res.status(400).json({ error: 'Letter No., From/To Party, and Subject are required.' });
        return;
      }
      const rawLink = String(body.emailLink || '').trim().slice(0, 500);
      if (rawLink && !validateSafeEmailLink(rawLink)) {
        res.status(400).json({ error: 'E-mail link must be a valid https://, http://, or mailto: address.' });
        return;
      }
      const recipientEmail = String(body.recipientEmail || '').trim().slice(0, 160);
      if (recipientEmail && /[\s<>]/.test(recipientEmail)) {
        res.status(400).json({ error: 'Recipient email address contains invalid characters.' });
        return;
      }
      const allowedDirs: ProjectCorrespondenceDirection[] = ['Inward', 'Outward', 'E-mail'];
      const direction = allowedDirs.includes(String(body.direction) as ProjectCorrespondenceDirection)
        ? (String(body.direction) as ProjectCorrespondenceDirection)
        : action === 'save-correspondence-draft'
        ? 'Outward'
        : 'Inward';
      const allowedStatuses: ProjectCorrespondenceStatus[] = ['Action Pending', 'Replied', 'Closed', 'For Record'];
      const status = allowedStatuses.includes(String(body.status) as ProjectCorrespondenceStatus)
        ? (String(body.status) as ProjectCorrespondenceStatus)
        : 'Action Pending';
      const allowedCats = ['Technical', 'Billing', 'Hindrance', 'Permission / NOC', 'Contract / Extension', 'General'] as const;
      const category = (allowedCats as readonly string[]).includes(String(body.category))
        ? (String(body.category) as (typeof allowedCats)[number])
        : 'General';
      const letterReference = String(body.letterReference ?? body.replyRef ?? '').trim().slice(0, 120) || undefined;
      const draftDoc = sanitizeDraftDocInput(body.draftDoc, user.name);
      const hasDraft = Boolean(draftDoc || body.hasDraft);
      const effectiveFrom = fromParty || (direction === 'Outward' ? 'CMR Infrastructure Pvt. Ltd.' : party);
      const effectiveTo = toParty || (direction === 'Outward' ? party : 'Project Manager, CMR Infrastructure Pvt. Ltd.');
      const resolvedEmailLink =
        rawLink ||
        (recipientEmail
          ? `mailto:${recipientEmail}?subject=${encodeURIComponent(`${refNo} - ${subject}`)}`
          : undefined);

      if (!Array.isArray(ps.correspondences)) ps.correspondences = [];
      const existing = corId ? ps.correspondences.find((c) => c.id === corId) : undefined;
      if (existing) {
        existing.refNo = refNo;
        existing.direction = direction;
        existing.date = String(body.date || existing.date || currentIsoDate()).trim().slice(0, 32);
        existing.party = party;
        existing.fromParty = effectiveFrom;
        existing.toParty = effectiveTo;
        existing.subject = subject;
        existing.category = category;
        existing.emailLink = resolvedEmailLink;
        existing.recipientEmail = recipientEmail || existing.recipientEmail;
        existing.replyRef = letterReference;
        existing.letterReference = letterReference;
        existing.status = status;
        existing.remarks = String(body.remarks ?? existing.remarks ?? '').trim().slice(0, 300) || undefined;
        if (draftDoc) {
          existing.draftDoc = draftDoc;
          existing.hasDraft = true;
        }
      } else {
        const prefix = direction === 'Outward' ? 'OUT' : direction === 'E-mail' ? 'EML' : 'INW';
        ps.correspondences.unshift({
          id: `COR-${prefix}-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
          refNo,
          direction,
          date: String(body.date || currentIsoDate()).trim().slice(0, 32),
          party,
          fromParty: effectiveFrom,
          toParty: effectiveTo,
          subject,
          category,
          emailLink: resolvedEmailLink,
          recipientEmail: recipientEmail || undefined,
          replyRef: letterReference,
          letterReference,
          status,
          remarks: String(body.remarks || '').trim().slice(0, 300) || undefined,
          hasDraft,
          draftDoc,
        });
      }
    } else if (action === 'update-correspondence') {
      const corId = String(body.correspondenceId || '').trim();
      const list = Array.isArray(ps.correspondences) ? ps.correspondences : [];
      const item = list.find((c) => c.id === corId);
      if (!item) {
        res.status(404).json({ error: 'Correspondence record not found.' });
        return;
      }
      const allowedStatuses: ProjectCorrespondenceStatus[] = ['Action Pending', 'Replied', 'Closed', 'For Record'];
      if (allowedStatuses.includes(String(body.status) as ProjectCorrespondenceStatus)) {
        item.status = String(body.status) as ProjectCorrespondenceStatus;
      }
      if (typeof body.fromParty === 'string' && body.fromParty.trim()) {
        item.fromParty = body.fromParty.trim().slice(0, 160);
      }
      if (typeof body.toParty === 'string' && body.toParty.trim()) {
        item.toParty = body.toParty.trim().slice(0, 160);
      }
      if (typeof body.letterReference === 'string') {
        const cleanRef = body.letterReference.trim().slice(0, 120) || undefined;
        item.letterReference = cleanRef;
        item.replyRef = cleanRef;
      } else if (typeof body.replyRef === 'string') {
        const cleanRef = body.replyRef.trim().slice(0, 120) || undefined;
        item.replyRef = cleanRef;
        item.letterReference = cleanRef;
      }
      if (typeof body.recipientEmail === 'string') {
        const cleanEmail = body.recipientEmail.trim().slice(0, 160);
        if (cleanEmail && /[\s<>]/.test(cleanEmail)) {
          res.status(400).json({ error: 'Recipient email address contains invalid characters.' });
          return;
        }
        item.recipientEmail = cleanEmail || undefined;
      }
      if (typeof body.emailLink === 'string') {
        const rawLink = body.emailLink.trim().slice(0, 500);
        if (!rawLink) {
          item.emailLink = undefined;
        } else {
          if (!validateSafeEmailLink(rawLink)) {
            res.status(400).json({ error: 'E-mail link must be a valid https://, http://, or mailto: address.' });
            return;
          }
          item.emailLink = rawLink;
        }
      }
      if (typeof body.remarks === 'string') {
        item.remarks = body.remarks.trim().slice(0, 300) || undefined;
      }
      if (body.draftDoc) {
        item.draftDoc = sanitizeDraftDocInput(body.draftDoc, user.name);
        item.hasDraft = true;
      }
    } else if (action === 'delete-correspondence') {
      const corId = String(body.correspondenceId || '').trim();
      const storedPdfPath = resolveCorrespondencePdfPath(ps.info.id, corId);
      if (storedPdfPath && fs.existsSync(storedPdfPath)) {
        fs.rmSync(storedPdfPath, { force: true });
      }
      ps.correspondences = (ps.correspondences || []).filter((c) => c.id !== corId);
    } else if (action === 'update-agreement-details') {
      const cur = ps.agreementDetails || {
        agreementNo: ps.info.contractNo,
        signingDate: ps.info.startDate,
        workOrderNo: ps.info.contractNo,
        workOrderDate: ps.info.startDate,
        originalCompletionDate: ps.info.targetCompletionDate,
        defectLiabilityMonths: 12,
        omPeriodYears: 10,
        pbgAmountInr: 0,
        pbgBankAndRef: '',
        pbgValidTill: '',
        carPolicyNo: '',
        carValidTill: '',
        labourLicenseNo: '',
        labourLicenseValidTill: '',
        escalationClause: '',
      };
      ps.agreementDetails = {
        ...cur,
        agreementNo: String(body.agreementNo ?? cur.agreementNo).trim().slice(0, 100),
        signingDate: String(body.signingDate ?? cur.signingDate).trim().slice(0, 32),
        workOrderNo: String(body.workOrderNo ?? cur.workOrderNo).trim().slice(0, 100),
        workOrderDate: String(body.workOrderDate ?? cur.workOrderDate).trim().slice(0, 32),
        originalCompletionDate: String(body.originalCompletionDate ?? cur.originalCompletionDate).trim().slice(0, 32),
        revisedCompletionDate: String(body.revisedCompletionDate ?? cur.revisedCompletionDate ?? '').trim().slice(0, 32) || undefined,
        defectLiabilityMonths: Math.max(0, Math.round(Number(body.defectLiabilityMonths ?? cur.defectLiabilityMonths) || 0)),
        omPeriodYears: Math.max(0, Math.round(Number(body.omPeriodYears ?? cur.omPeriodYears) || 0)),
        pbgAmountInr: Math.max(0, Number(body.pbgAmountInr ?? cur.pbgAmountInr) || 0),
        pbgBankAndRef: String(body.pbgBankAndRef ?? cur.pbgBankAndRef).trim().slice(0, 140),
        pbgValidTill: String(body.pbgValidTill ?? cur.pbgValidTill).trim().slice(0, 32),
        carPolicyNo: String(body.carPolicyNo ?? cur.carPolicyNo).trim().slice(0, 100),
        carValidTill: String(body.carValidTill ?? cur.carValidTill).trim().slice(0, 32),
        labourLicenseNo: String(body.labourLicenseNo ?? cur.labourLicenseNo).trim().slice(0, 100),
        labourLicenseValidTill: String(body.labourLicenseValidTill ?? cur.labourLicenseValidTill).trim().slice(0, 32),
        escalationClause: String(body.escalationClause ?? cur.escalationClause).trim().slice(0, 260),
        remarks: String(body.remarks ?? cur.remarks ?? '').trim().slice(0, 300) || undefined,
      };
    } else if (action === 'add-agreement-record') {
      const refNo = String(body.refNo || '').trim().slice(0, 80);
      const title = String(body.title || '').trim().slice(0, 220);
      if (!refNo || !title) {
        res.status(400).json({ error: 'Agreement reference number and title are required.' });
        return;
      }
      const allowedTypes: ProjectAgreementRecordType[] = [
        'Contract Clause',
        'Bank Guarantee',
        'Insurance Policy',
        'EOT / Amendment',
        'Statutory License',
        'Milestone / Payment Term',
      ];
      const type = allowedTypes.includes(String(body.type) as ProjectAgreementRecordType)
        ? (String(body.type) as ProjectAgreementRecordType)
        : 'Contract Clause';
      const allowedStatuses: ProjectAgreementRecordStatus[] = [
        'Active',
        'Valid',
        'Expiring Soon',
        'Approved',
        'Pending',
        'Expired',
      ];
      const status = allowedStatuses.includes(String(body.status) as ProjectAgreementRecordStatus)
        ? (String(body.status) as ProjectAgreementRecordStatus)
        : 'Active';
      if (!Array.isArray(ps.agreementRecords)) ps.agreementRecords = [];
      ps.agreementRecords.unshift({
        id: `AGR-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        refNo,
        type,
        title,
        issueDate: String(body.issueDate || currentIsoDate()).trim().slice(0, 32),
        validTill: String(body.validTill || '').trim().slice(0, 32) || undefined,
        amountInr: body.amountInr !== undefined && body.amountInr !== '' ? Math.max(0, Number(body.amountInr) || 0) : undefined,
        status,
        remarks: String(body.remarks || '').trim().slice(0, 260) || undefined,
      });
    } else if (action === 'delete-agreement-record') {
      const recId = String(body.recordId || '').trim();
      ps.agreementRecords = (ps.agreementRecords || []).filter((r) => r.id !== recId);
    } else if (action === 'mark-project-complete') {
      if (ps.info.transferredToOm) {
        res.status(400).json({ error: 'Project has already been transferred to O&M Phase.' });
        return;
      }
      ps.info.status = 'Completed';
      ps.info.physicalProgressPct = 100;
      if (typeof body.completionCertificateNo === 'string' && body.completionCertificateNo.trim()) {
        ps.info.completionCertificateNo = body.completionCertificateNo.trim().slice(0, 100);
      }
      pushSystemAudit({
        category: 'Site Data Import',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.roleLabel,
        targetId: ps.info.id,
        targetName: ps.info.name,
        action: 'Project Marked Completed (Ready for O&M Handover)',
        oldValue: `${ps.info.physicalProgressPct}%`,
        newValue: '100% · Completed',
      });
    } else if (action === 'transfer-to-om') {
      if (ps.info.transferredToOm && ps.info.transferredOmSiteId) {
        res.status(400).json({
          error: `This project is already transferred to O&M Phase as "${ps.info.transferredOmSiteName || ps.info.transferredOmSiteId}".`,
        });
        return;
      }
      const omSiteName = String(body.omSiteName || '').trim().slice(0, 80);
      if (!omSiteName) {
        res.status(400).json({ error: 'O&M Site Name is required for handover.' });
        return;
      }
      const group: 'Rewa' | 'Independent' = body.group === 'Rewa' ? 'Rewa' : 'Independent';
      const capMld = Math.max(0.5, Number(body.capMld) || 10);
      const incharge = String(body.incharge || ps.info.projectManager || user.name).trim().slice(0, 100);
      const ohtCountTarget = Math.max(1, Math.min(60, Math.round(Number(body.ohtCount) || 10)));
      const pumpCountTarget = Math.max(1, Math.min(16, Math.round(Number(body.pumpsCount) || 4)));
      const certNo = String(body.completionCertificateNo || '').trim().slice(0, 100);
      const handoverRemarks = String(body.handoverRemarks || '').trim().slice(0, 300);

      let maxSiteNum = db.sites.length;
      for (const s of db.sites) {
        const m = /^SITE-(\d+)$/i.exec(s.id);
        if (m) maxSiteNum = Math.max(maxSiteNum, Number(m[1]));
      }
      const newSiteId = `SITE-${String(maxSiteNum + 1).padStart(2, '0')}`;
      const shortCode = omSiteName.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || `S${maxSiteNum + 1}`;
      const createdAt = currentIsoDate();

      const newSite: SiteInfo = {
        id: newSiteId,
        name: omSiteName,
        group,
        cap: `${capMld} MLD`,
        capMld,
        incharge,
        staff: 0,
        presentToday: 0,
        ohtCount: ohtCountTarget,
        ohtSubmitted: 0,
        ohmbrCount: 1,
        ipsCount: 1,
        pumpsCount: pumpCountTarget,
        motorsCount: pumpCountTarget,
        kwh: '0 kWh',
        kwhNum: 0,
        status: 'Running',
        statusType: 'success',
        subUnits: [
          { name: 'Intake Well', capacity: `${capMld} MLD`, treatedToday: 'Commissioned · Ready', status: 'Running' },
          { name: `${omSiteName} WTP`, capacity: `${capMld} MLD`, treatedToday: 'Transferred from Project', status: 'Running' },
          { name: 'Distribution Network', capacity: `${ohtCountTarget} OHTs`, treatedToday: 'O&M Active', status: 'Running' },
        ],
      };

      const newAssets: AssetRecord[] = [
        {
          id: `AST-${shortCode}-IPS-01`,
          name: 'IPS-01',
          siteId: newSiteId,
          category: 'IPS',
          location: 'Primary Intake & WTP Pumping Station',
          status: 'Active',
          meterId: `EM-${shortCode}-01`,
          createdAt,
          archived: false,
        },
        {
          id: `AST-${shortCode}-OHMBR-01`,
          name: 'OHMBR-01',
          siteId: newSiteId,
          category: 'OHMBR',
          location: `${omSiteName} WTP Campus`,
          status: 'Active',
          createdAt,
          archived: false,
        },
      ];
      for (let i = 1; i <= ohtCountTarget; i++) {
        const num = String(i).padStart(2, '0');
        newAssets.push({
          id: `AST-${shortCode}-OHT-${num}`,
          name: `OHT-${num}`,
          siteId: newSiteId,
          category: 'OHT',
          location: `Zone-${((i - 1) % 4) + 1}`,
          status: 'Active',
          meterId: `BFM-${shortCode}-${num}`,
          createdAt,
          archived: false,
        });
      }

      const newPumps: PumpRecord[] = [];
      for (let i = 1; i <= pumpCountTarget; i++) {
        const num = String(i).padStart(2, '0');
        newPumps.push({
          id: `PMP-${shortCode}-${num}`,
          siteId: newSiteId,
          station: 'IPS-01',
          pumpName: `Pump-${num}`,
          spec: 'Centrifugal / VT Pumping Set',
          meterId: `EM-${shortCode}-${num}`,
          operatorCode: 'Unassigned',
          operatorName: 'Unassigned',
          status: i % 2 === 0 ? 'Standby' : 'Running',
          runningHoursToday: 0,
          idleHoursToday: 24,
          energyMeterKwh: 0,
          energyUsedToday: 0,
          breakdowns30d: 0,
          photoStatus: 'PHOTO NOT SUBMITTED',
          weeklyHours: [],
        });
      }

      db.sites.push(newSite);
      db.assets.push(...newAssets);
      db.pumps.push(...newPumps);
      db.devices.push(...buildDefaultBiometricDevices([newSite]));

      ps.info.status = 'Transferred to O&M';
      ps.info.physicalProgressPct = 100;
      ps.info.transferredToOm = true;
      ps.info.transferredOmSiteId = newSiteId;
      ps.info.transferredOmSiteName = omSiteName;
      ps.info.transferredAt = formatAuditTimestamp();
      ps.info.transferredBy = `${user.name} (${user.roleLabel})`;
      if (certNo) ps.info.completionCertificateNo = certNo;
      if (handoverRemarks) ps.info.handoverRemarks = handoverRemarks;

      recalculateSiteAggregates(db);

      pushSystemAudit({
        category: 'Site Data Import',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.roleLabel,
        targetId: newSiteId,
        targetName: `${omSiteName} (Transferred from ${ps.info.code})`,
        siteId: newSiteId,
        action: 'Project Completed & Transferred to O&M Phase',
        oldValue: `Project ${ps.info.code}`,
        newValue: `O&M Site ${newSiteId} (${omSiteName}) · ${ohtCountTarget} OHTs · ${pumpCountTarget} Pumps`,
        reason: handoverRemarks || undefined,
      });

      pushPortalNotification({
        title: `Project Transferred to O&M Phase · ${omSiteName}`,
        detail: `${ps.info.code} completed & handed over to O&M (${newSiteId}, ${capMld} MLD, ${ohtCountTarget} OHTs) by ${user.name}.`,
        tone: 'success',
        targetView: 'site-dashboard',
        audienceRoles: ['MD', 'CEO', 'OMH', 'HO'],
        siteId: newSiteId,
      });

      saveDatabase(db);
      res.json({
        ok: true,
        projectSites: db.projectSites,
        sites: db.sites,
        assets: db.assets,
        pumps: db.pumps,
        payrolls: db.payrolls,
        devices: db.devices,
        notifications: db.notifications,
        systemAuditLogs: db.systemAuditLogs,
        transferredSite: newSite,
      });
      return;
    } else {
      res.status(400).json({ error: 'Unsupported Project Site action.' });
      return;
    }

    saveDatabase(db);
    res.json({ ok: true, projectSites: db.projectSites });
  });

  // Import Procurement Excel (.xlsx / .xls / .csv) into any Project Site (MD, CEO, HO Team only)
  app.post('/api/project-site/procurement-import', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!['MD', 'CEO', 'HO'].includes(user.role)) {
      res.status(403).json({ error: 'Access Denied: Project Site procurement import is restricted to MD, CEO, and HO Team.' });
      return;
    }

    const body = (req.body || {}) as {
      projectId?: string;
      fileName?: string;
      sheetName?: string;
      mode?: string;
      fileDataBase64?: string;
    };

    const projectId = String(body.projectId || '').trim();
    const ps = db.projectSites.find((p) => p.info.id === projectId) || db.projectSites[0];
    if (!ps) {
      res.status(404).json({ error: 'Target Project Site not found.' });
      return;
    }

    const cleanFileName = path.basename(String(body.fileName || '').trim());
    const fileExt = path.extname(cleanFileName).toLowerCase();
    if (!cleanFileName || !['.xlsx', '.xls', '.csv'].includes(fileExt)) {
      res.status(400).json({ error: 'Only .xlsx, .xls, and .csv procurement spreadsheets are accepted.' });
      return;
    }

    const base64Clean = String(body.fileDataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!base64Clean) {
      res.status(400).json({ error: 'Excel file content is missing.' });
      return;
    }

    const rawBuf = Buffer.from(base64Clean, 'base64');
    if (rawBuf.length === 0 || rawBuf.length > 15 * 1024 * 1024) {
      res.status(400).json({ error: 'Spreadsheet file must be non-empty and under 15 MB.' });
      return;
    }

    const sigCheck = validateSiteDocumentBuffer(rawBuf, fileExt);
    if (!sigCheck.ok) {
      res.status(400).json({ error: sigCheck.error });
      return;
    }

    let parsed;
    try {
      parsed = parseProcurementWorkbookData(
        new Uint8Array(rawBuf),
        body.sheetName ? String(body.sheetName).trim() : undefined
      );
    } catch (err) {
      res.status(400).json({ error: (err as Error).message || 'Unable to parse procurement spreadsheet.' });
      return;
    }

    const importMode: 'append' | 'replace' = body.mode === 'replace' ? 'replace' : 'append';
    const batchId = `IMP-${Date.now().toString().slice(-6)}`;
    const existingList = Array.isArray(ps.procurementItems) ? [...ps.procurementItems] : [];

    const incomingItems: ProjectProcurementItem[] = parsed.items.map((row, idx) => ({
      ...row,
      id: `PROC-${batchId}-${String(idx + 1).padStart(4, '0')}`,
      importBatchId: batchId,
    }));

    if (importMode === 'replace') {
      ps.procurementItems = incomingItems;
    } else {
      for (const inc of incomingItems) {
        const matchIdx = existingList.findIndex(
          (ex) =>
            ex.poNumber.trim().toLowerCase() === inc.poNumber.trim().toLowerCase() &&
            (ex.itemCode.trim().toLowerCase() === inc.itemCode.trim().toLowerCase() ||
              ex.itemName.trim().toLowerCase() === inc.itemName.trim().toLowerCase())
        );
        if (matchIdx >= 0) {
          existingList[matchIdx] = {
            ...inc,
            id: existingList[matchIdx].id,
          };
        } else {
          existingList.unshift(inc);
        }
      }
      ps.procurementItems = existingList.slice(0, 3000);
    }

    const totalBatchValue = Number(
      incomingItems.reduce((sum, item) => sum + item.totalValueInr, 0).toFixed(2)
    );
    const batchRecord = {
      id: batchId,
      fileName: cleanFileName,
      sheetName: parsed.selectedSheet,
      mode: importMode,
      rowsImported: incomingItems.length,
      totalValueInr: totalBatchValue,
      importedBy: `${user.name} (${user.roleLabel})`,
      importedAt: formatAuditTimestamp(),
    };

    if (!Array.isArray(ps.procurementImports)) ps.procurementImports = [];
    ps.procurementImports.unshift(batchRecord);
    ps.procurementImports = ps.procurementImports.slice(0, 30);

    pushSystemAudit({
      category: 'Site Data Import',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: ps.info.id,
      targetName: `${ps.info.code} Procurement`,
      action: `Imported ${incomingItems.length} procurement rows from "${cleanFileName}" (${importMode})`,
      oldValue: `${existingList.length} rows`,
      newValue: `${ps.procurementItems.length} rows · Sheet "${parsed.selectedSheet}"`,
    });

    saveDatabase(db);
    res.json({
      ok: true,
      batch: batchRecord,
      warnings: parsed.warnings,
      projectSites: db.projectSites,
    });
  });

  // Upload Signed & Sealed Final PDF for Project Correspondence (MD / CEO / HO Team)
  app.post('/api/project-site/correspondence-file', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!['MD', 'CEO', 'HO'].includes(user.role)) {
      res.status(403).json({ error: 'Access Denied: Restricted to MD, CEO, and HO Team.' });
      return;
    }
    const body = (req.body || {}) as {
      projectId?: string;
      correspondenceId?: string;
      fileName?: string;
      fileDataBase64?: string;
    };
    const projectId = String(body.projectId || '').trim();
    const correspondenceId = String(body.correspondenceId || '').trim();
    const ps = db.projectSites.find((p) => p.info.id === projectId);
    if (!ps) {
      res.status(404).json({ error: 'Project site not found.' });
      return;
    }
    const corItem: ProjectCorrespondenceItem | undefined = (ps.correspondences || []).find(
      (c) => c.id === correspondenceId
    );
    if (!corItem) {
      res.status(404).json({ error: 'Correspondence entry not found.' });
      return;
    }

    const rawBase64 = String(body.fileDataBase64 || '').trim();
    if (!rawBase64) {
      res.status(400).json({ error: 'No PDF file payload received.' });
      return;
    }
    const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, '');
    if (cleanBase64.length > MAX_CORRESPONDENCE_PDF_BYTES * 1.4) {
      res.status(413).json({ error: 'Uploaded PDF exceeds 12 MB size limit.' });
      return;
    }
    const rawBuf = Buffer.from(cleanBase64, 'base64');
    if (rawBuf.length === 0 || rawBuf.length > MAX_CORRESPONDENCE_PDF_BYTES) {
      res.status(413).json({ error: 'Uploaded PDF must be non-empty and under 12 MB.' });
      return;
    }

    const cleanName = sanitizeDownloadFilename(String(body.fileName || `${corItem.refNo}_Signed.pdf`));
    const finalFileName = cleanName.toLowerCase().endsWith('.pdf') ? cleanName : `${cleanName}.pdf`;
    const pdfCheck = validateSiteDocumentBuffer(rawBuf, '.pdf');
    if (!pdfCheck.ok) {
      res.status(400).json({ error: pdfCheck.error || 'Only valid PDF files (.pdf) are allowed for Final Signed Copy.' });
      return;
    }

    const storedPath = resolveCorrespondencePdfPath(ps.info.id, corItem.id);
    if (!storedPath) {
      res.status(400).json({ error: 'Invalid correspondence identifier.' });
      return;
    }
    if (!fs.existsSync(CORRESPONDENCE_DOCS_DIR)) {
      fs.mkdirSync(CORRESPONDENCE_DOCS_DIR, { recursive: true });
    }
    fs.writeFileSync(storedPath, rawBuf);

    corItem.hasFinalCopy = true;
    corItem.finalPdfFileName = finalFileName;
    corItem.finalPdfSizeBytes = rawBuf.length;
    corItem.finalPdfUploadedAt = formatAuditTimestamp();
    corItem.finalPdfUploadedBy = `${user.name} (${user.roleLabel})`;

    pushSystemAudit({
      category: 'Site Documents',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: corItem.id,
      targetName: `${ps.info.code} · ${corItem.refNo}`,
      action: 'Signed & Sealed Correspondence PDF Uploaded',
      oldValue: corItem.status,
      newValue: `${finalFileName} (${(rawBuf.length / 1024).toFixed(1)} KB)`,
    });

    saveDatabase(db);
    res.json({
      ok: true,
      correspondence: corItem,
      projectSites: db.projectSites,
    });
  });

  // View or Download Signed & Sealed Final PDF for Project Correspondence
  app.get('/api/project-site/correspondence-file/:projectId/:correspondenceId', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!['MD', 'CEO', 'HO'].includes(user.role)) {
      res.status(403).json({ error: 'Access Denied: Restricted to MD, CEO, and HO Team.' });
      return;
    }
    const projectId = String(req.params.projectId || '').trim();
    const correspondenceId = String(req.params.correspondenceId || '').trim();
    const ps = db.projectSites.find((p) => p.info.id === projectId);
    const corItem = ps?.correspondences?.find((c) => c.id === correspondenceId);
    if (!ps || !corItem || !corItem.hasFinalCopy) {
      res.status(404).json({ error: 'Signed PDF file not found.' });
      return;
    }
    const storedPath = resolveCorrespondencePdfPath(ps.info.id, corItem.id);
    if (!storedPath || !fs.existsSync(storedPath)) {
      res.status(404).json({ error: 'Stored PDF file could not be located on server.' });
      return;
    }
    const safeName = sanitizeDownloadFilename(corItem.finalPdfFileName || `${corItem.refNo}_Signed.pdf`);
    const isDownload = req.query.download === '1';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
    );
    fs.createReadStream(storedPath).pipe(res);
  });

  // Single RA Bill privacy check endpoint (enforces site-level privacy for Plant Incharge)
  app.get('/api/ra-bills/:billId', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isOrgAdmin(user) && user.role !== 'PI') {
      res.status(403).json({ error: 'Access Denied' });
      return;
    }
    const bill = db.raBills.find((b) => b.id === req.params.billId);
    if (!bill) {
      res.status(404).json({ error: 'RA Bill not found.' });
      return;
    }
    if (user.role === 'PI' && bill.siteId !== user.siteId) {
      res.status(403).json({ error: 'Access Denied – RA Bill belongs to another site.' });
      return;
    }
    res.json({ bill });
  });

  // Upload user's exact .xlsx / .xls Excel workbook to create or replace an RA Bill
  app.post('/api/ra-bills/upload', async (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isOrgAdmin(user) && user.role !== 'PI') {
      res.status(403).json({ error: 'Access Denied: Only HO/Admins or assigned Plant Incharge can upload RA Bill workbooks.' });
      return;
    }

    const {
      siteId,
      namePeriod,
      editableMode,
      editableRange,
      fileName,
      fileDataBase64,
      billId,
    } = req.body as {
      siteId?: string;
      namePeriod?: string;
      editableMode?: 'all-non-formula' | 'ranges';
      editableRange?: string;
      fileName?: string;
      fileDataBase64?: string;
      billId?: string;
    };

    const targetSiteId = user.role === 'PI' ? user.siteId || '' : String(siteId || '').trim();
    if (user.role === 'PI' && siteId && siteId !== user.siteId) {
      res.status(403).json({ error: 'Access Denied: Plant Incharge can only upload RA Bills for their assigned site.' });
      return;
    }
    const site = db.sites.find((s) => s.id === targetSiteId && !s.archived);
    if (!site) {
      res.status(404).json({ error: 'Target site not found.' });
      return;
    }

    const cleanFileName = path.basename(String(fileName || '').trim());
    if (!cleanFileName || !/\.(xlsx|xls)$/i.test(cleanFileName)) {
      res.status(400).json({ error: 'Please upload a valid .xlsx or .xls Excel workbook.' });
      return;
    }

    const base64Clean = String(fileDataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!base64Clean) {
      res.status(400).json({ error: 'Excel file content is missing.' });
      return;
    }
    const rawBuf = Buffer.from(base64Clean, 'base64');
    if (rawBuf.length === 0 || rawBuf.length > 8 * 1024 * 1024) {
      res.status(400).json({ error: 'Excel workbook must be non-empty and under 8 MB.' });
      return;
    }

    const mode: 'all-non-formula' | 'ranges' = editableMode === 'ranges' ? 'ranges' : 'all-non-formula';
    const rangeSpec = mode === 'ranges' ? String(editableRange || '').trim() : 'All non-formula cells';

    let parsed: { xlsxBuffer: Buffer; sheets: RaWorkbookSheet[] };
    try {
      parsed = await parseExcelBufferToWorkbook(rawBuf, cleanFileName, mode, rangeSpec);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message || 'Failed to parse Excel workbook.' });
      return;
    }

    let targetBill: RaBill | undefined;
    if (billId) {
      targetBill = db.raBills.find((b) => b.id === billId);
      if (!targetBill) {
        res.status(404).json({ error: 'Target RA Bill not found.' });
        return;
      }
      if (user.role === 'PI' && targetBill.siteId !== user.siteId) {
        res.status(403).json({ error: 'Access Denied – RA Bill belongs to another site.' });
        return;
      }
    }

    const newBillId = targetBill?.id || `BILL-${Date.now().toString().slice(-6)}`;
    const workbookPath = resolveWorkbookPath(newBillId);
    if (!workbookPath) {
      res.status(400).json({ error: 'Invalid RA Bill identifier.' });
      return;
    }

    if (!fs.existsSync(RA_WORKBOOKS_DIR)) {
      fs.mkdirSync(RA_WORKBOOKS_DIR, { recursive: true });
    }
    fs.writeFileSync(workbookPath, parsed.xlsxBuffer);

    const completion = computeWorkbookCompletion(parsed.sheets, mode, rangeSpec);
    const nowDisplay = formatAuditTimestamp();
    const periodLabel = String(namePeriod || targetBill?.namePeriod || cleanFileName.replace(/\.(xlsx|xls)$/i, '')).trim();
    const siteShort = site.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || site.id.slice(-2);

    const updatedBill: RaBill = {
      id: newBillId,
      billNumber:
        targetBill?.billNumber ||
        `CMR-${siteShort}-RA${String(db.raBills.filter((b) => b.siteId === site.id).length + 1).padStart(2, '0')}`,
      siteId: site.id,
      siteName: site.name,
      namePeriod: periodLabel,
      updatedBy: user.name,
      status: targetBill?.status || 'Not Started',
      mandatoryFilled: completion.filled,
      mandatoryTotal: completion.total,
      editableRange: rangeSpec || 'All non-formula cells',
      editableMode: mode,
      hasWorkbook: true,
      sourceFileName: cleanFileName,
      uploadedAt: nowDisplay,
      uploadedBy: user.name,
      sheetNames: parsed.sheets.map((s) => s.name),
      workbookSheets: parsed.sheets,
      rows: [],
      comments: [
        {
          author: `${user.name} (${user.roleLabel})`,
          role: user.roleLabel,
          text: `${targetBill ? 'Replaced' : 'Uploaded'} exact Excel workbook: ${cleanFileName} (${parsed.sheets.length} sheet(s))`,
          version: targetBill ? `v${targetBill.comments.length + 1}` : 'v1',
          timestamp: nowDisplay,
        },
        ...(targetBill?.comments || []),
      ],
    };

    if (targetBill) {
      db.raBills = db.raBills.map((b) => (b.id === targetBill!.id ? updatedBill : b));
    } else {
      db.raBills = [updatedBill, ...db.raBills];
    }

    pushSystemAudit({
      category: 'Site Data Import',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: updatedBill.id,
      targetName: `${site.name} · ${updatedBill.namePeriod}`,
      siteId: site.id,
      action: targetBill ? 'RA Bill Excel Workbook Replaced' : 'RA Bill Excel Workbook Uploaded',
      oldValue: targetBill?.sourceFileName || 'None',
      newValue: `${cleanFileName} (${parsed.sheets.length} sheets)`,
    });

    pushPortalNotification({
      title: `RA Bill Excel Uploaded · ${site.name}`,
      detail: `${user.name} uploaded "${cleanFileName}" for ${updatedBill.namePeriod}.`,
      tone: 'accent',
      targetView: 'ra-bill-editor',
      audienceRoles: ['MD', 'CEO', 'OMH', 'HO', 'PI'],
      siteId: site.id,
    });

    saveDatabase(db);
    res.status(targetBill ? 200 : 201).json({ ok: true, bill: updatedBill });
  });

  // Update cells directly inside the user's uploaded Excel workbook
  app.patch('/api/ra-bills/:billId/cells', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isOrgAdmin(user) && user.role !== 'PI') {
      res.status(403).json({ error: 'Access Denied' });
      return;
    }
    const bill = db.raBills.find((b) => b.id === req.params.billId);
    if (!bill) {
      res.status(404).json({ error: 'RA Bill not found.' });
      return;
    }
    if (user.role === 'PI' && bill.siteId !== user.siteId) {
      res.status(403).json({ error: 'Access Denied – RA Bill belongs to another site.' });
      return;
    }
    if (!bill.hasWorkbook || !bill.workbookSheets) {
      res.status(400).json({ error: 'No Excel workbook uploaded for this RA Bill yet.' });
      return;
    }

    const { edits, allowFormulaOverride } = req.body as {
      edits?: { sheetName: string; cellRef: string; value: string | number | boolean | null }[];
      allowFormulaOverride?: boolean;
    };
    if (!Array.isArray(edits) || edits.length === 0) {
      res.status(400).json({ error: 'Cell edits array is required.' });
      return;
    }

    const mode: 'all-non-formula' | 'ranges' = bill.editableMode === 'ranges' ? 'ranges' : 'all-non-formula';
    const canModifyExistingFormula = mode === 'all-non-formula' && Boolean(allowFormulaOverride);
    const sheetNames = bill.workbookSheets.map((s) => s.name);
    const ranges = mode === 'ranges' ? parseEditableRanges(bill.editableRange, sheetNames) : [];

    for (const edit of edits) {
      const sheet = bill.workbookSheets.find((s) => s.name === edit.sheetName);
      if (!sheet) {
        res.status(404).json({ error: `Worksheet "${edit.sheetName}" not found.` });
        return;
      }
      const parsedRef = parseA1Ref(edit.cellRef);
      if (!parsedRef || parsedRef.row > sheet.rowCount || parsedRef.col > sheet.colCount) {
        res.status(400).json({ error: `Invalid cell reference "${edit.cellRef}".` });
        return;
      }
      const normRef = `${colIndexToLetter(parsedRef.col)}${parsedRef.row}`;
      const existingCell = sheet.cells[normRef];
      if (existingCell?.formula && !canModifyExistingFormula) {
        res.status(400).json({ error: `Cell ${sheet.name}!${normRef} contains an Excel formula and is protected.` });
        return;
      }
      if (mode === 'ranges' && !isCellInEditableRanges(ranges, sheet.name, parsedRef.row, parsedRef.col)) {
        res.status(403).json({ error: `Cell ${sheet.name}!${normRef} is outside allowed editable ranges.` });
        return;
      }

      if (typeof edit.value === 'string' && edit.value.trim().startsWith('=') && edit.value.trim().length > 1) {
        const check = validateSafeSpreadsheetFormula(edit.value);
        if (!check.ok || !check.formula) {
          res.status(400).json({ error: check.error || 'Invalid or restricted Excel formula.' });
          return;
        }
        sheet.cells[normRef] = {
          ref: normRef,
          row: parsedRef.row,
          col: parsedRef.col,
          value: null,
          formula: check.formula,
          cachedResult: null,
          dataType: 'formula',
          editable: false,
          ...(existingCell?.style ? { style: existingCell.style } : {}),
        };
        continue;
      }

      // Normalize scalar value: numeric strings become numbers; prevent accidental injection on @/\t/\r or bare "="
      let nextVal: string | number | boolean | null = edit.value;
      if (typeof nextVal === 'string') {
        const trimmed = nextVal.trim();
        if (trimmed === '') {
          nextVal = null;
        } else if (/^[+-]?\d+(\.\d+)?$/.test(trimmed)) {
          const num = Number(trimmed);
          nextVal = Number.isFinite(num) ? num : trimmed;
        } else if (/^[=@\t\r]/.test(trimmed)) {
          nextVal = `'${trimmed}`;
        } else {
          nextVal = nextVal;
        }
      }

      sheet.cells[normRef] = {
        ref: normRef,
        row: parsedRef.row,
        col: parsedRef.col,
        value: nextVal,
        dataType:
          nextVal === null
            ? 'empty'
            : typeof nextVal === 'number'
            ? 'number'
            : typeof nextVal === 'boolean'
            ? 'boolean'
            : 'string',
        editable: true,
        ...(existingCell?.style ? { style: existingCell.style } : {}),
      };
    }

    // Recompute all formula cachedResult values across the workbook
    const recomputed = evaluateWorkbookFormulas(bill.workbookSheets);
    for (const sh of bill.workbookSheets) {
      for (const [cRef, cell] of Object.entries(sh.cells)) {
        if (cell.formula) {
          cell.cachedResult = recomputed[sh.name]?.[cRef] ?? cell.cachedResult ?? null;
        }
      }
    }

    const completion = computeWorkbookCompletion(bill.workbookSheets, mode, bill.editableRange);
    bill.mandatoryFilled = completion.filled;
    bill.mandatoryTotal = completion.total;
    bill.updatedBy = user.name;
    if (bill.status === 'Not Started') bill.status = 'In Progress';

    saveDatabase(db);
    res.json({ ok: true, bill });
  });

  app.patch('/api/ra-bills/:billId/status', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isOrgAdmin(user) && user.role !== 'PI') {
      res.status(403).json({ error: 'Access Denied' });
      return;
    }
    const bill = db.raBills.find((b) => b.id === req.params.billId);
    if (!bill) {
      res.status(404).json({ error: 'RA Bill not found.' });
      return;
    }
    if (user.role === 'PI' && bill.siteId !== user.siteId) {
      res.status(403).json({ error: 'Access Denied – RA Bill belongs to another site.' });
      return;
    }

    const { status } = req.body as { status?: RaBill['status'] };
    const validStatuses: RaBill['status'][] = ['Not Started', 'In Progress', 'Ready for Review', 'Completed', 'Submitted'];
    if (!status || !validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid RA Bill status.' });
      return;
    }
    if ((status === 'Completed' || status === 'Submitted') && !isOrgAdmin(user)) {
      res.status(403).json({ error: 'Only HO / MD / CEO / O&M Head can mark an RA Bill Completed or Submitted.' });
      return;
    }

    const oldStatus = bill.status;
    bill.status = status;
    bill.updatedBy = user.name;
    bill.comments.unshift({
      author: `${user.name} (${user.roleLabel})`,
      role: user.roleLabel,
      text: `Status changed: ${oldStatus} → ${status}`,
      version: `v${bill.comments.length + 1}`,
      timestamp: formatAuditTimestamp(),
    });

    pushPortalNotification({
      title: `RA Bill ${status} · ${bill.siteName}`,
      detail: `${bill.namePeriod} (${bill.billNumber}) marked "${status}" by ${user.name}.`,
      tone: status === 'Completed' || status === 'Submitted' ? 'success' : 'warning',
      targetView: status === 'Ready for Review' ? 'ho-ra-bills' : 'ra-bill-editor',
      audienceRoles: status === 'Ready for Review' ? ['MD', 'CEO', 'OMH', 'HO'] : ['PI', 'HO', 'MD', 'CEO', 'OMH'],
      siteId: bill.siteId,
    });

    saveDatabase(db);
    res.json({ ok: true, bill });
  });

  app.post('/api/ra-bills/:billId/comments', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isOrgAdmin(user) && user.role !== 'PI') {
      res.status(403).json({ error: 'Access Denied' });
      return;
    }
    const bill = db.raBills.find((b) => b.id === req.params.billId);
    if (!bill) {
      res.status(404).json({ error: 'RA Bill not found.' });
      return;
    }
    if (user.role === 'PI' && bill.siteId !== user.siteId) {
      res.status(403).json({ error: 'Access Denied – RA Bill belongs to another site.' });
      return;
    }

    const text = String((req.body as { text?: string }).text || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Comment text is required.' });
      return;
    }
    bill.comments.unshift({
      author: `${user.name} (${user.roleLabel})`,
      role: user.roleLabel,
      text,
      version: `v${bill.comments.length + 1}`,
      timestamp: formatAuditTimestamp(),
    });
    saveDatabase(db);
    res.status(201).json({ ok: true, bill });
  });

  // Download the user's exact uploaded .xlsx workbook with edited cell values patched in place
  app.get('/api/ra-bills/:billId/download', async (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isOrgAdmin(user) && user.role !== 'PI') {
      res.status(403).json({ error: 'Access Denied' });
      return;
    }
    const bill = db.raBills.find((b) => b.id === req.params.billId);
    if (!bill) {
      res.status(404).json({ error: 'RA Bill not found.' });
      return;
    }
    if (user.role === 'PI' && bill.siteId !== user.siteId) {
      res.status(403).json({ error: 'Access Denied – RA Bill belongs to another site.' });
      return;
    }
    const workbookPath = resolveWorkbookPath(bill.id);
    if (!workbookPath || !fs.existsSync(workbookPath) || !bill.hasWorkbook || !bill.workbookSheets) {
      res.status(404).json({ error: 'Original uploaded Excel workbook not found for this RA Bill.' });
      return;
    }

    try {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(workbookPath);
      const evaluated = evaluateWorkbookFormulas(bill.workbookSheets);

      for (const parsedSheet of bill.workbookSheets) {
        const ws = wb.getWorksheet(parsedSheet.name);
        if (!ws) continue;
        for (const [ref, parsedCell] of Object.entries(parsedSheet.cells)) {
          const targetCell = ws.getCell(ref);
          if (targetCell.isMerged && targetCell.master && targetCell.master.address !== targetCell.address) {
            continue;
          }
          if (parsedCell.formula || parsedCell.dataType === 'formula') {
            const cleanFormula = String(parsedCell.formula || '').replace(/^=/, '').trim();
            if (cleanFormula) {
              const calcRes = evaluated[parsedSheet.name]?.[ref] ?? parsedCell.cachedResult;
              targetCell.value =
                calcRes !== undefined && calcRes !== null && typeof calcRes !== 'object'
                  ? { formula: cleanFormula, result: calcRes }
                  : { formula: cleanFormula };
            }
            continue;
          }
          if (targetCell.formula) continue;
          if (parsedCell.value === null || parsedCell.value === undefined || parsedCell.value === '') {
            targetCell.value = null;
          } else if (typeof parsedCell.value === 'string' && /^[=@\t\r]/.test(parsedCell.value)) {
            targetCell.value = `'${parsedCell.value}`;
          } else {
            targetCell.value = parsedCell.value;
          }
        }
      }

      wb.calcProperties.fullCalcOnLoad = true;
      const outBuf = await wb.xlsx.writeBuffer();
      const baseName = (bill.sourceFileName || `${bill.billNumber}.xlsx`)
        .replace(/\.xls$/i, '.xlsx')
        .replace(/[^A-Za-z0-9._-]/g, '_');

      pushSystemAudit({
        category: 'Problem Register Export',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.roleLabel,
        targetId: bill.id,
        targetName: `${bill.siteName} · ${bill.namePeriod}`,
        siteId: bill.siteId,
        action: 'RA Bill Excel Workbook Downloaded',
        oldValue: baseName,
        newValue: `${bill.status} (${bill.mandatoryFilled}/${bill.mandatoryTotal})`,
      });
      saveDatabase(db);

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}"`);
      res.send(Buffer.from(outBuf as ArrayBuffer));
    } catch {
      res.status(500).json({ error: 'Failed to generate Excel workbook download.' });
    }
  });

  // Single OHT / Sump / MBR check endpoint (enforces VO assignment)
  app.get('/api/ohts/:ohtId', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ohtId = req.params.ohtId;
    if (user.role === 'VO') {
      const assignedOht = db.assets.find(
        (a) =>
          a.siteId === user.siteId &&
          isVoAccessibleAssetCategory(a.category) &&
          !a.archived &&
          a.status !== 'Archived' &&
          isAssetAssignedToUser(a, user.id) &&
          (a.id === ohtId || a.name === ohtId)
      );
      if (!assignedOht) {
        res.status(403).json({ error: 'Access Denied – You are not assigned to this OHT' });
        return;
      }
      const record = db.ohts.find((o) => o.siteId === user.siteId && o.id === assignedOht.name);
      res.json({ asset: assignedOht, oht: record || null });
      return;
    }
    if (user.siteId) {
      const asset = db.assets.find(
        (a) => a.siteId === user.siteId && isVoAccessibleAssetCategory(a.category) && (a.id === ohtId || a.name === ohtId)
      );
      if (!asset) {
        res.status(403).json({ error: 'Forbidden: OHT belongs to another site.' });
        return;
      }
    }
    const record = db.ohts.find((o) => o.id === ohtId);
    res.json({ oht: record || null });
  });

  // Submit reading for an OHT / Sump / MBR (strictly enforces VO assignment)
  app.post('/api/ohts/:ohtId/readings', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ohtId = req.params.ohtId;
    const { reading, shift, photoSubmitted, photoFilename, remarks, photoDataUrl, siteId } = req.body as {
      reading: number;
      shift: 'Morning' | 'Evening';
      photoSubmitted: boolean;
      photoFilename?: string;
      remarks?: string;
      photoDataUrl?: string;
      siteId?: string;
    };

    const targetSiteId = user.siteId || siteId || 'SITE-05';
    const targetAsset = db.assets.find(
      (a) =>
        a.siteId === targetSiteId &&
        isVoAccessibleAssetCategory(a.category) &&
        !a.archived &&
        a.status !== 'Archived' &&
        (a.id === ohtId || a.name === ohtId)
    );

    if (!targetAsset) {
      res.status(404).json({ error: 'OHT asset not found.' });
      return;
    }

    if (user.role === 'VO' && !isAssetAssignedToUser(targetAsset, user.id)) {
      res.status(403).json({ error: 'Access Denied – You are not assigned to this OHT' });
      return;
    }

    if (user.role === 'PO' || user.role === 'STAFF') {
      res.status(403).json({ error: 'Forbidden: Only assigned Valve Operators or authorized admins can submit OHT readings.' });
      return;
    }

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const existingRec = db.ohts.find((o) => o.siteId === targetSiteId && o.id === targetAsset.name);
    const prevReading = existingRec?.prevReading ?? 10000;
    const netFlow = Number((Number(reading) - prevReading).toFixed(1));
    const entry = {
      dateShift: `09 Dec · ${shift || 'Morning'}`,
      prevKl: prevReading,
      currKl: Number(reading),
      netFlowKl: netFlow,
      submittedBy: user.id,
      submittedByName: user.name,
      photoStatus: photoSubmitted ? ('PHOTO SUBMITTED' as const) : ('PHOTO NOT SUBMITTED' as const),
      photoFilename: photoSubmitted ? photoFilename || `IMG_${targetAsset.meterId || targetAsset.name}_09DEC.jpg` : undefined,
      remarks,
    };

    if (existingRec) {
      db.ohts = db.ohts.map((o) =>
        o.siteId === targetSiteId && o.id === targetAsset.name
          ? {
              ...o,
              currentReading: Number(reading),
              lastSubmitted: `09 Dec, ${nowTime}`,
              photoStatus: entry.photoStatus,
              photoFilename: entry.photoFilename,
              photoDataUrl: photoDataUrl || o.photoDataUrl,
              history: [entry, ...o.history],
            }
          : o
      );
    } else {
      db.ohts.push({
        id: targetAsset.name,
        siteId: targetSiteId,
        zone: targetAsset.location,
        operatorCode: targetAsset.assignedOperatorCode || user.id,
        operatorName: targetAsset.assignedOperatorName || user.name,
        meterId: targetAsset.meterId || `BFM-${targetSiteId.slice(-2)}`,
        minMaxFlow: '110 – 220 kL/day',
        currentReading: Number(reading),
        prevReading,
        lastSubmitted: `09 Dec, ${nowTime}`,
        photoStatus: entry.photoStatus,
        photoFilename: entry.photoFilename,
        photoDataUrl,
        history: [entry],
      });
    }

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.status(201).json({ ok: true, entry });
  });

  // Dedicated OHT Valve Operator Assignment Endpoint (PI own site, HO Team / OMH all sites)
  app.post('/api/oht-assignments', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { siteId, ohtAssetId, operatorCode } = req.body as {
      siteId?: string;
      ohtAssetId?: string;
      operatorCode?: string | null;
    };
    const effectiveSiteId = siteId || user.siteId;
    if (!effectiveSiteId || !ohtAssetId) {
      res.status(400).json({ error: 'siteId and ohtAssetId are required.' });
      return;
    }
    if (!canAssignOhtOperator(user, effectiveSiteId)) {
      res.status(403).json({
        error:
          user.role === 'PI'
            ? 'Forbidden: Plant Incharge can assign Valve Operators only within their own site.'
            : 'Forbidden: Only Plant Incharge (own site) or Head Office Team can assign Valve Operators.',
      });
      return;
    }

    const result = applyOhtValveAssignment({
      actingUser: user,
      siteId: effectiveSiteId,
      ohtAssetId,
      operatorCode: operatorCode ?? null,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.json({ ok: true, asset: result.asset, auditEntry: result.auditEntry });
  });

  // Reset demo baseline
  app.post('/api/state/reset', (_req, res) => {
    if (fs.existsSync(SITE_DOCS_DIR)) {
      for (const entry of fs.readdirSync(SITE_DOCS_DIR)) {
        const target = path.resolve(SITE_DOCS_DIR, entry);
        if (target.startsWith(SITE_DOCS_DIR + path.sep)) {
          fs.rmSync(target, { force: true });
        }
      }
    }
    if (fs.existsSync(CORRESPONDENCE_DOCS_DIR)) {
      for (const entry of fs.readdirSync(CORRESPONDENCE_DOCS_DIR)) {
        const target = path.resolve(CORRESPONDENCE_DOCS_DIR, entry);
        if (target.startsWith(CORRESPONDENCE_DOCS_DIR + path.sep)) {
          fs.rmSync(target, { force: true });
        }
      }
    }
    db = createSeedDatabase();
    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.json(serializeForClient(db));
  });

  // Sync operational data (OHT readings, pump readings, breakdowns, attendance, RA bills, leaves)
  app.post('/api/state/operational', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication header x-user-id required.' });
      return;
    }
    const { ohts, pumps, tickets, raBills, attendance, payrolls, leaves, notifications } = req.body as Partial<PortalDatabase>;

    if (Array.isArray(ohts)) {
      if (user.role === 'VO' && user.siteId) {
        const assignedAssets = db.assets.filter(
          (a) =>
            a.siteId === user.siteId &&
            isVoAccessibleAssetCategory(a.category) &&
            !a.archived &&
            a.status !== 'Archived' &&
            isAssetAssignedToUser(a, user.id)
        );
        const allowedNames = new Set(assignedAssets.map((a) => a.name));
        if (assignedAssets.length === 0 || ohts.some((o) => o.siteId !== user.siteId || !allowedNames.has(o.id))) {
          res.status(403).json({ error: 'Access Denied – You are not assigned to this OHT' });
          return;
        }
        const others = db.ohts.filter((o) => !(o.siteId === user.siteId && allowedNames.has(o.id)));
        db.ohts = [...ohts.filter((o) => o.siteId === user.siteId && allowedNames.has(o.id)), ...others];
      } else if (user.siteId) {
        const others = db.ohts.filter((o) => o.siteId !== user.siteId);
        db.ohts = [...ohts.filter((o) => o.siteId === user.siteId), ...others];
      } else {
        db.ohts = ohts;
      }
    }
    if (Array.isArray(pumps)) {
      if (user.siteId) {
        const others = db.pumps.filter((p) => p.siteId !== user.siteId);
        db.pumps = [...pumps.filter((p) => p.siteId === user.siteId), ...others];
      } else {
        db.pumps = pumps;
      }
    }
    if (Array.isArray(tickets)) {
      if (user.siteId) {
        const others = db.tickets.filter((t) => t.siteId !== user.siteId);
        db.tickets = [...tickets.filter((t) => t.siteId === user.siteId), ...others];
      } else {
        db.tickets = tickets;
      }
    }
    if (Array.isArray(raBills)) {
      if (user.siteId) {
        const others = db.raBills.filter((b) => b.siteId !== user.siteId);
        db.raBills = [...raBills.filter((b) => b.siteId === user.siteId), ...others];
      } else {
        db.raBills = raBills;
      }
    }
    if (Array.isArray(attendance)) {
      if (user.siteId) {
        const others = db.attendance.filter((a) => a.siteId !== user.siteId);
        db.attendance = [...attendance.filter((a) => a.siteId === user.siteId), ...others];
      } else {
        db.attendance = attendance;
      }
    }
    if (Array.isArray(payrolls) && isOrgAdmin(user)) {
      db.payrolls = payrolls;
    }
    if (Array.isArray(leaves)) {
      if (user.siteId) {
        const others = db.leaves.filter((l) => l.siteId !== user.siteId);
        db.leaves = [...leaves.filter((l) => l.siteId === user.siteId), ...others];
      } else {
        db.leaves = leaves;
      }
    }
    if (Array.isArray(notifications)) {
      db.notifications = notifications;
    }

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.json({ ok: true });
  });

  app.patch('/api/payrolls/:siteId/pi-salary', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication header x-user-id required.' });
      return;
    }
    if (!['MD', 'CEO', 'OMH', 'HO', 'PI'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: Only Plant Incharge, HO Team, O&M Head, CEO, or MD can register Plant Incharge salary status.' });
      return;
    }
    const { siteId } = req.params;
    if (user.role === 'PI' && user.siteId && user.siteId !== siteId) {
      res.status(403).json({ error: 'Forbidden: Plant Incharge can only register salary status for their assigned site.' });
      return;
    }
    const payroll = db.payrolls.find((p) => p.siteId === siteId);
    if (!payroll) {
      res.status(404).json({ error: 'Site payroll record not found.' });
      return;
    }
    const { paid, month, paymentRef, remarks } = req.body as {
      paid?: boolean;
      month?: string;
      paymentRef?: string;
      remarks?: string;
    };
    const isPaid = Boolean(paid);
    const nowStamp = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    payroll.piSalaryPaid = isPaid;
    payroll.piSalaryMonth = month?.trim() || payroll.piSalaryMonth || 'Nov 2026';
    payroll.piSalaryRef = paymentRef !== undefined ? (paymentRef.trim() || '—') : payroll.piSalaryRef || '—';
    payroll.piSalaryRemarks = remarks !== undefined ? remarks.trim() : payroll.piSalaryRemarks;
    payroll.piSalaryUpdatedBy = `${user.name} (${user.roleLabel})`;
    payroll.piSalaryUpdatedAt = nowStamp;

    saveDatabase(db);
    res.json({ ok: true, payroll });
  });

  // =========================================================================
  // PUMP OPERATOR OPERATIONS, ELECTRICITY, BREAKDOWNS, ASSIGNMENTS & APPROVALS
  // =========================================================================
  app.post('/api/pump-operations/:pumpId/time', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!['PO', 'PI', 'MD', 'CEO', 'OMH', 'HO'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: Role not authorized for pump operations.' });
      return;
    }
    const pumpId = req.params.pumpId;
    const { field, time, date } = req.body as {
      field?: 'start' | 'stop';
      time?: string;
      date?: string;
    };
    if (field !== 'start' && field !== 'stop') {
      res.status(400).json({ error: 'field must be "start" or "stop".' });
      return;
    }
    if (!isValidTimeStr(time)) {
      res.status(400).json({ error: 'Valid HH:MM time is required.' });
      return;
    }
    const pump = db.pumps.find((p) => p.id === pumpId);
    if (!pump) {
      res.status(404).json({ error: 'Pump record not found.' });
      return;
    }
    if (user.role === 'PO') {
      if (user.siteId !== pump.siteId || !isPumpAssignedToUser(pump, user.id)) {
        res.status(403).json({ error: 'Access Denied: You can only submit time entries for pumps assigned to you.' });
        return;
      }
    } else if (user.role === 'PI' && user.siteId !== pump.siteId) {
      res.status(403).json({ error: 'Forbidden: Plant Incharge can only manage pumps of their assigned site.' });
      return;
    }

    const dateStr = (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : TODAY_ISO);
    const siteName = db.sites.find((s) => s.id === pump.siteId)?.name || pump.siteId;
    let op = db.pumpOperations.find((o) => o.date === dateStr && o.pumpId === pump.id);
    if (!op) {
      op = createEmptyPumpOperation(pump, dateStr, siteName);
      db.pumpOperations.unshift(op);
    }

    if (field === 'start' && op.startLocked) {
      res.status(409).json({ error: 'Start Time is permanently locked. Submit a correction request for Plant Incharge approval.' });
      return;
    }
    if (field === 'stop' && !op.startLocked) {
      res.status(400).json({ error: 'Please save and lock Start Time before entering Stop Time.' });
      return;
    }
    if (field === 'stop' && op.stopLocked) {
      res.status(409).json({ error: 'Stop Time is permanently locked. Submit a correction request for Plant Incharge approval.' });
      return;
    }

    const stamp = `${dateStr} ${formatTimeOnly()}`;
    if (field === 'start') {
      op.startTime = time.trim();
      op.startLocked = true;
      op.startSubmittedAt = stamp;
    } else {
      op.stopTime = time.trim();
      op.stopLocked = true;
      op.stopSubmittedAt = stamp;
    }

    const calc = computeAutoRunningHours(op.startTime, op.stopTime);
    op.isOvernight = calc.isOvernight;
    op.runningHoursAuto = calc.runningHoursAuto;
    op.runningDurationLabel = calc.runningDurationLabel;
    op.updatedAt = stamp;

    db.pumps = db.pumps.map((p) => {
      if (p.id !== pump.id) return p;
      const hrs = op!.runningHoursAuto > 0 ? op!.runningHoursAuto : p.runningHoursToday;
      return {
        ...p,
        runningHoursToday: hrs,
        idleHoursToday: Math.max(0, Number((24 - hrs).toFixed(2))),
        status: op!.startLocked && !op!.stopLocked ? 'Running' : p.status,
      };
    });

    db.pumpApprovalLogs.unshift({
      id: `PAUD-${Date.now().toString().slice(-6)}`,
      date: dateStr,
      siteId: pump.siteId,
      siteName,
      targetType: 'Start/Stop Time',
      targetId: pump.id,
      targetLabel: `${pump.station} · ${pump.pumpName}`,
      operatorCode: user.id,
      operatorName: user.name,
      action: 'Submitted',
      newValue: `${field === 'start' ? 'Start Time' : 'Stop Time'}: ${time.trim()} (Locked)`,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      timestamp: formatAuditTimestamp(),
    });

    saveDatabase(db);
    res.json({ ok: true, operation: op });
  });

  app.post('/api/pump-operations/:pumpId/time-correction', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const pumpId = req.params.pumpId;
    const { requestedStartTime, requestedStopTime, reason, date } = req.body as {
      requestedStartTime?: string;
      requestedStopTime?: string;
      reason?: string;
      date?: string;
    };
    const pump = db.pumps.find((p) => p.id === pumpId);
    if (!pump) {
      res.status(404).json({ error: 'Pump not found.' });
      return;
    }
    if (user.role === 'PO' && (user.siteId !== pump.siteId || !isPumpAssignedToUser(pump, user.id))) {
      res.status(403).json({ error: 'Access Denied: Pump is not assigned to you.' });
      return;
    }
    if (!reason?.trim()) {
      res.status(400).json({ error: 'Correction reason is required.' });
      return;
    }
    const dateStr = (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : TODAY_ISO);
    const op = db.pumpOperations.find((o) => o.date === dateStr && o.pumpId === pump.id);
    if (!op) {
      res.status(404).json({ error: 'No locked time entry found for this date.' });
      return;
    }
    const siteName = db.sites.find((s) => s.id === pump.siteId)?.name || pump.siteId;
    const stamp = formatAuditTimestamp();
    op.timeCorrectionRequest = {
      requestedStartTime: isValidTimeStr(requestedStartTime) ? requestedStartTime.trim() : op.startTime || undefined,
      requestedStopTime: isValidTimeStr(requestedStopTime) ? requestedStopTime.trim() : op.stopTime || undefined,
      reason: reason.trim(),
      requestedById: user.id,
      requestedByName: user.name,
      requestedAt: stamp,
      status: 'Pending Approval',
    };
    op.updatedAt = `${dateStr} ${formatTimeOnly()}`;

    db.pumpApprovalLogs.unshift({
      id: `PAUD-${Date.now().toString().slice(-6)}`,
      date: dateStr,
      siteId: pump.siteId,
      siteName,
      targetType: 'Start/Stop Time',
      targetId: pump.id,
      targetLabel: `${pump.station} · ${pump.pumpName}`,
      operatorCode: user.id,
      operatorName: user.name,
      action: 'Resubmitted',
      previousValue: `${op.startTime || '—'} to ${op.stopTime || '—'}`,
      newValue: `${op.timeCorrectionRequest.requestedStartTime || '—'} to ${op.timeCorrectionRequest.requestedStopTime || '—'}`,
      remarks: reason.trim(),
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      timestamp: stamp,
    });

    db.notifications.unshift({
      id: `N-TC-${Date.now().toString().slice(-6)}`,
      title: `Pump Time Correction Request · ${pump.pumpName}`,
      detail: `${user.name} requested Start/Stop correction (${reason.trim()})`,
      time: 'Just Now',
      tone: 'warning',
      unread: true,
      targetView: 'pump-details',
      audienceRoles: ['PI', 'MD', 'CEO', 'OMH', 'HO'],
      siteId: pump.siteId,
    });

    saveDatabase(db);
    res.json({ ok: true, operation: op });
  });

  app.post('/api/pump-operations/:pumpId/meter', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!['PO', 'PI', 'MD', 'CEO', 'OMH', 'HO'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: Role not authorized for meter submission.' });
      return;
    }
    const pumpId = req.params.pumpId;
    const { meterType, reading, photoDataUrl, photoFilename, remarks, isResubmit, date } = req.body as {
      meterType?: 'flow' | 'bulk';
      reading?: number | string;
      photoDataUrl?: string;
      photoFilename?: string;
      remarks?: string;
      isResubmit?: boolean;
      date?: string;
    };
    if (meterType !== 'flow' && meterType !== 'bulk') {
      res.status(400).json({ error: 'meterType must be "flow" or "bulk".' });
      return;
    }
    const numReading = Number(reading);
    if (reading === '' || reading === null || reading === undefined || !Number.isFinite(numReading) || numReading < 0) {
      res.status(400).json({ error: 'A valid non-negative numeric reading is required.' });
      return;
    }
    if (!photoDataUrl && !photoFilename) {
      res.status(400).json({ error: `A captured or uploaded ${meterType === 'flow' ? 'Flow Meter' : 'Bulk Meter'} photo is required.` });
      return;
    }

    const pump = db.pumps.find((p) => p.id === pumpId);
    if (!pump) {
      res.status(404).json({ error: 'Pump record not found.' });
      return;
    }
    if (user.role === 'PO') {
      if (user.siteId !== pump.siteId || !isPumpAssignedToUser(pump, user.id)) {
        res.status(403).json({ error: 'Access Denied: Pump is not assigned to you.' });
        return;
      }
    } else if (user.role === 'PI' && user.siteId !== pump.siteId) {
      res.status(403).json({ error: 'Forbidden: Plant Incharge can only submit within their own site.' });
      return;
    }

    const dateStr = (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : TODAY_ISO);
    const siteName = db.sites.find((s) => s.id === pump.siteId)?.name || pump.siteId;
    let op = db.pumpOperations.find((o) => o.date === dateStr && o.pumpId === pump.id);
    if (!op) {
      op = createEmptyPumpOperation(pump, dateStr, siteName);
      db.pumpOperations.unshift(op);
    }

    const targetEntry = meterType === 'flow' ? op.flowMeter : op.bulkMeter;
    const stamp = `${dateStr} ${formatTimeOnly()}`;
    const labelType = meterType === 'flow' ? 'Flow Meter' : 'Bulk Meter';
    const cleanFilename = photoFilename || `${meterType.toUpperCase()}_${pump.id}_${Date.now().toString().slice(-4)}.jpg`;

    if (!targetEntry.locked) {
      targetEntry.reading = numReading;
      targetEntry.photoDataUrl = photoDataUrl;
      targetEntry.photoFilename = cleanFilename;
      targetEntry.submittedAt = stamp;
      targetEntry.submittedById = user.id;
      targetEntry.locked = true;
      targetEntry.status = 'Approved';
      targetEntry.history.unshift({
        reading: numReading,
        photoDataUrl,
        photoFilename: cleanFilename,
        submittedAt: stamp,
        submittedById: user.id,
        submittedByName: user.name,
        remarks: remarks?.trim(),
        actionLabel: 'Original Submission',
      });

      db.pumpApprovalLogs.unshift({
        id: `PAUD-${Date.now().toString().slice(-6)}`,
        date: dateStr,
        siteId: pump.siteId,
        siteName,
        targetType: labelType,
        targetId: pump.id,
        targetLabel: `${pump.station} · ${pump.pumpName} ${labelType}`,
        operatorCode: user.id,
        operatorName: user.name,
        action: 'Submitted',
        newValue: `${numReading}`,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.roleLabel,
        timestamp: formatAuditTimestamp(),
      });
    } else {
      if (!isResubmit) {
        res.status(409).json({ error: `${labelType} entry is locked. Use RESUBMIT to submit a revision for approval.` });
        return;
      }
      targetEntry.status = 'Pending Approval';
      targetEntry.pendingRevision = {
        reading: numReading,
        photoDataUrl,
        photoFilename: cleanFilename,
        submittedAt: stamp,
        submittedById: user.id,
        submittedByName: user.name,
        remarks: remarks?.trim() || 'Operator resubmitted corrected reading.',
      };
      targetEntry.history.unshift({
        reading: numReading,
        photoDataUrl,
        photoFilename: cleanFilename,
        submittedAt: stamp,
        submittedById: user.id,
        submittedByName: user.name,
        remarks: remarks?.trim() || 'Operator resubmitted corrected reading.',
        actionLabel: 'Resubmission Requested',
      });

      db.pumpApprovalLogs.unshift({
        id: `PAUD-${Date.now().toString().slice(-6)}`,
        date: dateStr,
        siteId: pump.siteId,
        siteName,
        targetType: labelType,
        targetId: pump.id,
        targetLabel: `${pump.station} · ${pump.pumpName} ${labelType}`,
        operatorCode: user.id,
        operatorName: user.name,
        action: 'Resubmitted',
        previousValue: `${targetEntry.reading ?? '—'}`,
        newValue: `${numReading}`,
        remarks: remarks?.trim(),
        actorId: user.id,
        actorName: user.name,
        actorRole: user.roleLabel,
        timestamp: formatAuditTimestamp(),
      });

      db.notifications.unshift({
        id: `N-RS-${Date.now().toString().slice(-6)}`,
        title: `${labelType} Resubmission Pending Approval · ${pump.pumpName}`,
        detail: `${user.name} submitted ${numReading} (Official remains ${targetEntry.reading}) pending PI approval.`,
        time: 'Just Now',
        tone: 'warning',
        unread: true,
        targetView: 'site-dashboard',
        audienceRoles: ['PI', 'MD', 'CEO', 'OMH', 'HO'],
        siteId: pump.siteId,
      });
    }

    op.updatedAt = stamp;
    db.pumps = db.pumps.map((p) =>
      p.id === pump.id
        ? {
            ...p,
            photoStatus:
              op!.flowMeter.status !== 'Not Submitted' || op!.bulkMeter.status !== 'Not Submitted'
                ? 'PHOTO SUBMITTED'
                : p.photoStatus,
          }
        : p
    );

    saveDatabase(db);
    res.json({ ok: true, operation: op });
  });

  app.post('/api/electricity-readings', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!['PO', 'PI', 'MD', 'CEO', 'OMH', 'HO'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: Role not authorized for electricity reading.' });
      return;
    }
    const { reading, photoDataUrl, photoFilename, date, siteId, isCorrectionRequest, reason } = req.body as {
      reading?: number | string;
      photoDataUrl?: string;
      photoFilename?: string;
      date?: string;
      siteId?: string;
      isCorrectionRequest?: boolean;
      reason?: string;
    };

    const numReading = Number(reading);
    if (reading === '' || reading === null || reading === undefined || !Number.isFinite(numReading) || numReading < 0) {
      res.status(400).json({ error: 'A valid numeric Energy Meter reading is required.' });
      return;
    }
    if (!photoDataUrl && !photoFilename) {
      res.status(400).json({ error: 'Panel / Energy Meter photo is required.' });
      return;
    }

    const targetSiteId = user.siteId || siteId || 'SITE-05';
    const siteName = db.sites.find((s) => s.id === targetSiteId)?.name || targetSiteId;
    const dateStr = (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : TODAY_ISO);
    const timeStr = formatTimeOnly();
    const cleanFilename = photoFilename || `ELEC_${targetSiteId}_${user.id}.jpg`;

    const existing = db.electricityLogs.find(
      (el) => el.date === dateStr && el.siteId === targetSiteId && el.operatorCode.toUpperCase() === user.id.toUpperCase()
    );

    if (existing && existing.locked) {
      if (!isCorrectionRequest) {
        res.status(409).json({
          error: 'Energy Meter reading is permanently locked. Use Correction Request to send an update for Plant Incharge approval.',
        });
        return;
      }
      if (!reason?.trim()) {
        res.status(400).json({ error: 'Correction reason is required.' });
        return;
      }
      existing.status = 'Pending Approval';
      existing.pendingCorrection = {
        reading: numReading,
        photoDataUrl,
        photoFilename: cleanFilename,
        reason: reason.trim(),
        submittedAt: `${dateStr} ${timeStr}`,
        submittedById: user.id,
        submittedByName: user.name,
      };
      existing.history.unshift({
        actionLabel: 'Correction Requested (Pending Approval)',
        reading: numReading,
        photoFilename: cleanFilename,
        photoDataUrl,
        submittedAt: `${dateStr} ${timeStr}`,
        submittedById: user.id,
        remarks: reason.trim(),
      });

      db.pumpApprovalLogs.unshift({
        id: `PAUD-${Date.now().toString().slice(-6)}`,
        date: dateStr,
        siteId: targetSiteId,
        siteName,
        targetType: 'Electricity Reading',
        targetId: existing.id,
        targetLabel: `${siteName} Energy Meter (${user.id})`,
        operatorCode: user.id,
        operatorName: user.name,
        action: 'Resubmitted',
        previousValue: `${existing.reading} kWh`,
        newValue: `${numReading} kWh`,
        remarks: reason.trim(),
        actorId: user.id,
        actorName: user.name,
        actorRole: user.roleLabel,
        timestamp: formatAuditTimestamp(),
      });

      db.notifications.unshift({
        id: `N-EL-${Date.now().toString().slice(-6)}`,
        title: `Electricity Correction Pending · ${siteName}`,
        detail: `${user.name} requested Energy Meter correction (${numReading} kWh).`,
        time: 'Just Now',
        tone: 'warning',
        unread: true,
        targetView: 'site-dashboard',
        audienceRoles: ['PI', 'MD', 'CEO', 'OMH', 'HO'],
        siteId: targetSiteId,
      });

      saveDatabase(db);
      res.json({ ok: true, electricityLog: existing });
      return;
    }

    const newLog: ElectricityDailyLog = {
      id: `${dateStr}__${targetSiteId}__${user.id}`,
      date: dateStr,
      time: timeStr,
      siteId: targetSiteId,
      siteName,
      operatorCode: user.id,
      operatorName: user.name,
      reading: numReading,
      photoDataUrl,
      photoFilename: cleanFilename,
      submittedAt: `${dateStr} ${timeStr}`,
      locked: true,
      status: 'Approved',
      history: [
        {
          actionLabel: 'Initial Submission (Locked)',
          reading: numReading,
          photoFilename: cleanFilename,
          photoDataUrl,
          submittedAt: `${dateStr} ${timeStr}`,
          submittedById: user.id,
        },
      ],
    };
    db.electricityLogs.unshift(newLog);

    db.pumpApprovalLogs.unshift({
      id: `PAUD-${Date.now().toString().slice(-6)}`,
      date: dateStr,
      siteId: targetSiteId,
      siteName,
      targetType: 'Electricity Reading',
      targetId: newLog.id,
      targetLabel: `${siteName} Energy Meter (${user.id})`,
      operatorCode: user.id,
      operatorName: user.name,
      action: 'Submitted',
      newValue: `${numReading} kWh`,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      timestamp: formatAuditTimestamp(),
    });

    saveDatabase(db);
    res.status(201).json({ ok: true, electricityLog: newLog });
  });

  app.post('/api/breakdowns', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.role === 'VO') {
      res.status(403).json({ error: 'Forbidden: Valve Operators cannot submit pump breakdowns here.' });
      return;
    }
    const { siteId, equipment, equipmentId, equipmentType, categoryTag, priority, description } = req.body as {
      siteId?: string;
      equipment?: string;
      equipmentId?: string;
      equipmentType?: 'Pump' | 'Electricity Panel' | 'Other';
      categoryTag?: MaintenanceTicket['categoryTag'];
      priority?: MaintenanceTicket['priority'];
      description?: string;
    };

    if (!equipment?.trim() || !description?.trim()) {
      res.status(400).json({ error: 'Equipment and issue description are required.' });
      return;
    }
    const allowedPriorities: MaintenanceTicket['priority'][] = ['Critical', 'High', 'Medium', 'Low', 'Normal'];
    const safePriority: MaintenanceTicket['priority'] =
      priority && allowedPriorities.includes(priority) ? priority : 'High';

    const targetSiteId = user.role === 'PO' || user.role === 'PI' ? user.siteId || 'SITE-05' : siteId || 'SITE-05';
    if (user.role === 'PO' && equipmentId && equipmentType === 'Pump') {
      const assignedPump = db.pumps.find(
        (p) => p.id === equipmentId && p.siteId === targetSiteId && isPumpAssignedToUser(p, user.id)
      );
      if (!assignedPump) {
        res.status(403).json({ error: 'Access Denied: Selected pump is not assigned to you.' });
        return;
      }
    }

    const siteName = db.sites.find((s) => s.id === targetSiteId)?.name || targetSiteId;
    const nextNum = 2042 + db.tickets.length;
    const ticketId = `BKD-${nextNum}`;
    const timeStr = formatTimeOnly();

    const newTicket: MaintenanceTicket = {
      id: ticketId,
      siteId: targetSiteId,
      siteName,
      equipment: equipment.trim(),
      equipmentId,
      equipmentType: equipmentType || 'Other',
      categoryTag,
      priority: safePriority,
      assignedTech: safePriority === 'Critical' ? 'ELEC-01' : 'FIT-01',
      status: 'Open',
      sla: safePriority === 'Critical' ? 'Immediate (2h)' : 'Due Today',
      reportedAt: `${TODAY_ISO}, ${timeStr}`,
      reportedDate: TODAY_ISO,
      reportedTime: timeStr,
      reportedById: user.id,
      reportedByName: user.name,
      description: description.trim(),
    };

    db.tickets.unshift(newTicket);
    if (equipmentId && equipmentType === 'Pump' && safePriority === 'Critical') {
      db.pumps = db.pumps.map((p) => (p.id === equipmentId ? { ...p, status: 'Breakdown', breakdowns30d: p.breakdowns30d + 1 } : p));
    }

    db.notifications.unshift({
      id: `N-BKD-${Date.now().toString().slice(-6)}`,
      title: `${safePriority} Breakdown Reported · ${siteName}`,
      detail: `${ticketId} · ${equipment.trim()} (${user.name}): ${description.trim().slice(0, 80)}`,
      time: 'Just Now',
      tone: safePriority === 'Critical' ? 'critical' : 'warning',
      unread: true,
      targetView: 'maintenance',
      audienceRoles: ['PI', 'MD', 'CEO', 'OMH', 'HO'],
      siteId: targetSiteId,
      ticketId,
      problemCategory: (categoryTag as ProblemCategory) || (equipmentType === 'Pump' ? 'Pumps' : equipmentType === 'Electricity Panel' ? 'IPS' : 'Maintenance'),
    });

    saveDatabase(db);
    res.status(201).json({ ok: true, ticket: newTicket });
  });

  app.patch('/api/breakdowns/:ticketId/status', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user || !['PI', 'MD', 'CEO', 'OMH', 'HO'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: Only Plant Incharge, MD, CEO, O&M Head, or HO Team can update breakdown status.' });
      return;
    }
    const ticketId = req.params.ticketId;
    const ticket = db.tickets.find((t) => t.id === ticketId);
    if (!ticket) {
      res.status(404).json({ error: 'Breakdown ticket not found.' });
      return;
    }
    if (user.role === 'PI' && user.siteId !== ticket.siteId) {
      res.status(403).json({ error: 'Forbidden: Plant Incharge can only update tickets for their assigned site.' });
      return;
    }
    const { status } = req.body as { status?: MaintenanceTicket['status'] };
    const allowed: MaintenanceTicket['status'][] = ['Open', 'Pending Acknowledgement', 'In Progress', 'Resolved', 'Closed'];
    if (!status || !allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid ticket status.' });
      return;
    }
    ticket.status = status;
    if (status === 'Resolved' || status === 'Closed') {
      ticket.sla = 'Closed on time';
    }
    saveDatabase(db);
    res.json({ ok: true, ticket });
  });

  app.post('/api/pump-assignments', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user || !['PI', 'MD', 'CEO', 'OMH', 'HO'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: Only Plant Incharge, MD, CEO, O&M Head, or HO Team can assign pumps.' });
      return;
    }
    const { siteId, pumpId, operatorCode } = req.body as {
      siteId?: string;
      pumpId?: string;
      operatorCode?: string;
    };
    const targetSiteId = siteId || user.siteId;
    if (!targetSiteId || !pumpId) {
      res.status(400).json({ error: 'siteId and pumpId are required.' });
      return;
    }
    if (user.role === 'PI' && user.siteId !== targetSiteId) {
      res.status(403).json({ error: 'Forbidden: Plant Incharge can only assign pumps within their own site.' });
      return;
    }

    const pump = db.pumps.find((p) => p.id === pumpId && p.siteId === targetSiteId);
    if (!pump) {
      res.status(404).json({ error: 'Pump not found at this site.' });
      return;
    }

    let nextCode = '';
    let nextName = 'Unassigned';
    if (operatorCode && operatorCode.trim()) {
      const emp = db.employees.find(
        (e) =>
          e.siteId === targetSiteId &&
          e.id.toUpperCase() === operatorCode.trim().toUpperCase() &&
          e.category === 'Pump Operator' &&
          e.status === 'Active'
      );
      if (!emp) {
        res.status(400).json({ error: 'Selected employee must be an active Pump Operator belonging to this site.' });
        return;
      }
      nextCode = emp.id;
      nextName = emp.name;
    }

    const prevDesc = pump.operatorCode ? `${pump.operatorCode} (${pump.operatorName})` : 'Unassigned';
    const nextDesc = nextCode ? `${nextCode} (${nextName})` : 'Unassigned';
    const siteName = db.sites.find((s) => s.id === targetSiteId)?.name || targetSiteId;

    pump.operatorCode = nextCode || 'Unassigned';
    pump.operatorName = nextName;

    db.pumpOperations = db.pumpOperations.map((op) =>
      op.pumpId === pump.id && op.date === TODAY_ISO
        ? { ...op, operatorCode: pump.operatorCode, operatorName: pump.operatorName }
        : op
    );

    if (nextCode) {
      db.employees = db.employees.map((e) =>
        e.siteId === targetSiteId && e.id === nextCode ? { ...e, assignedAssetId: pump.station } : e
      );
    }

    db.pumpApprovalLogs.unshift({
      id: `PAUD-${Date.now().toString().slice(-6)}`,
      date: TODAY_ISO,
      siteId: targetSiteId,
      siteName,
      targetType: 'Pump Assignment',
      targetId: pump.id,
      targetLabel: `${pump.station} · ${pump.pumpName}`,
      operatorCode: nextCode || 'Unassigned',
      operatorName: nextName,
      action: prevDesc === 'Unassigned' ? 'Assigned' : 'Reassigned',
      previousValue: prevDesc,
      newValue: nextDesc,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      timestamp: formatAuditTimestamp(),
    });

    db.notifications.unshift({
      id: `N-PA-${Date.now().toString().slice(-6)}`,
      title: `Pump Assigned · ${pump.station} ${pump.pumpName}`,
      detail: `${prevDesc} → ${nextDesc} by ${user.name}`,
      time: 'Just Now',
      tone: 'accent',
      unread: true,
      targetView: 'site-dashboard',
      audienceRoles: ['PI', 'MD', 'CEO', 'OMH', 'HO'],
      siteId: targetSiteId,
    });

    saveDatabase(db);
    res.json({ ok: true, pump });
  });

  app.post('/api/pump-approvals/decision', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user || !['PI', 'MD', 'CEO', 'OMH', 'HO'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: Only authorized Plant Incharge, MD, CEO, O&M Head, or HO Team can review requests.' });
      return;
    }

    const { targetType, recordId, decision, remarks, reopenTime } = req.body as {
      targetType?: 'flow' | 'bulk' | 'time' | 'electricity';
      recordId?: string;
      decision?: 'approve' | 'reject' | 'reopen';
      remarks?: string;
      reopenTime?: boolean;
    };

    if (!targetType || !recordId || !decision) {
      res.status(400).json({ error: 'targetType, recordId, and decision are required.' });
      return;
    }

    // Meter resubmissions require PI approval (only PI can make revised meter entry official), while OMH/HO/PI can approve/reopen time entries
    if ((targetType === 'flow' || targetType === 'bulk' || targetType === 'electricity') && user.role !== 'PI') {
      res.status(403).json({
        error: 'Forbidden: Only the site Plant Incharge can approve or reject meter resubmissions. O&M Head & HO Team have monitoring access.',
      });
      return;
    }

    if (decision === 'reject' && !remarks?.trim()) {
      res.status(400).json({ error: 'Rejection remarks are required.' });
      return;
    }

    const reviewerLabel = `${user.name} (${user.roleLabel})`;
    const stamp = formatAuditTimestamp();

    if (targetType === 'electricity') {
      const log = db.electricityLogs.find((el) => el.id === recordId);
      if (!log) {
        res.status(404).json({ error: 'Electricity record not found.' });
        return;
      }
      if (user.role === 'PI' && user.siteId !== log.siteId) {
        res.status(403).json({ error: 'Forbidden: Plant Incharge can only approve records of their own site.' });
        return;
      }
      if (!log.pendingCorrection) {
        res.status(400).json({ error: 'No pending correction request found.' });
        return;
      }
      const pending = log.pendingCorrection;
      const oldVal = `${log.reading} kWh`;
      if (decision === 'approve') {
        log.reading = pending.reading;
        log.photoDataUrl = pending.photoDataUrl || log.photoDataUrl;
        log.photoFilename = pending.photoFilename || log.photoFilename;
        log.status = 'Approved';
        log.lastReviewedBy = reviewerLabel;
        log.lastReviewedAt = stamp;
        log.reviewRemarks = remarks?.trim() || 'Correction approved';
        log.history.unshift({
          actionLabel: `Approved by ${user.roleLabel}`,
          reading: pending.reading,
          photoFilename: pending.photoFilename,
          photoDataUrl: pending.photoDataUrl,
          submittedAt: stamp,
          submittedById: user.id,
          remarks: remarks?.trim() || 'Approved correction',
        });
        log.pendingCorrection = undefined;
      } else {
        log.status = 'Approved';
        log.lastReviewedBy = reviewerLabel;
        log.lastReviewedAt = stamp;
        log.reviewRemarks = remarks?.trim();
        log.history.unshift({
          actionLabel: `Rejected by ${user.roleLabel}`,
          reading: pending.reading,
          photoFilename: pending.photoFilename,
          photoDataUrl: pending.photoDataUrl,
          submittedAt: stamp,
          submittedById: user.id,
          remarks: remarks?.trim(),
        });
        log.pendingCorrection = undefined;
      }

      db.pumpApprovalLogs.unshift({
        id: `PAUD-${Date.now().toString().slice(-6)}`,
        date: log.date,
        siteId: log.siteId,
        siteName: log.siteName,
        targetType: 'Electricity Reading',
        targetId: log.id,
        targetLabel: `${log.siteName} Energy Meter (${log.operatorCode})`,
        operatorCode: log.operatorCode,
        operatorName: log.operatorName,
        action: decision === 'approve' ? 'Approved' : 'Rejected',
        previousValue: oldVal,
        newValue: `${pending.reading} kWh`,
        remarks: remarks?.trim(),
        actorId: user.id,
        actorName: user.name,
        actorRole: user.roleLabel,
        timestamp: stamp,
      });

      saveDatabase(db);
      res.json({ ok: true, electricityLog: log });
      return;
    }

    const op = db.pumpOperations.find((o) => o.id === recordId);
    if (!op) {
      res.status(404).json({ error: 'Pump daily operation record not found.' });
      return;
    }
    if (user.role === 'PI' && user.siteId !== op.siteId) {
      res.status(403).json({ error: 'Forbidden: Plant Incharge can only manage approvals for their own site.' });
      return;
    }

    if (targetType === 'time') {
      if (decision === 'reopen' || reopenTime) {
        op.startLocked = false;
        op.stopLocked = false;
        if (op.timeCorrectionRequest) {
          op.timeCorrectionRequest.status = 'Approved';
          op.timeCorrectionRequest.reviewedBy = reviewerLabel;
          op.timeCorrectionRequest.reviewedAt = stamp;
          op.timeCorrectionRequest.reviewRemarks = remarks?.trim() || 'Reopened for operator entry';
        }
        db.pumpApprovalLogs.unshift({
          id: `PAUD-${Date.now().toString().slice(-6)}`,
          date: op.date,
          siteId: op.siteId,
          siteName: op.plantName,
          targetType: 'Start/Stop Time',
          targetId: op.pumpId,
          targetLabel: `${op.station} · ${op.pumpName}`,
          operatorCode: op.operatorCode,
          operatorName: op.operatorName,
          action: 'Time Reopened',
          previousValue: `${op.startTime || '—'} to ${op.stopTime || '—'}`,
          newValue: 'Unlocked for re-entry',
          remarks: remarks?.trim() || 'Authorized reopen',
          actorId: user.id,
          actorName: user.name,
          actorRole: user.roleLabel,
          timestamp: stamp,
        });
      } else if (op.timeCorrectionRequest) {
        const reqInfo = op.timeCorrectionRequest;
        const oldVal = `${op.startTime || '—'} to ${op.stopTime || '—'}`;
        if (decision === 'approve') {
          op.startTime = reqInfo.requestedStartTime || op.startTime;
          op.stopTime = reqInfo.requestedStopTime || op.stopTime;
          op.startLocked = Boolean(op.startTime);
          op.stopLocked = Boolean(op.stopTime);
          const calc = computeAutoRunningHours(op.startTime, op.stopTime);
          op.isOvernight = calc.isOvernight;
          op.runningHoursAuto = calc.runningHoursAuto;
          op.runningDurationLabel = calc.runningDurationLabel;
          reqInfo.status = 'Approved';
        } else {
          reqInfo.status = 'Rejected';
        }
        reqInfo.reviewedBy = reviewerLabel;
        reqInfo.reviewedAt = stamp;
        reqInfo.reviewRemarks = remarks?.trim();

        db.pumpApprovalLogs.unshift({
          id: `PAUD-${Date.now().toString().slice(-6)}`,
          date: op.date,
          siteId: op.siteId,
          siteName: op.plantName,
          targetType: 'Start/Stop Time',
          targetId: op.pumpId,
          targetLabel: `${op.station} · ${op.pumpName}`,
          operatorCode: op.operatorCode,
          operatorName: op.operatorName,
          action: decision === 'approve' ? 'Approved' : 'Rejected',
          previousValue: oldVal,
          newValue: `${reqInfo.requestedStartTime || '—'} to ${reqInfo.requestedStopTime || '—'}`,
          remarks: remarks?.trim(),
          actorId: user.id,
          actorName: user.name,
          actorRole: user.roleLabel,
          timestamp: stamp,
        });
      }

      op.updatedAt = `${op.date} ${formatTimeOnly()}`;
      saveDatabase(db);
      res.json({ ok: true, operation: op });
      return;
    }

    const entry = targetType === 'flow' ? op.flowMeter : op.bulkMeter;
    const labelType = targetType === 'flow' ? 'Flow Meter' : 'Bulk Meter';
    if (!entry.pendingRevision) {
      res.status(400).json({ error: `No pending ${labelType} resubmission found.` });
      return;
    }

    const pending = entry.pendingRevision;
    const prevVal = `${entry.reading ?? '—'}`;
    if (decision === 'approve') {
      entry.reading = pending.reading;
      entry.photoDataUrl = pending.photoDataUrl || entry.photoDataUrl;
      entry.photoFilename = pending.photoFilename || entry.photoFilename;
      entry.submittedAt = pending.submittedAt;
      entry.submittedById = pending.submittedById;
      entry.status = 'Approved';
      entry.lastReviewedBy = reviewerLabel;
      entry.lastReviewedAt = stamp;
      entry.reviewRemarks = remarks?.trim() || 'Resubmission approved by Plant Incharge';
      entry.history.unshift({
        reading: pending.reading,
        photoDataUrl: pending.photoDataUrl,
        photoFilename: pending.photoFilename,
        submittedAt: stamp,
        submittedById: user.id,
        submittedByName: user.name,
        remarks: remarks?.trim() || 'Resubmission approved by Plant Incharge',
        actionLabel: 'Approved',
      });
      entry.pendingRevision = undefined;
    } else {
      entry.status = 'Approved';
      entry.lastReviewedBy = reviewerLabel;
      entry.lastReviewedAt = stamp;
      entry.reviewRemarks = remarks?.trim();
      entry.history.unshift({
        reading: pending.reading,
        photoDataUrl: pending.photoDataUrl,
        photoFilename: pending.photoFilename,
        submittedAt: stamp,
        submittedById: user.id,
        submittedByName: user.name,
        remarks: remarks?.trim(),
        actionLabel: 'Rejected',
      });
      entry.pendingRevision = undefined;
    }

    db.pumpApprovalLogs.unshift({
      id: `PAUD-${Date.now().toString().slice(-6)}`,
      date: op.date,
      siteId: op.siteId,
      siteName: op.plantName,
      targetType: labelType,
      targetId: op.pumpId,
      targetLabel: `${op.station} · ${op.pumpName} ${labelType}`,
      operatorCode: op.operatorCode,
      operatorName: op.operatorName,
      action: decision === 'approve' ? 'Approved' : 'Rejected',
      previousValue: prevVal,
      newValue: `${pending.reading}`,
      remarks: remarks?.trim(),
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      timestamp: stamp,
    });

    op.updatedAt = `${op.date} ${formatTimeOnly()}`;
    saveDatabase(db);
    res.json({ ok: true, operation: op });
  });

  // =========================================================================
  // SITE MANAGEMENT (O&M Head & HO Team ONLY)
  // =========================================================================
  app.post('/api/sites', (req, res) => {
    const user = resolveRequestUser(req);
    if (!isOrgAdmin(user)) {
      res.status(403).json({ error: 'Forbidden: Only O&M Head or HO Team can add sites.' });
      return;
    }
    const { name, group, cap, capMld, incharge, staff } = req.body as {
      name: string;
      group: 'Rewa' | 'Independent';
      cap: string;
      capMld: number;
      incharge: string;
      staff?: number;
    };
    if (!name?.trim() || !incharge?.trim()) {
      res.status(400).json({ error: 'Site name and Plant Incharge are required.' });
      return;
    }

    const maxNum = db.sites.reduce((m, s) => Math.max(m, parseInt(s.id.replace('SITE-', ''), 10) || 0), 0);
    const nextNum = maxNum + 1;
    const siteId = `SITE-${String(nextNum).padStart(2, '0')}`;
    const staffTarget = Math.max(8, Number(staff) || 36);

    const newSite: SiteInfo = {
      id: siteId,
      name: name.trim(),
      group: group === 'Rewa' ? 'Rewa' : 'Independent',
      cap: cap?.trim() || `${capMld || 5.0} MLD`,
      capMld: Number(capMld) || 5.0,
      incharge: incharge.trim(),
      staff: staffTarget,
      presentToday: Math.max(0, staffTarget - 2),
      ohtCount: 30,
      ohtSubmitted: 0,
      ohmbrCount: 2,
      ipsCount: 2,
      pumpsCount: 8,
      motorsCount: 8,
      kwh: '0 kWh',
      kwhNum: 0,
      status: 'Running',
      statusType: 'success',
    };

    const defaultAssets = buildDefaultAssetsForSite(newSite);
    const defaultEmps = buildDefaultEmployeesForSite(newSite, nextNum - 1);
    const defaultPumps = buildDefaultPumpsForSite(newSite);

    db.sites.push(newSite);
    db.assets.push(...defaultAssets);
    db.employees.push(...defaultEmps);
    db.pumps.push(...defaultPumps);

    // Create Plant Incharge login account mapped to this site
    const piId = `PI-${String(nextNum).padStart(2, '0')}`;
    if (!db.users.some((u) => u.id === piId)) {
      db.users.push({
        id: piId,
        name: newSite.incharge,
        initials: newSite.incharge.slice(0, 2).toUpperCase(),
        role: 'PI',
        roleLabel: 'Plant Incharge',
        scopeLabel: `${newSite.name} Only`,
        siteId,
        status: 'Active',
        lastLogin: 'Never (Newly Created)',
      });
    }

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.status(201).json({ site: db.sites.find((s) => s.id === siteId), assetsAdded: defaultAssets.length, employeesAdded: defaultEmps.length });
  });

  app.put('/api/sites/:id', (req, res) => {
    const user = resolveRequestUser(req);
    if (!isOrgAdmin(user)) {
      res.status(403).json({ error: 'Forbidden: Only O&M Head or HO Team can edit sites.' });
      return;
    }
    const siteId = req.params.id;
    const existing = db.sites.find((s) => s.id === siteId);
    if (!existing) {
      res.status(404).json({ error: 'Site not found.' });
      return;
    }
    const { name, group, cap, capMld, incharge, status } = req.body as Partial<SiteInfo>;
    const updated: SiteInfo = {
      ...existing,
      name: name?.trim() || existing.name,
      group: group || existing.group,
      cap: cap?.trim() || existing.cap,
      capMld: capMld !== undefined ? Number(capMld) : existing.capMld,
      incharge: incharge?.trim() || existing.incharge,
      status: status || existing.status,
      statusType:
        status === 'Breakdown' ? 'critical' : status === 'Pending' ? 'warning' : status === 'Running' ? 'success' : existing.statusType,
    };

    db.sites = db.sites.map((s) => (s.id === siteId ? updated : s));

    // Sync Plant Incharge name if updated
    if (incharge?.trim()) {
      db.employees = db.employees.map((e) =>
        e.siteId === siteId && e.category === 'Plant Incharge' ? { ...e, name: incharge.trim() } : e
      );
      db.users = db.users.map((u) =>
        u.role === 'PI' && u.siteId === siteId ? { ...u, name: incharge.trim(), scopeLabel: `${updated.name} Only` } : u
      );
    }

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.json({ site: updated });
  });

  app.delete('/api/sites/:id', (req, res) => {
    const user = resolveRequestUser(req);
    if (!isOrgAdmin(user)) {
      res.status(403).json({ error: 'Forbidden: Only O&M Head or HO Team can archive or delete sites.' });
      return;
    }
    const siteId = req.params.id;
    const mode = req.query.mode === 'permanent' ? 'permanent' : 'archive';
    const exists = db.sites.some((s) => s.id === siteId);
    if (!exists) {
      res.status(404).json({ error: 'Site not found.' });
      return;
    }

    if (mode === 'archive') {
      db.sites = db.sites.map((s) => (s.id === siteId ? { ...s, archived: true } : s));
      db.assets = db.assets.map((a) => (a.siteId === siteId ? { ...a, archived: true, status: 'Archived' } : a));
      db.employees = db.employees.map((e) => (e.siteId === siteId ? { ...e, status: 'Archived' } : e));
    } else {
      // Preserve historical ohts, pumps, tickets, raBills, attendance, leaves
      db.sites = db.sites.filter((s) => s.id !== siteId);
      db.assets = db.assets.map((a) => (a.siteId === siteId ? { ...a, archived: true, status: 'Archived' } : a));
      db.employees = db.employees.map((e) => (e.siteId === siteId ? { ...e, status: 'Archived' } : e));
    }

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.json({ ok: true, mode, preservedHistory: true });
  });

  // =========================================================================
  // ASSET MANAGEMENT (OHT, OHMBR, IPS)
  // =========================================================================
  app.post('/api/assets', (req, res) => {
    const user = resolveRequestUser(req);
    if (!isOrgAdmin(user)) {
      res.status(403).json({ error: 'Forbidden: Only O&M Head or HO Team can add OHT, OHMBR, or IPS assets.' });
      return;
    }
    const { siteId, category, name, location, assignedOperatorCode, meterId } = req.body as Partial<AssetRecord>;
    if (!siteId || !category || !['OHT', 'OHMBR', 'IPS'].includes(category)) {
      res.status(400).json({ error: 'Valid siteId and category (OHT | OHMBR | IPS) are required.' });
      return;
    }
    const site = db.sites.find((s) => s.id === siteId);
    if (!site) {
      res.status(404).json({ error: 'Target site not found.' });
      return;
    }

    const existingCat = db.assets.filter((a) => a.siteId === siteId && a.category === category);
    const nextIdx = existingCat.length + 1;
    const numStr = String(nextIdx).padStart(2, '0');
    const siteShort = siteId.replace('SITE-', 'S');
    const assetName = name?.trim() || `${category}-${numStr}`;
    const assetId = `AST-${siteShort}-${category}-${numStr}-${Date.now().toString().slice(-3)}`;

    const opEmp = assignedOperatorCode
      ? db.employees.find((e) => e.siteId === siteId && e.id === assignedOperatorCode)
      : undefined;

    const newAsset: AssetRecord = {
      id: assetId,
      name: assetName,
      siteId,
      category,
      location: location?.trim() || (category === 'OHT' ? 'Zone A' : 'Main Plant'),
      status: 'Active',
      assignedOperatorCode: opEmp?.id || assignedOperatorCode,
      assignedOperatorName: opEmp?.name || (assignedOperatorCode ? assignedOperatorCode : undefined),
      meterId: meterId?.trim() || (category === 'OHT' ? `BFM-${siteShort}-${numStr}` : category === 'IPS' ? `EM-${siteShort}-${numStr}` : undefined),
      createdAt: new Date().toISOString().slice(0, 10),
      archived: false,
    };

    db.assets.push(newAsset);

    // Also add OHT tracker entry if OHT
    if (category === 'OHT') {
      db.ohts.push({
        id: assetName,
        siteId,
        zone: newAsset.location,
        operatorCode: newAsset.assignedOperatorCode || 'VO-01',
        operatorName: newAsset.assignedOperatorName || 'Valve Operator - 01',
        meterId: newAsset.meterId || `BFM-${siteShort}-${numStr}`,
        minMaxFlow: '110 – 220 kL/day',
        currentReading: null,
        prevReading: 0,
        lastSubmitted: 'Not yet submitted',
        photoStatus: 'PHOTO NOT SUBMITTED',
        history: [],
      });
    }

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.status(201).json({ asset: newAsset });
  });

  app.put('/api/assets/:id', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const assetId = req.params.id;
    const existing = db.assets.find((a) => a.id === assetId);
    if (!existing) {
      res.status(404).json({ error: 'Asset not found.' });
      return;
    }

    const { name, location, status, assignedOperatorCode, meterId } = req.body as Partial<AssetRecord>;

    // Plant Incharge can ONLY assign operators to assets within their assigned site
    if (user.role === 'PI') {
      if (user.siteId !== existing.siteId) {
        res.status(403).json({ error: 'Forbidden: Plant Incharge cannot modify assets of another site.' });
        return;
      }
      if (name !== undefined || location !== undefined || status !== undefined || meterId !== undefined) {
        res.status(403).json({ error: 'Forbidden: Plant Incharge can only assign operators, not modify or delete assets.' });
        return;
      }
    } else if (!isOrgAdmin(user)) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions to modify asset.' });
      return;
    }

    // If PI or OMH/HO is updating OHT Valve Operator assignment, route through 1-to-1 audit helper
    if (
      existing.category === 'OHT' &&
      assignedOperatorCode !== undefined &&
      name === undefined &&
      location === undefined &&
      status === undefined &&
      meterId === undefined
    ) {
      const result = applyOhtValveAssignment({
        actingUser: user,
        siteId: existing.siteId,
        ohtAssetId: existing.id,
        operatorCode: assignedOperatorCode || null,
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      recalculateSiteAggregates(db);
      saveDatabase(db);
      res.json({ asset: result.asset, auditEntry: result.auditEntry });
      return;
    }

    const opEmp = assignedOperatorCode
      ? db.employees.find((e) => e.siteId === existing.siteId && e.id === assignedOperatorCode)
      : undefined;

    const updated: AssetRecord = {
      ...existing,
      name: isOrgAdmin(user) && name?.trim() ? name.trim() : existing.name,
      location: isOrgAdmin(user) && location?.trim() ? location.trim() : existing.location,
      status: isOrgAdmin(user) && status ? status : existing.status,
      meterId: isOrgAdmin(user) && meterId !== undefined ? meterId : existing.meterId,
      assignedOperatorCode: assignedOperatorCode !== undefined ? assignedOperatorCode : existing.assignedOperatorCode,
      assignedOperatorName:
        assignedOperatorCode !== undefined
          ? opEmp?.name || assignedOperatorCode
          : existing.assignedOperatorName,
    };

    db.assets = db.assets.map((a) => (a.id === assetId ? updated : a));

    if (assignedOperatorCode !== undefined) {
      db.employees = db.employees.map((e) =>
        e.siteId === existing.siteId && e.id === assignedOperatorCode
          ? { ...e, assignedAssetId: updated.name }
          : e
      );
    }

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.json({ asset: updated });
  });

  app.delete('/api/assets/:id', (req, res) => {
    const user = resolveRequestUser(req);
    if (!isOrgAdmin(user)) {
      res.status(403).json({ error: 'Forbidden: Only O&M Head or HO Team can delete or archive assets.' });
      return;
    }
    const assetId = req.params.id;
    const existing = db.assets.find((a) => a.id === assetId);
    if (!existing) {
      res.status(404).json({ error: 'Asset not found.' });
      return;
    }

    // Archive instead of hard-wiping historical readings/photos/reports
    db.assets = db.assets.map((a) =>
      a.id === assetId ? { ...a, archived: true, status: 'Archived' } : a
    );

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.json({ ok: true, archived: true, preservedHistory: true });
  });

  // =========================================================================
  // SITE-WISE EMPLOYEE MANAGEMENT (MD, CEO, OMH, HO, and site-scoped PI)
  // =========================================================================
  app.post('/api/employees', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user || !['MD', 'CEO', 'OMH', 'HO', 'PI'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions to add employees.' });
      return;
    }
    const { siteId, category, name, assignedAssetId } = req.body as {
      siteId: string;
      category: EmployeeCategory;
      name?: string;
      assignedAssetId?: string;
    };

    if (!siteId || !category) {
      res.status(400).json({ error: 'siteId and category are required.' });
      return;
    }

    if (user.role === 'PI') {
      if (user.siteId !== siteId) {
        res.status(403).json({ error: 'Forbidden: Plant Incharge can only add employees within their assigned site.' });
        return;
      }
      if (category === 'Plant Incharge') {
        res.status(403).json({ error: 'Forbidden: Plant Incharge cannot add Plant Incharge designations.' });
        return;
      }
    }

    const { code, defaultName } = nextEmployeeCode(db.employees, siteId, category);
    const newEmp: SiteEmployee = {
      id: code,
      username: code,
      siteId,
      name: name?.trim() || defaultName,
      category,
      status: 'Active',
      assignedAssetId: assignedAssetId || undefined,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    db.employees.push(newEmp);
    db.passwordHashes[`${siteId}::${code}`.toUpperCase()] = hashPassword(DEFAULT_DEMO_PASSWORD);

    // If assigned to an asset on creation, reflect on asset too
    if (assignedAssetId) {
      db.assets = db.assets.map((a) =>
        a.siteId === siteId && a.name === assignedAssetId
          ? { ...a, assignedOperatorCode: newEmp.id, assignedOperatorName: newEmp.name }
          : a
      );
    }

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.status(201).json({ employee: newEmp });
  });

  app.put('/api/employees/:siteId/:empId', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user || !['MD', 'CEO', 'OMH', 'HO', 'PI'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions to edit employees.' });
      return;
    }
    const { siteId, empId } = req.params;
    if (user.role === 'PI' && user.siteId !== siteId) {
      res.status(403).json({ error: 'Forbidden: Plant Incharge cannot modify employees of another site.' });
      return;
    }

    const existing = db.employees.find((e) => e.siteId === siteId && e.id === empId);
    if (!existing) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    if (user.role === 'PI' && existing.category === 'Plant Incharge') {
      res.status(403).json({ error: 'Forbidden: Plant Incharge cannot modify Plant Incharge records.' });
      return;
    }

    const {
      name,
      category,
      status,
      assignedAssetId,
      dutyNote,
      designation,
      mobile,
      dateOfJoining,
      workLocation,
      zone,
      salaryMonthly,
      paymentMode,
    } = req.body as Partial<SiteEmployee>;

    const nextSalary =
      salaryMonthly === null
        ? null
        : salaryMonthly !== undefined && Number.isFinite(Number(salaryMonthly))
        ? Number(salaryMonthly)
        : existing.salaryMonthly;

    const updatedFlags = [...(existing.flags || [])].filter((f) => f !== 'Salary pending');
    if (nextSalary === null && siteId === 'SITE-01') {
      updatedFlags.push('Salary pending');
    }

    const updated: SiteEmployee = {
      ...existing,
      name: name?.trim() || existing.name,
      category: category && (isOrgAdmin(user) || category !== 'Plant Incharge') ? category : existing.category,
      status: status || existing.status,
      assignedAssetId: assignedAssetId !== undefined ? assignedAssetId : existing.assignedAssetId,
      dutyNote: dutyNote !== undefined ? dutyNote : existing.dutyNote,
      designation: designation !== undefined ? designation.trim() || existing.designation : existing.designation,
      mobile: mobile !== undefined ? mobile.trim() : existing.mobile,
      dateOfJoining: dateOfJoining !== undefined ? dateOfJoining.trim() : existing.dateOfJoining,
      workLocation: workLocation !== undefined ? workLocation.trim() : existing.workLocation,
      zone: zone !== undefined ? zone.trim() : existing.zone,
      salaryMonthly: nextSalary,
      paymentMode: paymentMode !== undefined ? paymentMode : existing.paymentMode,
      flags: updatedFlags.length > 0 ? updatedFlags : undefined,
    };

    db.employees = db.employees.map((e) => (e.siteId === siteId && e.id === empId ? updated : e));

    // Sync assigned asset operator if assignedAssetId changed
    if (assignedAssetId !== undefined && assignedAssetId) {
      db.assets = db.assets.map((a) =>
        a.siteId === siteId && a.name === assignedAssetId
          ? { ...a, assignedOperatorCode: updated.id, assignedOperatorName: updated.name }
          : a
      );
      db.ohts = db.ohts.map((o) =>
        o.siteId === siteId && o.id === assignedAssetId
          ? { ...o, operatorCode: updated.id, operatorName: updated.name }
          : o
      );
      db.pumps = db.pumps.map((p) =>
        p.siteId === siteId && (p.id === assignedAssetId || p.station === assignedAssetId)
          ? { ...p, operatorCode: updated.id, operatorName: updated.name }
          : p
      );
    }

    db.systemAuditLogs.unshift({
      id: `SYS-EMP-${Date.now().toString().slice(-6)}`,
      category: 'Credential',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: updated.id,
      targetName: updated.name,
      siteId,
      action: 'Employee Record Updated',
      oldValue: `${existing.name} · ${existing.designation || existing.category}`,
      newValue: `${updated.name} · ${updated.designation || updated.category}`,
      timestamp: formatAuditTimestamp(),
    });

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.json({ employee: updated });
  });

  // Reassign Work (OHT, Pump/IPS, or Site Duties) with full audit trail
  app.post('/api/employees/:siteId/:empId/reassign', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user || !['MD', 'CEO', 'OMH', 'HO', 'PI'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions to reassign work.' });
      return;
    }
    const { siteId, empId } = req.params;
    if (user.role === 'PI' && user.siteId !== siteId) {
      res.status(403).json({ error: 'Access Denied: Plant Incharge can only reassign employees of their own assigned site.' });
      return;
    }

    const existing = db.employees.find((e) => e.siteId === siteId && e.id === empId);
    if (!existing) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }
    if (user.role === 'PI' && existing.category === 'Plant Incharge') {
      res.status(403).json({ error: 'Access Denied: Plant Incharge cannot reassign Plant Incharge accounts.' });
      return;
    }

    const { targetSiteId, assignedAssetId, dutyNote, category } = req.body as {
      targetSiteId?: string;
      assignedAssetId?: string;
      dutyNote?: string;
      category?: EmployeeCategory;
    };

    const nextSiteId = targetSiteId && targetSiteId.trim() ? targetSiteId.trim() : siteId;
    if (user.role === 'PI' && nextSiteId !== user.siteId) {
      res.status(403).json({ error: 'Access Denied: Plant Incharge cannot move staff to another site.' });
      return;
    }

    const nextSite = db.sites.find((s) => s.id === nextSiteId && !s.archived);
    if (!nextSite) {
      res.status(404).json({ error: 'Target site not found.' });
      return;
    }

    const oldSiteName = db.sites.find((s) => s.id === siteId)?.name || siteId;
    const oldDuty = `${oldSiteName} · ${existing.category} · ${existing.assignedAssetId || 'General Duty'}${existing.dutyNote ? ` (${existing.dutyNote})` : ''}`;

    const nextCategory =
      category && (isOrgAdmin(user) || category !== 'Plant Incharge') ? category : existing.category;
    const cleanAsset = assignedAssetId !== undefined ? assignedAssetId.trim() || undefined : existing.assignedAssetId;
    const cleanDutyNote = dutyNote !== undefined ? dutyNote.trim() || undefined : existing.dutyNote;

    // Clear old OHT asset link if employee moved or asset changed
    if (existing.assignedAssetId && (nextSiteId !== siteId || cleanAsset !== existing.assignedAssetId)) {
      db.assets = db.assets.map((a) =>
        a.siteId === siteId && a.name === existing.assignedAssetId && a.assignedOperatorCode === existing.id
          ? { ...a, assignedOperatorCode: undefined, assignedOperatorName: undefined }
          : a
      );
    }

    const updatedEmp: SiteEmployee = {
      ...existing,
      siteId: nextSiteId,
      category: nextCategory,
      assignedAssetId: cleanAsset,
      dutyNote: cleanDutyNote,
    };

    db.employees = db.employees.map((e) => (e.siteId === siteId && e.id === empId ? updatedEmp : e));

    // If assigned to an OHT asset on target site and Valve Operator, route via 1-to-1 OHT assignment helper
    if (cleanAsset && nextCategory === 'Valve Operator') {
      const ohtAsset = db.assets.find(
        (a) => a.siteId === nextSiteId && a.category === 'OHT' && !a.archived && (a.id === cleanAsset || a.name === cleanAsset)
      );
      if (ohtAsset) {
        applyOhtValveAssignment({
          actingUser: user,
          siteId: nextSiteId,
          ohtAssetId: ohtAsset.id,
          operatorCode: updatedEmp.id,
        });
      }
    } else if (cleanAsset) {
      db.assets = db.assets.map((a) =>
        a.siteId === nextSiteId && (a.name === cleanAsset || a.id === cleanAsset)
          ? { ...a, assignedOperatorCode: updatedEmp.id, assignedOperatorName: updatedEmp.name }
          : a
      );
      db.pumps = db.pumps.map((p) =>
        p.siteId === nextSiteId && (p.id === cleanAsset || p.station === cleanAsset)
          ? { ...p, operatorCode: updatedEmp.id, operatorName: updatedEmp.name }
          : p
      );
    }

    // Keep linked PortalUser in sync if any
    db.users = db.users.map((u) =>
      u.id === existing.id
        ? {
            ...u,
            siteId: nextSiteId,
            scopeLabel: `${nextSite.name} · ${cleanAsset || cleanDutyNote || updatedEmp.category}`,
          }
        : u
    );

    const newDuty = `${nextSite.name} · ${updatedEmp.category} · ${cleanAsset || 'General Duty'}${cleanDutyNote ? ` (${cleanDutyNote})` : ''}`;
    const auditEntry: SystemAuditEntry = {
      id: `SYS-RW-${Date.now().toString().slice(-6)}`,
      category: 'Work Reassignment',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: existing.id,
      targetName: existing.name,
      siteId: nextSiteId,
      action: 'Work & Duty Reassigned',
      oldValue: oldDuty,
      newValue: newDuty,
      timestamp: formatAuditTimestamp(),
    };
    db.systemAuditLogs.unshift(auditEntry);

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.json({ ok: true, employee: updatedEmp, auditEntry });
  });

  app.delete('/api/employees/:siteId/:empId', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user || !['MD', 'CEO', 'OMH', 'HO', 'PI'].includes(user.role)) {
      res.status(403).json({ error: 'Forbidden: Insufficient permissions to remove employees.' });
      return;
    }
    const { siteId, empId } = req.params;
    const mode = req.query.mode === 'permanent' ? 'permanent' : 'archive';

    if (user.role === 'PI' && user.siteId !== siteId) {
      res.status(403).json({ error: 'Forbidden: Plant Incharge cannot remove employees from another site.' });
      return;
    }

    const existing = db.employees.find((e) => e.siteId === siteId && e.id === empId);
    if (!existing) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    if (user.role === 'PI' && existing.category === 'Plant Incharge') {
      res.status(403).json({ error: 'Forbidden: Plant Incharge cannot remove Plant Incharge records.' });
      return;
    }

    if (mode === 'permanent') {
      db.employees = db.employees.filter((e) => !(e.siteId === siteId && e.id === empId));
    } else {
      db.employees = db.employees.map((e) =>
        e.siteId === siteId && e.id === empId ? { ...e, status: 'Inactive' } : e
      );
    }

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.json({ ok: true, mode });
  });

  // =========================================================================
  // CREDENTIAL, USER & BIOMETRIC DEVICE MANAGEMENT
  // =========================================================================
  app.patch('/api/users/:targetId/credentials', (req, res) => {
    const actor = resolveRequestUser(req);
    if (!actor || !['MD', 'CEO', 'OMH', 'HO', 'PI'].includes(actor.role)) {
      res.status(403).json({ error: 'Access Denied: Insufficient permissions.' });
      return;
    }

    const targetId = req.params.targetId;
    const { siteId, username, newPassword, name, designation, status } = req.body as {
      siteId?: string;
      username?: string;
      newPassword?: string;
      name?: string;
      designation?: string;
      status?: 'Active' | 'Inactive';
    };

    const targetUser = db.users.find((u) => u.id === targetId);
    const targetEmp = siteId
      ? db.employees.find((e) => e.siteId === siteId && e.id === targetId)
      : db.employees.find((e) => e.id === targetId && (!targetUser?.siteId || e.siteId === targetUser.siteId));

    if (!targetUser && !targetEmp) {
      res.status(404).json({ error: 'Target user or employee not found.' });
      return;
    }

    // Strict RBAC for Plant Incharge: only non-admin employees of own site
    if (actor.role === 'PI') {
      if (targetUser && ['MD', 'CEO', 'OMH', 'HO', 'PI'].includes(targetUser.role)) {
        res.status(403).json({ error: 'Access Denied: Plant Incharge cannot view or edit MD, CEO, O&M Head, HO Team, or Plant Incharge accounts.' });
        return;
      }
      const effectiveSite = targetUser?.siteId || targetEmp?.siteId;
      if (!effectiveSite || effectiveSite !== actor.siteId) {
        res.status(403).json({ error: 'Access Denied: Plant Incharge can only manage employees of their own assigned site.' });
        return;
      }
      if (targetEmp?.category === 'Plant Incharge') {
        res.status(403).json({ error: 'Access Denied: Plant Incharge cannot edit Plant Incharge accounts.' });
        return;
      }
    }

    const auditEntries: SystemAuditEntry[] = [];
    const targetName = targetUser?.name || targetEmp?.name || targetId;
    const effectiveSiteId = targetUser?.siteId || targetEmp?.siteId;
    const stamp = formatAuditTimestamp();

    if (username !== undefined) {
      const cleanUsername = username.trim().toUpperCase();
      if (cleanUsername.length < 3 || !/^[A-Z0-9._-]+$/.test(cleanUsername)) {
        res.status(400).json({ error: 'Username must be at least 3 characters (letters, numbers, ., _, - only).' });
        return;
      }
      const duplicateUser = db.users.find(
        (u) => u.id !== targetId && ((u.username || u.id).toUpperCase() === cleanUsername || u.id.toUpperCase() === cleanUsername)
      );
      const duplicateEmp = db.employees.find(
        (e) =>
          !(e.id === targetId && (!effectiveSiteId || e.siteId === effectiveSiteId)) &&
          ((e.username || e.id).toUpperCase() === cleanUsername || e.id.toUpperCase() === cleanUsername)
      );
      if (duplicateUser || duplicateEmp) {
        res.status(409).json({ error: `Username "${cleanUsername}" is already assigned to another account.` });
        return;
      }
      const oldUsername = targetUser?.username || targetUser?.id || targetEmp?.username || targetEmp?.id || targetId;
      if (oldUsername.toUpperCase() !== cleanUsername) {
        if (targetUser) targetUser.username = cleanUsername;
        if (targetEmp) targetEmp.username = cleanUsername;
        auditEntries.push({
          id: `SYS-CR-${Date.now().toString().slice(-6)}U`,
          category: 'Credential',
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.roleLabel,
          targetId,
          targetName,
          siteId: effectiveSiteId,
          action: 'Username Updated',
          oldValue: oldUsername,
          newValue: cleanUsername,
          timestamp: stamp,
        });
      }
    }

    if (newPassword !== undefined && newPassword.length > 0) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters long.' });
        return;
      }
      const hashed = hashPassword(newPassword);
      const isDefaultPw = newPassword === DAMEHDI_DEFAULT_PASSWORD;
      if (targetUser) {
        db.passwordHashes[targetUser.id.toUpperCase()] = hashed;
        if (targetUser.username) db.passwordHashes[targetUser.username.toUpperCase()] = hashed;
        targetUser.mustChangePassword = isDefaultPw;
        targetUser.defaultPasswordFlag = isDefaultPw;
      }
      if (targetEmp) {
        db.passwordHashes[`${targetEmp.siteId}::${targetEmp.id}`.toUpperCase()] = hashed;
        db.passwordHashes[targetEmp.id.toUpperCase()] = hashed;
        if (targetEmp.username) db.passwordHashes[targetEmp.username.toUpperCase()] = hashed;
        targetEmp.mustChangePassword = isDefaultPw;
        if (Array.isArray(targetEmp.flags)) {
          targetEmp.flags = isDefaultPw
            ? Array.from(new Set([...targetEmp.flags, 'Default password – change required']))
            : targetEmp.flags.filter((f) => f !== 'Default password – change required');
        }
      }
      auditEntries.push({
        id: `SYS-PW-${Date.now().toString().slice(-6)}P`,
        category: 'Credential',
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.roleLabel,
        targetId,
        targetName,
        siteId: effectiveSiteId,
        action: 'Password Reset / Changed',
        oldValue: '••••••••',
        newValue: 'Encrypted credentials updated',
        timestamp: stamp,
      });
    }

    if (name !== undefined && name.trim() && name.trim() !== targetName) {
      const nextName = name.trim();
      if (targetUser) {
        targetUser.name = nextName;
        targetUser.initials = nextName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((p) => p[0].toUpperCase())
          .join('');
      }
      if (targetEmp) {
        targetEmp.name = nextName;
        if (targetEmp.category === 'Plant Incharge') {
          db.sites = db.sites.map((s) => (s.id === targetEmp.siteId ? { ...s, incharge: nextName } : s));
        }
      }
      auditEntries.push({
        id: `SYS-DT-${Date.now().toString().slice(-6)}N`,
        category: 'Credential',
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.roleLabel,
        targetId,
        targetName: nextName,
        siteId: effectiveSiteId,
        action: 'Employee Name Updated',
        oldValue: targetName,
        newValue: nextName,
        timestamp: stamp,
      });
    }

    if (designation !== undefined && designation.trim()) {
      const nextDesig = designation.trim();
      const oldDesig = targetUser?.designation || targetUser?.roleLabel || targetEmp?.category || '—';
      if (oldDesig !== nextDesig) {
        if (targetUser) targetUser.designation = nextDesig;
        auditEntries.push({
          id: `SYS-DG-${Date.now().toString().slice(-6)}D`,
          category: 'Credential',
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.roleLabel,
          targetId,
          targetName: targetUser?.name || targetEmp?.name || targetName,
          siteId: effectiveSiteId,
          action: 'Designation Updated',
          oldValue: oldDesig,
          newValue: nextDesig,
          timestamp: stamp,
        });
      }
    }

    if (status && (status === 'Active' || status === 'Inactive')) {
      const oldStatus = targetUser?.status || targetEmp?.status || 'Active';
      if (oldStatus !== status) {
        if (targetUser) targetUser.status = status;
        if (targetEmp && (status === 'Active' || status === 'Inactive')) targetEmp.status = status;
        auditEntries.push({
          id: `SYS-ST-${Date.now().toString().slice(-6)}S`,
          category: 'Credential',
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.roleLabel,
          targetId,
          targetName: targetUser?.name || targetEmp?.name || targetName,
          siteId: effectiveSiteId,
          action: 'Account Status Changed',
          oldValue: oldStatus,
          newValue: status,
          timestamp: stamp,
        });
      }
    }

    if (auditEntries.length > 0) {
      db.systemAuditLogs = [...auditEntries, ...db.systemAuditLogs];
    }

    recalculateSiteAggregates(db);
    saveDatabase(db);
    res.json({ ok: true, user: targetUser, employee: targetEmp, auditEntries });
  });

  app.post('/api/users', (req, res) => {
    const user = resolveRequestUser(req);
    if (!isOrgAdmin(user)) {
      res.status(403).json({ error: 'Forbidden: Only MD, CEO, O&M Head, or HO Team can create portal users.' });
      return;
    }
    const body = req.body as Partial<PortalUser> & { password?: string };
    if (!body.id?.trim() || !body.name?.trim() || !body.role) {
      res.status(400).json({ error: 'User ID, Name, and Role are required.' });
      return;
    }
    const cleanId = body.id.trim().toUpperCase();
    const cleanUsername = (body.username || cleanId).trim().toUpperCase();
    if (db.users.some((u) => u.id.toUpperCase() === cleanId || (u.username || u.id).toUpperCase() === cleanUsername)) {
      res.status(409).json({ error: 'A user with this ID or username already exists.' });
      return;
    }
    const newUser: PortalUser = {
      id: cleanId,
      username: cleanUsername,
      name: body.name.trim(),
      initials:
        body.initials ||
        body.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((p) => p[0].toUpperCase())
          .join(''),
      role: body.role,
      roleLabel: body.roleLabel || body.role,
      designation: body.designation || body.roleLabel || body.role,
      scopeLabel: body.scopeLabel || 'Enterprise Scope',
      siteId: body.siteId,
      status: 'Active',
      lastLogin: 'Never Logged In',
    };
    db.users = [newUser, ...db.users];
    db.passwordHashes[cleanId] = hashPassword(body.password && body.password.length >= 6 ? body.password : DEFAULT_DEMO_PASSWORD);
    db.systemAuditLogs.unshift({
      id: `SYS-USR-${Date.now().toString().slice(-6)}`,
      category: 'Credential',
      actorId: user!.id,
      actorName: user!.name,
      actorRole: user!.roleLabel,
      targetId: newUser.id,
      targetName: newUser.name,
      siteId: newUser.siteId,
      action: 'Portal User Created',
      oldValue: '—',
      newValue: `${newUser.username} · ${newUser.roleLabel}`,
      timestamp: formatAuditTimestamp(),
    });
    saveDatabase(db);
    res.status(201).json({ user: newUser });
  });

  app.patch('/api/users/:id/toggle', (req, res) => {
    const user = resolveRequestUser(req);
    if (!isOrgAdmin(user)) {
      res.status(403).json({ error: 'Forbidden: Only MD, CEO, O&M Head, or HO Team can modify portal user permissions.' });
      return;
    }
    const targetId = req.params.id;
    const target = db.users.find((u) => u.id === targetId);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.id === user!.id || target.role === 'MD') {
      res.status(403).json({ error: 'Forbidden: MD or currently active session account cannot be deactivated.' });
      return;
    }
    const oldStatus = target.status;
    const nextStatus = target.status === 'Active' ? 'Inactive' : 'Active';
    db.users = db.users.map((u) => (u.id === targetId ? { ...u, status: nextStatus } : u));
    db.systemAuditLogs.unshift({
      id: `SYS-TGL-${Date.now().toString().slice(-6)}`,
      category: 'Credential',
      actorId: user!.id,
      actorName: user!.name,
      actorRole: user!.roleLabel,
      targetId: target.id,
      targetName: target.name,
      siteId: target.siteId,
      action: 'Account Access Toggled',
      oldValue: oldStatus,
      newValue: nextStatus,
      timestamp: formatAuditTimestamp(),
    });
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Update or remove the authenticated user's own profile photo
  app.patch('/api/users/me/photo', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required to update profile photo.' });
      return;
    }
    const { photoDataUrl } = (req.body || {}) as { photoDataUrl?: string | null };
    const cleanPhoto = typeof photoDataUrl === 'string' ? photoDataUrl.trim() : '';

    if (cleanPhoto) {
      if (
        cleanPhoto.length > 3_500_000 ||
        !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(cleanPhoto)
      ) {
        res.status(400).json({ error: 'Invalid photo format. Please upload PNG, JPG, WEBP, or GIF (max 2.5 MB).' });
        return;
      }
    }

    const nextPhoto = cleanPhoto || undefined;
    const upperId = user.id.toUpperCase();
    const upperUsername = user.username ? user.username.toUpperCase() : '';

    let updated = false;
    db.users = db.users.map((u) => {
      const match =
        u.id.toUpperCase() === upperId ||
        (upperUsername && u.username && u.username.toUpperCase() === upperUsername);
      if (!match) return u;
      updated = true;
      return { ...u, photoDataUrl: nextPhoto };
    });

    db.employees = db.employees.map((e) => {
      const idMatch =
        e.id.toUpperCase() === upperId ||
        (upperUsername && e.username && e.username.toUpperCase() === upperUsername);
      const siteMatch = !user.siteId || e.siteId === user.siteId;
      if (!idMatch || !siteMatch) return e;
      updated = true;
      return { ...e, photoDataUrl: nextPhoto };
    });

    if (!updated) {
      res.status(404).json({ error: 'User profile record not found.' });
      return;
    }

    saveDatabase(db);
    res.json({ ok: true, photoDataUrl: nextPhoto || null });
  });

  app.post('/api/devices', (req, res) => {
    const user = resolveRequestUser(req);
    if (!isOrgAdmin(user)) {
      res.status(403).json({ error: 'Forbidden: Only MD, CEO, O&M Head, or HO Team can add biometric devices.' });
      return;
    }
    const body = req.body as Partial<BiometricDevice>;
    if (!body.siteId || !body.locationType || !body.exactPlace?.trim() || !body.deviceType || !body.manufacturer?.trim() || !body.model?.trim()) {
      res.status(400).json({ error: 'Site, Location Type, Exact Place, Device Type, Manufacturer, and Model are required.' });
      return;
    }
    const site = db.sites.find((s) => s.id === body.siteId);
    if (!site) {
      res.status(404).json({ error: 'Target site not found.' });
      return;
    }
    const devId = body.id?.trim().toUpperCase() || `BIO-${site.id.replace('SITE-', 'S')}-${Date.now().toString().slice(-4)}`;
    if (db.devices.some((d) => d.id.toUpperCase() === devId)) {
      res.status(409).json({ error: `Biometric Device ID "${devId}" already exists.` });
      return;
    }
    const newDevice: BiometricDevice = {
      id: devId,
      deviceName: body.deviceName?.trim() || `${site.name} ${body.locationType} Terminal`,
      siteId: site.id,
      siteName: site.name,
      locationType: body.locationType,
      exactPlace: body.exactPlace.trim(),
      siteLocation: `${site.name} · ${body.locationType} (${body.exactPlace.trim()})`,
      deviceType: body.deviceType,
      manufacturer: body.manufacturer.trim(),
      model: body.model.trim(),
      status: 'Not Configured',
      lastSync: 'Not configured',
      active: true,
    };
    db.devices = [newDevice, ...db.devices];
    db.systemAuditLogs.unshift({
      id: `SYS-BIO-${Date.now().toString().slice(-6)}`,
      category: 'Biometric Device',
      actorId: user!.id,
      actorName: user!.name,
      actorRole: user!.roleLabel,
      targetId: newDevice.id,
      targetName: newDevice.deviceName,
      siteId: newDevice.siteId,
      action: 'Biometric Device Added',
      oldValue: '—',
      newValue: `${newDevice.siteName} · ${newDevice.locationType} · ${newDevice.exactPlace} (${newDevice.deviceType})`,
      timestamp: formatAuditTimestamp(),
    });
    saveDatabase(db);
    res.status(201).json({ device: newDevice });
  });

  app.delete('/api/devices/:deviceId', (req, res) => {
    const user = resolveRequestUser(req);
    if (!isOrgAdmin(user)) {
      res.status(403).json({ error: 'Forbidden: Only MD, CEO, O&M Head, or HO Team can remove or deactivate biometric devices.' });
      return;
    }
    const { deviceId } = req.params;
    const mode = req.query.mode === 'remove' ? 'remove' : 'deactivate';
    const existing = db.devices.find((d) => d.id === deviceId);
    if (!existing) {
      res.status(404).json({ error: 'Biometric device not found.' });
      return;
    }
    if (mode === 'remove') {
      db.devices = db.devices.filter((d) => d.id !== deviceId);
    } else {
      db.devices = db.devices.map((d) =>
        d.id === deviceId ? { ...d, status: 'Inactive', active: false } : d
      );
    }
    db.systemAuditLogs.unshift({
      id: `SYS-BIO-${Date.now().toString().slice(-6)}`,
      category: 'Biometric Device',
      actorId: user!.id,
      actorName: user!.name,
      actorRole: user!.roleLabel,
      targetId: existing.id,
      targetName: existing.deviceName,
      siteId: existing.siteId,
      action: mode === 'remove' ? 'Biometric Device Removed' : 'Biometric Device Deactivated',
      oldValue: `${existing.status} (${existing.locationType} · ${existing.exactPlace})`,
      newValue: mode === 'remove' ? 'Removed from registry' : 'Inactive',
      timestamp: formatAuditTimestamp(),
    });
    saveDatabase(db);
    res.json({ ok: true, mode });
  });

  // =========================================================================
  // MODULE 1: DAILY SCADA STATUS & ISSUE TICKETING (SITE-ISOLATED)
  // =========================================================================
  app.post('/api/sites/:siteId/scada/status', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { siteId } = req.params;
    if (user.role !== 'PI' || user.siteId !== siteId) {
      res.status(403).json({
        error: 'Access Denied: Only the Plant Incharge assigned to this site can submit daily SCADA status.',
      });
      return;
    }
    const site = db.sites.find((s) => s.id === siteId && !s.archived);
    if (!site) {
      res.status(404).json({ error: 'Site not found.' });
      return;
    }

    const { status, reason, photoDataUrl, photoFilename, confirmTicketId, reopenTicketId } = req.body as {
      status?: 'Working' | 'Not Working';
      reason?: string;
      photoDataUrl?: string;
      photoFilename?: string;
      confirmTicketId?: string;
      reopenTicketId?: string;
    };

    if (status !== 'Working' && status !== 'Not Working') {
      res.status(400).json({ error: 'SCADA status must be "Working" or "Not Working".' });
      return;
    }
    if (!isValidImageDataUrl(photoDataUrl)) {
      res.status(400).json({ error: 'Invalid photo attachment format or size exceeds 2.5 MB.' });
      return;
    }

    const todayStr = currentIsoDate();
    const nowDisplay = formatAuditTimestamp();
    const nowIso = new Date().toISOString();
    const existingToday = db.scadaStatuses.find((s) => s.siteId === siteId && s.date === todayStr);

    if (status === 'Working') {
      const targetConfirmTicket =
        (confirmTicketId
          ? db.scadaTickets.find((t) => t.id === confirmTicketId && t.siteId === siteId)
          : undefined) ||
        db.scadaTickets.find(
          (t) => t.siteId === siteId && t.problemSolverStatus === 'Resolved' && t.piStatus !== 'Resolved & Confirmed'
        );

      if (confirmTicketId && !targetConfirmTicket) {
        res.status(404).json({ error: 'Target SCADA ticket not found at this site.' });
        return;
      }

      if (targetConfirmTicket && targetConfirmTicket.problemSolverStatus === 'Resolved') {
        const oldPiStatus = targetConfirmTicket.piStatus;
        targetConfirmTicket.piStatus = 'Resolved & Confirmed';
        targetConfirmTicket.piClosedAt = nowDisplay;
        targetConfirmTicket.piClosedBy = user.name;
        targetConfirmTicket.resolvedAt = targetConfirmTicket.resolvedAt || todayStr;
        targetConfirmTicket.statusHistory.push({
          status: 'Resolved & Confirmed (Verified Working by PI)',
          changedAt: nowDisplay,
          changedById: user.id,
          changedByName: user.name,
          changedByRole: user.roleLabel,
          remark: reason?.trim() || 'Verified on site as Working',
        });

        db.tickets = db.tickets.map((tk) =>
          tk.id === targetConfirmTicket.id && tk.siteId === siteId
            ? {
                ...tk,
                status: 'Closed',
                resolutionDate: todayStr,
                remarks: `Closed & verified working by ${user.name}`,
              }
            : tk
        );

        pushSystemAudit({
          category: 'SCADA',
          actorId: user.id,
          actorName: user.name,
          actorRole: user.roleLabel,
          targetId: targetConfirmTicket.id,
          targetName: `${site.name} SCADA Ticket`,
          siteId,
          action: 'SCADA Ticket Confirmed & Closed',
          oldValue: oldPiStatus,
          newValue: 'Resolved & Confirmed',
          reason: reason?.trim() || 'Confirmed SCADA working on site',
        });

        pushPortalNotification({
          title: `SCADA Ticket Closed (${targetConfirmTicket.id}) · ${site.name}`,
          detail: `${user.name} verified SCADA working on site and confirmed ticket closure.`,
          tone: 'success',
          targetView: 'site-dashboard',
          audienceRoles: ['HO', 'MD', 'CEO', 'OMH'],
          siteId,
        });
      } else if (existingToday && existingToday.status === 'Working') {
        res.status(409).json({ error: `SCADA status for ${todayStr} is already submitted as Working.` });
        return;
      }

      const statusRecord: ScadaDailyStatus = {
        id: existingToday?.id || `SCADA-DAY-${siteId}-${todayStr}`,
        siteId,
        siteName: site.name,
        date: todayStr,
        status: 'Working',
        submittedAt: nowDisplay,
        submittedAtIso: nowIso,
        submittedById: user.id,
        submittedByName: user.name,
        ticketId: targetConfirmTicket?.id || existingToday?.ticketId,
      };
      db.scadaStatuses = [
        statusRecord,
        ...db.scadaStatuses.filter((s) => !(s.siteId === siteId && s.date === todayStr)),
      ];

      if (!targetConfirmTicket) {
        pushSystemAudit({
          category: 'SCADA',
          actorId: user.id,
          actorName: user.name,
          actorRole: user.roleLabel,
          targetId: statusRecord.id,
          targetName: `${site.name} Daily SCADA Status`,
          siteId,
          action: 'SCADA Daily Status Submitted',
          oldValue: existingToday?.status || 'Pending',
          newValue: 'Working',
        });
      }

      saveDatabase(db);
      res.status(201).json({ ok: true, statusRecord, closedTicket: targetConfirmTicket || null });
      return;
    }

    // Status === 'Not Working'
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      res.status(400).json({ error: 'Reason / Problem Description is mandatory when marking SCADA Not Working.' });
      return;
    }

    let ticket: ScadaIssueTicket | undefined;
    if (reopenTicketId) {
      ticket = db.scadaTickets.find((t) => t.id === reopenTicketId && t.siteId === siteId);
      if (!ticket) {
        res.status(404).json({ error: 'SCADA ticket to reopen was not found at this site.' });
        return;
      }
      const prevState = `${ticket.problemSolverStatus} / ${ticket.piStatus}`;
      ticket.piStatus = 'Reopened';
      ticket.problemSolverStatus = 'Reported';
      ticket.reopenReason = cleanReason;
      ticket.resolvedAt = undefined;
      if (photoDataUrl) {
        ticket.photoDataUrl = photoDataUrl;
        ticket.photoFilename = photoFilename || ticket.photoFilename;
      }
      ticket.statusHistory.push({
        status: 'Reopened by Plant Incharge (Still Not Working)',
        changedAt: nowDisplay,
        changedById: user.id,
        changedByName: user.name,
        changedByRole: user.roleLabel,
        remark: cleanReason,
      });

      db.tickets = db.tickets.map((tk) =>
        tk.id === ticket!.id && tk.siteId === siteId
          ? {
              ...tk,
              status: 'Pending Acknowledgement',
              resolutionDate: undefined,
              remarks: `Reopened by ${user.name}: ${cleanReason}`,
            }
          : tk
      );

      pushSystemAudit({
        category: 'SCADA',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.roleLabel,
        targetId: ticket.id,
        targetName: `${site.name} SCADA Ticket`,
        siteId,
        action: 'SCADA Ticket Reopened by PI',
        oldValue: prevState,
        newValue: 'Reported / Reopened',
        reason: cleanReason,
      });

      pushPortalNotification({
        title: `SCADA Ticket Reopened (${ticket.id}) · ${site.name}`,
        detail: `${user.name} reported SCADA still not working: ${cleanReason}`,
        tone: 'critical',
        targetView: 'problem-tracker',
        audienceRoles: ['HO', 'MD', 'CEO', 'OMH'],
        siteId,
        ticketId: ticket.id,
        problemCategory: 'SCADA',
      });
    } else {
      const existingOpenToday = db.scadaTickets.find(
        (t) => t.siteId === siteId && t.date === todayStr && t.piStatus !== 'Resolved & Confirmed'
      );
      if (existingOpenToday) {
        res.status(409).json({
          error: `An active SCADA ticket (${existingOpenToday.id}) has already been logged today for ${site.name}.`,
        });
        return;
      }

      const nextSeq = String(db.scadaTickets.length + 1).padStart(3, '0');
      const ticketId = `SCADA-${siteId.replace('SITE-', 'S')}-${nextSeq}`;
      ticket = {
        id: ticketId,
        siteId,
        siteName: site.name,
        date: todayStr,
        createdAt: nowDisplay,
        createdAtIso: nowIso,
        reason: cleanReason,
        photoDataUrl: photoDataUrl || undefined,
        photoFilename: photoFilename || undefined,
        raisedById: user.id,
        raisedByName: user.name,
        problemSolverStatus: 'Reported',
        piStatus: 'Open',
        statusHistory: [
          {
            status: 'Reported',
            changedAt: nowDisplay,
            changedById: user.id,
            changedByName: user.name,
            changedByRole: user.roleLabel,
            remark: cleanReason,
          },
        ],
        escalations: [],
      };
      db.scadaTickets.unshift(ticket);

      // Sync dynamically into Problem Register without duplication
      db.tickets.unshift({
        id: ticketId,
        siteId,
        siteName: site.name,
        equipment: 'SCADA Telemetry & PLC',
        equipmentId: `SCADA-${siteId}`,
        equipmentType: 'Other',
        categoryTag: 'SCADA',
        priority: 'High',
        assignedTech: 'HO SCADA Desk',
        status: 'Open',
        sla: '24 hrs',
        reportedAt: nowDisplay,
        reportedDate: todayStr,
        reportedTime: formatTimeOnly(),
        reportedById: user.id,
        reportedByName: user.name,
        description: cleanReason,
        remarks: 'Auto-created from Daily SCADA Status (Not Working)',
      });

      pushSystemAudit({
        category: 'SCADA',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.roleLabel,
        targetId: ticketId,
        targetName: `${site.name} SCADA System`,
        siteId,
        action: 'SCADA Marked Not Working & Ticket Created',
        oldValue: existingToday?.status || 'Pending',
        newValue: `Not Working (${ticketId})`,
        reason: cleanReason,
      });

      pushPortalNotification({
        title: `SCADA Down Alert (${ticketId}) · ${site.name}`,
        detail: `Marked Not Working by ${user.name}: ${cleanReason}`,
        tone: 'critical',
        targetView: 'problem-tracker',
        audienceRoles: ['HO', 'MD', 'CEO', 'OMH'],
        siteId,
        ticketId,
        problemCategory: 'SCADA',
      });
    }

    const statusRecord: ScadaDailyStatus = {
      id: existingToday?.id || `SCADA-DAY-${siteId}-${todayStr}`,
      siteId,
      siteName: site.name,
      date: todayStr,
      status: 'Not Working',
      submittedAt: nowDisplay,
      submittedAtIso: nowIso,
      submittedById: user.id,
      submittedByName: user.name,
      reason: cleanReason,
      photoDataUrl: photoDataUrl || existingToday?.photoDataUrl,
      photoFilename: photoFilename || existingToday?.photoFilename,
      ticketId: ticket.id,
    };

    db.scadaStatuses = [
      statusRecord,
      ...db.scadaStatuses.filter((s) => !(s.siteId === siteId && s.date === todayStr)),
    ];

    saveDatabase(db);
    res.status(201).json({ ok: true, statusRecord, ticket });
  });

  app.patch('/api/sites/:siteId/scada/tickets/:ticketId/solver-status', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.role !== 'HO') {
      res.status(403).json({
        error: 'Access Denied: Only HO Team can update SCADA Problem Solver Status.',
      });
      return;
    }
    const { siteId, ticketId } = req.params;
    const ticket = db.scadaTickets.find((t) => t.id === ticketId && t.siteId === siteId);
    if (!ticket) {
      res.status(404).json({ error: 'SCADA ticket not found for this site.' });
      return;
    }
    if (ticket.piStatus === 'Resolved & Confirmed') {
      res.status(400).json({ error: 'This SCADA ticket has already been confirmed and closed by the Plant Incharge.' });
      return;
    }

    const { problemSolverStatus, remark } = req.body as {
      problemSolverStatus?: ScadaSolverStatus;
      remark?: string;
    };
    if (!problemSolverStatus || !VALID_SOLVER_STATUSES.includes(problemSolverStatus)) {
      res.status(400).json({ error: 'Invalid Problem Solver Status value.' });
      return;
    }

    const oldStatus = ticket.problemSolverStatus;
    const nowDisplay = formatAuditTimestamp();
    const cleanRemark = String(remark || '').trim();

    ticket.problemSolverStatus = problemSolverStatus;
    ticket.hoUpdatedAt = nowDisplay;
    ticket.hoUpdatedBy = user.name;
    if (cleanRemark) ticket.hoRemarks = cleanRemark;
    if (problemSolverStatus === 'Resolved') {
      ticket.resolvedAt = currentIsoDate();
    } else {
      ticket.resolvedAt = undefined;
    }

    ticket.statusHistory.push({
      status: problemSolverStatus,
      changedAt: nowDisplay,
      changedById: user.id,
      changedByName: user.name,
      changedByRole: user.roleLabel,
      remark: cleanRemark || undefined,
    });

    const mappedTicketStatus: MaintenanceTicket['status'] =
      problemSolverStatus === 'Resolved'
        ? 'Resolved'
        : problemSolverStatus === 'Reported'
        ? 'Open'
        : 'In Progress';

    db.tickets = db.tickets.map((tk) =>
      tk.id === ticket.id && tk.siteId === siteId
        ? {
            ...tk,
            status: mappedTicketStatus,
            resolutionDate: problemSolverStatus === 'Resolved' ? currentIsoDate() : undefined,
            remarks: cleanRemark || tk.remarks,
          }
        : tk
    );

    pushSystemAudit({
      category: 'SCADA',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: ticket.id,
      targetName: `${ticket.siteName} SCADA Ticket`,
      siteId,
      action: 'SCADA Problem Solver Status Updated',
      oldValue: oldStatus,
      newValue: problemSolverStatus,
      reason: cleanRemark || undefined,
    });

    pushPortalNotification({
      title:
        problemSolverStatus === 'Resolved'
          ? `SCADA Resolved — PI Verification Pending (${ticket.id})`
          : `SCADA Ticket Updated (${ticket.id}) · ${ticket.siteName}`,
      detail:
        problemSolverStatus === 'Resolved'
          ? `HO marked ${ticket.id} Resolved${cleanRemark ? `: ${cleanRemark}` : ''}. Click WORKING on site dashboard to verify and close.`
          : `Status changed to "${problemSolverStatus}" by ${user.name}${cleanRemark ? ` (${cleanRemark})` : ''}.`,
      tone: problemSolverStatus === 'Resolved' ? 'warning' : 'accent',
      targetView: 'site-dashboard',
      audienceRoles: ['PI', 'MD', 'CEO'],
      siteId,
    });

    saveDatabase(db);
    res.json({ ok: true, ticket });
  });

  app.post('/api/sites/:siteId/scada/tickets/:ticketId/escalate', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.role !== 'CEO' && user.role !== 'MD') {
      res.status(403).json({
        error: 'Access Denied: Only CEO or MD can escalate SCADA tickets.',
      });
      return;
    }
    const { siteId, ticketId } = req.params;
    const ticket = db.scadaTickets.find((t) => t.id === ticketId && t.siteId === siteId);
    if (!ticket) {
      res.status(404).json({ error: 'SCADA ticket not found for this site.' });
      return;
    }
    if (ticket.piStatus === 'Resolved & Confirmed') {
      res.status(400).json({ error: 'Cannot escalate a ticket that is already Resolved & Confirmed.' });
      return;
    }

    const { targetHoId, priority, remark } = req.body as {
      targetHoId?: string;
      priority?: 'Urgent' | 'Critical' | 'High';
      remark?: string;
    };

    const hoUser = db.users.find(
      (u) => u.id === targetHoId && u.role === 'HO' && u.status === 'Active'
    );
    if (!hoUser) {
      res.status(400).json({ error: 'Select an active HO Team member for escalation.' });
      return;
    }
    const cleanRemark = String(remark || '').trim();
    if (!cleanRemark) {
      res.status(400).json({ error: 'Escalation remark is mandatory.' });
      return;
    }
    const escPriority = priority && ['Urgent', 'Critical', 'High'].includes(priority) ? priority : 'Urgent';
    const nowDisplay = formatAuditTimestamp();

    const escEntry = {
      id: `ESC-${Date.now().toString().slice(-6)}`,
      escalatedAt: nowDisplay,
      escalatedById: user.id,
      escalatedByName: user.name,
      escalatedByRole: user.roleLabel,
      targetHoId: hoUser.id,
      targetHoName: hoUser.name,
      priority: escPriority,
      remark: cleanRemark,
    };
    ticket.escalations.unshift(escEntry);
    ticket.statusHistory.push({
      status: `Escalated (${escPriority}) to ${hoUser.name}`,
      changedAt: nowDisplay,
      changedById: user.id,
      changedByName: user.name,
      changedByRole: user.roleLabel,
      remark: cleanRemark,
    });

    pushSystemAudit({
      category: 'SCADA',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: ticket.id,
      targetName: `${ticket.siteName} SCADA Ticket`,
      siteId,
      action: `SCADA Ticket Escalated (${escPriority})`,
      oldValue: ticket.problemSolverStatus,
      newValue: `Escalated to ${hoUser.name} (${hoUser.id})`,
      reason: cleanRemark,
    });

    pushPortalNotification({
      title: `URGENT SCADA Escalation (${ticket.id}) · ${ticket.siteName}`,
      detail: `${user.roleLabel} (${user.name}) escalated [${escPriority}]: ${cleanRemark}`,
      tone: 'critical',
      targetView: 'problem-tracker',
      audienceRoles: ['HO'],
      targetUserId: hoUser.id,
      siteId,
      ticketId: ticket.id,
      problemCategory: 'SCADA',
    });

    saveDatabase(db);
    res.status(201).json({ ok: true, escalation: escEntry, ticket });
  });

  // =========================================================================
  // MODULE 2 / ALL EXPORTS: AUDIT LOGGING ENDPOINT
  // =========================================================================
  app.post('/api/exports/log', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { siteId, moduleName, format, filterSummary, rowCount } = req.body as {
      siteId?: string;
      moduleName?: string;
      format?: 'Excel' | 'PDF';
      filterSummary?: string;
      rowCount?: number;
    };
    if (!siteId || !moduleName || !format) {
      res.status(400).json({ error: 'siteId, moduleName, and format are required.' });
      return;
    }

    const allowedFuelOnly = isSupervisorUser(user) && user.siteId === siteId && moduleName === 'Vehicles & Fuel';
    const allowedSiteModule =
      isOrgAdmin(user) || (user.role === 'PI' && user.siteId === siteId) || allowedFuelOnly;
    if (!allowedSiteModule) {
      res.status(403).json({ error: 'Access Denied: You do not have export permission for this site.' });
      return;
    }

    const siteName = db.sites.find((s) => s.id === siteId)?.name || siteId;
    const category: SystemAuditEntry['category'] =
      moduleName === 'Material Available'
        ? 'Material Inventory'
        : moduleName === 'Vehicles & Fuel'
        ? 'Vehicle & Fuel'
        : 'Problem Register Export';

    pushSystemAudit({
      category,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: siteId,
      targetName: `${siteName} · ${moduleName}`,
      siteId,
      action: `${moduleName} Exported (${format})`,
      oldValue: '—',
      newValue: `${format} · ${Number(rowCount || 0)} rows · ${filterSummary || 'All'}`,
    });

    saveDatabase(db);
    res.status(201).json({ ok: true });
  });

  // =========================================================================
  // MODULE 3: MATERIAL AVAILABLE REPORT (SITE-ISOLATED)
  // =========================================================================
  app.post('/api/sites/:siteId/materials', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { siteId } = req.params;
    if (user.role !== 'PI' || user.siteId !== siteId) {
      res.status(403).json({
        error: 'Access Denied: Only the Plant Incharge of this site can add material items.',
      });
      return;
    }
    const site = db.sites.find((s) => s.id === siteId && !s.archived);
    if (!site) {
      res.status(404).json({ error: 'Site not found.' });
      return;
    }

    const { itemCode, itemName, category, unit, availableQty, minRequiredQty, remarks } = req.body as {
      itemCode?: string;
      itemName?: string;
      category?: MaterialCategory;
      unit?: string;
      availableQty?: number;
      minRequiredQty?: number;
      remarks?: string;
    };

    const cleanCode = String(itemCode || '').trim().toUpperCase();
    const cleanName = String(itemName || '').trim();
    const cleanUnit = String(unit || '').trim();
    if (!cleanCode || !cleanName || !cleanUnit || !category || !VALID_MATERIAL_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Item Code, Item Name, valid Category, and Unit are required.' });
      return;
    }
    const availNum = Number(availableQty);
    const minNum = Number(minRequiredQty);
    if (!Number.isFinite(availNum) || availNum < 0 || !Number.isFinite(minNum) || minNum < 0) {
      res.status(400).json({ error: 'Available Quantity and Minimum Required Quantity must be 0 or greater (negative stock is not allowed).' });
      return;
    }
    if (db.materials.some((m) => m.siteId === siteId && m.itemCode.toUpperCase() === cleanCode)) {
      res.status(409).json({ error: `Item Code "${cleanCode}" already exists at ${site.name}.` });
      return;
    }

    const todayStr = currentIsoDate();
    const nowDisplay = formatAuditTimestamp();
    const itemId = `MAT-${siteId.replace('SITE-', 'S')}-${Date.now().toString().slice(-5)}`;
    const newItem: MaterialItem = {
      id: itemId,
      siteId,
      itemCode: cleanCode,
      itemName: cleanName,
      category,
      unit: cleanUnit,
      availableQty: availNum,
      minRequiredQty: minNum,
      lastUpdatedDate: todayStr,
      lastUpdatedAt: nowDisplay,
      updatedBy: user.name,
      updatedById: user.id,
      remarks: remarks?.trim() || undefined,
    };
    db.materials.push(newItem);

    const movement: MaterialLedgerEntry = {
      id: `MOV-${Date.now().toString().slice(-6)}`,
      siteId,
      siteName: site.name,
      itemId,
      itemCode: cleanCode,
      itemName: cleanName,
      category,
      unit: cleanUnit,
      type: 'Opening',
      openingQty: 0,
      deltaQty: availNum,
      closingQty: availNum,
      date: todayStr,
      timestamp: nowDisplay,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      reason: 'Initial stock register entry',
      remarks: remarks?.trim() || undefined,
    };
    db.materialMovements.unshift(movement);

    pushSystemAudit({
      category: 'Material Inventory',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: itemId,
      targetName: `${cleanName} (${cleanCode})`,
      siteId,
      action: 'Material Item Added',
      oldValue: '—',
      newValue: `Available: ${availNum} ${cleanUnit} · Min Req: ${minNum} ${cleanUnit}`,
      reason: remarks?.trim() || undefined,
    });

    saveDatabase(db);
    res.status(201).json({ ok: true, item: newItem, movement });
  });

  app.put('/api/sites/:siteId/materials/:itemId', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { siteId, itemId } = req.params;
    if (user.role !== 'PI' || user.siteId !== siteId) {
      res.status(403).json({
        error: 'Access Denied: Only the Plant Incharge of this site can update material stock.',
      });
      return;
    }
    const site = db.sites.find((s) => s.id === siteId && !s.archived);
    const existing = db.materials.find((m) => m.id === itemId && m.siteId === siteId);
    if (!site || !existing) {
      res.status(404).json({ error: 'Material item not found at this site.' });
      return;
    }

    const { itemName, category, unit, availableQty, minRequiredQty, remarks, reason } = req.body as {
      itemName?: string;
      category?: MaterialCategory;
      unit?: string;
      availableQty?: number;
      minRequiredQty?: number;
      remarks?: string;
      reason?: string;
    };

    const nextAvail = availableQty !== undefined ? Number(availableQty) : existing.availableQty;
    const nextMin = minRequiredQty !== undefined ? Number(minRequiredQty) : existing.minRequiredQty;
    if (!Number.isFinite(nextAvail) || nextAvail < 0 || !Number.isFinite(nextMin) || nextMin < 0) {
      res.status(400).json({ error: 'Quantities cannot be negative.' });
      return;
    }
    const nextCat = category && VALID_MATERIAL_CATEGORIES.includes(category) ? category : existing.category;
    const stockChanged = nextAvail !== existing.availableQty;
    const cleanReason = String(reason || '').trim();
    if (stockChanged && !cleanReason) {
      res.status(400).json({ error: 'Reason is mandatory when adjusting Available Quantity.' });
      return;
    }

    const oldSummary = `Avail: ${existing.availableQty} ${existing.unit}, Min: ${existing.minRequiredQty}`;
    const todayStr = currentIsoDate();
    const nowDisplay = formatAuditTimestamp();

    const updated: MaterialItem = {
      ...existing,
      itemName: itemName?.trim() || existing.itemName,
      category: nextCat,
      unit: unit?.trim() || existing.unit,
      availableQty: nextAvail,
      minRequiredQty: nextMin,
      lastUpdatedDate: todayStr,
      lastUpdatedAt: nowDisplay,
      updatedBy: user.name,
      updatedById: user.id,
      remarks: remarks !== undefined ? remarks.trim() : existing.remarks,
    };
    db.materials = db.materials.map((m) => (m.id === itemId ? updated : m));

    if (stockChanged) {
      db.materialMovements.unshift({
        id: `MOV-${Date.now().toString().slice(-6)}`,
        siteId,
        siteName: site.name,
        itemId: updated.id,
        itemCode: updated.itemCode,
        itemName: updated.itemName,
        category: updated.category,
        unit: updated.unit,
        type: 'Adjustment',
        openingQty: existing.availableQty,
        deltaQty: Number((nextAvail - existing.availableQty).toFixed(2)),
        closingQty: nextAvail,
        date: todayStr,
        timestamp: nowDisplay,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.roleLabel,
        reason: cleanReason,
        remarks: updated.remarks,
      });
    }

    pushSystemAudit({
      category: 'Material Inventory',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: updated.id,
      targetName: `${updated.itemName} (${updated.itemCode})`,
      siteId,
      action: 'Material Register Updated',
      oldValue: oldSummary,
      newValue: `Avail: ${updated.availableQty} ${updated.unit}, Min: ${updated.minRequiredQty}`,
      reason: cleanReason || updated.remarks,
    });

    saveDatabase(db);
    res.json({ ok: true, item: updated });
  });

  app.post('/api/sites/:siteId/materials/:itemId/use', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { siteId, itemId } = req.params;
    if (user.role !== 'PI' || user.siteId !== siteId) {
      res.status(403).json({
        error: 'Access Denied: Only the Plant Incharge of this site can record stock consumption.',
      });
      return;
    }
    const site = db.sites.find((s) => s.id === siteId && !s.archived);
    const existing = db.materials.find((m) => m.id === itemId && m.siteId === siteId);
    if (!site || !existing) {
      res.status(404).json({ error: 'Material item not found at this site.' });
      return;
    }

    const { quantity, date, reason, remarks } = req.body as {
      quantity?: number;
      date?: string;
      reason?: string;
      remarks?: string;
    };
    const qty = Number(quantity);
    const cleanReason = String(reason || '').trim();
    const useDate = String(date || currentIsoDate()).trim();
    if (!Number.isFinite(qty) || qty <= 0) {
      res.status(400).json({ error: 'Consumption quantity must be greater than 0.' });
      return;
    }
    if (!cleanReason) {
      res.status(400).json({ error: 'Consumption reason / purpose is mandatory.' });
      return;
    }
    if (existing.availableQty - qty < 0) {
      res.status(400).json({
        error: `Insufficient stock: Available is ${existing.availableQty} ${existing.unit}. Negative stock is not allowed.`,
      });
      return;
    }

    const closingQty = Number((existing.availableQty - qty).toFixed(2));
    const nowDisplay = formatAuditTimestamp();

    const updated: MaterialItem = {
      ...existing,
      availableQty: closingQty,
      lastUpdatedDate: useDate,
      lastUpdatedAt: nowDisplay,
      updatedBy: user.name,
      updatedById: user.id,
      remarks: remarks?.trim() || existing.remarks,
    };
    db.materials = db.materials.map((m) => (m.id === itemId ? updated : m));

    const movement: MaterialLedgerEntry = {
      id: `MOV-${Date.now().toString().slice(-6)}`,
      siteId,
      siteName: site.name,
      itemId: updated.id,
      itemCode: updated.itemCode,
      itemName: updated.itemName,
      category: updated.category,
      unit: updated.unit,
      type: 'Used',
      openingQty: existing.availableQty,
      deltaQty: -qty,
      closingQty,
      date: useDate,
      timestamp: nowDisplay,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      reason: cleanReason,
      remarks: remarks?.trim() || undefined,
    };
    db.materialMovements.unshift(movement);

    pushSystemAudit({
      category: 'Material Inventory',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: updated.id,
      targetName: `${updated.itemName} (${updated.itemCode})`,
      siteId,
      action: 'Material Consumed / Used',
      oldValue: `${existing.availableQty} ${updated.unit}`,
      newValue: `${closingQty} ${updated.unit} (-${qty})`,
      reason: cleanReason,
    });

    saveDatabase(db);
    res.status(201).json({ ok: true, item: updated, movement });
  });

  app.post('/api/sites/:siteId/materials/dispatch', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.role !== 'HO') {
      res.status(403).json({
        error: 'Access Denied: Only Head Office (HO) Team can dispatch material to sites.',
      });
      return;
    }

    const body = req.body as {
      targetSiteId?: string;
      itemId?: string;
      itemCode?: string;
      itemName?: string;
      category?: MaterialCategory;
      unit?: string;
      quantity?: number;
      dispatchDate?: string;
      challanNo?: string;
      remarks?: string;
    };

    const effectiveSiteId = body.targetSiteId || req.params.siteId;
    const site = db.sites.find((s) => s.id === effectiveSiteId && !s.archived);
    if (!site) {
      res.status(404).json({ error: 'Target site not found.' });
      return;
    }

    const qty = Number(body.quantity);
    const challanNo = String(body.challanNo || '').trim();
    const dispatchDate = String(body.dispatchDate || currentIsoDate()).trim();
    if (!Number.isFinite(qty) || qty <= 0) {
      res.status(400).json({ error: 'Dispatch quantity must be greater than 0.' });
      return;
    }
    if (!challanNo) {
      res.status(400).json({ error: 'Challan / Reference Number is mandatory.' });
      return;
    }

    const nowDisplay = formatAuditTimestamp();
    let item =
      (body.itemId ? db.materials.find((m) => m.id === body.itemId && m.siteId === effectiveSiteId) : undefined) ||
      (body.itemCode
        ? db.materials.find(
            (m) => m.siteId === effectiveSiteId && m.itemCode.toUpperCase() === body.itemCode!.trim().toUpperCase()
          )
        : undefined);

    let openingQty = 0;
    if (!item) {
      const cleanCode = String(body.itemCode || '').trim().toUpperCase();
      const cleanName = String(body.itemName || '').trim();
      const cleanUnit = String(body.unit || '').trim();
      const cat = body.category;
      if (!cleanCode || !cleanName || !cleanUnit || !cat || !VALID_MATERIAL_CATEGORIES.includes(cat)) {
        res.status(400).json({
          error: 'For a new site item, Item Code, Item Name, Category, and Unit are required.',
        });
        return;
      }
      item = {
        id: `MAT-${effectiveSiteId.replace('SITE-', 'S')}-${Date.now().toString().slice(-5)}`,
        siteId: effectiveSiteId,
        itemCode: cleanCode,
        itemName: cleanName,
        category: cat,
        unit: cleanUnit,
        availableQty: qty,
        minRequiredQty: 0,
        lastUpdatedDate: dispatchDate,
        lastUpdatedAt: nowDisplay,
        updatedBy: `HO Dispatch (${user.name})`,
        updatedById: user.id,
        remarks: body.remarks?.trim() || `Challan ${challanNo}`,
      };
      db.materials.push(item);
    } else {
      openingQty = item.availableQty;
      item = {
        ...item,
        availableQty: Number((item.availableQty + qty).toFixed(2)),
        lastUpdatedDate: dispatchDate,
        lastUpdatedAt: nowDisplay,
        updatedBy: `HO Dispatch (${user.name})`,
        updatedById: user.id,
        remarks: body.remarks?.trim() || item.remarks,
      };
      db.materials = db.materials.map((m) => (m.id === item!.id ? item! : m));
    }

    const movement: MaterialLedgerEntry = {
      id: `MOV-${Date.now().toString().slice(-6)}`,
      siteId: effectiveSiteId,
      siteName: site.name,
      itemId: item.id,
      itemCode: item.itemCode,
      itemName: item.itemName,
      category: item.category,
      unit: item.unit,
      type: 'Received from HO',
      openingQty,
      deltaQty: qty,
      closingQty: item.availableQty,
      date: dispatchDate,
      timestamp: nowDisplay,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      challanNo,
      reason: `HO Material Dispatch (${challanNo})`,
      remarks: body.remarks?.trim() || undefined,
    };
    db.materialMovements.unshift(movement);

    pushSystemAudit({
      category: 'Material Inventory',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: item.id,
      targetName: `${item.itemName} (${item.itemCode})`,
      siteId: effectiveSiteId,
      action: 'Material Dispatched from HO to Site',
      oldValue: `${openingQty} ${item.unit}`,
      newValue: `${item.availableQty} ${item.unit} (+${qty} · Challan ${challanNo})`,
      reason: body.remarks?.trim() || `Challan ${challanNo}`,
    });

    pushPortalNotification({
      title: `Material Received from HO · ${site.name}`,
      detail: `${qty} ${item.unit} of ${item.itemName} (${item.itemCode}) dispatched · Challan: ${challanNo}`,
      tone: 'success',
      targetView: 'site-dashboard',
      audienceRoles: ['PI'],
      siteId: effectiveSiteId,
    });

    saveDatabase(db);
    res.status(201).json({ ok: true, item, movement });
  });

  // =========================================================================
  // MODULE 4: VEHICLES & FUEL CONSUMPTION (SITE-ISOLATED)
  // =========================================================================
  app.post('/api/sites/:siteId/vehicles', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!['HO', 'CEO', 'MD'].includes(user.role)) {
      res.status(403).json({
        error: 'Access Denied: Only HO Team, CEO, or MD can add or assign vehicles.',
      });
      return;
    }
    const { siteId } = req.params;
    const site = db.sites.find((s) => s.id === siteId && !s.archived);
    if (!site) {
      res.status(404).json({ error: 'Target site not found.' });
      return;
    }

    const body = req.body as Partial<VehicleRecord>;
    const cleanReg = String(body.regNumber || '').trim().toUpperCase();
    const cleanMake = String(body.makeModel || '').trim();
    const cleanDriver = String(body.driverName || '').trim();
    if (
      !cleanReg ||
      !cleanMake ||
      !cleanDriver ||
      !body.vehicleType ||
      !VALID_VEHICLE_TYPES.includes(body.vehicleType) ||
      !body.fuelType ||
      !VALID_FUEL_TYPES.includes(body.fuelType)
    ) {
      res.status(400).json({ error: 'Vehicle Type, Registration Number, Make/Model, Fuel Type, and Driver are required.' });
      return;
    }

    if (db.vehicles.some((v) => v.regNumber.toUpperCase() === cleanReg && v.status !== 'Returned')) {
      res.status(409).json({ error: `Active vehicle with registration "${cleanReg}" already exists.` });
      return;
    }

    const seq = String(db.vehicles.length + 1).padStart(3, '0');
    const cleanVehId = body.vehicleId?.trim().toUpperCase() || `VEH-${seq}`;
    const assignedDate = body.assignedDate?.trim() || currentIsoDate();
    const status = body.status && VALID_VEHICLE_STATUSES.includes(body.status) ? body.status : 'Active';
    const nowDisplay = formatAuditTimestamp();

    const newVehicle: VehicleRecord = {
      id: cleanVehId,
      vehicleId: cleanVehId,
      siteId,
      siteName: site.name,
      vehicleType: body.vehicleType,
      regNumber: cleanReg,
      makeModel: cleanMake,
      fuelType: body.fuelType,
      driverName: cleanDriver,
      assignedDate,
      status,
      remarks: body.remarks?.trim() || undefined,
      updatedAt: nowDisplay,
      updatedBy: user.name,
    };
    db.vehicles.unshift(newVehicle);

    pushSystemAudit({
      category: 'Vehicle & Fuel',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: newVehicle.id,
      targetName: `${newVehicle.regNumber} (${newVehicle.vehicleType})`,
      siteId,
      action: 'Vehicle Assigned to Site',
      oldValue: '—',
      newValue: `${site.name} · ${newVehicle.makeModel} (${newVehicle.fuelType})`,
      reason: body.remarks?.trim() || undefined,
    });

    pushPortalNotification({
      title: `Vehicle Assigned · ${site.name}`,
      detail: `${newVehicle.vehicleType} ${newVehicle.regNumber} (${newVehicle.makeModel}) assigned by ${user.name}.`,
      tone: 'accent',
      targetView: 'site-dashboard',
      audienceRoles: ['PI'],
      siteId,
    });

    saveDatabase(db);
    res.status(201).json({ ok: true, vehicle: newVehicle });
  });

  app.patch('/api/sites/:siteId/vehicles/:vehicleId', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!['HO', 'CEO', 'MD'].includes(user.role)) {
      res.status(403).json({
        error: 'Access Denied: Only HO Team, CEO, or MD can update, transfer, or mark vehicles returned.',
      });
      return;
    }
    const { siteId, vehicleId } = req.params;
    const existing = db.vehicles.find((v) => v.id === vehicleId && v.siteId === siteId);
    if (!existing) {
      res.status(404).json({ error: 'Vehicle not found at this site.' });
      return;
    }

    const {
      targetSiteId,
      status,
      driverName,
      remarks,
      reason,
      makeModel,
      fuelType,
      vehicleType,
    } = req.body as {
      targetSiteId?: string;
      status?: VehicleStatus;
      driverName?: string;
      remarks?: string;
      reason?: string;
      makeModel?: string;
      fuelType?: VehicleFuelType;
      vehicleType?: VehicleType;
    };

    const nextSiteId = targetSiteId && targetSiteId !== siteId ? targetSiteId : siteId;
    const nextSite = db.sites.find((s) => s.id === nextSiteId && !s.archived);
    if (!nextSite) {
      res.status(404).json({ error: 'Target destination site not found.' });
      return;
    }
    if (status && !VALID_VEHICLE_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid vehicle status.' });
      return;
    }

    const nowDisplay = formatAuditTimestamp();
    const oldDesc = `${existing.siteName} · ${existing.status} · Driver: ${existing.driverName}`;
    const updated: VehicleRecord = {
      ...existing,
      siteId: nextSiteId,
      siteName: nextSite.name,
      assignedDate: nextSiteId !== siteId ? currentIsoDate() : existing.assignedDate,
      status: status || existing.status,
      driverName: driverName?.trim() || existing.driverName,
      makeModel: makeModel?.trim() || existing.makeModel,
      fuelType: fuelType && VALID_FUEL_TYPES.includes(fuelType) ? fuelType : existing.fuelType,
      vehicleType: vehicleType && VALID_VEHICLE_TYPES.includes(vehicleType) ? vehicleType : existing.vehicleType,
      remarks: remarks !== undefined ? remarks.trim() : existing.remarks,
      updatedAt: nowDisplay,
      updatedBy: user.name,
    };
    db.vehicles = db.vehicles.map((v) => (v.id === vehicleId ? updated : v));

    const isTransfer = nextSiteId !== siteId;
    pushSystemAudit({
      category: 'Vehicle & Fuel',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: updated.id,
      targetName: `${updated.regNumber} (${updated.vehicleType})`,
      siteId: nextSiteId,
      action: isTransfer ? 'Vehicle Transferred to Another Site' : 'Vehicle Record Updated',
      oldValue: oldDesc,
      newValue: `${updated.siteName} · ${updated.status} · Driver: ${updated.driverName}`,
      reason: reason?.trim() || updated.remarks,
    });

    if (isTransfer) {
      pushPortalNotification({
        title: `Vehicle Transferred (${updated.regNumber}) · ${nextSite.name}`,
        detail: `Transferred from ${existing.siteName} to ${nextSite.name} by ${user.name}.`,
        tone: 'accent',
        targetView: 'site-dashboard',
        audienceRoles: ['PI'],
        siteId: nextSiteId,
      });
    }

    saveDatabase(db);
    res.json({ ok: true, vehicle: updated });
  });

  app.post('/api/sites/:siteId/fuel-logs', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { siteId } = req.params;
    if (!canAccessFuelModule(user, siteId)) {
      res.status(403).json({
        error: 'Access Denied: Only the Plant Incharge or Supervisor of this site can enter fuel logs.',
      });
      return;
    }
    const site = db.sites.find((s) => s.id === siteId && !s.archived);
    if (!site) {
      res.status(404).json({ error: 'Site not found.' });
      return;
    }

    const body = req.body as {
      vehicleId?: string;
      date?: string;
      fuelType?: VehicleFuelType;
      quantityLitres?: number;
      rate?: number;
      amount?: number;
      odometerReading?: number | string;
      filledBy?: string;
      purposeRemarks?: string;
      billPhotoDataUrl?: string;
      billPhotoFilename?: string;
    };

    const vehicle = db.vehicles.find((v) => v.id === body.vehicleId && v.siteId === siteId);
    if (!vehicle) {
      res.status(404).json({ error: 'Selected vehicle does not belong to this site.' });
      return;
    }
    if (vehicle.status === 'Returned') {
      res.status(400).json({ error: 'Cannot log fuel for a vehicle marked as Returned.' });
      return;
    }

    const qty = Number(body.quantityLitres);
    const rate = Number(body.rate);
    const amount = body.amount !== undefined && body.amount !== null ? Number(body.amount) : Number((qty * rate).toFixed(2));
    const filledBy = String(body.filledBy || '').trim();
    const logDate = String(body.date || currentIsoDate()).trim();
    const purposeRemarks = String(body.purposeRemarks || '').trim();
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(rate) || rate < 0 || !Number.isFinite(amount) || amount < 0 || !filledBy) {
      res.status(400).json({ error: 'Date, Vehicle, valid Quantity (> 0), Rate, Amount, and Filled By are required.' });
      return;
    }
    if (!isValidImageDataUrl(body.billPhotoDataUrl)) {
      res.status(400).json({ error: 'Invalid bill photo attachment format or size exceeds 2.5 MB.' });
      return;
    }

    let odoNum: number | undefined;
    let kmRun: number | undefined;
    let mileage: number | undefined;
    if (body.odometerReading !== undefined && body.odometerReading !== null && String(body.odometerReading).trim() !== '') {
      odoNum = Number(body.odometerReading);
      if (!Number.isFinite(odoNum) || odoNum < 0) {
        res.status(400).json({ error: 'Odometer / Hour reading must be 0 or greater.' });
        return;
      }
      const prevLogs = db.fuelLogs
        .filter((f) => f.vehicleId === vehicle.id && f.odometerReading !== undefined && f.date <= logDate)
        .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)));
      const prevOdo = prevLogs[0]?.odometerReading;
      if (prevOdo !== undefined) {
        if (odoNum < prevOdo) {
          res.status(400).json({
            error: `Odometer reading (${odoNum}) cannot be lower than previous reading (${prevOdo}) for ${vehicle.regNumber}.`,
          });
          return;
        }
        kmRun = Number((odoNum - prevOdo).toFixed(1));
        if (kmRun > 0) {
          mileage = Number((kmRun / qty).toFixed(2));
        }
      }
    }

    const fuelType = body.fuelType && VALID_FUEL_TYPES.includes(body.fuelType) ? body.fuelType : vehicle.fuelType;
    const nowDisplay = formatAuditTimestamp();
    const newEntry: FuelLogEntry = {
      id: `FUEL-${Date.now().toString().slice(-6)}`,
      siteId,
      siteName: site.name,
      vehicleId: vehicle.id,
      vehicleReg: vehicle.regNumber,
      vehicleType: vehicle.vehicleType,
      date: logDate,
      fuelType,
      quantityLitres: qty,
      rate,
      amount,
      odometerReading: odoNum,
      kmRun,
      mileageKmPerLitre: mileage,
      filledBy,
      purposeRemarks: purposeRemarks || 'Routine site O&M duty',
      billPhotoDataUrl: body.billPhotoDataUrl || undefined,
      billPhotoFilename: body.billPhotoFilename || undefined,
      createdById: user.id,
      createdByName: user.name,
      createdAt: nowDisplay,
      correctionHistory: [],
    };
    db.fuelLogs.unshift(newEntry);

    pushSystemAudit({
      category: 'Vehicle & Fuel',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: newEntry.id,
      targetName: `${vehicle.regNumber} · ${logDate}`,
      siteId,
      action: 'Fuel Entry Recorded',
      oldValue: '—',
      newValue: `${qty} L ${fuelType} · ₹${amount.toLocaleString('en-IN')}${odoNum !== undefined ? ` · Odo ${odoNum}` : ''}`,
      reason: newEntry.purposeRemarks,
    });

    saveDatabase(db);
    res.status(201).json({ ok: true, fuelLog: newEntry });
  });

  app.patch('/api/sites/:siteId/fuel-logs/:logId/correct', (req, res) => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { siteId, logId } = req.params;
    if (!canAccessFuelModule(user, siteId)) {
      res.status(403).json({
        error: 'Access Denied: Only the Plant Incharge or Supervisor of this site can record fuel log corrections.',
      });
      return;
    }
    const existing = db.fuelLogs.find((f) => f.id === logId && f.siteId === siteId);
    if (!existing) {
      res.status(404).json({ error: 'Fuel log entry not found at this site.' });
      return;
    }

    const body = req.body as {
      date?: string;
      quantityLitres?: number;
      rate?: number;
      amount?: number;
      odometerReading?: number | string;
      filledBy?: string;
      purposeRemarks?: string;
      reason?: string;
    };

    const cleanReason = String(body.reason || '').trim();
    if (!cleanReason) {
      res.status(400).json({ error: 'Correction reason is mandatory for audit trail.' });
      return;
    }

    const nextDate = String(body.date || existing.date).trim();
    const nextQty = body.quantityLitres !== undefined ? Number(body.quantityLitres) : existing.quantityLitres;
    const nextRate = body.rate !== undefined ? Number(body.rate) : existing.rate;
    const nextAmount =
      body.amount !== undefined
        ? Number(body.amount)
        : Number((nextQty * nextRate).toFixed(2));
    const nextFilledBy = String(body.filledBy || existing.filledBy).trim();
    const nextPurpose = String(body.purposeRemarks ?? existing.purposeRemarks).trim();
    const nextOdo =
      body.odometerReading !== undefined && String(body.odometerReading).trim() !== ''
        ? Number(body.odometerReading)
        : existing.odometerReading;

    if (!Number.isFinite(nextQty) || nextQty <= 0 || !Number.isFinite(nextRate) || nextRate < 0 || !Number.isFinite(nextAmount) || nextAmount < 0 || !nextFilledBy) {
      res.status(400).json({ error: 'Corrected Quantity (> 0), Rate, Amount, and Filled By must be valid.' });
      return;
    }
    if (nextOdo !== undefined && (!Number.isFinite(nextOdo) || nextOdo < 0)) {
      res.status(400).json({ error: 'Corrected odometer reading must be 0 or greater.' });
      return;
    }

    let nextKmRun = existing.kmRun;
    let nextMileage = existing.mileageKmPerLitre;
    if (nextOdo !== undefined) {
      const prevLogs = db.fuelLogs
        .filter((f) => f.id !== existing.id && f.vehicleId === existing.vehicleId && f.odometerReading !== undefined && f.date <= nextDate)
        .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)));
      const prevOdo = prevLogs[0]?.odometerReading;
      if (prevOdo !== undefined && nextOdo >= prevOdo) {
        nextKmRun = Number((nextOdo - prevOdo).toFixed(1));
        nextMileage = nextKmRun > 0 ? Number((nextKmRun / nextQty).toFixed(2)) : undefined;
      } else {
        nextKmRun = undefined;
        nextMileage = undefined;
      }
    }

    const nowDisplay = formatAuditTimestamp();
    const correctionEntry = {
      id: `CORR-${Date.now().toString().slice(-6)}`,
      correctedAt: nowDisplay,
      correctedById: user.id,
      correctedByName: user.name,
      correctedByRole: user.roleLabel,
      reason: cleanReason,
      oldValues: {
        date: existing.date,
        quantityLitres: existing.quantityLitres,
        rate: existing.rate,
        amount: existing.amount,
        odometerReading: existing.odometerReading,
        filledBy: existing.filledBy,
        purposeRemarks: existing.purposeRemarks,
      },
      newValues: {
        date: nextDate,
        quantityLitres: nextQty,
        rate: nextRate,
        amount: nextAmount,
        odometerReading: nextOdo,
        filledBy: nextFilledBy,
        purposeRemarks: nextPurpose,
      },
    };

    const updated: FuelLogEntry = {
      ...existing,
      date: nextDate,
      quantityLitres: nextQty,
      rate: nextRate,
      amount: nextAmount,
      odometerReading: nextOdo,
      kmRun: nextKmRun,
      mileageKmPerLitre: nextMileage,
      filledBy: nextFilledBy,
      purposeRemarks: nextPurpose,
      correctionHistory: [correctionEntry, ...existing.correctionHistory],
    };

    db.fuelLogs = db.fuelLogs.map((f) => (f.id === logId ? updated : f));

    pushSystemAudit({
      category: 'Vehicle & Fuel',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: updated.id,
      targetName: `${updated.vehicleReg} · ${updated.date}`,
      siteId,
      action: 'Fuel Entry Correction Recorded',
      oldValue: `${existing.quantityLitres} L · ₹${existing.amount} · Odo ${existing.odometerReading ?? '—'}`,
      newValue: `${updated.quantityLitres} L · ₹${updated.amount} · Odo ${updated.odometerReading ?? '—'}`,
      reason: cleanReason,
    });

    saveDatabase(db);
    res.json({ ok: true, fuelLog: updated });
  });

  // =========================================================
  // SITE DOCUMENTS REPOSITORY (Upload, View/Preview, Download, Delete)
  // =========================================================
  const resolveSiteDocumentsAccess = (
    req: express.Request,
    res: express.Response
  ): { user: PortalUser; site: SiteInfo } | null => {
    const user = resolveRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return null;
    }
    if (!isOrgAdmin(user) && user.role !== 'PI') {
      res.status(403).json({ error: 'Access Denied: Only authorized site managers and Head Office can access site documents.' });
      return null;
    }
    const { siteId } = req.params;
    const site = db.sites.find((s) => s.id === siteId && !s.archived);
    if (!site) {
      res.status(404).json({ error: 'Site not found.' });
      return null;
    }
    if (user.role === 'PI' && user.siteId !== site.id) {
      res.status(403).json({ error: 'Access Denied – Documents belong to another site.' });
      return null;
    }
    return { user, site };
  };

  // List documents for a site
  app.get('/api/sites/:siteId/documents', (req, res) => {
    const access = resolveSiteDocumentsAccess(req, res);
    if (!access) return;
    const docs = db.siteDocuments.filter((d) => d.siteId === access.site.id);
    res.json({ documents: docs });
  });

  const recordUploadedSiteDocument = (params: {
    user: PortalUser;
    site: SiteInfo;
    docId: string;
    cleanOriginalName: string;
    fileExt: string;
    mimeType: string;
    fileSize: number;
    title?: string;
    category?: string;
    notes?: string;
  }): SiteDocument => {
    const {
      user,
      site,
      docId,
      cleanOriginalName,
      fileExt,
      mimeType,
      fileSize,
      title,
      category,
      notes,
    } = params;

    const cleanCategory: SiteDocumentCategory = SITE_DOC_CATEGORIES.has(category as SiteDocumentCategory)
      ? (category as SiteDocumentCategory)
      : 'General';
    const cleanTitle =
      String(title || '').trim().slice(0, 140) ||
      cleanOriginalName.slice(0, Math.max(1, cleanOriginalName.length - fileExt.length));
    const cleanNotes = String(notes || '').trim().slice(0, 500) || undefined;
    const nowDisplay = formatAuditTimestamp();

    const newDoc: SiteDocument = {
      id: docId,
      siteId: site.id,
      siteName: site.name,
      title: cleanTitle,
      category: cleanCategory,
      fileName: cleanOriginalName,
      mimeType,
      fileExt,
      fileSize,
      notes: cleanNotes,
      uploadedById: user.id,
      uploadedByName: user.name,
      uploadedByRole: user.roleLabel,
      uploadedAt: nowDisplay,
      uploadedAtIso: new Date().toISOString(),
    };

    db.siteDocuments.unshift(newDoc);

    const sizeDisplay =
      newDoc.fileSize >= 1024 * 1024
        ? `${(newDoc.fileSize / (1024 * 1024)).toFixed(2)} MB`
        : `${(newDoc.fileSize / 1024).toFixed(1)} KB`;

    pushSystemAudit({
      category: 'Site Documents',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: newDoc.id,
      targetName: `${site.name} · ${newDoc.title}`,
      siteId: site.id,
      action: 'Site Document Uploaded',
      oldValue: '—',
      newValue: `${newDoc.fileName} (${cleanCategory}, ${sizeDisplay})`,
      reason: cleanNotes,
    });

    pushPortalNotification({
      title: `New Site Document Uploaded · ${site.name}`,
      detail: `${newDoc.title} (${newDoc.category}) uploaded by ${user.name}.`,
      tone: 'neutral',
      targetView: 'site-dashboard',
      audienceRoles: ['MD', 'CEO', 'OMH', 'HO', 'PI'],
      siteId: site.id,
    });

    saveDatabase(db);
    return newDoc;
  };

  // Upload a document to a site (supports raw binary stream OR JSON base64 payload, no file-size cap)
  app.post('/api/sites/:siteId/documents', (req, res) => {
    const access = resolveSiteDocumentsAccess(req, res);
    if (!access) return;
    const { user, site } = access;

    // 1. Streaming raw binary upload (preferred for large files: no Base64 bloat or JSON memory cap)
    if (req.is('application/octet-stream')) {
      const cleanOriginalName = path.basename(decodeHeaderValue(req.headers['x-doc-filename']).trim());
      if (!cleanOriginalName) {
        res.status(400).json({ error: 'Please select a document file to upload.' });
        return;
      }
      const fileExt = path.extname(cleanOriginalName).toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(SITE_DOC_MIME_BY_EXT, fileExt)) {
        res.status(400).json({
          error:
            'Unsupported file type. Allowed formats: PDF, PNG, JPG, GIF, WEBP, XLSX, XLS, CSV, TXT, DOC, DOCX.',
        });
        return;
      }

      const docId = `DOC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const storedPath = resolveSiteDocPath(docId, fileExt);
      if (!storedPath) {
        res.status(400).json({ error: 'Invalid document identifier or extension.' });
        return;
      }
      if (!fs.existsSync(SITE_DOCS_DIR)) {
        fs.mkdirSync(SITE_DOCS_DIR, { recursive: true });
      }

      const title = decodeHeaderValue(req.headers['x-doc-title']);
      const category = decodeHeaderValue(req.headers['x-doc-category']);
      const notes = decodeHeaderValue(req.headers['x-doc-notes']);

      const writeStream = fs.createWriteStream(storedPath);
      const headChunks: Buffer[] = [];
      let headLen = 0;
      let totalBytes = 0;
      let hasNulByte = false;
      let responded = false;

      const cleanupFile = () => {
        if (fs.existsSync(storedPath)) {
          fs.rmSync(storedPath, { force: true });
        }
      };

      const failStream = (status: number, message: string) => {
        if (responded) return;
        responded = true;
        writeStream.destroy();
        cleanupFile();
        if (!res.headersSent) {
          res.status(status).json({ error: message });
        }
      };

      req.on('data', (chunk: Buffer) => {
        if (responded) return;
        totalBytes += chunk.length;
        if (headLen < 64) {
          const needed = 64 - headLen;
          const slice = chunk.subarray(0, needed);
          headChunks.push(slice);
          headLen += slice.length;
        }
        if ((fileExt === '.txt' || fileExt === '.csv') && chunk.includes(0x00)) {
          hasNulByte = true;
        }
        if (!writeStream.write(chunk)) {
          req.pause();
        }
      });

      writeStream.on('drain', () => {
        if (!responded) req.resume();
      });

      req.on('aborted', () => {
        failStream(499, 'Upload cancelled before completion.');
      });

      req.on('error', () => {
        failStream(400, 'Upload stream interrupted.');
      });

      writeStream.on('error', () => {
        failStream(500, 'Failed to store uploaded document on server.');
      });

      req.on('end', () => {
        if (responded) return;
        writeStream.end(() => {
          if (responded) return;
          if (hasNulByte) {
            failStream(400, 'Text/CSV document cannot contain binary NUL bytes.');
            return;
          }
          const headBuf = Buffer.concat(headChunks);
          let fallbackBuf: Buffer | undefined;
          if (fileExt === '.xls' && totalBytes > 0 && totalBytes <= 25 * 1024 * 1024) {
            const isOle2 =
              headBuf[0] === 0xd0 && headBuf[1] === 0xcf && headBuf[2] === 0x11 && headBuf[3] === 0xe0;
            if (!isOle2) {
              fallbackBuf = fs.readFileSync(storedPath);
            }
          }
          const validation = validateSiteDocumentSignature(headBuf, totalBytes, fileExt, fallbackBuf);
          if (!validation.ok) {
            failStream(400, validation.error);
            return;
          }
          responded = true;
          const newDoc = recordUploadedSiteDocument({
            user,
            site,
            docId,
            cleanOriginalName,
            fileExt,
            mimeType: validation.mimeType,
            fileSize: totalBytes,
            title,
            category,
            notes,
          });
          res.status(201).json({ ok: true, document: newDoc });
        });
      });
      return;
    }

    // 2. JSON Base64 fallback
    const {
      title,
      category,
      notes,
      fileName,
      fileDataBase64,
    } = (req.body || {}) as {
      title?: string;
      category?: string;
      notes?: string;
      fileName?: string;
      fileDataBase64?: string;
    };

    const cleanOriginalName = path.basename(String(fileName || '').trim());
    if (!cleanOriginalName) {
      res.status(400).json({ error: 'Please select a document file to upload.' });
      return;
    }
    const fileExt = path.extname(cleanOriginalName).toLowerCase();
    const base64Clean = String(fileDataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!base64Clean) {
      res.status(400).json({ error: 'Document file content is missing.' });
      return;
    }

    const rawBuf = Buffer.from(base64Clean, 'base64');
    const validation = validateSiteDocumentBuffer(rawBuf, fileExt);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const docId = `DOC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const storedPath = resolveSiteDocPath(docId, fileExt);
    if (!storedPath) {
      res.status(400).json({ error: 'Invalid document identifier or extension.' });
      return;
    }

    if (!fs.existsSync(SITE_DOCS_DIR)) {
      fs.mkdirSync(SITE_DOCS_DIR, { recursive: true });
    }
    fs.writeFileSync(storedPath, rawBuf);

    const newDoc = recordUploadedSiteDocument({
      user,
      site,
      docId,
      cleanOriginalName,
      fileExt,
      mimeType: validation.mimeType,
      fileSize: rawBuf.length,
      title,
      category,
      notes,
    });
    res.status(201).json({ ok: true, document: newDoc });
  });

  // Stream / download raw document file safely
  app.get('/api/sites/:siteId/documents/:docId/file', (req, res) => {
    const access = resolveSiteDocumentsAccess(req, res);
    if (!access) return;
    const { user, site } = access;
    const { docId } = req.params;

    const doc = db.siteDocuments.find((d) => d.id === docId && d.siteId === site.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found for this site.' });
      return;
    }

    const storedPath = resolveSiteDocPath(doc.id, doc.fileExt);
    if (!storedPath || !fs.existsSync(storedPath)) {
      res.status(404).json({ error: 'Stored document file is unavailable.' });
      return;
    }

    const isDownload = req.query.download === '1' || req.query.download === 'true';
    const safeName = sanitizeDownloadFilename(doc.fileName);

    if (isDownload) {
      pushSystemAudit({
        category: 'Site Documents',
        actorId: user.id,
        actorName: user.name,
        actorRole: user.roleLabel,
        targetId: doc.id,
        targetName: `${site.name} · ${doc.title}`,
        siteId: site.id,
        action: 'Site Document Downloaded',
        oldValue: '—',
        newValue: `${doc.fileName} (${doc.category})`,
      });
      saveDatabase(db);
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
    );
    res.sendFile(storedPath);
  });

  // Structured in-portal preview endpoint (Excel sheets, CSV/TXT text, PDF/Image hints)
  app.get('/api/sites/:siteId/documents/:docId/preview', (req, res) => {
    const access = resolveSiteDocumentsAccess(req, res);
    if (!access) return;
    const { site } = access;
    const { docId } = req.params;

    const doc = db.siteDocuments.find((d) => d.id === docId && d.siteId === site.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found for this site.' });
      return;
    }

    const storedPath = resolveSiteDocPath(doc.id, doc.fileExt);
    if (!storedPath || !fs.existsSync(storedPath)) {
      res.status(404).json({ error: 'Stored document file is unavailable.' });
      return;
    }

    const ext = doc.fileExt.toLowerCase();
    let payload: SiteDocumentPreviewPayload;

    if (ext === '.pdf') {
      payload = { previewType: 'pdf', mimeType: doc.mimeType, fileName: doc.fileName };
    } else if (['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext)) {
      payload = { previewType: 'image', mimeType: doc.mimeType, fileName: doc.fileName };
    } else if (ext === '.txt' || ext === '.csv') {
      const MAX_BYTES = 200_000;
      const fd = fs.openSync(storedPath, 'r');
      let rawText = '';
      let truncated = false;
      try {
        const stat = fs.fstatSync(fd);
        const readLen = Math.min(stat.size, MAX_BYTES);
        const sliceBuf = Buffer.alloc(readLen);
        fs.readSync(fd, sliceBuf, 0, readLen, 0);
        rawText = sliceBuf.toString('utf-8');
        truncated = stat.size > MAX_BYTES;
      } finally {
        fs.closeSync(fd);
      }
      payload = {
        previewType: 'text',
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        textContent: rawText,
        isCsv: ext === '.csv',
        truncated,
      };
    } else if (ext === '.xlsx' || ext === '.xls') {
      if (doc.fileSize > 25 * 1024 * 1024) {
        payload = {
          previewType: 'download-only',
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          reason:
            'This Excel workbook is very large (> 25 MB) for inline browser table preview. Click Download to open it directly in Microsoft Excel.',
        };
      } else {
        try {
          const buf = fs.readFileSync(storedPath);
          const wb = XLSX.read(buf, { type: 'buffer' });
          const MAX_SHEETS = 12;
          const MAX_ROWS = 250;
          const MAX_COLS = 30;
          const sheets = wb.SheetNames.slice(0, MAX_SHEETS).map((name) => {
            const ws = wb.Sheets[name];
            const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
              header: 1,
              defval: '',
              raw: false,
            });
            const sliced = rawRows.slice(0, MAX_ROWS).map((row) =>
              (Array.isArray(row) ? row : []).slice(0, MAX_COLS).map((cell) =>
                cell === null || cell === undefined ? '' : String(cell)
              )
            );
            return {
              name,
              rows: sliced,
              totalRows: rawRows.length,
              truncated: rawRows.length > MAX_ROWS,
            };
          });
          payload = {
            previewType: 'excel',
            fileName: doc.fileName,
            sheets,
          };
        } catch {
          payload = {
            previewType: 'download-only',
            fileName: doc.fileName,
            mimeType: doc.mimeType,
            reason: 'Unable to render this Excel workbook inline. Please download the file to open it.',
          };
        }
      }
    } else {
      payload = {
        previewType: 'download-only',
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        reason: 'Word documents (.doc / .docx) can be downloaded and opened in Microsoft Word or LibreOffice.',
      };
    }

    res.json({ ok: true, document: doc, preview: payload });
  });

  // Delete a document for a site
  app.delete('/api/sites/:siteId/documents/:docId', (req, res) => {
    const access = resolveSiteDocumentsAccess(req, res);
    if (!access) return;
    const { user, site } = access;
    const { docId } = req.params;

    const doc = db.siteDocuments.find((d) => d.id === docId && d.siteId === site.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found for this site.' });
      return;
    }

    const storedPath = resolveSiteDocPath(doc.id, doc.fileExt);
    if (storedPath && fs.existsSync(storedPath)) {
      fs.rmSync(storedPath, { force: true });
    }

    db.siteDocuments = db.siteDocuments.filter((d) => d.id !== doc.id);

    pushSystemAudit({
      category: 'Site Documents',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: doc.id,
      targetName: `${site.name} · ${doc.title}`,
      siteId: site.id,
      action: 'Site Document Deleted',
      oldValue: `${doc.fileName} (${doc.category})`,
      newValue: 'Removed',
    });

    saveDatabase(db);
    res.json({ ok: true });
  });

  // =========================================================
  // O&M SITE CORRESPONDENCES (Inward / Outward / Word Draft / Signed PDF)
  // =========================================================
  const getScopedSiteCorrespondences = (user: PortalUser): SiteCorrespondenceItem[] =>
    user.role === 'PI' && user.siteId
      ? db.siteCorrespondences.filter((c) => c.siteId === user.siteId)
      : db.siteCorrespondences;

  app.get('/api/sites/:siteId/correspondences', (req, res) => {
    const access = resolveSiteDocumentsAccess(req, res);
    if (!access) return;
    const items = db.siteCorrespondences.filter((c) => c.siteId === access.site.id);
    res.json({ correspondences: items });
  });

  app.post('/api/sites/:siteId/correspondences', (req, res) => {
    const access = resolveSiteDocumentsAccess(req, res);
    if (!access) return;
    const { user, site } = access;
    const body = (req.body || {}) as Record<string, unknown>;

    const corId = String(body.correspondenceId || '').trim();
    const refNo = String(body.refNo || '').trim().slice(0, 80);
    const fromParty = String(body.fromParty || '').trim().slice(0, 160);
    const toParty = String(body.toParty || '').trim().slice(0, 160);
    const party = String(body.party || (body.direction === 'Outward' ? toParty : fromParty) || '').trim().slice(0, 160);
    const subject = String(body.subject || '').trim().slice(0, 240);

    if (!refNo || !party || !subject) {
      res.status(400).json({ error: 'Letter No., From/To Party, and Subject are required.' });
      return;
    }

    const rawLink = String(body.emailLink || '').trim().slice(0, 500);
    if (rawLink && !validateSafeEmailLink(rawLink)) {
      res.status(400).json({ error: 'E-mail link must be a valid https://, http://, or mailto: address.' });
      return;
    }
    const recipientEmail = String(body.recipientEmail || '').trim().slice(0, 160);
    if (recipientEmail && /[\s<>]/.test(recipientEmail)) {
      res.status(400).json({ error: 'Recipient email address contains invalid characters.' });
      return;
    }

    const allowedDirs: ProjectCorrespondenceDirection[] = ['Inward', 'Outward', 'E-mail'];
    const direction = allowedDirs.includes(String(body.direction) as ProjectCorrespondenceDirection)
      ? (String(body.direction) as ProjectCorrespondenceDirection)
      : body.action === 'save-correspondence-draft'
      ? 'Outward'
      : 'Inward';
    const allowedStatuses: ProjectCorrespondenceStatus[] = ['Action Pending', 'Replied', 'Closed', 'For Record'];
    const status = allowedStatuses.includes(String(body.status) as ProjectCorrespondenceStatus)
      ? (String(body.status) as ProjectCorrespondenceStatus)
      : 'Action Pending';
    const allowedCats = ['Technical', 'Billing', 'Hindrance', 'Permission / NOC', 'Contract / Extension', 'General'] as const;
    const category = (allowedCats as readonly string[]).includes(String(body.category))
      ? (String(body.category) as (typeof allowedCats)[number])
      : 'General';
    const letterReference = String(body.letterReference ?? body.replyRef ?? '').trim().slice(0, 120) || undefined;
    const draftDoc = sanitizeDraftDocInput(body.draftDoc, user.name);
    const hasDraft = Boolean(draftDoc || body.hasDraft);
    const effectiveFrom = fromParty || (direction === 'Outward' ? `CMR Infrastructure — ${site.name} (${site.id})` : party);
    const effectiveTo = toParty || (direction === 'Outward' ? party : `Plant Incharge, ${site.name} (${site.id})`);
    const resolvedEmailLink =
      rawLink ||
      (recipientEmail
        ? `mailto:${recipientEmail}?subject=${encodeURIComponent(`${refNo} - ${subject}`)}`
        : undefined);

    let savedItem: SiteCorrespondenceItem | undefined = corId
      ? db.siteCorrespondences.find((c) => c.id === corId && c.siteId === site.id)
      : undefined;

    if (savedItem) {
      savedItem.refNo = refNo;
      savedItem.direction = direction;
      savedItem.date = String(body.date || savedItem.date || currentIsoDate()).trim().slice(0, 32);
      savedItem.party = party;
      savedItem.fromParty = effectiveFrom;
      savedItem.toParty = effectiveTo;
      savedItem.subject = subject;
      savedItem.category = category;
      savedItem.emailLink = resolvedEmailLink;
      savedItem.recipientEmail = recipientEmail || savedItem.recipientEmail;
      savedItem.replyRef = letterReference;
      savedItem.letterReference = letterReference;
      savedItem.status = status;
      savedItem.remarks = String(body.remarks ?? savedItem.remarks ?? '').trim().slice(0, 300) || undefined;
      if (draftDoc) {
        savedItem.draftDoc = draftDoc;
        savedItem.hasDraft = true;
      }
    } else {
      const prefix = direction === 'Outward' ? 'OUT' : direction === 'E-mail' ? 'EML' : 'INW';
      savedItem = {
        id: `SCOR-${prefix}-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        siteId: site.id,
        siteName: site.name,
        refNo,
        direction,
        date: String(body.date || currentIsoDate()).trim().slice(0, 32),
        party,
        fromParty: effectiveFrom,
        toParty: effectiveTo,
        subject,
        category,
        emailLink: resolvedEmailLink,
        recipientEmail: recipientEmail || undefined,
        replyRef: letterReference,
        letterReference,
        status,
        remarks: String(body.remarks || '').trim().slice(0, 300) || undefined,
        hasDraft,
        draftDoc,
      };
      db.siteCorrespondences.unshift(savedItem);
    }

    pushSystemAudit({
      category: 'Site Documents',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: savedItem.id,
      targetName: `${site.name} · ${savedItem.refNo}`,
      siteId: site.id,
      action: `${savedItem.direction} Site Correspondence Saved`,
      oldValue: corId ? 'Updated Draft' : 'New Entry',
      newValue: `${savedItem.refNo} (${savedItem.status})`,
    });

    saveDatabase(db);
    res.json({
      ok: true,
      correspondence: savedItem,
      siteCorrespondences: getScopedSiteCorrespondences(user),
    });
  });

  app.patch('/api/sites/:siteId/correspondences/:correspondenceId', (req, res) => {
    const access = resolveSiteDocumentsAccess(req, res);
    if (!access) return;
    const { user, site } = access;
    const { correspondenceId } = req.params;
    const body = (req.body || {}) as Record<string, unknown>;

    const item = db.siteCorrespondences.find((c) => c.id === correspondenceId && c.siteId === site.id);
    if (!item) {
      res.status(404).json({ error: 'Correspondence record not found for this site.' });
      return;
    }

    const allowedStatuses: ProjectCorrespondenceStatus[] = ['Action Pending', 'Replied', 'Closed', 'For Record'];
    if (allowedStatuses.includes(String(body.status) as ProjectCorrespondenceStatus)) {
      item.status = String(body.status) as ProjectCorrespondenceStatus;
    }
    if (typeof body.fromParty === 'string' && body.fromParty.trim()) {
      item.fromParty = body.fromParty.trim().slice(0, 160);
    }
    if (typeof body.toParty === 'string' && body.toParty.trim()) {
      item.toParty = body.toParty.trim().slice(0, 160);
    }
    if (typeof body.letterReference === 'string') {
      const cleanRef = body.letterReference.trim().slice(0, 120) || undefined;
      item.letterReference = cleanRef;
      item.replyRef = cleanRef;
    } else if (typeof body.replyRef === 'string') {
      const cleanRef = body.replyRef.trim().slice(0, 120) || undefined;
      item.replyRef = cleanRef;
      item.letterReference = cleanRef;
    }
    if (typeof body.recipientEmail === 'string') {
      const cleanEmail = body.recipientEmail.trim().slice(0, 160);
      if (cleanEmail && /[\s<>]/.test(cleanEmail)) {
        res.status(400).json({ error: 'Recipient email address contains invalid characters.' });
        return;
      }
      item.recipientEmail = cleanEmail || undefined;
    }
    if (typeof body.emailLink === 'string') {
      const rawLink = body.emailLink.trim().slice(0, 500);
      if (!rawLink) {
        item.emailLink = undefined;
      } else {
        if (!validateSafeEmailLink(rawLink)) {
          res.status(400).json({ error: 'E-mail link must be a valid https://, http://, or mailto: address.' });
          return;
        }
        item.emailLink = rawLink;
      }
    }
    if (typeof body.remarks === 'string') {
      item.remarks = body.remarks.trim().slice(0, 300) || undefined;
    }
    if (body.draftDoc) {
      item.draftDoc = sanitizeDraftDocInput(body.draftDoc, user.name);
      item.hasDraft = true;
    }

    saveDatabase(db);
    res.json({
      ok: true,
      correspondence: item,
      siteCorrespondences: getScopedSiteCorrespondences(user),
    });
  });

  app.delete('/api/sites/:siteId/correspondences/:correspondenceId', (req, res) => {
    const access = resolveSiteDocumentsAccess(req, res);
    if (!access) return;
    const { user, site } = access;
    const { correspondenceId } = req.params;

    const item = db.siteCorrespondences.find((c) => c.id === correspondenceId && c.siteId === site.id);
    if (!item) {
      res.status(404).json({ error: 'Correspondence record not found for this site.' });
      return;
    }

    const storedPdfPath = resolveCorrespondencePdfPath(site.id, item.id);
    if (storedPdfPath && fs.existsSync(storedPdfPath)) {
      fs.rmSync(storedPdfPath, { force: true });
    }
    db.siteCorrespondences = db.siteCorrespondences.filter((c) => !(c.id === item.id && c.siteId === site.id));

    pushSystemAudit({
      category: 'Site Documents',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: item.id,
      targetName: `${site.name} · ${item.refNo}`,
      siteId: site.id,
      action: 'Site Correspondence Deleted',
      oldValue: item.refNo,
      newValue: 'Removed',
    });

    saveDatabase(db);
    res.json({
      ok: true,
      siteCorrespondences: getScopedSiteCorrespondences(user),
    });
  });

  app.post('/api/sites/:siteId/correspondences/:correspondenceId/file', (req, res) => {
    const access = resolveSiteDocumentsAccess(req, res);
    if (!access) return;
    const { user, site } = access;
    const { correspondenceId } = req.params;

    const corItem = db.siteCorrespondences.find((c) => c.id === correspondenceId && c.siteId === site.id);
    if (!corItem) {
      res.status(404).json({ error: 'Correspondence entry not found for this site.' });
      return;
    }

    const body = (req.body || {}) as { fileName?: string; fileDataBase64?: string };
    const rawBase64 = String(body.fileDataBase64 || '').trim();
    if (!rawBase64) {
      res.status(400).json({ error: 'No PDF file payload received.' });
      return;
    }
    const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, '');
    if (cleanBase64.length > MAX_CORRESPONDENCE_PDF_BYTES * 1.4) {
      res.status(413).json({ error: 'Uploaded PDF exceeds 12 MB size limit.' });
      return;
    }
    const rawBuf = Buffer.from(cleanBase64, 'base64');
    if (rawBuf.length === 0 || rawBuf.length > MAX_CORRESPONDENCE_PDF_BYTES) {
      res.status(413).json({ error: 'Uploaded PDF must be non-empty and under 12 MB.' });
      return;
    }

    const cleanName = sanitizeDownloadFilename(String(body.fileName || `${corItem.refNo}_Signed.pdf`));
    const finalFileName = cleanName.toLowerCase().endsWith('.pdf') ? cleanName : `${cleanName}.pdf`;
    const pdfCheck = validateSiteDocumentBuffer(rawBuf, '.pdf');
    if (!pdfCheck.ok) {
      res.status(400).json({ error: pdfCheck.error || 'Only valid PDF files (.pdf) are allowed for Final Signed Copy.' });
      return;
    }

    const storedPath = resolveCorrespondencePdfPath(site.id, corItem.id);
    if (!storedPath) {
      res.status(400).json({ error: 'Invalid correspondence identifier.' });
      return;
    }
    if (!fs.existsSync(CORRESPONDENCE_DOCS_DIR)) {
      fs.mkdirSync(CORRESPONDENCE_DOCS_DIR, { recursive: true });
    }
    fs.writeFileSync(storedPath, rawBuf);

    corItem.hasFinalCopy = true;
    corItem.finalPdfFileName = finalFileName;
    corItem.finalPdfSizeBytes = rawBuf.length;
    corItem.finalPdfUploadedAt = formatAuditTimestamp();
    corItem.finalPdfUploadedBy = `${user.name} (${user.roleLabel})`;

    pushSystemAudit({
      category: 'Site Documents',
      actorId: user.id,
      actorName: user.name,
      actorRole: user.roleLabel,
      targetId: corItem.id,
      targetName: `${site.name} · ${corItem.refNo}`,
      siteId: site.id,
      action: 'Signed & Sealed Site Correspondence PDF Uploaded',
      oldValue: corItem.status,
      newValue: `${finalFileName} (${(rawBuf.length / 1024).toFixed(1)} KB)`,
    });

    saveDatabase(db);
    res.json({
      ok: true,
      correspondence: corItem,
      siteCorrespondences: getScopedSiteCorrespondences(user),
    });
  });

  app.get('/api/sites/:siteId/correspondences/:correspondenceId/file', (req, res) => {
    const access = resolveSiteDocumentsAccess(req, res);
    if (!access) return;
    const { site } = access;
    const { correspondenceId } = req.params;

    const corItem = db.siteCorrespondences.find((c) => c.id === correspondenceId && c.siteId === site.id);
    if (!corItem || !corItem.hasFinalCopy) {
      res.status(404).json({ error: 'Signed PDF file not found.' });
      return;
    }

    const storedPath = resolveCorrespondencePdfPath(site.id, corItem.id);
    if (!storedPath || !fs.existsSync(storedPath)) {
      res.status(404).json({ error: 'Stored PDF file could not be located on server.' });
      return;
    }

    const safeName = sanitizeDownloadFilename(corItem.finalPdfFileName || `${corItem.refNo}_Signed.pdf`);
    const isDownload = req.query.download === '1';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
    );
    fs.createReadStream(storedPath).pipe(res);
  });

  // Mount Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`CMR O&M Portal server running on http://0.0.0.0:${port}`);
  });
}

startServer();

import * as XLSX from 'xlsx';
import type { ProjectProcurementItem, ProjectProcurementStatus } from '../types';

export interface ParsedProcurementSheetResult {
  sheetNames: string[];
  selectedSheet: string;
  headerRowIndex: number;
  detectedColumns: string[];
  items: Omit<ProjectProcurementItem, 'id' | 'importBatchId'>[];
  warnings: string[];
}

const VALID_STATUSES: ReadonlySet<ProjectProcurementStatus> = new Set([
  'Ordered',
  'Partially Received',
  'Delivered',
  'Pending Dispatch',
  'Cancelled',
]);

type FieldKey =
  | 'poNumber'
  | 'itemCode'
  | 'itemName'
  | 'category'
  | 'unit'
  | 'orderedQty'
  | 'receivedQty'
  | 'unitRateInr'
  | 'totalValueInr'
  | 'supplier'
  | 'orderDate'
  | 'expectedDelivery'
  | 'status'
  | 'remarks';

const HEADER_ALIASES: Record<FieldKey, string[]> = {
  poNumber: [
    'po no',
    'po number',
    'pono',
    'ponumber',
    'order no',
    'purchase order',
    'indent no',
    'pr no',
    'ref no',
    'po ref',
  ],
  itemCode: ['item code', 'material code', 'mat code', 'code', 'sku', 'part no', 'item id'],
  itemName: [
    'item name',
    'item description',
    'material name',
    'description',
    'particulars',
    'material',
    'item',
    'product',
    'equipment',
    'scope item',
  ],
  category: ['category', 'group', 'material group', 'discipline', 'type', 'head'],
  unit: ['unit', 'uom', 'units', 'measure'],
  orderedQty: [
    'ordered qty',
    'order qty',
    'po qty',
    'qty',
    'quantity',
    'total qty',
    'req qty',
    'required qty',
    'boq qty',
    'indented qty',
  ],
  receivedQty: [
    'received qty',
    'recd qty',
    'delivered qty',
    'supplied qty',
    'received',
    'receipt qty',
    'delivered',
  ],
  unitRateInr: [
    'unit rate',
    'rate inr',
    'rate rs',
    'rate',
    'basic rate',
    'unit price',
    'price',
  ],
  totalValueInr: [
    'total value',
    'total amount',
    'po value',
    'amount inr',
    'amount',
    'total cost',
    'net amount',
    'value',
    'total',
  ],
  supplier: [
    'supplier',
    'vendor',
    'vendor name',
    'supplier name',
    'party',
    'party name',
    'manufacturer',
    'make',
  ],
  orderDate: ['order date', 'po date', 'dated', 'date', 'issue date', 'indent date'],
  expectedDelivery: [
    'expected delivery',
    'delivery date',
    'eta',
    'due date',
    'target date',
    'schedule date',
    'expected date',
  ],
  status: ['status', 'delivery status', 'po status', 'procurement status', 'stage'],
  remarks: ['remarks', 'remark', 'notes', 'note', 'comment', 'comments'],
};

function normalizeHeader(raw: unknown): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchHeaderField(headerText: string): FieldKey | null {
  if (!headerText) return null;
  // Exact alias match first
  for (const [field, aliases] of Object.entries(HEADER_ALIASES) as [FieldKey, string[]][]) {
    if (aliases.includes(headerText)) return field;
  }
  // Substring fallback (longest alias first to avoid e.g. 'date' shadowing 'order date')
  let bestField: FieldKey | null = null;
  let bestLen = 0;
  for (const [field, aliases] of Object.entries(HEADER_ALIASES) as [FieldKey, string[]][]) {
    for (const alias of aliases) {
      if (alias.length >= 4 && headerText.includes(alias) && alias.length > bestLen) {
        bestField = field;
        bestLen = alias.length;
      }
    }
  }
  return bestField;
}

function parseNumericCell(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val ?? '')
    .replace(/[₹,\s]/g, '')
    .replace(/^(rs\.?|inr)/i, '')
    .trim();
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseExcelDateCell(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'number' && val > 25000 && val < 80000) {
    // Convert Excel serial date (days since 1899-12-30)
    const utcMs = Math.round((val - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toISOString().slice(0, 10);
    }
  }
  return String(val).trim().slice(0, 32);
}

function normalizeStatus(raw: unknown, orderedQty: number, receivedQty: number): ProjectProcurementStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s) {
    if (VALID_STATUSES.has(String(raw).trim() as ProjectProcurementStatus)) {
      return String(raw).trim() as ProjectProcurementStatus;
    }
    if (s.includes('cancel')) return 'Cancelled';
    if (s.includes('partial')) return 'Partially Received';
    if (s.includes('deliver') || s.includes('complet') || s.includes('receiv') || s.includes('closed')) {
      return orderedQty > 0 && receivedQty > 0 && receivedQty < orderedQty
        ? 'Partially Received'
        : 'Delivered';
    }
    if (s.includes('dispatch') || s.includes('pending') || s.includes('transit')) {
      return 'Pending Dispatch';
    }
    if (s.includes('order') || s.includes('open') || s.includes('po')) {
      return 'Ordered';
    }
  }
  if (orderedQty > 0 && receivedQty >= orderedQty) return 'Delivered';
  if (receivedQty > 0) return 'Partially Received';
  return 'Ordered';
}

export function parseProcurementWorkbookData(
  rawData: ArrayBuffer | Uint8Array,
  preferredSheetName?: string
): ParsedProcurementSheetResult {
  const wb = XLSX.read(rawData, { type: 'array', cellDates: false });
  const sheetNames = wb.SheetNames || [];
  if (sheetNames.length === 0) {
    throw new Error('Uploaded Excel file contains no worksheets.');
  }

  const selectedSheet =
    preferredSheetName && sheetNames.includes(preferredSheetName)
      ? preferredSheetName
      : sheetNames[0];

  const ws = wb.Sheets[selectedSheet];
  if (!ws) {
    throw new Error(`Worksheet "${selectedSheet}" could not be opened.`);
  }

  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (!aoa || aoa.length === 0) {
    throw new Error(`Worksheet "${selectedSheet}" is empty.`);
  }

  // Locate header row in the top 15 rows by finding the row with maximum recognized procurement columns
  let headerRowIndex = 0;
  let bestScore = -1;
  const scanLimit = Math.min(15, aoa.length);
  for (let r = 0; r < scanLimit; r += 1) {
    const row = aoa[r] || [];
    const seen = new Set<FieldKey>();
    for (const cell of row) {
      const f = matchHeaderField(normalizeHeader(cell));
      if (f) seen.add(f);
    }
    if (seen.size > bestScore) {
      bestScore = seen.size;
      headerRowIndex = r;
    }
  }

  if (bestScore < 2) {
    throw new Error(
      'Could not detect procurement column headers (such as PO No, Item Name/Description, Qty, Rate, Supplier). Download the template to see the standard format.'
    );
  }

  const rawHeaderRow = aoa[headerRowIndex] || [];
  const colToField = new Map<number, FieldKey>();
  const detectedColumns: string[] = [];

  rawHeaderRow.forEach((cellVal, colIdx) => {
    const norm = normalizeHeader(cellVal);
    const field = matchHeaderField(norm);
    if (field && !Array.from(colToField.values()).includes(field)) {
      colToField.set(colIdx, field);
      detectedColumns.push(String(cellVal).trim());
    }
  });

  const warnings: string[] = [];
  if (!Array.from(colToField.values()).includes('itemName')) {
    warnings.push('No explicit "Item Name / Description" column found; Item Code or first text column used.');
  }

  const items: Omit<ProjectProcurementItem, 'id' | 'importBatchId'>[] = [];
  const MAX_ROWS = 2000;

  for (let r = headerRowIndex + 1; r < aoa.length && items.length < MAX_ROWS; r += 1) {
    const row = aoa[r] || [];
    if (!row.some((c) => String(c ?? '').trim() !== '')) continue;

    const getVal = (field: FieldKey): unknown => {
      for (const [idx, mapped] of colToField.entries()) {
        if (mapped === field) return row[idx];
      }
      return '';
    };

    const poNumberRaw = String(getVal('poNumber') ?? '').trim().slice(0, 60);
    const itemCodeRaw = String(getVal('itemCode') ?? '').trim().slice(0, 60);
    let itemName = String(getVal('itemName') ?? '').trim().slice(0, 240);
    if (!itemName) {
      itemName = itemCodeRaw;
    }
    if (!itemName) continue;

    // Skip summary/total rows at the bottom of Excel sheets
    const lowerName = itemName.toLowerCase();
    if (
      (lowerName === 'total' ||
        lowerName.startsWith('grand total') ||
        lowerName.startsWith('sub total') ||
        lowerName.startsWith('subtotal')) &&
      !poNumberRaw
    ) {
      continue;
    }

    const orderedQty = Math.max(0, Number(parseNumericCell(getVal('orderedQty')).toFixed(2)));
    const receivedQty = Math.max(0, Number(parseNumericCell(getVal('receivedQty')).toFixed(2)));
    let unitRateInr = Math.max(0, Number(parseNumericCell(getVal('unitRateInr')).toFixed(2)));
    let totalValueInr = Math.max(0, Number(parseNumericCell(getVal('totalValueInr')).toFixed(2)));

    if (totalValueInr === 0 && orderedQty > 0 && unitRateInr > 0) {
      totalValueInr = Number((orderedQty * unitRateInr).toFixed(2));
    } else if (unitRateInr === 0 && totalValueInr > 0 && orderedQty > 0) {
      unitRateInr = Number((totalValueInr / orderedQty).toFixed(2));
    }

    const category = String(getVal('category') ?? '').trim().slice(0, 80) || 'General';
    const unit = String(getVal('unit') ?? '').trim().slice(0, 24) || 'Nos';
    const supplier = String(getVal('supplier') ?? '').trim().slice(0, 140) || 'TBD Vendor';
    const orderDate = parseExcelDateCell(getVal('orderDate')) || new Date().toISOString().slice(0, 10);
    const expectedDelivery = parseExcelDateCell(getVal('expectedDelivery')) || 'TBD';
    const remarks = String(getVal('remarks') ?? '').trim().slice(0, 240);
    const status = normalizeStatus(getVal('status'), orderedQty, receivedQty);

    items.push({
      poNumber: poNumberRaw || `PO-IMP-${String(items.length + 1).padStart(3, '0')}`,
      itemCode: itemCodeRaw || `MAT-${String(items.length + 1).padStart(3, '0')}`,
      itemName,
      category,
      unit,
      orderedQty,
      receivedQty,
      unitRateInr,
      totalValueInr,
      supplier,
      orderDate,
      expectedDelivery,
      status,
      ...(remarks ? { remarks } : {}),
    });
  }

  if (items.length === 0) {
    throw new Error('No valid procurement line items were found below the detected header row.');
  }

  if (aoa.length - (headerRowIndex + 1) > MAX_ROWS) {
    warnings.push(`Only the first ${MAX_ROWS} rows were imported.`);
  }

  return {
    sheetNames,
    selectedSheet,
    headerRowIndex: headerRowIndex + 1,
    detectedColumns,
    items,
    warnings,
  };
}

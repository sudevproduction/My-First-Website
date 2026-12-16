import { jsPDF } from 'jspdf';
import {
  ProjectCorrespondenceDraftDoc,
  ProjectCorrespondenceItem,
  ProjectCorrespondenceOrientation,
  ProjectCorrespondencePageSize,
  ProjectCorrespondenceTable,
  ProjectCorrespondenceTextAlign,
} from '../types';

export interface CorrespondenceContextInfo {
  id: string;
  code: string;
  name: string;
  location: string;
  client?: string;
  contractNo?: string;
  pmcConsultant?: string;
  projectManager?: string;
}

export interface LetterRenderInput {
  refNo: string;
  date: string;
  fromParty: string;
  toParty: string;
  subject: string;
  letterReference?: string;
  draftDoc: ProjectCorrespondenceDraftDoc;
  projectInfo: CorrespondenceContextInfo;
}

export const PAGE_SIZE_MM: Record<ProjectCorrespondencePageSize, { label: string; widthMm: number; heightMm: number }> = {
  A4: { label: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297 },
  Letter: { label: 'Letter (215.9 × 279.4 mm)', widthMm: 215.9, heightMm: 279.4 },
  Legal: { label: 'Legal (215.9 × 355.6 mm)', widthMm: 215.9, heightMm: 355.6 },
};

export type BodySegment =
  | { type: 'blank' }
  | { type: 'paragraph'; text: string }
  | { type: 'table'; tableIndex: number; table: ProjectCorrespondenceTable };

export function splitBodySegments(
  bodyText: string,
  tables: ProjectCorrespondenceTable[] = []
): BodySegment[] {
  const lines = String(bodyText || '').split(/\r?\n/);
  const placedIndices = new Set<number>();
  const segments: BodySegment[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      segments.push({ type: 'blank' });
      continue;
    }
    const tableMatch = /^\[\[TABLE:(\d+)\]\]$/i.exec(trimmed);
    if (tableMatch) {
      const oneBased = Number(tableMatch[1]);
      const tableIdx = oneBased - 1;
      if (tableIdx >= 0 && tableIdx < tables.length) {
        placedIndices.add(tableIdx);
        segments.push({ type: 'table', tableIndex: tableIdx, table: tables[tableIdx] });
        continue;
      }
    }
    segments.push({ type: 'paragraph', text: rawLine });
  }

  tables.forEach((tbl, idx) => {
    if (!placedIndices.has(idx)) {
      segments.push({ type: 'table', tableIndex: idx, table: tbl });
    }
  });

  return segments;
}

export function normalizePageSize(val?: string): ProjectCorrespondencePageSize {
  if (val === 'Letter' || val === 'Legal' || val === 'A4') return val;
  return 'A4';
}

export function normalizeOrientation(val?: string): ProjectCorrespondenceOrientation {
  return val === 'landscape' ? 'landscape' : 'portrait';
}

export function normalizeBodyAlign(val?: string): ProjectCorrespondenceTextAlign {
  if (val === 'left' || val === 'center' || val === 'right' || val === 'justify') return val;
  return 'justify';
}

export function normalizeLetterheadSpaceMm(val?: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 51;
  return Math.min(80, Math.max(15, Math.round(n)));
}

export function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeFileToken(raw: string, fallback = 'Letter'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

export function buildDefaultDraftDoc(
  item: Partial<ProjectCorrespondenceItem> | undefined,
  projectInfo: CorrespondenceContextInfo,
  actorName: string
): ProjectCorrespondenceDraftDoc {
  const clientName = projectInfo.client || 'MP Jal Nigam Maryadit (MPJNM)';
  const contractLabel = projectInfo.contractNo || projectInfo.code;
  const ccDefault = projectInfo.pmcConsultant
    ? `1. PMC (${projectInfo.pmcConsultant})\n2. HO Monitoring Cell`
    : '1. Head Office Monitoring Cell, CMR Infrastructure\n2. Site Record File';
  const existing = item?.draftDoc;
  if (existing) {
    const rawLh = typeof existing.letterhead === 'string' ? existing.letterhead.trim() : '';
    const isLegacyDefault =
      rawLh === 'CMR INFRASTRUCTURE PVT. LTD.' ||
      rawLh === 'CMR INFRASTRUCTURE PVT. LTD. — O&M DIVISION' ||
      rawLh === 'CMR INFRASTRUCTURE & WATER PROJECTS DIVISION';
    return {
      letterhead: isLegacyDefault ? '' : rawLh,
      letterSubhead: isLegacyDefault
        ? ''
        : typeof existing.letterSubhead === 'string'
        ? existing.letterSubhead
        : '',
      recipientDesignation: existing.recipientDesignation || item?.toParty || `Executive Engineer, ${clientName}`,
      recipientAddress: existing.recipientAddress || `${clientName}\n${projectInfo.location}`,
      salutation: existing.salutation || 'Respected Sir / Madam,',
      bodyText:
        existing.bodyText ||
        `With reference to the subject cited above regarding "${item?.subject || projectInfo.name}", we submit this official communication for your kind perusal and necessary action at site.`,
      enclosures: existing.enclosures || '',
      signatoryName: existing.signatoryName || actorName || projectInfo.projectManager || 'Authorized Signatory',
      signatoryDesignation: existing.signatoryDesignation || 'Authorized Signatory / Incharge',
      ccList: existing.ccList || 'Site Record File',
      fontFamily: existing.fontFamily || 'Times New Roman',
      fontSizePt: existing.fontSizePt || 12,
      pageSize: normalizePageSize(existing.pageSize),
      orientation: normalizeOrientation(existing.orientation),
      bodyAlign: normalizeBodyAlign(existing.bodyAlign),
      letterheadSpaceMm: normalizeLetterheadSpaceMm(existing.letterheadSpaceMm),
      tables: Array.isArray(existing.tables) ? existing.tables : [],
      updatedAt: existing.updatedAt,
      updatedBy: existing.updatedBy,
    };
  }
  return {
    letterhead: '',
    letterSubhead: '',
    recipientDesignation: item?.toParty || `Executive Engineer, ${clientName}`,
    recipientAddress: `${projectInfo.location}\nMadhya Pradesh`,
    salutation: 'Respected Sir / Madam,',
    bodyText: item?.subject
      ? `With reference to the subject cited above (${item.subject}), we hereby submit the operational / compliance details for "${projectInfo.name}" (${contractLabel}).\n\nKindly review and accord necessary approval / clearance so that site operations proceed smoothly.\n\nThanking you and assuring our best attention at all times.`
      : `With reference to ${contractLabel} for "${projectInfo.name}", kindly find enclosed herewith our site submission for your kind perusal and necessary action.\n\nThanking you.`,
    enclosures: '',
    signatoryName: actorName || projectInfo.projectManager || 'Authorized Signatory',
    signatoryDesignation: 'Authorized Signatory / Incharge',
    ccList: ccDefault,
    fontFamily: 'Times New Roman',
    fontSizePt: 12,
    pageSize: 'A4',
    orientation: 'portrait',
    bodyAlign: 'justify',
    letterheadSpaceMm: 51,
    tables: [],
  };
}

function drawJustifiedPdfLine(
  doc: jsPDF,
  line: string,
  x: number,
  y: number,
  maxWidth: number
) {
  const words = line.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    doc.text(line, x, y, { align: 'left' });
    return;
  }
  const spaceWidth = doc.getTextWidth(' ');
  const wordsWidth = words.reduce((sum, w) => sum + doc.getTextWidth(w), 0);
  const remaining = maxWidth - wordsWidth;
  if (remaining <= 0 || remaining > maxWidth * 0.45) {
    doc.text(line, x, y, { align: 'left' });
    return;
  }
  const gap = Math.max(spaceWidth, remaining / (words.length - 1));
  let curX = x;
  for (let i = 0; i < words.length; i++) {
    doc.text(words[i], curX, y);
    curX += doc.getTextWidth(words[i]) + gap;
  }
}

export function buildLetterPdfDoc(input: LetterRenderInput): {
  doc: jsPDF;
  blob: Blob;
  fileName: string;
} {
  const pageSize = normalizePageSize(input.draftDoc.pageSize);
  const orientation = normalizeOrientation(input.draftDoc.orientation);
  const bodyAlign = normalizeBodyAlign(input.draftDoc.bodyAlign);
  const lhSpaceMm = normalizeLetterheadSpaceMm(input.draftDoc.letterheadSpaceMm);

  const doc = new jsPDF({
    orientation,
    unit: 'pt',
    format: pageSize.toLowerCase() as 'a4' | 'letter' | 'legal',
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 52;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 56;
  const fontMap: Record<NonNullable<ProjectCorrespondenceDraftDoc['fontFamily']>, 'times' | 'helvetica' | 'courier'> = {
    'Times New Roman': 'times',
    Calibri: 'helvetica',
    Arial: 'helvetica',
    Georgia: 'times',
    Mulish: 'helvetica',
  };
  const pdfFont = fontMap[input.draftDoc.fontFamily || 'Times New Roman'] || 'times';
  const baseFontPt = Math.min(14, Math.max(10, Number(input.draftDoc.fontSizePt) || 12));

  // Page 1 reserves blank pre-printed letterhead space (2 inches = 144pt at 51mm) unless user explicitly added letterhead text
  const customHead = (input.draftDoc.letterhead || '').trim();
  const customSubhead = (input.draftDoc.letterSubhead || '').trim();
  const effectiveMm = lhSpaceMm === 51 ? 50.8 : lhSpaceMm;
  const reservedTopPt = Math.max(48, Math.round(effectiveMm * 2.83465));

  let y = 48;

  const ensureSpace = (neededPt: number) => {
    if (y + neededPt > bottomLimit) {
      doc.addPage();
      y = 52;
    }
  };

  if (customHead) {
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(14);
    doc.setTextColor(0, 31, 52);
    const headLines = doc.splitTextToSize(customHead.toUpperCase(), contentWidth);
    doc.text(headLines, pageWidth / 2, y, { align: 'center' });
    y += headLines.length * 16 + 2;

    if (customSubhead) {
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(66, 71, 77);
      const subheadLines = doc.splitTextToSize(customSubhead, contentWidth);
      doc.text(subheadLines, pageWidth / 2, y, { align: 'center' });
      y += subheadLines.length * 12 + 8;
    } else {
      y += 6;
    }

    doc.setDrawColor(0, 31, 52);
    doc.setLineWidth(1.4);
    doc.line(marginX, y, pageWidth - marginX, y);
    doc.setLineWidth(0.5);
    doc.line(marginX, y + 3, pageWidth - marginX, y + 3);
    y += 22;
    if (y < reservedTopPt) {
      y = reservedTopPt;
    }
  } else {
    // Blank first-page pre-printed letterhead space — nothing written in letterhead area
    y = reservedTopPt;
  }

  // Ref No & Date Row
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(26, 28, 30);
  doc.text(`Ref No.: ${input.refNo || 'DRAFT'}`, marginX, y);
  doc.text(`Date: ${input.date || new Date().toISOString().slice(0, 10)}`, pageWidth - marginX, y, {
    align: 'right',
  });
  y += 22;

  // From line
  if (input.fromParty) {
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(10);
    doc.setTextColor(66, 71, 77);
    doc.text(`From: ${input.fromParty}`, marginX, y);
    y += 18;
  }

  // To Block
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(26, 28, 30);
  doc.text('To,', marginX, y);
  y += 14;

  const toTitleLines = doc.splitTextToSize(
    input.draftDoc.recipientDesignation || input.toParty || 'The Executive Engineer',
    contentWidth
  );
  doc.text(toTitleLines, marginX, y);
  y += toTitleLines.length * 13.5;

  if (input.draftDoc.recipientAddress) {
    doc.setFont(pdfFont, 'normal');
    const addrLines = doc.splitTextToSize(input.draftDoc.recipientAddress, contentWidth);
    doc.text(addrLines, marginX, y);
    y += addrLines.length * 13.5;
  }
  y += 12;

  // Subject
  ensureSpace(40);
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(baseFontPt);
  const subjectLines = doc.splitTextToSize(`Subject: ${input.subject || 'Project Correspondence'}`, contentWidth);
  doc.text(subjectLines, marginX, y);
  y += subjectLines.length * (baseFontPt + 3) + 6;

  // Letter Reference
  if (input.letterReference) {
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(baseFontPt - 0.5);
    const refLines = doc.splitTextToSize(`Ref.: ${input.letterReference}`, contentWidth);
    doc.text(refLines, marginX, y);
    y += refLines.length * (baseFontPt + 2) + 8;
  } else {
    y += 6;
  }

  // Salutation
  ensureSpace(24);
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(baseFontPt);
  doc.text(input.draftDoc.salutation || 'Respected Sir / Madam,', marginX, y);
  y += baseFontPt + 8;

  // Body paragraphs & embedded structured tables
  const segments = splitBodySegments(input.draftDoc.bodyText || '', input.draftDoc.tables || []);
  const lineSpacing = baseFontPt + 4;

  const drawPdfTable = (table: ProjectCorrespondenceTable) => {
    const colCount = Math.max(1, table.headers.length);
    const colW = contentWidth / colCount;
    const cellFontPt = Math.max(8.5, baseFontPt - 1.5);
    const cellLineH = cellFontPt + 3;
    const padX = 5;
    const padY = 5;

    if (table.title && table.title.trim()) {
      ensureSpace(cellLineH + 14);
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(cellFontPt + 0.5);
      doc.setTextColor(0, 31, 52);
      doc.text(table.title.trim(), marginX, y);
      y += cellLineH + 4;
    }

    const computeRowMetrics = (cells: string[]) => {
      const wrappedCols = Array.from({ length: colCount }, (_, cIdx) => {
        const txt = String(cells[cIdx] ?? '');
        return doc.splitTextToSize(txt || ' ', Math.max(20, colW - padX * 2)) as string[];
      });
      const maxLines = Math.max(1, ...wrappedCols.map((lines) => lines.length));
      const rowH = maxLines * cellLineH + padY * 2;
      return { wrappedCols, rowH };
    };

    const drawHeaderRow = () => {
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(cellFontPt);
      const { wrappedCols, rowH } = computeRowMetrics(table.headers);
      ensureSpace(rowH + 4);
      for (let c = 0; c < colCount; c++) {
        const cx = marginX + c * colW;
        doc.setFillColor(241, 245, 249);
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.6);
        doc.rect(cx, y, colW, rowH, 'FD');
        doc.setTextColor(15, 23, 42);
        wrappedCols[c].forEach((ln, lIdx) => {
          doc.text(ln, cx + padX, y + padY + cellFontPt - 1 + lIdx * cellLineH);
        });
      }
      y += rowH;
    };

    y += 4;
    drawHeaderRow();

    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(cellFontPt);
    for (const row of table.rows) {
      const { wrappedCols, rowH } = computeRowMetrics(row);
      if (y + rowH > bottomLimit) {
        doc.addPage();
        y = 52;
        drawHeaderRow();
        doc.setFont(pdfFont, 'normal');
        doc.setFontSize(cellFontPt);
      }
      for (let c = 0; c < colCount; c++) {
        const cx = marginX + c * colW;
        doc.setDrawColor(180, 190, 202);
        doc.setLineWidth(0.5);
        doc.rect(cx, y, colW, rowH, 'S');
        doc.setTextColor(26, 28, 30);
        wrappedCols[c].forEach((ln, lIdx) => {
          doc.text(ln, cx + padX, y + padY + cellFontPt - 1 + lIdx * cellLineH);
        });
      }
      y += rowH;
    }
    y += 10;
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(baseFontPt);
    doc.setTextColor(26, 28, 30);
  };

  for (const seg of segments) {
    if (seg.type === 'blank') {
      y += lineSpacing * 0.65;
      continue;
    }
    if (seg.type === 'table') {
      drawPdfTable(seg.table);
      continue;
    }
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(baseFontPt);
    doc.setTextColor(26, 28, 30);
    const wrapped = doc.splitTextToSize(seg.text, contentWidth) as string[];
    wrapped.forEach((ln, idx) => {
      ensureSpace(lineSpacing + 4);
      if (bodyAlign === 'center') {
        doc.text(ln, pageWidth / 2, y, { align: 'center' });
      } else if (bodyAlign === 'right') {
        doc.text(ln, pageWidth - marginX, y, { align: 'right' });
      } else if (bodyAlign === 'justify' && idx < wrapped.length - 1) {
        drawJustifiedPdfLine(doc, ln, marginX, y, contentWidth);
      } else {
        doc.text(ln, marginX, y, { align: 'left' });
      }
      y += lineSpacing;
    });
    y += 4;
  }

  // Enclosures
  if (input.draftDoc.enclosures && input.draftDoc.enclosures.trim()) {
    y += 10;
    ensureSpace(32);
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(baseFontPt - 0.5);
    doc.text('Enclosures:', marginX, y);
    y += baseFontPt + 3;
    doc.setFont(pdfFont, 'normal');
    const encLines = doc.splitTextToSize(input.draftDoc.enclosures.trim(), contentWidth);
    for (const ln of encLines) {
      ensureSpace(lineSpacing);
      doc.text(ln, marginX, y);
      y += lineSpacing - 1;
    }
  }

  // Signatory block
  y += 28;
  ensureSpace(88);
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(baseFontPt);
  doc.text('Yours faithfully,', pageWidth - marginX, y, { align: 'right' });
  y += 14;
  doc.setFont(pdfFont, 'bold');
  doc.text(`For ${(input.fromParty || 'CMR Infrastructure').slice(0, 48)}`, pageWidth - marginX, y, {
    align: 'right',
  });
  y += 42;
  doc.text(input.draftDoc.signatoryName || 'Authorized Signatory', pageWidth - marginX, y, {
    align: 'right',
  });
  y += 14;
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(baseFontPt - 1);
  doc.text(
    input.draftDoc.signatoryDesignation || 'Project Manager',
    pageWidth - marginX,
    y,
    { align: 'right' }
  );

  // CC list
  if (input.draftDoc.ccList && input.draftDoc.ccList.trim()) {
    y += 26;
    ensureSpace(42);
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(baseFontPt - 1);
    doc.text('Copy to for kind information:', marginX, y);
    y += 14;
    doc.setFont(pdfFont, 'normal');
    const ccLines = doc.splitTextToSize(input.draftDoc.ccList.trim(), contentWidth);
    for (const ln of ccLines) {
      ensureSpace(14);
      doc.text(ln, marginX, y);
      y += 13;
    }
  }

  const fileName = `${sanitizeFileToken(input.refNo || input.projectInfo.code, 'Letter')}_${input.date || 'draft'}.pdf`;
  const blob = doc.output('blob');
  return { doc, blob, fileName };
}

export function downloadLetterPdf(input: LetterRenderInput): string {
  const { doc, fileName } = buildLetterPdfDoc(input);
  doc.save(fileName);
  return fileName;
}

function renderWordTableHtml(table: ProjectCorrespondenceTable): string {
  const colCount = Math.max(1, table.headers.length);
  const titleHtml =
    table.title && table.title.trim()
      ? `<p class="tbl-title"><strong>${escapeHtml(table.title.trim())}</strong></p>`
      : '';
  const thCells = table.headers
    .map((h) => `<th>${escapeHtml(h)}</th>`)
    .join('');
  const bodyRows = table.rows
    .map((row) => {
      const tds = Array.from({ length: colCount }, (_, cIdx) => `<td>${escapeHtml(row[cIdx] ?? '')}</td>`).join('');
      return `<tr>${tds}</tr>`;
    })
    .join('');
  return `${titleHtml}<table class="letter-table"><thead><tr>${thCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
}

export function buildLetterWordDocBlob(input: LetterRenderInput): {
  blob: Blob;
  fileName: string;
} {
  const fontFamily = input.draftDoc.fontFamily || 'Times New Roman';
  const fontPt = Math.min(14, Math.max(10, Number(input.draftDoc.fontSizePt) || 12));
  const pageSize = normalizePageSize(input.draftDoc.pageSize);
  const orientation = normalizeOrientation(input.draftDoc.orientation);
  const bodyAlign = normalizeBodyAlign(input.draftDoc.bodyAlign);
  const lhSpaceMm = normalizeLetterheadSpaceMm(input.draftDoc.letterheadSpaceMm);
  const customHead = (input.draftDoc.letterhead || '').trim();
  const customSubhead = (input.draftDoc.letterSubhead || '').trim();

  const segments = splitBodySegments(input.draftDoc.bodyText || '', input.draftDoc.tables || []);
  const bodyContentHtml = segments
    .map((seg) => {
      if (seg.type === 'blank') return '<div class="para-gap"></div>';
      if (seg.type === 'table') return renderWordTableHtml(seg.table);
      return `<p class="body-para">${escapeHtml(seg.text)}</p>`;
    })
    .join('\n');

  const addrHtml = escapeHtml(input.draftDoc.recipientAddress || '').replace(/\r?\n/g, '<br/>');
  const encHtml = escapeHtml(input.draftDoc.enclosures || '').replace(/\r?\n/g, '<br/>');
  const ccHtml = escapeHtml(input.draftDoc.ccList || '').replace(/\r?\n/g, '<br/>');

  // Top page margin is 14mm; add extra blank space on Page 1 only so pre-printed letterhead fits cleanly (50.8mm = 2 inches)
  const effectiveMm = lhSpaceMm === 51 ? 50.8 : lhSpaceMm;
  const firstPageExtraMm = Math.max(6, Number((effectiveMm - 14).toFixed(1)));

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(input.refNo || 'Official Letter')}</title>
<style>
  @page { size: ${pageSize} ${orientation}; margin: 14mm 16mm 14mm 16mm; }
  body { font-family: "${escapeHtml(fontFamily)}", serif; font-size: ${fontPt}pt; color: #111827; line-height: 1.5; }
  .lh-blank-space { height: ${firstPageExtraMm}mm; width: 100%; }
  .lh-wrap { text-align: center; border-bottom: 2px solid #001F34; padding-bottom: 8px; margin-bottom: 16px; }
  .lh-title { font-size: 14pt; font-weight: bold; color: #001F34; letter-spacing: 0.4px; margin: 0; }
  .lh-sub { font-size: 9.5pt; color: #42474D; margin: 4px 0 0 0; }
  .meta-tbl { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 10.5pt; font-weight: bold; }
  .meta-tbl td { padding: 0; }
  .to-block { margin-bottom: 14px; }
  .subj { font-weight: bold; margin: 12px 0 6px 0; }
  .ref-line { margin: 0 0 12px 0; }
  .body-text { margin: 10px 0 18px 0; text-align: ${bodyAlign}; }
  .body-para { margin: 0 0 8px 0; text-align: ${bodyAlign}; }
  .para-gap { height: 8px; }
  .tbl-title { margin: 10px 0 4px 0; text-align: left; font-size: ${Math.max(9.5, fontPt - 0.5)}pt; color: #001F34; }
  .letter-table { width: 100%; border-collapse: collapse; margin: 6px 0 14px 0; font-size: ${Math.max(9, fontPt - 1.5)}pt; text-align: left; }
  .letter-table th { background-color: #F1F5F9; color: #0F172A; font-weight: bold; border: 1px solid #94A3B8; padding: 6px 8px; text-align: left; }
  .letter-table td { border: 1px solid #CBD5E1; padding: 5px 8px; vertical-align: top; }
  .sig-wrap { text-align: right; margin-top: 32px; }
  .sig-space { height: 42px; }
  .cc-wrap { margin-top: 24px; font-size: ${Math.max(9.5, fontPt - 1)}pt; }
</style>
</head>
<body>
  ${
    customHead
      ? `<div class="lh-wrap"><p class="lh-title">${escapeHtml(customHead)}</p>${
          customSubhead ? `<p class="lh-sub">${escapeHtml(customSubhead)}</p>` : ''
        }</div>`
      : `<div class="lh-blank-space">&nbsp;</div>`
  }
  <table class="meta-tbl">
    <tr>
      <td align="left">Ref No.: ${escapeHtml(input.refNo || 'DRAFT')}</td>
      <td align="right">Date: ${escapeHtml(input.date || '')}</td>
    </tr>
  </table>
  ${input.fromParty ? `<p style="margin:0 0 10px 0;font-size:10pt;color:#42474D;"><strong>From:</strong> ${escapeHtml(input.fromParty)}</p>` : ''}
  <div class="to-block">
    <div><strong>To,</strong></div>
    <div><strong>${escapeHtml(input.draftDoc.recipientDesignation || input.toParty)}</strong></div>
    ${addrHtml ? `<div>${addrHtml}</div>` : ''}
  </div>
  <div class="subj">Subject: ${escapeHtml(input.subject)}</div>
  ${input.letterReference ? `<div class="ref-line">Ref.: ${escapeHtml(input.letterReference)}</div>` : ''}
  <p>${escapeHtml(input.draftDoc.salutation || 'Respected Sir / Madam,')}</p>
  <div class="body-text">${bodyContentHtml}</div>
  ${encHtml ? `<p><strong>Enclosures:</strong><br/>${encHtml}</p>` : ''}
  <div class="sig-wrap">
    <div>Yours faithfully,</div>
    <div><strong>For ${escapeHtml(input.fromParty || 'CMR Infrastructure')}</strong></div>
    <div class="sig-space"></div>
    <div><strong>${escapeHtml(input.draftDoc.signatoryName || 'Authorized Signatory')}</strong></div>
    <div>${escapeHtml(input.draftDoc.signatoryDesignation || 'Project Manager')}</div>
  </div>
  ${ccHtml ? `<div class="cc-wrap"><strong>Copy to for kind information:</strong><br/>${ccHtml}</div>` : ''}
</body>
</html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const fileName = `${sanitizeFileToken(input.refNo || input.projectInfo.code, 'Letter')}_${input.date || 'draft'}.doc`;
  return { blob, fileName };
}

export function downloadLetterWordDoc(input: LetterRenderInput): string {
  const { blob, fileName } = buildLetterWordDocBlob(input);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}


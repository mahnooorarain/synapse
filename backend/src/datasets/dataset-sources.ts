import * as fs from 'fs';
import * as path from 'path';
import * as Papa from 'papaparse';
import {
  BUSINESS_FIELDS,
  BusinessField,
  ColumnMapping,
  parseDate,
  RawRow,
} from './data-processing';
import { SAMPLE_SALES_CSV } from './sample-sales-data';

/**
 * Pure helpers for the extra dataset sources (paste / Google Sheets /
 * sample / manual entry). No Nest or database dependencies, so they can be
 * smoke-tested directly (see scripts/dataset-sources-smoke.ts). Everything
 * produced here is fed into the same processRows() ingestion pipeline as a
 * file upload.
 */

export const MAX_PASTE_BYTES = 10 * 1024 * 1024; // same cap as file upload
export const MAX_SOURCE_ROWS = 50000;
export const MAX_MANUAL_ROWS = 1000;

function isBlank(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

/** Drop completely blank rows and normalise keys to trimmed strings. */
export function cleanRawRows(rows: RawRow[]): RawRow[] {
  return rows
    .map((row) => {
      const out: RawRow = {};
      for (const [key, value] of Object.entries(row)) out[String(key).trim()] = value;
      return out;
    })
    .filter((row) => Object.values(row).some((value) => !isBlank(value)));
}

/** Validate a client-supplied column mapping (object or JSON string). */
export function parseMappingInput(
  mapping: ColumnMapping | string | undefined | null,
): ColumnMapping | undefined {
  if (mapping === undefined || mapping === null || mapping === '') return undefined;
  let parsed: unknown = mapping;
  if (typeof mapping === 'string') {
    try {
      parsed = JSON.parse(mapping);
    } catch {
      throw new Error('Column mapping must be valid JSON.');
    }
  }
  if (typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Column mapping must be an object like {"revenue":"Total Sales"}.');
  }
  const out: ColumnMapping = {};
  for (const [field, column] of Object.entries(parsed as Record<string, unknown>)) {
    if (!(BUSINESS_FIELDS as readonly string[]).includes(field)) {
      throw new Error(`Unknown mapping field "${field}". Allowed fields: ${BUSINESS_FIELDS.join(', ')}.`);
    }
    if (column !== null && typeof column !== 'string') {
      throw new Error(`Mapped column for ${field} must be a column name or null.`);
    }
    out[field as BusinessField] = column as string | null;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Paste (TSV from Excel / Google Sheets, or CSV text)
// ---------------------------------------------------------------------------

/** Pick the delimiter from the header line: tabs win ties (spreadsheet paste). */
export function detectDelimiter(headerLine: string): '\t' | ',' | ';' {
  const tabs = (headerLine.match(/\t/g) ?? []).length;
  const commas = (headerLine.match(/,/g) ?? []).length;
  const semicolons = (headerLine.match(/;/g) ?? []).length;
  if (tabs > 0 && tabs >= commas && tabs >= semicolons) return '\t';
  if (semicolons > commas) return ';';
  return ',';
}

/**
 * Parse pasted spreadsheet text into raw rows. A header row is required:
 * the first non-empty line names the columns, every following line is a row.
 */
export function parsePastedText(content: string): RawRow[] {
  if (typeof content !== 'string' || content.trim() === '') {
    throw new Error('Please paste some data first, including the header row.');
  }
  if (Buffer.byteLength(content, 'utf8') > MAX_PASTE_BYTES) {
    throw new Error('Pasted data is too large. Maximum size is 10 MB.');
  }
  const text = content.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r\n|\r|\n/).find((line) => line.trim() !== '') ?? '';
  const delimiter = detectDelimiter(firstLine);
  if (!firstLine.includes(delimiter)) {
    throw new Error(
      'Pasted data needs a header row with at least two columns (tab- or comma-separated), followed by data rows.',
    );
  }

  const result = Papa.parse<RawRow>(text, {
    header: true,
    delimiter,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
  });
  // PapaParse silently renames duplicate headers, so read the raw header
  // line ourselves to detect duplicates/empties honestly.
  const headerRow = Papa.parse<string[]>(firstLine, { delimiter }).data[0] ?? [];
  const headers = headerRow.map((header) => String(header ?? '').trim());
  if (headers.length < 2 || headers.some((header) => header === '')) {
    throw new Error('The first pasted row must be a header row naming every column.');
  }
  if (new Set(headers.map((h) => h.toLowerCase())).size !== headers.length) {
    throw new Error('The header row contains duplicate column names. Please rename the duplicates and paste again.');
  }
  // A header row made only of numbers/dates means the user pasted data
  // without headers; mapping would fail confusingly, so say so plainly.
  if (headers.every((header) => /^[\d\s.,/$€£%-]+$/.test(header))) {
    throw new Error('The first pasted row looks like data, not headers. Please include the header row when copying.');
  }

  const rows = cleanRawRows(result.data);
  if (rows.length === 0) {
    throw new Error('Pasted data contains no data rows below the header row.');
  }
  if (rows.length > MAX_SOURCE_ROWS) {
    throw new Error(`Pasted data has too many rows. Maximum is ${MAX_SOURCE_ROWS.toLocaleString('en-US')} rows.`);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Google Sheets (SSRF-guarded: only docs.google.com spreadsheet URLs)
// ---------------------------------------------------------------------------

export interface GoogleSheetRef {
  spreadsheetId: string;
  gid: string | null;
  exportUrl: string;
}

/**
 * Validate a Google Sheets link and build its CSV export URL. Only
 * https://docs.google.com/spreadsheets/d/<id>/... links are accepted, so
 * this endpoint can never be used to fetch arbitrary/internal URLs.
 */
export function googleSheetsExportUrl(rawUrl: string): GoogleSheetRef {
  let url: URL;
  try {
    url = new URL(String(rawUrl ?? '').trim());
  } catch {
    throw new Error('Please paste a valid Google Sheets link.');
  }
  if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com' || url.username || url.password) {
    throw new Error('Only https://docs.google.com/spreadsheets links are supported.');
  }
  if (url.port && url.port !== '443') {
    throw new Error('Only https://docs.google.com/spreadsheets links are supported.');
  }
  const match = url.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{10,})(?:\/.*)?$/);
  if (!match || match[1] === 'e') {
    throw new Error(
      'This does not look like a Google Sheets link. Open the sheet, copy the browser URL (docs.google.com/spreadsheets/d/...), and paste that.',
    );
  }
  const spreadsheetId = match[1];
  // gid (which tab) can be in the query string or the #gid= fragment.
  const gidFromHash = url.hash.match(/gid=(\d+)/)?.[1] ?? null;
  const gid = url.searchParams.get('gid') ?? gidFromHash;
  if (gid !== null && !/^\d+$/.test(gid)) {
    throw new Error('The gid (sheet tab id) in this link is invalid.');
  }
  const exportUrl =
    `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv` +
    (gid ? `&gid=${gid}` : '');
  return { spreadsheetId, gid, exportUrl };
}

/** Redirect targets Google legitimately uses for the CSV export download. */
export function isAllowedGoogleRedirect(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    return (
      url.protocol === 'https:' &&
      (url.hostname === 'docs.google.com' ||
        url.hostname === 'drive.google.com' ||
        url.hostname.endsWith('.google.com') ||
        url.hostname.endsWith('.googleusercontent.com'))
    );
  } catch {
    return false;
  }
}

/**
 * A private sheet answers the export request with an HTML sign-in page
 * instead of CSV. Detect that so we can give an honest, fixable error.
 */
export function looksLikeHtmlLogin(contentType: string | null, bodyStart: string): boolean {
  if (contentType && contentType.toLowerCase().includes('text/html')) return true;
  const head = bodyStart.trimStart().slice(0, 200).toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html');
}

// ---------------------------------------------------------------------------
// Bundled sample dataset
// ---------------------------------------------------------------------------

/**
 * Sample sales CSV: prefer the repo file when the full project is present
 * (../sample-data relative to backend/, ./sample-data inside backend/),
 * otherwise fall back to the embedded copy compiled into the backend.
 */
export function loadSampleSalesCsv(): string {
  const candidates = [
    path.join(__dirname, '..', '..', '..', 'sample-data', 'sample-sales.csv'),
    path.join(__dirname, '..', '..', 'sample-data', 'sample-sales.csv'),
    path.join(process.cwd(), '..', 'sample-data', 'sample-sales.csv'),
    path.join(process.cwd(), 'sample-data', 'sample-sales.csv'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return fs.readFileSync(candidate, 'utf8');
    } catch {
      // Fall through to the embedded copy.
    }
  }
  return SAMPLE_SALES_CSV;
}

// ---------------------------------------------------------------------------
// Manual entry
// ---------------------------------------------------------------------------

export interface ManualRowInput {
  date: string;
  product: string;
  category?: string;
  customer?: string;
  quantity: number;
  unitPrice: number;
  cost?: number;
}

/** Canonical column names for manual rows (recognised by detectColumnMapping). */
export const MANUAL_COLUMNS: Record<string, string> = {
  orderDate: 'order_date',
  product: 'product',
  category: 'category',
  customerId: 'customer_id',
  quantity: 'quantity',
  unitPrice: 'unit_price',
  cost: 'cost',
};

/**
 * Manual rows -> raw rows with stable headers. Every header is present on
 * every row (null when omitted) so processRows() derives revenue
 * (quantity x unit price) and profit (revenue - cost) exactly like an upload.
 */
export function manualRowsToRawRows(rows: ManualRowInput[]): RawRow[] {
  return rows.map((row, index) => {
    // DTO checks the shape; this rejects impossible calendar dates
    // (e.g. 2026-02-30) that would otherwise roll into the next month.
    const parsed = parseDate(row.date);
    if (!parsed || (/^\d{4}-\d{2}-\d{2}$/.test(row.date) && parsed !== row.date)) {
      throw new Error(`Row ${index + 1}: "${row.date}" is not a valid calendar date.`);
    }
    return {
    order_date: parsed,
    product: row.product.trim(),
    category: row.category?.trim() ? row.category.trim() : null,
    customer_id: row.customer?.trim() ? row.customer.trim() : null,
    quantity: row.quantity,
    unit_price: row.unitPrice,
    cost: row.cost ?? null,
    };
  });
}

import * as Papa from 'papaparse';
import * as XLSX from 'xlsx';

/**
 * Pure dataset parsing / mapping / cleaning logic.
 * No database or Nest dependencies here, so it can be smoke-tested
 * directly against sample-data/sample-sales.csv (see scripts/smoke-test.ts).
 */

export const BUSINESS_FIELDS = [
  'orderId',
  'orderDate',
  'product',
  'category',
  'quantity',
  'unitPrice',
  'revenue',
  'cost',
  'profit',
  'customerId',
  'region',
  'paymentStatus',
] as const;

export type BusinessField = (typeof BUSINESS_FIELDS)[number];
export type ColumnMapping = Partial<Record<BusinessField, string | null>>;
export type RawRow = Record<string, unknown>;

export interface NormalizedRecord {
  rowIndex: number;
  rawData: RawRow;
  orderId: string | null;
  orderDate: string | null; // YYYY-MM-DD
  product: string | null;
  category: string | null;
  quantity: number | null;
  unitPrice: number | null;
  revenue: number | null;
  cost: number | null;
  profit: number | null;
  customerId: string | null;
  region: string | null;
  paymentStatus: string | null;
}

export interface QualitySummary {
  totalRows: number;
  columns: string[];
  mappedFields: BusinessField[];
  unmappedColumns: string[];
  missingValues: number;
  missingByField: Partial<Record<BusinessField, number>>;
  duplicateRows: number;
  invalidRows: number;
  invalidNumericValues: number;
  invalidDates: number;
  negativeQuantities: number;
  derivedRevenueRows: number;
  derivedProfitRows: number;
}

export interface ProcessedDataset {
  columns: string[];
  mapping: ColumnMapping;
  records: NormalizedRecord[];
  preview: RawRow[];
  qualitySummary: QualitySummary;
}

const SYNONYMS: Record<BusinessField, string[]> = {
  orderId: ['orderid', 'orderno', 'ordernumber', 'invoiceid', 'invoiceno', 'transactionid', 'saleid', 'id'],
  orderDate: ['orderdate', 'date', 'saledate', 'transactiondate', 'invoicedate', 'purchasedate', 'createdat'],
  product: ['product', 'productname', 'item', 'itemname', 'producttitle', 'sku'],
  category: ['category', 'productcategory', 'department', 'type', 'segment'],
  quantity: ['quantity', 'qty', 'units', 'unitssold', 'count', 'items'],
  unitPrice: ['unitprice', 'price', 'rate', 'sellingprice', 'priceperunit'],
  revenue: ['revenue', 'totalrevenue', 'sales', 'totalsales', 'amount', 'totalamount', 'grosssales', 'total'],
  cost: ['cost', 'totalcost', 'cogs', 'costofgoodssold', 'expense', 'purchasecost'],
  profit: ['profit', 'netprofit', 'grossprofit', 'margin', 'earnings', 'netincome'],
  customerId: ['customerid', 'customer', 'clientid', 'client', 'buyerid', 'userid'],
  region: ['region', 'area', 'territory', 'state', 'province', 'city', 'location', 'country'],
  paymentStatus: ['paymentstatus', 'payment', 'status', 'paidstatus', 'paymentstate'],
};

const NUMERIC_FIELDS: BusinessField[] = ['quantity', 'unitPrice', 'revenue', 'cost', 'profit'];
const TEXT_FIELDS: BusinessField[] = [
  'orderId', 'product', 'category', 'customerId', 'region', 'paymentStatus',
];

export function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Suggest a mapping from file columns to SYNAPSE business fields. */
export function detectColumnMapping(columns: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const used = new Set<string>();
  for (const field of BUSINESS_FIELDS) {
    const match = columns.find(
      (column) => !used.has(column) && SYNONYMS[field].includes(normalizeHeader(column)),
    );
    mapping[field] = match ?? null;
    if (match) used.add(match);
  }
  return mapping;
}

function isBlank(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

export function parseNumber(value: unknown): number | null {
  if (isBlank(value)) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const cleaned = String(value)
    .trim()
    .replace(/^\((.*)\)$/, '-$1') // (123) means -123 in accounting exports
    .replace(/[$€£,\s%]/g, '')
    .replace(/^(PKR|Rs\.?)/i, '');
  if (cleaned === '' || cleaned === '-') return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function toIsoDate(date: Date): string | null {
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function parseDate(value: unknown): string | null {
  if (isBlank(value)) return null;
  if (value instanceof Date) return toIsoDate(value);
  if (typeof value === 'number') {
    // Excel serial date (days since 1899-12-30).
    if (value > 20000 && value < 80000) {
      return toIsoDate(new Date(Date.UTC(1899, 11, 30) + value * 86400000));
    }
    return null;
  }
  const text = String(value).trim();
  const slash = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (slash) {
    const [, first, second, year] = slash.map(Number) as unknown as [string, number, number, number];
    // If the first part cannot be a month it must be DD/MM/YYYY, otherwise
    // assume the common spreadsheet MM/DD/YYYY.
    const [month, day] = first > 12 ? [second, first] : [first, second];
    return toIsoDate(new Date(Date.UTC(year, month - 1, day)));
  }
  const parsed = new Date(text);
  return toIsoDate(parsed);
}

function parseText(value: unknown): string | null {
  if (isBlank(value)) return null;
  const text = String(value).trim();
  return text === '' ? null : text;
}

/** Parse a CSV or XLSX buffer into raw rows. Throws Error with a clear message. */
export function parseDatasetFile(buffer: Buffer, fileName: string): RawRow[] {
  const extension = fileName.split('.').pop()?.toLowerCase();
  let rows: RawRow[] = [];

  if (extension === 'csv') {
    const result = Papa.parse<RawRow>(buffer.toString('utf8'), {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (header) => header.trim(),
    });
    if (result.errors.length > 0 && result.data.length === 0) {
      throw new Error(`Could not parse this CSV file: ${result.errors[0].message}`);
    }
    rows = result.data;
  } else if (extension === 'xlsx' || extension === 'xls') {
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
    } catch {
      throw new Error('Could not parse this Excel file. Please upload a valid .xlsx file.');
    }
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) throw new Error('This Excel file has no sheets.');
    rows = XLSX.utils.sheet_to_json<RawRow>(workbook.Sheets[firstSheet], {
      defval: null,
      raw: true,
    });
  } else {
    throw new Error('Only CSV (.csv) and Excel (.xlsx) files are supported.');
  }

  // Drop completely blank rows and normalise keys to trimmed strings.
  const cleaned = rows
    .map((row) => {
      const out: RawRow = {};
      for (const [key, value] of Object.entries(row)) out[String(key).trim()] = value;
      return out;
    })
    .filter((row) => Object.values(row).some((value) => !isBlank(value)));

  if (cleaned.length === 0) {
    throw new Error('This file contains no data rows. Please upload a file with a header row and at least one record.');
  }
  return cleaned;
}

/**
 * Apply a column mapping (auto-detected, optionally overridden by the client),
 * normalise types, derive revenue/profit where possible, and summarise quality.
 */
export function processRows(rows: RawRow[], mappingOverride?: ColumnMapping): ProcessedDataset {
  if (rows.length === 0) throw new Error('This file contains no data rows.');
  const columns = Object.keys(rows[0]);
  const mapping = detectColumnMapping(columns);

  if (mappingOverride) {
    for (const field of BUSINESS_FIELDS) {
      if (!(field in mappingOverride)) continue;
      const column = mappingOverride[field];
      if (column === null || column === undefined || column === '') {
        mapping[field] = null;
      } else if (!columns.includes(column)) {
        throw new Error(`Mapped column "${column}" for ${field} does not exist in this file.`);
      } else {
        mapping[field] = column;
      }
    }
  }

  const mappedFields = BUSINESS_FIELDS.filter((field) => mapping[field]);
  if (mappedFields.length === 0) {
    throw new Error(
      'No recognisable business columns were found. Expected columns like order_date, product, quantity, revenue or profit.',
    );
  }

  const missingByField: Partial<Record<BusinessField, number>> = {};
  let missingValues = 0;
  let duplicateRows = 0;
  let invalidNumericValues = 0;
  let invalidDates = 0;
  let negativeQuantities = 0;
  let derivedRevenueRows = 0;
  let derivedProfitRows = 0;
  const invalidRowIndexes = new Set<number>();
  const seenRows = new Set<string>();

  const records: NormalizedRecord[] = rows.map((row, rowIndex) => {
    const fingerprint = JSON.stringify(row);
    if (seenRows.has(fingerprint)) duplicateRows += 1;
    else seenRows.add(fingerprint);

    const record: NormalizedRecord = {
      rowIndex,
      rawData: row,
      orderId: null, orderDate: null, product: null, category: null,
      quantity: null, unitPrice: null, revenue: null, cost: null, profit: null,
      customerId: null, region: null, paymentStatus: null,
    };

    for (const field of mappedFields) {
      const raw = row[mapping[field] as string];
      if (isBlank(raw)) {
        missingByField[field] = (missingByField[field] ?? 0) + 1;
        missingValues += 1;
        continue;
      }
      if (NUMERIC_FIELDS.includes(field)) {
        const parsed = parseNumber(raw);
        if (parsed === null) {
          invalidNumericValues += 1;
          invalidRowIndexes.add(rowIndex);
        }
        (record[field] as number | null) = parsed;
      } else if (field === 'orderDate') {
        record.orderDate = parseDate(raw);
        if (record.orderDate === null) {
          invalidDates += 1;
          invalidRowIndexes.add(rowIndex);
        }
      } else if (TEXT_FIELDS.includes(field)) {
        (record[field] as string | null) = parseText(raw);
      }
    }

    if (record.quantity !== null && record.quantity < 0) {
      negativeQuantities += 1;
      invalidRowIndexes.add(rowIndex);
    }
    if (record.revenue === null && record.quantity !== null && record.unitPrice !== null) {
      record.revenue = round2(record.quantity * record.unitPrice);
      derivedRevenueRows += 1;
    }
    if (record.profit === null && record.revenue !== null && record.cost !== null) {
      record.profit = round2(record.revenue - record.cost);
      derivedProfitRows += 1;
    }
    if (record.cost === null && record.revenue !== null && record.profit !== null) {
      record.cost = round2(record.revenue - record.profit);
    }
    return record;
  });

  const usedColumns = new Set(mappedFields.map((field) => mapping[field]));
  return {
    columns,
    mapping,
    records,
    preview: rows.slice(0, 10),
    qualitySummary: {
      totalRows: rows.length,
      columns,
      mappedFields,
      unmappedColumns: columns.filter((column) => !usedColumns.has(column)),
      missingValues,
      missingByField,
      duplicateRows,
      invalidRows: invalidRowIndexes.size,
      invalidNumericValues,
      invalidDates,
      negativeQuantities,
      derivedRevenueRows,
      derivedProfitRows,
    },
  };
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

import * as XLSX from 'xlsx';
import {
  calculateCategories,
  calculateProducts,
  calculateRevenueSeries,
  type AnalyticsRecord,
} from '../analytics/analytics-calculations';

/**
 * Pure report-export table building shared by the CSV and XLSX downloads,
 * so both formats always contain exactly the same real dataset numbers.
 */

export type ExportKind = 'records' | 'products' | 'categories' | 'revenue';

export interface ExportTable {
  baseName: string;
  kind: ExportKind;
  sheetName: string;
  headers: string[];
  rows: unknown[][];
}

export function buildExportTable(
  originalFileName: string,
  records: AnalyticsRecord[],
  kind: ExportKind = 'records',
): ExportTable {
  // Strip the extension and anything unsafe in a download filename/header.
  const baseName =
    originalFileName
      .replace(/\.[^.]+$/, '')
      .replace(/[\\/:*?"<>|\r\n]+/g, '-')
      .trim() || 'synapse-dataset';
  const sheetName = kind[0].toUpperCase() + kind.slice(1);

  switch (kind) {
    case 'products': {
      const products = calculateProducts(records, 1000);
      return {
        baseName,
        kind,
        sheetName,
        headers: ['product', 'revenue', 'profit', 'cost', 'quantity', 'orders', 'profit_margin_percent'],
        rows: products.map((p) => [p.name, p.revenue, p.profit, p.cost, p.quantity, p.orders, p.profitMargin]),
      };
    }
    case 'categories': {
      const categories = calculateCategories(records, 1000);
      return {
        baseName,
        kind,
        sheetName,
        headers: ['category', 'revenue', 'profit', 'cost', 'quantity', 'orders', 'profit_margin_percent'],
        rows: categories.map((c) => [c.name, c.revenue, c.profit, c.cost, c.quantity, c.orders, c.profitMargin]),
      };
    }
    case 'revenue': {
      const { series } = calculateRevenueSeries(records);
      return {
        baseName,
        kind,
        sheetName,
        headers: ['period', 'revenue', 'profit', 'orders'],
        rows: series.map((point) => [point.period, point.revenue, point.profit, point.orders]),
      };
    }
    case 'records':
    default:
      return {
        baseName,
        kind: 'records',
        sheetName: 'Records',
        headers: [
          'order_id', 'order_date', 'product', 'category', 'quantity', 'unit_price',
          'revenue', 'cost', 'profit', 'customer_id', 'region', 'payment_status',
        ],
        rows: records.map((record) => [
          record.orderId,
          record.orderDate ? String(record.orderDate).slice(0, 10) : null,
          record.product,
          record.category,
          record.quantity,
          record.unitPrice,
          record.revenue,
          record.cost,
          record.profit,
          record.customerId,
          record.region,
          record.paymentStatus,
        ]),
      };
  }
}

export function exportTableToCsv(table: ExportTable): string {
  const escape = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [table.headers.join(','), ...table.rows.map((row) => row.map(escape).join(','))].join('\n');
}

/** Real .xlsx workbook (numbers stay numbers, so Excel can sum/chart them). */
export function exportTableToXlsxBuffer(table: ExportTable): Buffer {
  const worksheet = XLSX.utils.aoa_to_sheet([table.headers, ...table.rows]);
  worksheet['!cols'] = table.headers.map((header) => ({
    wch: Math.min(Math.max(header.length + 2, 12), 32),
  }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, table.sheetName.slice(0, 31));
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

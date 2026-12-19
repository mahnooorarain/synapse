/**
 * Smoke/logic tests for the extra dataset sources + RFM segments + XLSX
 * export, with NO live database or network.
 * Run: npm run test:sources
 */
import 'reflect-metadata';
import * as assert from 'assert';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import * as XLSX from 'xlsx';
import { calculateCustomerSegments } from '../src/analytics/customer-segments';
import { parseDatasetFile, processRows } from '../src/datasets/data-processing';
import {
  detectDelimiter,
  googleSheetsExportUrl,
  isAllowedGoogleRedirect,
  loadSampleSalesCsv,
  looksLikeHtmlLogin,
  manualRowsToRawRows,
  parseMappingInput,
  parsePastedText,
} from '../src/datasets/dataset-sources';
import { DatasetsService } from '../src/datasets/datasets.service';
import { ManualDatasetDto } from '../src/datasets/dto/dataset-sources.dto';
import { SAMPLE_SALES_CSV } from '../src/datasets/sample-sales-data';
import {
  buildExportTable,
  exportTableToCsv,
  exportTableToXlsxBuffer,
} from '../src/insights/report-export';

async function main() {
  // ---- Paste: TSV (Excel / Google Sheets copy) ----
  const tsv = [
    'order_date\tproduct\tcategory\tquantity\tunit_price\tcost\tcustomer_id',
    '2026-01-05\tWidget\tTools\t2\t10\t12\tCUST-1',
    '2026-01-06\tGadget\tTools\t1\t25.5\t10\tCUST-2',
    '',
  ].join('\n');
  assert.strictEqual(detectDelimiter(tsv.split('\n')[0]), '\t');
  const tsvRows = parsePastedText(tsv);
  assert.strictEqual(tsvRows.length, 2);
  const tsvProcessed = processRows(tsvRows);
  assert.strictEqual(tsvProcessed.mapping.orderDate, 'order_date');
  assert.strictEqual(tsvProcessed.records[0].revenue, 20, 'revenue derives from qty x price');
  assert.strictEqual(tsvProcessed.records[0].profit, 8, 'profit derives from revenue - cost');
  assert.strictEqual(tsvProcessed.records[1].customerId, 'CUST-2');

  // ---- Paste: CSV text (quoted commas) and semicolon CSV ----
  const csvRows = parsePastedText(
    'Date,Item,Qty,Price\n2026-02-01,"Widget, Large",3,4\n2026-02-02,Gadget,1,9',
  );
  assert.strictEqual(csvRows[0].Item, 'Widget, Large');
  assert.strictEqual(processRows(csvRows).records[0].revenue, 12);
  assert.strictEqual(detectDelimiter('Date;Item;Qty'), ';');
  assert.strictEqual(parsePastedText('Date;Item;Qty;Price\n2026-02-01;Widget;2;5').length, 1);

  // ---- Paste: header row is required and must be sane ----
  assert.throws(() => parsePastedText(''), /paste some data/);
  assert.throws(() => parsePastedText('just one column\nvalue'), /header row/);
  assert.throws(() => parsePastedText('10\t20\n30\t40'), /looks like data, not headers/);
  assert.throws(() => parsePastedText('product\tproduct\nWidget\tGadget'), /duplicate column/);
  assert.throws(() => parsePastedText('product\tquantity'), /no data rows/);

  // ---- Paste mapping: object and JSON string both accepted, junk rejected ----
  assert.deepStrictEqual(parseMappingInput({ revenue: 'Total' }), { revenue: 'Total' });
  assert.deepStrictEqual(parseMappingInput('{"revenue":"Total"}'), { revenue: 'Total' });
  assert.throws(() => parseMappingInput('{nope'), /valid JSON/);
  assert.throws(() => parseMappingInput({ bogus: 'X' } as never), /Unknown mapping field/);

  // ---- Google Sheets URL conversion + SSRF guard ----
  const sheet = googleSheetsExportUrl(
    'https://docs.google.com/spreadsheets/d/1AbC_dEf-1234567890/edit?usp=sharing#gid=42',
  );
  assert.strictEqual(sheet.spreadsheetId, '1AbC_dEf-1234567890');
  assert.strictEqual(sheet.gid, '42');
  assert.strictEqual(
    sheet.exportUrl,
    'https://docs.google.com/spreadsheets/d/1AbC_dEf-1234567890/export?format=csv&gid=42',
  );
  const noGid = googleSheetsExportUrl('https://docs.google.com/spreadsheets/d/1AbC_dEf-1234567890');
  assert.ok(noGid.exportUrl.endsWith('export?format=csv'));
  const gidQuery = googleSheetsExportUrl(
    'https://docs.google.com/spreadsheets/d/1AbC_dEf-1234567890/edit?gid=7',
  );
  assert.strictEqual(gidQuery.gid, '7');

  for (const bad of [
    'http://docs.google.com/spreadsheets/d/1AbC_dEf-1234567890/edit', // not https
    'https://docs.google.com.evil.example/spreadsheets/d/1AbC_dEf-1234567890/edit',
    'https://evil.example/spreadsheets/d/1AbC_dEf-1234567890/edit',
    'https://169.254.169.254/latest/meta-data/',
    'https://docs.google.com/document/d/1AbC_dEf-1234567890/edit', // not a sheet
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vPublished/pubhtml',
    'https://user:pass@docs.google.com/spreadsheets/d/1AbC_dEf-1234567890/edit',
    'not a url',
  ]) {
    assert.throws(() => googleSheetsExportUrl(bad), Error, `must reject ${bad}`);
  }
  assert.strictEqual(
    isAllowedGoogleRedirect('https://doc-0g-7k-sheets.googleusercontent.com/export/x'),
    true,
  );
  assert.strictEqual(isAllowedGoogleRedirect('https://evil.example/x'), false);
  assert.strictEqual(isAllowedGoogleRedirect('http://docs.google.com/x'), false);

  // Private sheet => HTML sign-in page, never ingested as CSV.
  assert.strictEqual(looksLikeHtmlLogin('text/html; charset=utf-8', 'whatever'), true);
  assert.strictEqual(looksLikeHtmlLogin('text/csv', '<!DOCTYPE html><html>Sign in'), true);
  assert.strictEqual(looksLikeHtmlLogin('text/csv', 'order_date,product\n2026-01-01,Widget'), false);

  // ---- Sample dataset: embedded copy matches the pipeline expectations ----
  const sampleRows = parseDatasetFile(Buffer.from(SAMPLE_SALES_CSV, 'utf8'), 'sample-sales.csv');
  assert.strictEqual(sampleRows.length, 259, 'embedded sample must hold all 259 rows');
  assert.strictEqual(processRows(sampleRows).mapping.customerId, 'customer_id');
  assert.ok(loadSampleSalesCsv().includes('order_id,order_date,product'));

  // ---- Manual rows: DTO validation (nested) ----
  const validDto = plainToInstance(ManualDatasetDto, {
    name: 'Shop sales',
    rows: [
      { date: '2026-03-01', product: 'Widget', category: 'Tools', customer: 'Ali', quantity: 2, unitPrice: 15, cost: 18 },
      { date: '2026-03-02', product: 'Gadget', quantity: 1, unitPrice: 40 },
    ],
  });
  assert.strictEqual((await validate(validDto)).length, 0, 'valid manual rows must pass');

  const invalidDto = plainToInstance(ManualDatasetDto, {
    rows: [
      { date: 'not-a-date', product: '', quantity: -1, unitPrice: 'free' },
      { date: '2026-03-02', product: 'Gadget', quantity: 0, unitPrice: 10, cost: -5 },
    ],
  });
  const invalidErrors = await validate(invalidDto);
  assert.ok(invalidErrors.length > 0, 'invalid manual rows must fail validation');
  const nested = JSON.stringify(invalidErrors);
  for (const field of ['date', 'product', 'quantity', 'unitPrice', 'cost']) {
    assert.ok(nested.includes(field), `validation must flag ${field}`);
  }
  const emptyDto = plainToInstance(ManualDatasetDto, { rows: [] });
  assert.ok((await validate(emptyDto)).length > 0, 'at least one manual row is required');

  // ---- Manual rows -> ingestion pipeline (derived revenue/profit) ----
  const manualProcessed = processRows(manualRowsToRawRows(validDto.rows));
  assert.strictEqual(manualProcessed.records[0].revenue, 30);
  assert.strictEqual(manualProcessed.records[0].profit, 12);
  assert.strictEqual(manualProcessed.records[0].customerId, 'Ali');
  assert.strictEqual(manualProcessed.records[1].revenue, 40);
  assert.strictEqual(manualProcessed.records[1].profit, null, 'no cost => no invented profit');
  assert.throws(
    () => manualRowsToRawRows([{ date: '2026-02-30', product: 'X', quantity: 1, unitPrice: 1 }]),
    /not a valid calendar date/,
  );

  // ---- RFM segmentation on sample-like rows ----
  const mk = (customerId: string, orderDate: string, revenue: number, orderId: string) => ({
    orderId, orderDate, product: 'Widget', category: 'Tools', quantity: 1,
    unitPrice: revenue, revenue, cost: null, profit: null,
    customerId, region: null, paymentStatus: 'paid',
  });
  const rfmRecords = [
    // Champions: recent, frequent, high spend (reference date 2026-06-30).
    ...[1, 2, 3, 4, 5].map((i) => mk('CHAMP', `2026-06-${20 + i}`, 500, `C-${i}`)),
    ...[1, 2, 3, 4].map((i) => mk('LOYAL', `2026-06-${10 + i}`, 20, `L-${i}`)),
    // At-risk: used to buy often and spend, silent since January.
    ...[1, 2, 3, 4].map((i) => mk('GONE', `2026-01-0${i}`, 400, `G-${i}`)),
    mk('NEWBIE', '2026-06-30', 30, 'N-1'),
    mk('REG1', '2026-03-15', 80, 'R-1'),
    mk('REG2', '2026-04-15', 90, 'R-2'),
    mk('REG3', '2026-02-15', 70, 'R-3'),
    mk('REG4', '2026-05-15', 85, 'R-4'),
  ];
  const segments = calculateCustomerSegments(rfmRecords);
  console.log(
    'Segments:',
    segments.segments.map((s) => `${s.segment}=${s.customerCount} (rev ${s.revenue})`).join(', '),
  );
  assert.ok(segments.method.includes('RFM'));
  assert.strictEqual(segments.referenceDate, '2026-06-30');
  assert.strictEqual(segments.totalCustomers, 8);
  const byName = Object.fromEntries(segments.segments.map((s) => [s.segment, s]));
  assert.ok(byName.Champions.topCustomerIds.includes('CHAMP'), 'CHAMP must be a Champion');
  assert.ok(byName.Loyal.topCustomerIds.includes('LOYAL'), 'LOYAL must be Loyal');
  assert.ok(byName['At-risk'].topCustomerIds.includes('GONE'), 'GONE must be At-risk');
  assert.ok(byName.New.topCustomerIds.includes('NEWBIE'), 'NEWBIE must be New');
  const counted = segments.segments.reduce((total, s) => total + s.customerCount, 0);
  assert.strictEqual(counted, 8, 'every customer lands in exactly one segment');
  assert.strictEqual(byName.Champions.revenue, 2500);
  assert.strictEqual(byName.Champions.averageSpend, 2500 / byName.Champions.customerCount);

  // No customer data => honest null/empty, never invented segments.
  const noCustomers = calculateCustomerSegments([{ ...mk('X', '2026-06-01', 10, 'O-1'), customerId: null }]);
  assert.strictEqual(noCustomers.totalCustomers, null);
  assert.deepStrictEqual(noCustomers.segments, []);
  assert.ok(noCustomers.note?.includes('No customer column'));

  // RFM over the real sample data: counts must add up.
  const sampleSegments = calculateCustomerSegments(processRows(sampleRows).records);
  assert.ok((sampleSegments.totalCustomers ?? 0) > 50);
  assert.strictEqual(
    sampleSegments.segments.reduce((total, s) => total + s.customerCount, 0),
    sampleSegments.totalCustomers,
  );

  // ---- XLSX export: real workbook, same table as CSV ----
  const table = buildExportTable('sample-sales.csv', processRows(sampleRows).records, 'records');
  const buffer = exportTableToXlsxBuffer(table);
  assert.strictEqual(buffer.subarray(0, 2).toString(), 'PK', 'xlsx is a zip archive');
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  assert.deepStrictEqual(workbook.SheetNames, ['Records']);
  const sheetRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets.Records);
  assert.strictEqual(sheetRows.length, 259);
  assert.strictEqual(sheetRows[0].product, 'LED Desk Lamp');
  assert.strictEqual(typeof sheetRows[0].revenue, 'number', 'numbers stay numeric in xlsx');
  assert.ok(exportTableToCsv(table).startsWith('order_id,order_date,product'));
  const productsTable = buildExportTable('My Data.xlsx', processRows(sampleRows).records, 'products');
  assert.strictEqual(productsTable.baseName, 'My Data');
  assert.ok(productsTable.rows.length > 0);

  // ---- Service level with fake repositories (no DB) ----
  const savedRecords: any[] = [];
  const manager = {
    create: (_cls: unknown, value: any) => ({ ...value }),
    save: async (clsOrValue: any, maybeValue?: any) => {
      const value = maybeValue ?? clsOrValue;
      const items = Array.isArray(value) ? value : [value];
      for (const item of items) {
        if (!item.id) item.id = `id-${savedRecords.length + 1}`;
        if ('rowIndex' in item) savedRecords.push(item);
      }
      return value;
    },
  };
  const existingProcessed = processRows([
    { Date: '2026-01-01', Item: 'Widget', Qty: 2, Price: 10 },
  ]);
  const existingDataset: any = {
    id: 'dataset-1',
    ownerId: 'user-1',
    workspaceId: 'workspace-1',
    originalFileName: 'shop.csv',
    fileType: 'csv',
    rowCount: 1,
    columnMapping: existingProcessed.mapping,
    qualitySummary: existingProcessed.qualitySummary,
    status: 'ready',
  };
  const service = new DatasetsService(
    { findOne: async () => existingDataset } as any,
    { find: async () => existingProcessed.records } as any,
    {
      ensureDefaultWorkspace: async () => ({ id: 'workspace-1' }),
      assertAccess: async () => ({ id: 'workspace-1' }),
    } as any,
    { transaction: async (cb: any) => cb(manager) } as any,
  );

  // Paste + sample return the upload shape.
  const pasted: any = await service.createFromPaste('user-1', tsv, 'Pasted shop data');
  assert.strictEqual(pasted.dataset.originalFileName, 'Pasted shop data');
  assert.strictEqual(pasted.dataset.fileType, 'paste');
  assert.strictEqual(pasted.dataset.rowCount, 2);
  assert.ok(pasted.columns && pasted.mapping && pasted.qualitySummary && pasted.preview.length === 2);

  const sample: any = await service.createFromSample('user-1');
  assert.strictEqual(sample.dataset.originalFileName, 'Sample sales dataset');
  assert.strictEqual(sample.dataset.rowCount, 259);

  // Append manual rows to a dataset with different headers and no
  // customer/category/cost columns: mapping extends, quality recomputes.
  const appended: any = await service.appendManualRows('user-1', 'dataset-1', [
    { date: '2026-01-02', product: 'Gadget', category: 'Tools', customer: 'Ali', quantity: 1, unitPrice: 20, cost: 5 },
  ]);
  assert.strictEqual(appended.appendedRows, 1);
  assert.strictEqual(appended.dataset.rowCount, 2);
  assert.strictEqual(appended.qualitySummary.totalRows, 2);
  assert.strictEqual(appended.mapping.customerId, 'customer_id');
  assert.strictEqual(appended.mapping.orderDate, 'Date', 'existing column names are kept');
  const appendedRecord = savedRecords[savedRecords.length - 1];
  assert.strictEqual(appendedRecord.rowIndex, 1);
  assert.strictEqual(appendedRecord.customerId, 'Ali');
  assert.strictEqual(appendedRecord.revenue, 20);
  assert.strictEqual(appendedRecord.profit, 15);
  assert.strictEqual(appendedRecord.rawData.Date, '2026-01-02');

  // Google Sheets fetch: private sheet, evil redirect, then success.
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response('<!DOCTYPE html><html>Sign in</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })) as typeof fetch;
    await assert.rejects(
      () => service.createFromGoogleSheets('user-1', 'https://docs.google.com/spreadsheets/d/1AbC_dEf-1234567890/edit'),
      /not publicly readable/,
    );

    globalThis.fetch = (async () =>
      new Response(null, { status: 302, headers: { location: 'https://evil.example/steal' } })) as typeof fetch;
    await assert.rejects(
      () => service.createFromGoogleSheets('user-1', 'https://docs.google.com/spreadsheets/d/1AbC_dEf-1234567890/edit'),
      /not publicly readable/,
    );

    globalThis.fetch = (async () =>
      new Response('order_date,product,quantity,unit_price\n2026-01-03,Widget,2,7', {
        status: 200,
        headers: { 'content-type': 'text/csv' },
      })) as typeof fetch;
    const sheetDataset: any = await service.createFromGoogleSheets(
      'user-1',
      'https://docs.google.com/spreadsheets/d/1AbC_dEf-1234567890/edit#gid=0',
    );
    assert.strictEqual(sheetDataset.dataset.fileType, 'sheets');
    assert.strictEqual(sheetDataset.dataset.rowCount, 1);
    assert.strictEqual(sheetDataset.preview[0].product, 'Widget');
  } finally {
    globalThis.fetch = realFetch;
  }

  console.log('\nDATASET SOURCES SMOKE TEST PASSED');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

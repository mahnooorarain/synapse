import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ActivityService } from '../activity/activity.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { DataRecord } from './data-record.entity';
import { Dataset, DatasetStatus } from './dataset.entity';
import {
  ColumnMapping,
  parseDatasetFile,
  processRows,
  RawRow,
} from './data-processing';
import {
  googleSheetsExportUrl,
  isAllowedGoogleRedirect,
  loadSampleSalesCsv,
  looksLikeHtmlLogin,
  MANUAL_COLUMNS,
  manualRowsToRawRows,
  ManualRowInput,
  MAX_SOURCE_ROWS,
  parseMappingInput,
  parsePastedText,
} from './dataset-sources';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const GOOGLE_SHEETS_TIMEOUT_MS = 10000;
const GOOGLE_SHEETS_MAX_BYTES = 10 * 1024 * 1024;
const GOOGLE_SHEETS_MAX_REDIRECTS = 5;

@Injectable()
export class DatasetsService {
  constructor(
    @InjectRepository(Dataset)
    private readonly datasetsRepository: Repository<Dataset>,
    @InjectRepository(DataRecord)
    private readonly recordsRepository: Repository<DataRecord>,
    private readonly workspacesService: WorkspacesService,
    private readonly dataSource: DataSource,
    @Optional() private readonly activity?: ActivityService,
  ) {}

  /**
   * Shared ingestion pipeline for every dataset source (upload, paste,
   * Google Sheets, sample, manual): processRows() mapping/cleaning/quality,
   * then one transaction saving the dataset plus batched records. Returns
   * the same shape the upload endpoint has always returned.
   */
  private async ingest(
    userId: string,
    options: {
      workspaceId?: string;
      originalFileName: string;
      fileType: string;
      rows: RawRow[];
      mappingOverride?: ColumnMapping;
      /** Human-readable source for the activity log, e.g. "upload", "paste". */
      source: string;
      userEmail?: string;
    },
  ) {
    const workspace = options.workspaceId
      ? await this.workspacesService.assertAccess(userId, options.workspaceId)
      : await this.workspacesService.ensureDefaultWorkspace(userId);

    let processed;
    try {
      processed = processRows(options.rows, options.mappingOverride);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Could not process this data.',
      );
    }

    const dataset = await this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(
        manager.create(Dataset, {
          workspaceId: workspace.id,
          ownerId: userId,
          originalFileName: options.originalFileName.slice(0, 255),
          fileType: options.fileType.slice(0, 10),
          rowCount: processed.records.length,
          columnMapping: processed.mapping,
          qualitySummary: processed.qualitySummary,
          status: DatasetStatus.READY,
        }),
      );
      const entities = processed.records.map((record) =>
        manager.create(DataRecord, { ...record, datasetId: saved.id }),
      );
      // Batch inserts keep large uploads within Postgres parameter limits.
      for (let index = 0; index < entities.length; index += 500) {
        await manager.save(DataRecord, entities.slice(index, index + 500));
      }
      return saved;
    });

    await this.activity?.record({
      userId,
      userEmail: options.userEmail,
      action: 'dataset_created',
      detail: `Imported via ${options.source}: ${dataset.originalFileName} (${dataset.rowCount} rows).`,
    });

    return {
      dataset,
      columns: processed.columns,
      mapping: processed.mapping,
      qualitySummary: processed.qualitySummary,
      preview: processed.preview,
    };
  }

  async upload(
    userId: string,
    file: Express.Multer.File | undefined,
    workspaceId?: string,
    mappingJson?: string,
    userEmail?: string,
  ) {
    if (!file) throw new BadRequestException('Please choose a CSV or Excel file to upload.');
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('File is too large. Maximum upload size is 10 MB.');
    }
    const extension = file.originalname.split('.').pop()?.toLowerCase();
    if (!extension || !['csv', 'xlsx', 'xls'].includes(extension)) {
      throw new BadRequestException('Only CSV (.csv) and Excel (.xlsx) files are supported.');
    }

    let mappingOverride: ColumnMapping | undefined;
    if (mappingJson) {
      try {
        mappingOverride = parseMappingInput(mappingJson);
      } catch (error) {
        throw new BadRequestException(
          error instanceof Error ? error.message : 'Column mapping must be valid JSON.',
        );
      }
    }

    // The original file is parsed from memory and never written to disk.
    // (Private Supabase Storage for originals is a later phase — see docs.)
    let rows: RawRow[];
    try {
      rows = parseDatasetFile(file.buffer, file.originalname);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Could not process this file.',
      );
    }

    return this.ingest(userId, {
      workspaceId,
      originalFileName: file.originalname,
      fileType: extension,
      rows,
      mappingOverride,
      source: 'upload',
      userEmail,
    });
  }

  /** POST /datasets/paste — TSV (Excel/Sheets copy) or CSV text with headers. */
  async createFromPaste(
    userId: string,
    content: string,
    name?: string,
    workspaceId?: string,
    mapping?: ColumnMapping | string,
    userEmail?: string,
  ) {
    let rows: RawRow[];
    let mappingOverride: ColumnMapping | undefined;
    try {
      rows = parsePastedText(content);
      mappingOverride = parseMappingInput(mapping);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Could not process the pasted data.',
      );
    }
    return this.ingest(userId, {
      workspaceId,
      originalFileName: name?.trim() || 'Pasted data',
      fileType: 'paste',
      rows,
      mappingOverride,
      source: 'paste',
      userEmail,
    });
  }

  /**
   * POST /datasets/google-sheets — fetch a shared sheet's CSV export
   * server-side. SSRF guard: the URL must be a docs.google.com spreadsheet
   * link (see googleSheetsExportUrl) and redirects may only go to Google
   * hosts. The sheet must be shared as "anyone with the link can view".
   */
  async createFromGoogleSheets(
    userId: string,
    url: string,
    name?: string,
    workspaceId?: string,
    userEmail?: string,
  ) {
    let exportUrl: string;
    try {
      exportUrl = googleSheetsExportUrl(url).exportUrl;
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Please paste a valid Google Sheets link.',
      );
    }

    const csv = await this.fetchGoogleSheetCsv(exportUrl);
    let rows: RawRow[];
    try {
      rows = parseDatasetFile(Buffer.from(csv, 'utf8'), 'google-sheets.csv');
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error
          ? `Could not read this Google Sheet: ${error.message}`
          : 'Could not read this Google Sheet.',
      );
    }
    if (rows.length > MAX_SOURCE_ROWS) {
      throw new BadRequestException(
        `This Google Sheet has too many rows. Maximum is ${MAX_SOURCE_ROWS.toLocaleString('en-US')} rows.`,
      );
    }

    return this.ingest(userId, {
      workspaceId,
      originalFileName: name?.trim() || 'Google Sheets import',
      fileType: 'sheets',
      rows,
      source: 'google-sheets',
      userEmail,
    });
  }

  private async fetchGoogleSheetCsv(exportUrl: string): Promise<string> {
    const privateSheetMessage =
      'This Google Sheet is not publicly readable. In Google Sheets choose Share, set General access to "Anyone with the link" (Viewer), then paste the link again.';
    let currentUrl = exportUrl;

    for (let redirect = 0; redirect <= GOOGLE_SHEETS_MAX_REDIRECTS; redirect += 1) {
      let response: Response;
      try {
        response = await fetch(currentUrl, {
          redirect: 'manual',
          signal: AbortSignal.timeout(GOOGLE_SHEETS_TIMEOUT_MS),
          headers: { Accept: 'text/csv' },
        });
      } catch (error) {
        const timedOut =
          error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
        throw new BadGatewayException(
          timedOut
            ? 'Google Sheets took too long to respond (10 seconds). Please try again.'
            : 'Could not reach Google Sheets. Please check the link and try again.',
        );
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location || !isAllowedGoogleRedirect(location)) {
          throw new BadRequestException(privateSheetMessage);
        }
        currentUrl = location;
        continue;
      }
      if (response.status === 401 || response.status === 403 || response.status === 404) {
        throw new BadRequestException(privateSheetMessage);
      }
      if (!response.ok) {
        throw new BadGatewayException(
          `Google Sheets returned an error (HTTP ${response.status}). Please try again.`,
        );
      }

      const body = await this.readBodyWithLimit(response, GOOGLE_SHEETS_MAX_BYTES);
      if (looksLikeHtmlLogin(response.headers.get('content-type'), body)) {
        throw new BadRequestException(privateSheetMessage);
      }
      return body;
    }
    throw new BadGatewayException('Google Sheets redirected too many times. Please try again.');
  }

  private async readBodyWithLimit(response: Response, maxBytes: number): Promise<string> {
    if (!response.body) return response.text();
    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new BadRequestException('This Google Sheet is too large. Maximum size is 10 MB.');
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks).toString('utf8');
  }

  /** POST /datasets/sample — bundled sample sales data, same pipeline. */
  async createFromSample(userId: string, workspaceId?: string, userEmail?: string, label?: string) {
    let rows: RawRow[];
    try {
      rows = parseDatasetFile(Buffer.from(loadSampleSalesCsv(), 'utf8'), 'sample-sales.csv');
    } catch (error) {
      throw new BadGatewayException(
        error instanceof Error ? error.message : 'The sample dataset could not be loaded.',
      );
    }
    return this.ingest(userId, {
      workspaceId,
      originalFileName: label || 'Sample sales dataset',
      fileType: 'sample',
      rows,
      source: 'sample',
      userEmail,
    });
  }

  /** POST /datasets/manual — hand-entered rows as a new dataset. */
  async createFromManual(
    userId: string,
    rows: ManualRowInput[],
    name?: string,
    workspaceId?: string,
    userEmail?: string,
  ) {
    let rawRows: RawRow[];
    try {
      rawRows = manualRowsToRawRows(rows);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'These manual rows are invalid.',
      );
    }
    return this.ingest(userId, {
      workspaceId,
      originalFileName: name?.trim() || 'Manual entry',
      fileType: 'manual',
      rows: rawRows,
      source: 'manual',
      userEmail,
    });
  }

  /**
   * POST /datasets/:id/manual-rows — append hand-entered rows to an owned
   * dataset. New rows are translated into the dataset's own column names
   * (via its stored mapping; fields the dataset never had get a new
   * canonical column), then the combined data is re-run through
   * processRows() so rowCount, mapping and qualitySummary stay truthful.
   * Existing records are not rewritten.
   */
  async appendManualRows(userId: string, datasetId: string, rows: ManualRowInput[], userEmail?: string) {
    const dataset = await this.getOwned(userId, datasetId);
    const existing = await this.recordsRepository.find({
      where: { datasetId },
      order: { rowIndex: 'ASC' },
    });
    let manualRaw: RawRow[];
    try {
      manualRaw = manualRowsToRawRows(rows);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'These manual rows are invalid.',
      );
    }

    const mapping: ColumnMapping = { ...(dataset.columnMapping ?? {}) };
    const columns = [
      ...(dataset.qualitySummary?.columns ?? Object.keys(existing[0]?.rawData ?? {})),
    ];
    for (const column of Object.values(mapping)) {
      if (column && !columns.includes(column)) columns.push(column);
    }
    // Fields present in manual rows but not mapped in this dataset yet.
    for (const field of Object.keys(MANUAL_COLUMNS) as Array<keyof typeof MANUAL_COLUMNS>) {
      if (!mapping[field as keyof ColumnMapping]) {
        let column = MANUAL_COLUMNS[field];
        if (columns.includes(column)) column = `${column}_manual`;
        mapping[field as keyof ColumnMapping] = column;
        columns.push(column);
      }
    }

    const existingRaw: RawRow[] = existing.map((record) => {
      const raw: RawRow = { ...record.rawData };
      for (const column of columns) if (!(column in raw)) raw[column] = null;
      return raw;
    });
    const appendedRaw: RawRow[] = manualRaw.map((manual) => {
      const raw: RawRow = {};
      for (const column of columns) raw[column] = null;
      for (const [field, manualColumn] of Object.entries(MANUAL_COLUMNS)) {
        const targetColumn = mapping[field as keyof ColumnMapping];
        if (targetColumn) raw[targetColumn] = manual[manualColumn] ?? null;
      }
      return raw;
    });

    let processed;
    try {
      processed = processRows([...existingRaw, ...appendedRaw], mapping);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Could not add these rows.',
      );
    }
    const newRecords = processed.records.slice(existing.length);

    const updated = await this.dataSource.transaction(async (manager) => {
      const entities = newRecords.map((record) =>
        manager.create(DataRecord, { ...record, datasetId: dataset.id }),
      );
      for (let index = 0; index < entities.length; index += 500) {
        await manager.save(DataRecord, entities.slice(index, index + 500));
      }
      dataset.rowCount = processed.records.length;
      dataset.columnMapping = processed.mapping;
      dataset.qualitySummary = processed.qualitySummary;
      return manager.save(Dataset, dataset);
    });

    await this.activity?.record({
      userId,
      userEmail,
      action: 'manual_rows_added',
      detail: `Added ${newRecords.length} manual row(s) to ${updated.originalFileName} (now ${updated.rowCount} rows).`,
    });

    return {
      dataset: updated,
      columns: processed.columns,
      mapping: processed.mapping,
      qualitySummary: processed.qualitySummary,
      preview: appendedRaw.slice(0, 10),
      appendedRows: newRecords.length,
    };
  }

  async listMine(userId: string, role?: string): Promise<Dataset[]> {
    const mine = await this.datasetsRepository.find({
      where: { ownerId: userId },
      order: { createdAt: 'DESC' },
    });
    // Viewer accounts are read-only and cannot upload, so a brand-new
    // viewer would otherwise see empty pages everywhere. Seed the bundled
    // sample dataset once (clearly labelled) so every read page — dashboard,
    // customers, anomalies, forecast, Decision Studio, reports — has real
    // readable data. All viewer write/generate/export blocks stay in place.
    if (mine.length === 0 && role === 'viewer') {
      try {
        const seeded = await this.createFromSample(userId, undefined, undefined, 'Sample sales dataset (read-only demo)');
        return [seeded.dataset];
      } catch {
        return mine;
      }
    }
    return mine;
  }

  async getOwned(userId: string, datasetId: string): Promise<Dataset> {
    const dataset = await this.datasetsRepository.findOne({
      where: { id: datasetId, ownerId: userId },
    });
    // Same response for "does not exist" and "belongs to someone else".
    if (!dataset) throw new NotFoundException('Dataset not found.');
    return dataset;
  }

  async getWithDateRange(userId: string, datasetId: string) {
    const dataset = await this.getOwned(userId, datasetId);
    const range = await this.recordsRepository
      .createQueryBuilder('record')
      .select('MIN(record.orderDate)', 'minDate')
      .addSelect('MAX(record.orderDate)', 'maxDate')
      .where('record.datasetId = :datasetId', { datasetId })
      .getRawOne<{ minDate: string | null; maxDate: string | null }>();
    return {
      ...dataset,
      dateRange: {
        start: range?.minDate ? String(range.minDate).slice(0, 10) : null,
        end: range?.maxDate ? String(range.maxDate).slice(0, 10) : null,
      },
    };
  }

  async preview(userId: string, datasetId: string, limit = 20) {
    const dataset = await this.getOwned(userId, datasetId);
    const records = await this.recordsRepository.find({
      where: { datasetId },
      order: { rowIndex: 'ASC' },
      take: Math.min(Math.max(limit, 1), 100),
    });
    return {
      dataset,
      columns: dataset.qualitySummary?.columns ?? Object.keys(records[0]?.rawData ?? {}),
      mapping: dataset.columnMapping,
      qualitySummary: dataset.qualitySummary,
      preview: records.map((record) => record.rawData),
    };
  }

  async remove(
    userId: string,
    datasetId: string,
    userEmail?: string,
  ): Promise<{ deleted: true; id: string }> {
    const dataset = await this.getOwned(userId, datasetId);
    await this.recordsRepository.delete({ datasetId });
    await this.datasetsRepository.delete({ id: datasetId, ownerId: userId });
    await this.activity?.record({
      userId,
      userEmail,
      action: 'dataset_deleted',
      detail: `Deleted dataset ${dataset.originalFileName} (${dataset.rowCount} rows).`,
    });
    return { deleted: true, id: datasetId };
  }

  /** Records for analytics, optionally filtered by order date (inclusive). */
  async getRecords(
    datasetId: string,
    startDate?: string,
    endDate?: string,
  ): Promise<DataRecord[]> {
    const query = this.recordsRepository
      .createQueryBuilder('record')
      .where('record.datasetId = :datasetId', { datasetId })
      .orderBy('record.orderDate', 'ASC')
      .addOrderBy('record.rowIndex', 'ASC');
    if (startDate) query.andWhere('record.orderDate >= :startDate', { startDate });
    if (endDate) query.andWhere('record.orderDate <= :endDate', { endDate });
    return query.getMany();
  }
}

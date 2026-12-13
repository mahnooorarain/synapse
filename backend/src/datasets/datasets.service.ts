import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { DataRecord } from './data-record.entity';
import { Dataset, DatasetStatus } from './dataset.entity';
import {
  ColumnMapping,
  parseDatasetFile,
  processRows,
} from './data-processing';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

@Injectable()
export class DatasetsService {
  constructor(
    @InjectRepository(Dataset)
    private readonly datasetsRepository: Repository<Dataset>,
    @InjectRepository(DataRecord)
    private readonly recordsRepository: Repository<DataRecord>,
    private readonly workspacesService: WorkspacesService,
    private readonly dataSource: DataSource,
  ) {}

  async upload(
    userId: string,
    file: Express.Multer.File | undefined,
    workspaceId?: string,
    mappingJson?: string,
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
        mappingOverride = JSON.parse(mappingJson) as ColumnMapping;
      } catch {
        throw new BadRequestException('Column mapping must be valid JSON.');
      }
    }

    const workspace = workspaceId
      ? await this.workspacesService.assertAccess(userId, workspaceId)
      : await this.workspacesService.ensureDefaultWorkspace(userId);

    // The original file is parsed from memory and never written to disk.
    // (Private Supabase Storage for originals is a later phase — see docs.)
    let processed;
    try {
      const rows = parseDatasetFile(file.buffer, file.originalname);
      processed = processRows(rows, mappingOverride);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Could not process this file.',
      );
    }

    const dataset = await this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(
        manager.create(Dataset, {
          workspaceId: workspace.id,
          ownerId: userId,
          originalFileName: file.originalname,
          fileType: extension,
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

    return {
      dataset,
      columns: processed.columns,
      mapping: processed.mapping,
      qualitySummary: processed.qualitySummary,
      preview: processed.preview,
    };
  }

  async listMine(userId: string): Promise<Dataset[]> {
    return this.datasetsRepository.find({
      where: { ownerId: userId },
      order: { createdAt: 'DESC' },
    });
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

  async remove(userId: string, datasetId: string): Promise<{ deleted: true; id: string }> {
    await this.getOwned(userId, datasetId);
    await this.recordsRepository.delete({ datasetId });
    await this.datasetsRepository.delete({ id: datasetId, ownerId: userId });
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

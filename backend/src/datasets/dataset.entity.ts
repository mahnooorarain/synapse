import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { ColumnMapping, QualitySummary } from './data-processing';

export enum DatasetStatus {
  READY = 'ready',
  FAILED = 'failed',
}

@Entity('datasets')
export class Dataset {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'workspace_id', type: 'uuid' })
  workspaceId!: string;

  @Index()
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  @Column({ name: 'original_file_name', type: 'varchar', length: 255 })
  originalFileName!: string;

  @Column({ name: 'file_type', type: 'varchar', length: 10 })
  fileType!: string;

  @Column({ name: 'row_count', type: 'int', default: 0 })
  rowCount!: number;

  @Column({ name: 'column_mapping', type: 'jsonb', default: {} })
  columnMapping!: ColumnMapping;

  @Column({ name: 'quality_summary', type: 'jsonb', nullable: true })
  qualitySummary!: QualitySummary | null;

  @Column({ type: 'varchar', length: 20, default: DatasetStatus.READY })
  status!: DatasetStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

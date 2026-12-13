import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('ai_conversations')
export class AIConversation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  @Index()
  @Column({ name: 'dataset_id', type: 'uuid' })
  datasetId!: string;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

@Entity('ai_messages')
@Index(['conversationId', 'createdAt'])
export class AIMessage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'conversation_id', type: 'uuid' })
  conversationId!: string;

  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  @Column({ type: 'varchar', length: 20 })
  role!: 'user' | 'assistant';

  @Column({ type: 'text' })
  content!: string;

  /** intent, evidence, chart, source (gemini|fallback), model */
  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

@Entity('forecasts')
@Index(['datasetId', 'createdAt'])
export class Forecast {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  @Index()
  @Column({ name: 'dataset_id', type: 'uuid' })
  datasetId!: string;

  @Column({ name: 'horizon_months', type: 'int' })
  horizonMonths!: number;

  @Column({ type: 'jsonb' })
  historical!: unknown[];

  @Column({ type: 'jsonb' })
  forecast!: unknown[];

  @Column({ type: 'jsonb' })
  model!: Record<string, unknown>;

  @Column({ type: 'text', nullable: true })
  warning!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

@Entity('anomalies')
@Index(['datasetId', 'severity'])
export class Anomaly {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  @Index()
  @Column({ name: 'dataset_id', type: 'uuid' })
  datasetId!: string;

  @Column({ type: 'varchar', length: 80 })
  metric!: string;

  @Column({ type: 'varchar', length: 20 })
  period!: string;

  @Column({ name: 'observed_value', type: 'double precision' })
  observedValue!: number;

  @Column({ name: 'expected_low', type: 'double precision' })
  expectedLow!: number;

  @Column({ name: 'expected_high', type: 'double precision' })
  expectedHigh!: number;

  @Column({ type: 'double precision' })
  baseline!: number;

  @Column({ type: 'varchar', length: 20 })
  severity!: string;

  @Column({ type: 'varchar', length: 60 })
  method!: string;

  @Column({ type: 'text' })
  explanation!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  product!: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  category!: string | null;

  @Column({ name: 'z_score', type: 'double precision', nullable: true })
  zScore!: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

@Entity('recommendations')
@Index(['datasetId', 'priority'])
export class Recommendation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  @Index()
  @Column({ name: 'dataset_id', type: 'uuid' })
  datasetId!: string;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'varchar', length: 20 })
  priority!: string;

  @Column({ name: 'supporting_metrics', type: 'jsonb' })
  supportingMetrics!: Record<string, unknown>;

  @Column({ name: 'suggested_action', type: 'text' })
  suggestedAction!: string;

  @Column({ type: 'varchar', length: 60 })
  category!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

export const REPORT_TYPES = [
  'executive',
  'sales',
  'revenue',
  'products',
  'forecast',
  'ai-insights',
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

@Entity('reports')
@Index(['ownerId', 'createdAt'])
export class Report {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  @Index()
  @Column({ name: 'dataset_id', type: 'uuid' })
  datasetId!: string;

  @Column({ type: 'varchar', length: 40 })
  type!: ReportType;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  /** Generated summary JSON (KPIs, series, tables, notes) for display/print. */
  @Column({ type: 'jsonb' })
  summary!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

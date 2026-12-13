import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Dataset } from './dataset.entity';

@Entity('data_records')
@Index(['datasetId', 'orderDate'])
export class DataRecord {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'dataset_id', type: 'uuid' })
  datasetId!: string;

  @ManyToOne(() => Dataset, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dataset_id' })
  dataset?: Dataset;

  @Column({ name: 'row_index', type: 'int' })
  rowIndex!: number;

  @Column({ name: 'raw_data', type: 'jsonb' })
  rawData!: Record<string, unknown>;

  @Column({ name: 'order_id', type: 'varchar', length: 120, nullable: true })
  orderId!: string | null;

  @Index()
  @Column({ name: 'order_date', type: 'date', nullable: true })
  orderDate!: string | null;

  @Index()
  @Column({ type: 'varchar', length: 255, nullable: true })
  product!: string | null;

  @Index()
  @Column({ type: 'varchar', length: 160, nullable: true })
  category!: string | null;

  @Column({ type: 'double precision', nullable: true })
  quantity!: number | null;

  @Column({ name: 'unit_price', type: 'double precision', nullable: true })
  unitPrice!: number | null;

  @Column({ type: 'double precision', nullable: true })
  revenue!: number | null;

  @Column({ type: 'double precision', nullable: true })
  cost!: number | null;

  @Column({ type: 'double precision', nullable: true })
  profit!: number | null;

  @Column({ name: 'customer_id', type: 'varchar', length: 120, nullable: true })
  customerId!: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  region!: string | null;

  @Column({ name: 'payment_status', type: 'varchar', length: 60, nullable: true })
  paymentStatus!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

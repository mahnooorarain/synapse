import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * One row per noteworthy action (login, dataset import, report export,
 * role change, ...). Read by admins via GET /activity.
 * userId/userEmail are plain columns (no foreign key) so history survives
 * even if the account is later removed.
 */
@Entity('activity_logs')
@Index(['createdAt'])
export class ActivityLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'varchar', length: 36, nullable: true })
  userId!: string | null;

  @Column({ name: 'user_email', type: 'varchar', length: 255, nullable: true })
  userEmail!: string | null;

  /** Machine-readable action, e.g. "login", "dataset_created", "role_changed". */
  @Column({ type: 'varchar', length: 64 })
  action!: string;

  /** Human-readable detail, e.g. 'Imported via upload: sales.csv (259 rows)'. */
  @Column({ type: 'text', nullable: true })
  detail!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

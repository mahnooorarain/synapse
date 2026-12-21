import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActivityLog } from './activity-log.entity';

export interface ActivityEntry {
  userId?: string | null;
  userEmail?: string | null;
  action: string;
  detail?: string | null;
}

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(
    @InjectRepository(ActivityLog)
    private readonly activityRepository: Repository<ActivityLog>,
  ) {}

  /**
   * Record an activity row. NEVER throws into the main flow: if the
   * activity table is missing (DATABASE_SYNCHRONIZE not run yet) or the
   * insert fails for any reason, the user's actual request still succeeds
   * and the failure is only logged.
   */
  async record(entry: ActivityEntry): Promise<void> {
    try {
      await this.activityRepository.save(
        this.activityRepository.create({
          userId: entry.userId ?? null,
          userEmail: entry.userEmail ?? null,
          action: entry.action.slice(0, 64),
          detail: entry.detail ? entry.detail.slice(0, 1000) : null,
        }),
      );
    } catch (error) {
      this.logger.warn(
        `Could not record activity "${entry.action}": ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /** Most recent entries first. Limit is clamped to 1..500. */
  async list(limit = 100): Promise<ActivityLog[]> {
    const take = Math.min(Math.max(Math.floor(limit) || 100, 1), 500);
    return this.activityRepository.find({
      order: { createdAt: 'DESC' },
      take,
    });
  }
}

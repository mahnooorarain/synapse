import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../users/user.entity';
import { ActivityService } from './activity.service';

/**
 * GET /api/activity?limit=100 — admin only.
 * Returns a plain array, most recent first:
 * [{ id, userId, userEmail, action, detail, createdAt }]
 * (Registered in AuthModule to avoid a circular module import.)
 */
@Controller('activity')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Get()
  @Roles(UserRole.ADMIN)
  list(@Query('limit') limit?: string) {
    return this.activityService.list(limit ? Number(limit) || 100 : 100);
  }
}

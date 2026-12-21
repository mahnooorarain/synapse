import {
  Body,
  Controller,
  Get,
  HttpCode,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ActivityService } from '../activity/activity.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from './user.entity';
import { UpdateRoleDto } from './dto/update-role.dto';
import { UsersService } from './users.service';

/**
 * User management + role bootstrap.
 * (Registered in AuthModule to avoid a circular module import, since
 * AuthModule already imports UsersModule.)
 *
 * - GET    /api/users                 admin only -> [{id,name,email,role,createdAt}]
 * - PATCH  /api/users/:id/role        admin only -> updated user
 * - GET    /api/users/admin-status    any authenticated -> {hasAdmin, myRole}
 * - POST   /api/users/me/claim-admin  any authenticated, only while no admin exists
 */
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    @Optional() private readonly activity?: ActivityService,
  ) {}

  @Get()
  @Roles(UserRole.ADMIN)
  list() {
    return this.usersService.listAll();
  }

  // Declared before :id routes so "admin-status"/"me" are never treated as ids.
  @Get('admin-status')
  adminStatus(@Req() request: AuthenticatedRequest) {
    return this.usersService.adminStatus(request.user!.id);
  }

  @Post('me/claim-admin')
  @HttpCode(200)
  async claimAdmin(@Req() request: AuthenticatedRequest) {
    const user = await this.usersService.claimAdmin(request.user!.id);
    await this.activity?.record({
      userId: user.id,
      userEmail: user.email,
      action: 'admin_claimed',
      detail: `${user.email} claimed the first admin role (no admin existed).`,
    });
    return user;
  }

  @Patch(':id/role')
  @Roles(UserRole.ADMIN)
  async updateRole(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
  ) {
    const { user, previousRole } = await this.usersService.changeRole(
      request.user!.id,
      id,
      dto.role,
    );
    await this.activity?.record({
      userId: request.user!.id,
      userEmail: request.user!.email,
      action: 'role_changed',
      detail: `Changed ${user.email} from ${previousRole} to ${user.role}.`,
    });
    return user;
  }
}

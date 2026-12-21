import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../../users/user.entity';
import { roleAllowed } from '../../users/role-rules';
import { UsersService } from '../../users/users.service';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { AuthenticatedRequest } from './jwt-auth.guard';

/**
 * Role authorization (Lab 09: Guards). Runs after JwtAuthGuard.
 *
 * The role is re-read from the database on every guarded request instead of
 * trusting the JWT claim, so an admin changing someone's role takes effect
 * immediately — the affected user does not need to log in again, and a
 * demoted admin loses admin access on their very next request. The fresh
 * role also replaces request.user.role for downstream handlers.
 *
 * Routes without @Roles(...) metadata are allowed for every authenticated
 * role (viewer read-only access works this way).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user?.id) {
      throw new UnauthorizedException('Please log in to continue.');
    }

    const freshUser = await this.usersService.findById(request.user.id);
    if (!freshUser) {
      throw new UnauthorizedException('Account not found. Please log in again.');
    }
    request.user = { id: freshUser.id, email: freshUser.email, role: freshUser.role };

    if (!roleAllowed(freshUser.role, requiredRoles ?? [])) {
      throw new ForbiddenException(
        `Your role (${freshUser.role}) does not allow this action. ` +
          `Required role: ${(requiredRoles ?? []).join(' or ')}.`,
      );
    }
    return true;
  }
}

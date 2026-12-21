import { SetMetadata } from '@nestjs/common';
import { UserRole } from '../../users/user.entity';

export const ROLES_KEY = 'roles';

/**
 * Restricts a route to the given roles, e.g. @Roles(UserRole.ADMIN).
 * Enforced by RolesGuard, which must run after JwtAuthGuard:
 *   @UseGuards(JwtAuthGuard, RolesGuard)
 * Routes without @Roles(...) stay open to every authenticated user
 * (admin, analyst and viewer) — that is how read-only GET endpoints work.
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

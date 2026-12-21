import { UserRole } from './user.entity';

/**
 * Pure role-policy helpers (no database, no Nest) so the rules can be
 * unit-tested directly in scripts/roles-smoke.ts and reused by services.
 *
 * Role matrix:
 * - admin:   everything, including user management and the activity log.
 * - analyst: create/import/delete own datasets, manual rows, AI ask,
 *            forecast/anomaly/recommendation generation, report
 *            generate/export, workspace create.
 * - viewer:  read-only — GET analytics, dataset list/detail/preview,
 *            report list/detail, forecast/anomaly/recommendation reads.
 *            No mutations, no AI ask, no generation, no export.
 */

/** True when `role` is allowed by a @Roles(...) list. Empty list = any authenticated role. */
export function roleAllowed(role: string | undefined, required: UserRole[]): boolean {
  if (!required || required.length === 0) return true;
  return !!role && required.includes(role as UserRole);
}

/**
 * Registration role resolution.
 * - The very first account ever created is forced to admin (bootstrap), so a
 *   fresh deployment always has an admin who can manage everyone else —
 *   whatever role the registration form asked for.
 * - After that, the role chosen at registration is honoured.
 * - No choice given defaults to analyst.
 */
export function resolveRegistrationRole(options: {
  requestedRole?: UserRole;
  existingUserCount: number;
}): UserRole {
  if (options.existingUserCount === 0) return UserRole.ADMIN;
  return options.requestedRole ?? UserRole.ANALYST;
}

/**
 * Returns a human-readable error message when a role change must be refused,
 * or null when it is allowed.
 * - Nobody may change their own role (prevents accidental self-lockout).
 * - The last remaining admin may not be demoted.
 */
export function roleChangeError(options: {
  actorId: string;
  targetId: string;
  targetRole: UserRole;
  newRole: UserRole;
  adminCount: number;
}): string | null {
  if (options.actorId === options.targetId) {
    return 'You cannot change your own role. Ask another admin to change it for you.';
  }
  if (
    options.targetRole === UserRole.ADMIN &&
    options.newRole !== UserRole.ADMIN &&
    options.adminCount <= 1
  ) {
    return 'Cannot demote the last admin. Promote another user to admin first.';
  }
  return null;
}

/** Claim-admin is only possible while no admin exists yet (one-time bootstrap). */
export function canClaimAdmin(hasAdmin: boolean): boolean {
  return !hasAdmin;
}

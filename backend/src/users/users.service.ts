import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { canClaimAdmin, roleChangeError } from './role-rules';
import { User, UserRole } from './user.entity';

export interface PublicUserRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export function toPublicUserRecord(user: User): PublicUserRecord {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { email } });
  }

  /** Login needs the hash, which is select:false by default, so ask for it explicitly. */
  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
  }

  findById(id: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { id } });
  }

  create(data: {
    name: string;
    email: string;
    passwordHash: string;
    role?: UserRole;
  }): Promise<User> {
    const user = this.usersRepository.create(data);
    return this.usersRepository.save(user);
  }

  count(): Promise<number> {
    return this.usersRepository.count();
  }

  countAdmins(): Promise<number> {
    return this.usersRepository.count({ where: { role: UserRole.ADMIN } });
  }

  async hasAdmin(): Promise<boolean> {
    return (await this.countAdmins()) > 0;
  }

  /** All users, oldest first — admin user-management list. */
  async listAll(): Promise<PublicUserRecord[]> {
    const users = await this.usersRepository.find({ order: { createdAt: 'ASC' } });
    return users.map(toPublicUserRecord);
  }

  async adminStatus(userId: string): Promise<{ hasAdmin: boolean; myRole: UserRole }> {
    const me = await this.findById(userId);
    if (!me) throw new NotFoundException('Account not found. Please log in again.');
    return { hasAdmin: await this.hasAdmin(), myRole: me.role };
  }

  /**
   * Admin changes another user's role. Refuses self-changes and demoting
   * the last admin (see role-rules.ts). The change applies immediately
   * because RolesGuard re-reads the role from the database per request.
   */
  async changeRole(
    actorId: string,
    targetId: string,
    newRole: UserRole,
  ): Promise<{ user: PublicUserRecord; previousRole: UserRole }> {
    const target = await this.findById(targetId);
    if (!target) throw new NotFoundException('User not found.');

    const error = roleChangeError({
      actorId,
      targetId,
      targetRole: target.role,
      newRole,
      adminCount: await this.countAdmins(),
    });
    if (error) {
      // Self-change is a permission problem (403); last-admin is a state
      // problem (400). Both carry a clear message for the UI.
      if (actorId === targetId) throw new ForbiddenException(error);
      throw new BadRequestException(error);
    }

    const previousRole = target.role;
    target.role = newRole;
    const saved = await this.usersRepository.save(target);
    return { user: toPublicUserRecord(saved), previousRole };
  }

  /**
   * One-time bootstrap: promote yourself to admin, but ONLY while no admin
   * exists at all. This lets the existing owner account (registered before
   * roles were enforced, so it is an analyst) become the first admin
   * without touching the database. Once any admin exists this always 403s.
   */
  async claimAdmin(userId: string): Promise<PublicUserRecord> {
    const me = await this.findById(userId);
    if (!me) throw new NotFoundException('Account not found. Please log in again.');
    if (!canClaimAdmin(await this.hasAdmin())) {
      throw new ForbiddenException(
        'An admin already exists, so admin access can no longer be claimed. Ask an admin to change your role.',
      );
    }
    me.role = UserRole.ADMIN;
    const saved = await this.usersRepository.save(me);
    return toPublicUserRecord(saved);
  }
}

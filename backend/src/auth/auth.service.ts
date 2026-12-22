import {
  ConflictException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { ActivityService } from '../activity/activity.service';
import { resolveRegistrationRole } from '../users/role-rules';
import { UsersService } from '../users/users.service';
import { User } from '../users/user.entity';
import { randomBytes } from 'crypto';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: Date;
}

export interface AuthResponse {
  accessToken: string;
  user: PublicUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    @Optional() private readonly activity?: ActivityService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) {
      throw new ConflictException('An account with this email already exists.');
    }

    // Role policy (see users/role-rules.ts): the chosen role is honoured,
    // defaulting to analyst — except the very first account ever created,
    // which is forced to admin so a fresh deployment always has one.
    const role = resolveRegistrationRole({
      requestedRole: dto.role,
      existingUserCount: await this.usersService.count(),
    });

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.usersService.create({
      name: dto.name,
      email: dto.email,
      passwordHash,
      role,
    });
    await this.activity?.record({
      userId: user.id,
      userEmail: user.email,
      action: 'register',
      detail: `Registered with role ${user.role}.`,
    });
    return this.buildAuthResponse(user);
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.usersService.findByEmailWithPassword(dto.email);
    // Same message either way so we don't reveal whether the email exists.
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    await this.activity?.record({
      userId: user.id,
      userEmail: user.email,
      action: 'login',
      detail: `Logged in (role ${user.role}).`,
    });
    return this.buildAuthResponse(user);
  }

  /**
   * OAuth sign-in (Google/GitHub, verified email from the provider).
   * Existing account with that email is signed in; otherwise a new
   * analyst account is created (first-ever account becomes admin, same
   * bootstrap rule as registration). The password hash is random and
   * unusable, so OAuth accounts cannot be entered with a guessed password.
   */
  async loginWithOAuthProfile(profile: {
    email: string;
    name: string;
    provider: 'google' | 'github';
  }): Promise<AuthResponse> {
    const email = profile.email.trim().toLowerCase();
    let user = await this.usersService.findByEmail(email);
    let action = 'login';
    if (!user) {
      const role = resolveRegistrationRole({
        existingUserCount: await this.usersService.count(),
      });
      user = await this.usersService.create({
        name: profile.name.trim().slice(0, 120) || email.split('@')[0],
        email,
        passwordHash: await bcrypt.hash(randomBytes(32).toString('hex'), 12),
        role,
      });
      action = 'register';
    }
    await this.activity?.record({
      userId: user.id,
      userEmail: user.email,
      action,
      detail: `${action === 'register' ? 'Registered' : 'Logged in'} with ${profile.provider} (role ${user.role}).`,
    });
    return this.buildAuthResponse(user);
  }

  async getProfile(userId: string): Promise<PublicUser> {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException('Account not found. Please log in again.');
    }
    return this.toPublicUser(user);
  }

  private async buildAuthResponse(user: User): Promise<AuthResponse> {
    // The token carries the role as a convenience for the frontend, but
    // RolesGuard re-reads the current role from the database on every
    // guarded request, so role changes apply without re-login.
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    return { accessToken, user: this.toPublicUser(user) };
  }

  private toPublicUser(user: User): PublicUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };
  }
}

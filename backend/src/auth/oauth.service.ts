import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { AuthResponse, AuthService } from './auth.service';

export type OAuthProvider = 'google' | 'github';

interface OAuthProfile {
  email: string;
  name: string;
}

/**
 * Real OAuth 2.0 authorization-code flow for Google and GitHub, using only
 * the built-in fetch (no new dependencies). A provider works only when its
 * client id/secret are present in backend/.env; otherwise the status
 * endpoint reports it unconfigured and the frontend disables the button
 * honestly instead of faking a login.
 *
 * Required env (backend/.env only, never frontend/chat/GitHub):
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
 *   GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET
 *   OAUTH_REDIRECT_BASE  e.g. http://localhost:3000/api/auth/oauth
 *   FRONTEND_URL         e.g. http://localhost:5173
 * Registered redirect URIs must be:
 *   <OAUTH_REDIRECT_BASE>/google/callback
 *   <OAUTH_REDIRECT_BASE>/github/callback
 */
@Injectable()
export class OAuthService {
  constructor(
    private readonly config: ConfigService,
    private readonly authService: AuthService,
  ) {}

  providers(): { google: boolean; github: boolean } {
    return {
      google: Boolean(this.clientId('google') && this.clientSecret('google')),
      github: Boolean(this.clientId('github') && this.clientSecret('github')),
    };
  }

  isConfigured(provider: OAuthProvider): boolean {
    return this.providers()[provider];
  }

  frontendUrl(): string {
    return (this.config.get<string>('FRONTEND_URL') || 'http://localhost:5173').replace(/\/+$/, '');
  }

  private clientId(provider: OAuthProvider): string | undefined {
    return this.config.get<string>(provider === 'google' ? 'GOOGLE_CLIENT_ID' : 'GITHUB_CLIENT_ID');
  }

  private clientSecret(provider: OAuthProvider): string | undefined {
    return this.config.get<string>(
      provider === 'google' ? 'GOOGLE_CLIENT_SECRET' : 'GITHUB_CLIENT_SECRET',
    );
  }

  private redirectUri(provider: OAuthProvider): string {
    const base = (
      this.config.get<string>('OAUTH_REDIRECT_BASE') || 'http://localhost:3000/api/auth/oauth'
    ).replace(/\/+$/, '');
    return `${base}/${provider}/callback`;
  }

  /** Signed, expiring state (CSRF protection) — no server session needed. */
  private makeState(provider: OAuthProvider): string {
    const nonce = randomBytes(16).toString('hex');
    const issued = Date.now().toString(36);
    const payload = `${provider}.${nonce}.${issued}`;
    const signature = this.sign(payload);
    return `${payload}.${signature}`;
  }

  private verifyState(provider: OAuthProvider, state: string | undefined): void {
    if (!state) throw new BadRequestException('Missing OAuth state. Please try signing in again.');
    const parts = state.split('.');
    if (parts.length !== 4 || parts[0] !== provider) {
      throw new BadRequestException('Invalid OAuth state. Please try signing in again.');
    }
    const payload = parts.slice(0, 3).join('.');
    const expected = Buffer.from(this.sign(payload));
    const given = Buffer.from(parts[3]);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      throw new BadRequestException('Invalid OAuth state. Please try signing in again.');
    }
    const issued = parseInt(parts[2], 36);
    if (!Number.isFinite(issued) || Date.now() - issued > 10 * 60 * 1000) {
      throw new BadRequestException('OAuth sign-in expired. Please try again.');
    }
  }

  private sign(payload: string): string {
    const secret = this.config.get<string>('JWT_SECRET') || 'synapse-oauth-state';
    return createHmac('sha256', secret).update(payload).digest('hex').slice(0, 32);
  }

  authorizationUrl(provider: OAuthProvider): string {
    if (!this.isConfigured(provider)) {
      throw new ServiceUnavailableException(
        `${provider === 'google' ? 'Google' : 'GitHub'} sign-in is not set up yet. ` +
          'Add the client id and secret to backend/.env (see docs/OAUTH-SETUP.md).',
      );
    }
    const params = new URLSearchParams({
      client_id: this.clientId(provider)!,
      redirect_uri: this.redirectUri(provider),
      response_type: 'code',
      state: this.makeState(provider),
    });
    if (provider === 'google') {
      params.set('scope', 'openid email profile');
      params.set('access_type', 'online');
      params.set('prompt', 'select_account');
      return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    }
    params.set('scope', 'read:user user:email');
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  async handleCallback(
    provider: OAuthProvider,
    code: string | undefined,
    state: string | undefined,
  ): Promise<AuthResponse> {
    this.verifyState(provider, state);
    if (!code) throw new BadRequestException('Missing authorization code from provider.');
    if (!this.isConfigured(provider)) {
      throw new ServiceUnavailableException('This sign-in provider is not set up yet.');
    }
    const profile =
      provider === 'google'
        ? await this.googleProfile(code)
        : await this.githubProfile(code);
    return this.authService.loginWithOAuthProfile({ ...profile, provider });
  }

  private async googleProfile(code: string): Promise<OAuthProfile> {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: this.clientId('google')!,
        client_secret: this.clientSecret('google')!,
        redirect_uri: this.redirectUri('google'),
        grant_type: 'authorization_code',
      }),
    });
    const token = (await tokenResponse.json().catch(() => ({}))) as { access_token?: string };
    if (!tokenResponse.ok || !token.access_token) {
      throw new UnauthorizedException('Google sign-in failed. Please try again.');
    }
    const userResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    const user = (await userResponse.json().catch(() => ({}))) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
    };
    if (!userResponse.ok || !user.email || user.email_verified === false) {
      throw new UnauthorizedException('Google did not return a verified email address.');
    }
    return { email: user.email.toLowerCase(), name: user.name || user.email.split('@')[0] };
  }

  private async githubProfile(code: string): Promise<OAuthProfile> {
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        code,
        client_id: this.clientId('github'),
        client_secret: this.clientSecret('github'),
        redirect_uri: this.redirectUri('github'),
      }),
    });
    const token = (await tokenResponse.json().catch(() => ({}))) as { access_token?: string };
    if (!tokenResponse.ok || !token.access_token) {
      throw new UnauthorizedException('GitHub sign-in failed. Please try again.');
    }
    const headers = {
      Authorization: `Bearer ${token.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'SYNAPSE',
    };
    const userResponse = await fetch('https://api.github.com/user', { headers });
    const user = (await userResponse.json().catch(() => ({}))) as {
      email?: string | null;
      name?: string | null;
      login?: string;
    };
    let email = user.email || undefined;
    if (!email) {
      const emailsResponse = await fetch('https://api.github.com/user/emails', { headers });
      const emails = (await emailsResponse.json().catch(() => [])) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      email =
        emails.find((entry) => entry.primary && entry.verified)?.email ||
        emails.find((entry) => entry.verified)?.email;
    }
    if (!userResponse.ok || !email) {
      throw new UnauthorizedException('GitHub did not return a verified email address.');
    }
    return {
      email: email.toLowerCase(),
      name: user.name || user.login || email.split('@')[0],
    };
  }
}

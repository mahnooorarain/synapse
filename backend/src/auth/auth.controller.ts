import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { OAuthProvider, OAuthService } from './oauth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuthenticatedRequest, JwtAuthGuard } from './guards/jwt-auth.guard';

function parseProvider(value: string): OAuthProvider {
  if (value === 'google' || value === 'github') return value;
  throw new BadRequestException('Unknown sign-in provider.');
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly oauthService: OAuthService,
  ) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() request: AuthenticatedRequest) {
    return this.authService.getProfile(request.user!.id);
  }

  /** Which OAuth providers are configured (client id/secret present). */
  @Get('oauth/providers')
  oauthProviders() {
    return this.oauthService.providers();
  }

  /** Start OAuth: redirect the browser to Google/GitHub consent. */
  @Get('oauth/:provider')
  oauthStart(@Param('provider') provider: string, @Res() response: Response) {
    const url = this.oauthService.authorizationUrl(parseProvider(provider));
    response.redirect(url);
  }

  /**
   * OAuth callback: exchange the code, find/create the user, then hand the
   * same JWT the email login issues to the frontend callback page.
   */
  @Get('oauth/:provider/callback')
  async oauthCallback(
    @Param('provider') provider: string,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() response: Response,
  ) {
    const frontend = this.oauthService.frontendUrl();
    try {
      if (error) throw new BadRequestException('Sign-in was cancelled at the provider.');
      const { accessToken } = await this.oauthService.handleCallback(
        parseProvider(provider),
        code,
        state,
      );
      response.redirect(`${frontend}/auth/callback?token=${encodeURIComponent(accessToken)}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'OAuth sign-in failed.';
      response.redirect(`${frontend}/auth/callback?error=${encodeURIComponent(message)}`);
    }
  }
}

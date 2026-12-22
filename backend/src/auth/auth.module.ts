import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ActivityController } from '../activity/activity.controller';
import { UsersController } from '../users/users.controller';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OAuthService } from './oauth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';

@Module({
  imports: [
    UsersModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        // e.g. "7d", "24h" — validated by the JWT library at sign time.
        signOptions: {
          expiresIn: config.get<string>('JWT_EXPIRES_IN', '7d') as `${number}d`,
        },
      }),
    }),
  ],
  // UsersController and ActivityController are registered here (rather than
  // in UsersModule/ActivityModule) because their guards need JwtService +
  // UsersService, and AuthModule already imports UsersModule — registering
  // them in their own modules would create a circular module import.
  controllers: [AuthController, UsersController, ActivityController],
  providers: [AuthService, OAuthService, JwtAuthGuard, RolesGuard],
  // UsersModule is re-exported because RolesGuard (instantiated in each
  // consuming module via @UseGuards) depends on UsersService.
  exports: [JwtAuthGuard, RolesGuard, JwtModule, UsersModule],
})
export class AuthModule {}

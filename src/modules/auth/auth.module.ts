import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { Env } from '../../config/env.validation.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { OAuthModule } from '../../infra/oauth/oauth.module.js';
import { DevicesModule } from '../devices/devices.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthMailService } from './auth-mail.service.js';
import { AuthProvidersController } from './auth-providers.controller.js';
import { AuthProvidersService } from './auth-providers.service.js';
import { AuthController } from './auth.controller.js';
import { AuthRepository } from './auth.repository.js';
import { AuthService } from './auth.service.js';
import { LoginAttemptLimiter } from './login-attempt.limiter.js';
import { PasswordHasher } from './password-hasher.js';
import { TokenService } from './token.service.js';

/**
 * 인증·회원 모듈. JwtService와 UsersService(가드가 사용자 상태를 조회)를 전역으로 제공해
 * 어느 모듈에서든 @UseGuards(JwtAuthGuard, RolesGuard) · @UseGuards(OptionalJwtAuthGuard)를 쓸 수 있게 한다.
 */
@Global()
@Module({
  imports: [
    UsersModule,
    DevicesModule,
    OAuthModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_ACCESS_SECRET', { infer: true }),
        signOptions: { expiresIn: config.get('JWT_ACCESS_EXPIRES_IN', { infer: true }) },
      }),
    }),
  ],
  controllers: [AuthController, AuthProvidersController],
  providers: [
    AuthService,
    AuthProvidersService,
    AuthRepository,
    TokenService,
    PasswordHasher,
    LoginAttemptLimiter,
    AuthMailService,
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    RolesGuard,
  ],
  exports: [JwtModule, UsersModule, JwtAuthGuard, OptionalJwtAuthGuard, RolesGuard],
})
export class AuthModule {}

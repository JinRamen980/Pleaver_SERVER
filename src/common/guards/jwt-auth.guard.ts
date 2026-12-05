import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService, TokenExpiredError } from '@nestjs/jwt';
import type { Request } from 'express';
import { UsersService } from '../../modules/users/users.service.js';
import { ALLOW_WITHOUT_ONBOARDING } from '../decorators/allow-without-onboarding.decorator.js';
import { AppException } from '../exceptions/app.exception.js';
import { ErrorCode } from '../exceptions/error-code.js';
import type { AccessTokenPayload } from '../types/auth-user.js';

/**
 * `Authorization: Bearer {accessToken}`을 검증하고 request.user를 채운다.
 * 요청마다 사용자를 조회해 탈퇴·정지·역할 변경을 바로 반영하고,
 * 가입 정보 입력 전이면 @AllowWithoutOnboarding()이 없는 API를 403 ONBOARDING_REQUIRED로 막는다.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly usersService: UsersService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = this.extractToken(request);
    if (!token) throw new AppException(ErrorCode.UNAUTHORIZED);

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token);
    } catch (error) {
      if (error instanceof TokenExpiredError) throw new AppException(ErrorCode.TOKEN_EXPIRED);
      throw new AppException(ErrorCode.UNAUTHORIZED);
    }

    const state = await this.usersService.getAuthState(payload.sub);
    if (!state?.active) throw new AppException(ErrorCode.UNAUTHORIZED);
    if (state.suspended) throw new AppException(ErrorCode.ACCOUNT_SUSPENDED);

    request.user = { id: state.id, role: state.role, sessionId: payload.sid };

    const allowWithoutOnboarding = this.reflector.getAllAndOverride<boolean | undefined>(
      ALLOW_WITHOUT_ONBOARDING,
      [context.getHandler(), context.getClass()],
    );
    if (!state.onboarded && !allowWithoutOnboarding) {
      throw new AppException(ErrorCode.ONBOARDING_REQUIRED);
    }
    return true;
  }

  private extractToken(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}

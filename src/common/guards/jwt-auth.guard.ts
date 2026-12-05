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
 * 요청마다 사용자와 토큰의 세션(sid)을 함께 조회해 탈퇴·정지·역할 변경·세션 폐기(로그아웃 ·
 * 재사용 탐지 · 비밀번호 재설정 · 탈퇴)를 Access Token 만료를 기다리지 않고 바로 반영하고,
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

    if (!payload.sid) throw new AppException(ErrorCode.UNAUTHORIZED);
    const state = await this.usersService.getAuthState(payload.sub, new Date(), payload.sid);
    if (!state?.active || !state.sessionActive) throw new AppException(ErrorCode.UNAUTHORIZED);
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

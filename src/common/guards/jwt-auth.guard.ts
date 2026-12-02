import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService, TokenExpiredError } from '@nestjs/jwt';
import type { Request } from 'express';
import { AppException } from '../exceptions/app.exception.js';
import { ErrorCode } from '../exceptions/error-code.js';
import type { AccessTokenPayload } from '../types/auth-user.js';

/** `Authorization: Bearer {accessToken}`을 검증하고 request.user를 채운다. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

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

    // TODO: users 모듈이 생기면 여기서 사용자를 조회해 탈퇴·정지·역할 변경을 즉시 반영한다.
    request.user = { id: payload.sub, role: payload.role };
    return true;
  }

  private extractToken(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}

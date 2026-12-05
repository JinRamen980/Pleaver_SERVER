import { ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from './jwt-auth.guard.js';

/**
 * 로그인 없이도 열리는 공개 API용. Authorization 헤더가 없으면 비로그인으로 통과시키고,
 * 있으면 JwtAuthGuard와 똑같이 검증해 request.user를 채운다 (잘못된·만료된 토큰은 그대로 401).
 * 핸들러에서는 @OptionalUser()로 사용자를 꺼낸다.
 */
@Injectable()
export class OptionalJwtAuthGuard extends JwtAuthGuard {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.headers.authorization) return true;
    return super.canActivate(context);
  }
}

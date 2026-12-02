import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { AppException } from '../exceptions/app.exception.js';
import { ErrorCode } from '../exceptions/error-code.js';
import type { AuthUser } from '../types/auth-user.js';

/** JwtAuthGuard가 검증한 사용자. 요청 body의 userId는 믿지 않는다. */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const request = ctx.switchToHttp().getRequest<Request>();
  if (!request.user) throw new AppException(ErrorCode.UNAUTHORIZED);
  return request.user;
});

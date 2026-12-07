import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import type { Request, Response } from 'express';
import { AppException, type ErrorResponseBody } from '../exceptions/app.exception.js';
import type { DiscordService } from '../../infra/discord/discord.service.js';
import { ErrorCode, type ErrorDefinition } from '../exceptions/error-code.js';

const STATUS_TO_ERROR: Partial<Record<number, ErrorDefinition>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.INVALID_INPUT,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCode.NOT_FOUND,
  [HttpStatus.CONFLICT]: ErrorCode.CONFLICT,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.TOO_MANY_REQUESTS,
};

/**
 * 모든 HTTP 에러를 `{ code, message }` 형식으로 변환한다.
 * 예상 못 한 에러는 500 + Sentry · Discord 전송, 스택·SQL 같은 내부 정보는 응답에 넣지 않는다.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly discord?: DiscordService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const { status, body } = this.toResponse(exception);

    if (status >= 500) {
      this.logger.error(`${request.method} ${request.originalUrl} → ${status}`, {
        requestId: request.requestId,
        error: exception instanceof Error ? exception.stack : String(exception),
      });
      Sentry.captureException(exception);
      this.discord?.notifyServerError({
        method: request.method,
        path: request.path, // 쿼리스트링 제외 (토큰 등 노출 방지)
        status,
        requestId: request.requestId,
        error: exception,
      });
    }

    response.status(status).json(body);
  }

  private toResponse(exception: unknown): { status: number; body: ErrorResponseBody } {
    if (exception instanceof AppException) {
      return { status: exception.getStatus(), body: exception.getResponse() as ErrorResponseBody };
    }

    if (exception instanceof HttpException && exception.getStatus() < 500) {
      const status = exception.getStatus();
      const error = STATUS_TO_ERROR[status] ?? ErrorCode.INVALID_INPUT;
      return { status, body: { code: error.code, message: error.message } };
    }

    const error = ErrorCode.INTERNAL_ERROR;
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
}

import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

/** HTTP 요청 한 줄 로그 (requestId · 상태 · 소요 시간). body·헤더는 남기지 않는다. */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const startedAt = performance.now();

    return next.handle().pipe(
      tap(() => {
        const response = http.getResponse<Response>();
        this.logger.log(`${request.method} ${request.originalUrl} ${response.statusCode}`, {
          requestId: request.requestId,
          durationMs: Math.round(performance.now() - startedAt),
        });
      }),
    );
  }
}

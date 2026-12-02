import { HttpException } from '@nestjs/common';
import type { ErrorDefinition } from './error-code.js';

export interface ErrorResponseBody {
  code: string;
  message: string;
}

/** 서비스에서 던지는 유일한 예외. 전역 필터가 `{ code, message }`로 변환한다. */
export class AppException extends HttpException {
  constructor(
    readonly error: ErrorDefinition,
    message?: string,
  ) {
    super(
      { code: error.code, message: message ?? error.message } satisfies ErrorResponseBody,
      error.status,
    );
  }
}

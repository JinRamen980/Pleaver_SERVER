import { HttpStatus } from '@nestjs/common';

interface ErrorSpec {
  status: HttpStatus;
  message: string;
  /** 응답 code를 키와 다르게 써야 할 때 (같은 code가 상태 코드만 다르게 쓰이는 경우) */
  code?: string;
}

type ErrorCodes<T extends Record<string, ErrorSpec>> = {
  readonly [K in keyof T]: Omit<T[K], 'code'> & {
    code: T[K] extends { code: infer C extends string } ? C : K;
  };
};

const defineErrorCodes = <const T extends Record<string, ErrorSpec>>(specs: T) =>
  Object.fromEntries(
    Object.entries(specs).map(([key, spec]) => [key, { ...spec, code: spec.code ?? key }]),
  ) as ErrorCodes<T>;

/**
 * 에러 코드는 이 파일 한 곳에서만 관리한다 (상태 코드 · 메시지 함께).
 * 사용: throw new AppException(ErrorCode.NOT_FOUND);
 */
export const ErrorCode = defineErrorCodes({
  // ── 공통 ──────────────────────────────────────
  INVALID_INPUT: { status: HttpStatus.BAD_REQUEST, message: '요청 값이 올바르지 않습니다.' },
  UNAUTHORIZED: { status: HttpStatus.UNAUTHORIZED, message: '로그인이 필요합니다.' },
  TOKEN_EXPIRED: { status: HttpStatus.UNAUTHORIZED, message: '토큰이 만료되었습니다.' },
  FORBIDDEN: { status: HttpStatus.FORBIDDEN, message: '권한이 없습니다.' },
  SUBSCRIPTION_REQUIRED: {
    status: HttpStatus.FORBIDDEN,
    message: '정기 후원 중인 후원자만 이용할 수 있습니다.',
  },
  NOT_FOUND: { status: HttpStatus.NOT_FOUND, message: '대상을 찾을 수 없습니다.' },
  CONFLICT: { status: HttpStatus.CONFLICT, message: '이미 처리되었거나 상태가 충돌합니다.' },
  TOO_MANY_REQUESTS: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
  },
  INTERNAL_ERROR: {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    message: '서버 오류가 발생했습니다.',
  },

  // ── 도메인별 에러는 아래에 분류별로 추가 ──────
});

export type ErrorDefinition = (typeof ErrorCode)[keyof typeof ErrorCode];

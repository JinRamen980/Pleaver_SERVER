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

  // ── 인증 ──────────────────────────────────────
  INVALID_PROVIDER_TOKEN: {
    status: HttpStatus.UNAUTHORIZED,
    message: '소셜 로그인 정보를 확인할 수 없습니다.',
  },
  OAUTH_PROVIDER_UNAVAILABLE: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: '지금은 이 로그인 수단을 사용할 수 없습니다.',
  },
  EMAIL_LINKED_OTHER_PROVIDER: {
    status: HttpStatus.CONFLICT,
    message: '같은 이메일로 가입된 계정이 있습니다. 기존 계정으로 로그인한 뒤 연결해 주세요.',
  },
  EMAIL_ALREADY_EXISTS: { status: HttpStatus.CONFLICT, message: '이미 가입된 이메일입니다.' },
  WEAK_PASSWORD: {
    status: HttpStatus.BAD_REQUEST,
    message: '비밀번호는 8자 이상, 영문·숫자·특수문자를 모두 포함해야 합니다.',
  },
  INVALID_TOKEN: { status: HttpStatus.BAD_REQUEST, message: '잘못된 링크입니다.' },
  LINK_TOKEN_EXPIRED: {
    status: HttpStatus.GONE,
    message: '링크가 만료되었습니다. 다시 요청해 주세요.',
    code: 'TOKEN_EXPIRED',
  },
  INVALID_CREDENTIALS: {
    status: HttpStatus.UNAUTHORIZED,
    message: '이메일 또는 비밀번호가 일치하지 않습니다.',
  },
  EMAIL_NOT_VERIFIED: { status: HttpStatus.FORBIDDEN, message: '이메일 인증을 완료해 주세요.' },
  TOO_MANY_ATTEMPTS: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    message: '로그인 시도가 너무 많습니다. 10분 후 다시 시도해 주세요.',
  },
  INVALID_REFRESH_TOKEN: {
    status: HttpStatus.UNAUTHORIZED,
    message: '다시 로그인해 주세요.',
  },
  REFRESH_TOKEN_REUSED: {
    status: HttpStatus.UNAUTHORIZED,
    message: '보안을 위해 모든 기기에서 로그아웃되었습니다. 다시 로그인해 주세요.',
  },
  ONBOARDING_REQUIRED: { status: HttpStatus.FORBIDDEN, message: '가입 정보를 먼저 입력해 주세요.' },
  ACCOUNT_SUSPENDED: { status: HttpStatus.FORBIDDEN, message: '이용이 정지된 계정입니다.' },
  PROVIDER_ALREADY_LINKED: {
    status: HttpStatus.CONFLICT,
    message: '이미 다른 계정에 연결된 로그인 수단입니다.',
  },
  LAST_PROVIDER: {
    status: HttpStatus.BAD_REQUEST,
    message: '마지막 로그인 수단은 해제할 수 없습니다.',
  },

  // ── 회원 ──────────────────────────────────────
  USER_NOT_FOUND: { status: HttpStatus.NOT_FOUND, message: '사용자를 찾을 수 없습니다.' },
  ALREADY_ONBOARDED: { status: HttpStatus.CONFLICT, message: '이미 가입 정보를 입력했습니다.' },
  NICKNAME_TAKEN: { status: HttpStatus.CONFLICT, message: '이미 사용 중인 닉네임입니다.' },
  INVALID_NICKNAME: {
    status: HttpStatus.BAD_REQUEST,
    message: '닉네임은 2~12자이며 사용할 수 없는 단어를 포함할 수 없습니다.',
  },
  UNDER_AGE_14: { status: HttpStatus.FORBIDDEN, message: '만 14세 미만은 가입할 수 없습니다.' },
  REQUIRED_AGREEMENT: { status: HttpStatus.BAD_REQUEST, message: '필수 약관에 동의해 주세요.' },
  NICKNAME_CHANGE_LIMIT: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    message: '닉네임은 30일에 한 번만 변경할 수 있습니다.',
  },
  BIO_TOO_LONG: {
    status: HttpStatus.BAD_REQUEST,
    message: '한 줄 소개는 50자까지 쓸 수 있습니다.',
  },
  UNSETTLED_REVENUE: {
    status: HttpStatus.CONFLICT,
    message: '지급되지 않은 정산금이 있어 탈퇴할 수 없습니다.',
  },

  // ── 보호소 ────────────────────────────────────
  SHELTER_NOT_FOUND: { status: HttpStatus.NOT_FOUND, message: '보호소를 찾을 수 없습니다.' },
  SHELTER_SUSPENDED: {
    status: HttpStatus.FORBIDDEN,
    message: '운영이 정지된 보호소입니다. 고객센터로 문의해 주세요.',
  },

  // ── 보호소 입점 ───────────────────────────────
  APPLICATION_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: '입점 신청을 찾을 수 없습니다.',
  },
  APPLICATION_IN_PROGRESS: {
    status: HttpStatus.CONFLICT,
    message: '진행 중인 입점 신청이 있습니다.',
  },
  ALREADY_SHELTER: { status: HttpStatus.CONFLICT, message: '이미 보호소 계정입니다.' },
  DOCUMENT_REQUIRED: {
    status: HttpStatus.BAD_REQUEST,
    message: '기관 증빙 서류(동물보호센터 지정서 또는 사업자등록증·고유번호증)를 첨부해 주세요.',
  },
  NOT_EDITABLE: {
    status: HttpStatus.CONFLICT,
    message: '보완 요청 상태일 때만 수정할 수 있습니다.',
  },
  INVALID_APPLICATION_STATUS: {
    status: HttpStatus.CONFLICT,
    message: '현재 신청 상태에서는 할 수 없는 처리입니다.',
  },
  REASON_REQUIRED: {
    status: HttpStatus.BAD_REQUEST,
    message: '반려·보완 요청 사유를 입력해 주세요.',
  },

  // ── 본인인증 ──────────────────────────────────
  IDENTITY_NOT_VERIFIED: {
    status: HttpStatus.FORBIDDEN,
    message: '휴대폰 본인인증을 먼저 완료해 주세요.',
  },
  IDENTITY_VERIFICATION_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: '본인인증 내역을 찾을 수 없습니다.',
  },
  IDENTITY_VERIFICATION_FAILED: {
    status: HttpStatus.BAD_REQUEST,
    message: '본인인증이 완료되지 않았습니다. 다시 인증해 주세요.',
  },
  IDENTITY_VERIFICATION_IN_USE: {
    status: HttpStatus.CONFLICT,
    message: '다른 계정에서 사용한 본인인증입니다.',
  },

  // ── 외부 연동 ─────────────────────────────────
  PORTONE_UNAVAILABLE: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: '지금은 본인인증·결제 서비스를 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.',
  },

  // ── 보호 동물 ─────────────────────────────────
  ANIMAL_NOT_FOUND: { status: HttpStatus.NOT_FOUND, message: '보호 동물을 찾을 수 없습니다.' },

  // ── 커뮤니티 ──────────────────────────────────
  FORBIDDEN_WORD: {
    status: HttpStatus.BAD_REQUEST,
    message: '사용할 수 없는 단어가 포함되어 있습니다.',
  },
  SUSPENDED: { status: HttpStatus.FORBIDDEN, message: '커뮤니티 이용이 제한된 상태입니다.' },
  CANNOT_FOLLOW_SELF: {
    status: HttpStatus.BAD_REQUEST,
    message: '자기 자신은 팔로우할 수 없습니다.',
  },
  BLOCKED: { status: HttpStatus.FORBIDDEN, message: '차단 관계인 사용자입니다.' },

  // ── 미디어 ────────────────────────────────────
  MEDIA_NOT_FOUND: { status: HttpStatus.NOT_FOUND, message: '파일을 찾을 수 없습니다.' },
  FILE_TOO_LARGE: {
    status: HttpStatus.BAD_REQUEST,
    message: '파일 크기가 허용 범위를 넘었습니다.',
  },
  UNSUPPORTED_TYPE: { status: HttpStatus.BAD_REQUEST, message: '허용되지 않는 파일 형식입니다.' },
  STORAGE_UNAVAILABLE: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: '지금은 파일을 업로드할 수 없습니다.',
  },
});

export type ErrorDefinition = (typeof ErrorCode)[keyof typeof ErrorCode];

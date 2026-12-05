/** Refresh Token 유효 기간 (Rotation) */
export const REFRESH_TOKEN_TTL_DAYS = 14;
/**
 * 교체된 지 이 시간 안에 다시 온 Refresh Token은 탈취가 아닌 동시 요청(여러 탭 · 재시도)으로 보고
 * 전체 세션 폐기 없이 401 INVALID_REFRESH_TOKEN만 돌려준다
 */
export const REFRESH_REUSE_GRACE_SECONDS = 10;
/** 이메일 인증 링크 유효 시간 */
export const EMAIL_VERIFICATION_TTL_HOURS = 24;
/** 비밀번호 재설정 링크 유효 시간 */
export const PASSWORD_RESET_TTL_MINUTES = 30;

/** 이메일 로그인 실패 제한: 10분 안에 5회 실패하면 10분 잠금 */
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_FAILURE_WINDOW_SECONDS = 600;
export const LOGIN_LOCK_SECONDS = 600;

/** 원문 토큰 접두사 (원문은 클라이언트·메일에만, DB에는 SHA-256 해시) */
export const TOKEN_PREFIX = {
  REFRESH: 'rt',
  EMAIL_VERIFICATION: 'ev',
  PASSWORD_RESET: 'pr',
} as const;

export const AUTH_PROVIDER_NAMES = ['google', 'kakao', 'naver', 'apple', 'email'] as const;
export type AuthProviderName = (typeof AUTH_PROVIDER_NAMES)[number];

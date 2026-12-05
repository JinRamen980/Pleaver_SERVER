export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 12;
/** 닉네임 변경 주기 (30일에 1회) */
export const NICKNAME_CHANGE_INTERVAL_DAYS = 30;
export const BIO_MAX_LENGTH = 50;
/** 가입 가능 최소 나이 (만 14세) */
export const MIN_SIGNUP_AGE = 14;
/** 탈퇴 유예 기간 */
export const WITHDRAWAL_GRACE_DAYS = 30;
export const LANGUAGES = ['ko', 'en', 'ja', 'zh-CN'] as const;
export type Language = (typeof LANGUAGES)[number];

/** 닉네임 금칙어 (소문자·공백 제거 후 포함 여부로 판단) */
export const FORBIDDEN_NICKNAME_WORDS = [
  '관리자',
  '운영자',
  '운영진',
  '보글보글',
  'admin',
  'administrator',
  'operator',
  'pleaver',
  'system',
  '시스템',
  '고객센터',
] as const;

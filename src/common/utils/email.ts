/** 이메일 정규화 (앞뒤 공백 제거, 소문자). 저장·비교 전에 항상 거친다 */
export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

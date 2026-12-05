import {
  FORBIDDEN_NICKNAME_WORDS,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
} from './users.constants.js';

export type NicknameRejectReason = 'INVALID_LENGTH' | 'FORBIDDEN_WORD';

/** 저장·비교 전에 닉네임을 정규화한다 (NFC, 앞뒤 공백 제거) */
export const normalizeNickname = (nickname: string): string => nickname.normalize('NFC').trim();

/** 닉네임 규칙 검사. 정규화한 값을 받는다. 통과하면 null */
export const checkNicknameRule = (nickname: string): NicknameRejectReason | null => {
  const length = [...nickname].length;
  if (length < NICKNAME_MIN_LENGTH || length > NICKNAME_MAX_LENGTH) return 'INVALID_LENGTH';

  const compact = nickname.toLowerCase().replace(/\s+/g, '');
  if (FORBIDDEN_NICKNAME_WORDS.some((word) => compact.includes(word))) return 'FORBIDDEN_WORD';
  return null;
};

import {
  COMMUNITY_FORBIDDEN_WORDS,
  HASHTAG_MAX_LENGTH,
  HASHTAGS_PER_POST_MAX,
} from './community.constants.js';

const DAY_MS = 86_400_000;
const HASHTAG_PATTERN = /#([\p{L}\p{N}_]+)/gu;

/** 해시태그 이름 정규화 (NFC, 소문자). 저장·검색 모두 이 값으로 한다 */
export const normalizeHashtag = (name: string): string =>
  name.normalize('NFC').replace(/^#/, '').trim().toLowerCase();

/**
 * 본문에서 해시태그를 뽑는다 (`#` 뒤 글자·숫자·밑줄). 정규화 후 중복을 빼고 등장 순서대로,
 * 너무 긴 태그는 버리고 최대 HASHTAGS_PER_POST_MAX개까지.
 */
export const extractHashtags = (text: string): string[] => {
  const names = new Set<string>();
  for (const match of text.normalize('NFC').matchAll(HASHTAG_PATTERN)) {
    const name = normalizeHashtag(match[1]);
    if ([...name].length > HASHTAG_MAX_LENGTH) continue;
    names.add(name);
    if (names.size >= HASHTAGS_PER_POST_MAX) break;
  }
  return [...names];
};

/** 금칙어 포함 여부 (소문자·공백 제거 후 비교) */
export const containsForbiddenWord = (text: string): boolean => {
  const compact = text.normalize('NFC').toLowerCase().replace(/\s+/g, '');
  return COMMUNITY_FORBIDDEN_WORDS.some((word) => compact.includes(word));
};

/** 후원 일수 (D+N). 후원을 시작한 날이 1일째 */
export const countSponsoredDays = (startedAt: Date, now: Date): number =>
  Math.max(1, Math.floor((now.getTime() - startedAt.getTime()) / DAY_MS) + 1);

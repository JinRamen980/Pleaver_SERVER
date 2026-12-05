import type { CommunityBoard } from '../../generated/prisma/client.js';

/** ADOPTION_REVIEW: 입양 후기, FOSTER: 임시보호 정보, FREE: 자유 */
export const COMMUNITY_BOARDS = [
  'ADOPTION_REVIEW',
  'FOSTER',
  'FREE',
] as const satisfies readonly CommunityBoard[];

/** LATEST: 최신순, POPULAR: 좋아요순 */
export const COMMUNITY_POST_SORTS = ['LATEST', 'POPULAR'] as const;
export type CommunityPostSort = (typeof COMMUNITY_POST_SORTS)[number];

export const POST_TEXT_MAX_LENGTH = 2000;
export const POST_MEDIA_MAX_COUNT = 10;
export const COMMENT_TEXT_MAX_LENGTH = 500;

/** 해시태그 한 개 최대 길이 (# 제외), 글 하나에서 추출하는 최대 개수 */
export const HASHTAG_MAX_LENGTH = 30;
export const HASHTAGS_PER_POST_MAX = 20;

/** 인기 해시태그 집계 기간 (일) · 기본/최대 개수 */
export const POPULAR_HASHTAG_DAYS = 7;
export const POPULAR_HASHTAG_DEFAULT_LIMIT = 10;
export const POPULAR_HASHTAG_MAX_LIMIT = 30;

/**
 * 커뮤니티 글·댓글 금칙어 (소문자·공백 제거 후 포함 여부로 판단).
 * 임시 목록: 운영자가 관리하는 금칙어 기능이 생기면 그쪽으로 옮긴다.
 */
export const COMMUNITY_FORBIDDEN_WORDS = [
  '시발',
  '씨발',
  'ㅅㅂ',
  '병신',
  'ㅂㅅ',
  '개새끼',
  '좆',
  '지랄',
] as const;

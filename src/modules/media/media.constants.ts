import type { MediaPurpose, MediaType } from '../../generated/prisma/client.js';

const MB = 1024 * 1024;

export const MEDIA_PURPOSES = [
  'PROFILE',
  'MESSAGE',
  'POST',
  'EMOTICON',
  'THUMBNAIL',
  'DOCUMENT',
] as const satisfies readonly MediaPurpose[];

export const MEDIA_TYPES = [
  'IMAGE',
  'VIDEO',
  'AUDIO',
  'DOCUMENT',
] as const satisfies readonly MediaType[];

/** 형식별 최대 크기 (바이트) */
export const MEDIA_MAX_SIZE: Record<MediaType, number> = {
  IMAGE: 20 * MB,
  VIDEO: 500 * MB,
  AUDIO: 50 * MB,
  DOCUMENT: 10 * MB,
};

/** 형식별 허용 MIME → 객체 키 확장자 */
export const MEDIA_CONTENT_TYPES: Record<MediaType, Record<string, string>> = {
  IMAGE: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' },
  VIDEO: { 'video/mp4': 'mp4', 'video/quicktime': 'mov' },
  AUDIO: { 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/mpeg': 'mp3' },
  DOCUMENT: { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' },
};

/** 용도별 허용 형식 */
export const MEDIA_PURPOSE_TYPES: Record<MediaPurpose, readonly MediaType[]> = {
  PROFILE: ['IMAGE'],
  MESSAGE: ['IMAGE', 'VIDEO', 'AUDIO'],
  POST: ['IMAGE', 'VIDEO'],
  EMOTICON: ['IMAGE'],
  THUMBNAIL: ['IMAGE'],
  DOCUMENT: ['DOCUMENT'],
};

/** 비공개 용도 (CDN으로 공개하지 않고 서명 URL로만 연다) */
export const PRIVATE_MEDIA_PURPOSES: readonly MediaPurpose[] = ['DOCUMENT'];

/** 업로드 URL 유효 시간 (초) */
export const UPLOAD_URL_EXPIRES_IN = 600;
/** 비공개 파일 열람 URL 유효 시간 (초) */
export const DOWNLOAD_URL_EXPIRES_IN = 300;

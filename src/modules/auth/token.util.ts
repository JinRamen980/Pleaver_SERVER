import { createHash, randomBytes } from 'node:crypto';

/** 원문 토큰 생성: `{prefix}_{base64url 32바이트}` (예: rt_..., ev_...) */
export const generateOpaqueToken = (prefix: string): string =>
  `${prefix}_${randomBytes(32).toString('base64url')}`;

/** DB에는 원문 대신 SHA-256 해시만 저장한다 */
export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

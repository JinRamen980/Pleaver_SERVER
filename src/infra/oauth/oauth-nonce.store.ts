import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module.js';

/** 서버가 발급한 nonce 유효 시간 */
export const OAUTH_NONCE_TTL_SECONDS = 600;

/** nonce 원문 → 수단(Apple · Google · 카카오)에 넘기고 ID Token의 nonce 클레임과 비교하는 SHA-256 hex */
export const hashNonce = (nonce: string): string =>
  createHash('sha256').update(nonce).digest('hex');

export interface IssuedNonce {
  /** 원문. 클라이언트가 보관했다가 로그인 요청에 보낸다 */
  nonce: string;
  /** 원문의 SHA-256 hex. 클라이언트가 수단의 로그인 요청에 nonce로 넘긴다 */
  hashedNonce: string;
  expiresIn: number;
}

/**
 * ID Token 재전송 방지용 1회용 nonce (Redis, TTL 10분, 키는 원문 해시).
 * ID Token에는 해시만 실리므로 토큰이 유출돼도 원문을 모르면 쓸 수 없고, 원문은 한 번 쓰면 지운다.
 */
@Injectable()
export class OAuthNonceStore {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async issue(): Promise<IssuedNonce> {
    const nonce = randomBytes(32).toString('base64url');
    const hashedNonce = hashNonce(nonce);
    await this.redis.set(this.key(hashedNonce), '1', 'EX', OAUTH_NONCE_TTL_SECONDS);
    return { nonce, hashedNonce, expiresIn: OAUTH_NONCE_TTL_SECONDS };
  }

  /** 발급했고 아직 쓰지 않은 nonce면 지우고 true (동시 요청 중 하나만 true) */
  async consume(nonce: string): Promise<boolean> {
    return (await this.redis.del(this.key(hashNonce(nonce)))) === 1;
  }

  private key(hashedNonce: string): string {
    return `auth:oauth-nonce:${hashedNonce}`;
  }
}

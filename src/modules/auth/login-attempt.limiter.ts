import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../../infra/redis/redis.module.js';
import {
  LOGIN_FAILURE_WINDOW_SECONDS,
  LOGIN_LOCK_SECONDS,
  LOGIN_MAX_FAILURES,
} from './auth.constants.js';
import { hashToken } from './token.util.js';

/** 이메일 로그인 실패 제한: 10분 안에 5회 실패하면 10분 잠금 (Redis, 키는 이메일 해시) */
@Injectable()
export class LoginAttemptLimiter {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async isLocked(email: string): Promise<boolean> {
    return (await this.redis.exists(this.lockKey(email))) === 1;
  }

  /** 실패를 기록하고, 이번 실패로 잠겼으면 true */
  async recordFailure(email: string): Promise<boolean> {
    const failKey = this.failKey(email);
    const failures = await this.redis.incr(failKey);
    if (failures === 1) await this.redis.expire(failKey, LOGIN_FAILURE_WINDOW_SECONDS);
    if (failures < LOGIN_MAX_FAILURES) return false;

    await this.redis
      .multi()
      .set(this.lockKey(email), '1', 'EX', LOGIN_LOCK_SECONDS)
      .del(failKey)
      .exec();
    return true;
  }

  /** 실패 횟수와 잠금을 함께 지운다 (로그인 성공 · 비밀번호 재설정) */
  async reset(email: string): Promise<void> {
    await this.redis.del(this.failKey(email), this.lockKey(email));
  }

  private failKey(email: string): string {
    return `auth:login-fail:${hashToken(email)}`;
  }

  private lockKey(email: string): string {
    return `auth:login-lock:${hashToken(email)}`;
  }
}

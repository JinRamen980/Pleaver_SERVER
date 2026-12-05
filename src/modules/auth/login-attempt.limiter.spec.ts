import type { Redis } from 'ioredis';
import { LoginAttemptLimiter } from './login-attempt.limiter.js';
import { hashToken } from './token.util.js';

describe('LoginAttemptLimiter', () => {
  const redis = { del: vi.fn(), exists: vi.fn(), incr: vi.fn(), expire: vi.fn(), multi: vi.fn() };
  const limiter = new LoginAttemptLimiter(redis as unknown as Redis);

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('reset은 실패 횟수와 잠금 키를 함께 지운다 (재설정 후 바로 로그인 가능)', async () => {
    await limiter.reset('fan@example.com');

    const hashed = hashToken('fan@example.com');
    expect(redis.del).toHaveBeenCalledWith(
      `auth:login-fail:${hashed}`,
      `auth:login-lock:${hashed}`,
    );
  });
});

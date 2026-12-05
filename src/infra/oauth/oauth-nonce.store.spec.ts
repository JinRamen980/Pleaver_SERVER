import { createHash } from 'node:crypto';
import type { Redis } from 'ioredis';
import { hashNonce, OAuthNonceStore } from './oauth-nonce.store.js';

describe('OAuthNonceStore', () => {
  const redis = { set: vi.fn(), del: vi.fn() };
  const store = new OAuthNonceStore(redis as unknown as Redis);

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('원문은 돌려주고 Redis에는 해시 키로 10분 동안 저장한다', async () => {
    const issued = await store.issue();

    expect(issued.nonce.length).toBeGreaterThanOrEqual(43);
    expect(issued.hashedNonce).toBe(createHash('sha256').update(issued.nonce).digest('hex'));
    expect(issued.expiresIn).toBe(600);
    expect(redis.set).toHaveBeenCalledWith(
      `auth:oauth-nonce:${issued.hashedNonce}`,
      '1',
      'EX',
      600,
    );
  });

  it('consume은 키를 지워 한 번만 성공한다', async () => {
    redis.del.mockResolvedValueOnce(1).mockResolvedValueOnce(0);

    expect(await store.consume('raw')).toBe(true);
    expect(await store.consume('raw')).toBe(false);
    expect(redis.del).toHaveBeenCalledWith(`auth:oauth-nonce:${hashNonce('raw')}`);
  });
});

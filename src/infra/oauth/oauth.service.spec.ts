import { AppException } from '../../common/exceptions/app.exception.js';
import type { AppleOAuthVerifier } from './apple-oauth.verifier.js';
import type { GoogleOAuthVerifier } from './google-oauth.verifier.js';
import type { KakaoOAuthVerifier } from './kakao-oauth.verifier.js';
import type { NaverOAuthVerifier } from './naver-oauth.verifier.js';
import type { OAuthNonceStore } from './oauth-nonce.store.js';
import { OAuthService } from './oauth.service.js';

describe('OAuthService', () => {
  const profile = { providerUserId: 's1', email: null, emailVerified: false };
  const verifier = () => ({ verify: vi.fn().mockResolvedValue(profile) });
  const google = verifier();
  const kakao = verifier();
  const naver = verifier();
  const apple = verifier();
  const nonceStore = { issue: vi.fn(), consume: vi.fn() };
  const service = new OAuthService(
    google as unknown as GoogleOAuthVerifier,
    kakao as unknown as KakaoOAuthVerifier,
    naver as unknown as NaverOAuthVerifier,
    apple as unknown as AppleOAuthVerifier,
    nonceStore as unknown as OAuthNonceStore,
  );

  const expectInvalid = async (promise: Promise<unknown>) => {
    const error = await promise.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(AppException);
    expect((error as AppException).error.code).toBe('INVALID_PROVIDER_TOKEN');
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ID Token 직접 경로는 nonce를 소모한 뒤 검증한다', async () => {
    nonceStore.consume.mockResolvedValue(true);
    const credentials = { idToken: 't', nonce: 'raw' };

    expect(await service.verify('apple', credentials)).toBe(profile);
    expect(nonceStore.consume).toHaveBeenCalledWith('raw');
    expect(apple.verify).toHaveBeenCalledWith(credentials);
  });

  it('nonce가 없거나 이미 썼거나 만료됐으면 검증하지 않고 INVALID_PROVIDER_TOKEN', async () => {
    await expectInvalid(service.verify('google', { idToken: 't' }));

    nonceStore.consume.mockResolvedValue(false);
    await expectInvalid(service.verify('kakao', { idToken: 't', nonce: 'used' }));

    expect(google.verify).not.toHaveBeenCalled();
    expect(kakao.verify).not.toHaveBeenCalled();
  });

  it('code 교환 경로와 네이버는 nonce를 요구하지 않는다', async () => {
    await service.verify('google', { code: 'c', redirectUri: 'https://web/cb' });
    await service.verify('naver', { accessToken: 'at' });
    expect(nonceStore.consume).not.toHaveBeenCalled();
  });
});

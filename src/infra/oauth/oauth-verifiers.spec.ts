import type { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { Env } from '../../config/env.validation.js';
import { AppleOAuthVerifier } from './apple-oauth.verifier.js';
import { GoogleOAuthVerifier } from './google-oauth.verifier.js';
import { KakaoOAuthVerifier } from './kakao-oauth.verifier.js';
import { NaverOAuthVerifier } from './naver-oauth.verifier.js';

const configOf = (values: Partial<Record<keyof Env, string>>) =>
  ({ get: (key: keyof Env) => values[key] }) as unknown as ConfigService<Env, true>;

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const expectError = async (promise: Promise<unknown>, code: string) => {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppException);
  expect((error as AppException).error.code).toBe(code);
};

describe('소셜 로그인 검증기', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('설정이 없으면 503 OAUTH_PROVIDER_UNAVAILABLE', async () => {
    await expectError(
      new GoogleOAuthVerifier(configOf({})).verify({ idToken: 'x' }),
      'OAUTH_PROVIDER_UNAVAILABLE',
    );
    await expectError(
      new AppleOAuthVerifier(configOf({})).verify({ idToken: 'x' }),
      'OAUTH_PROVIDER_UNAVAILABLE',
    );
  });

  it('잘못된 ID Token이면 INVALID_PROVIDER_TOKEN', async () => {
    const verifier = new AppleOAuthVerifier(configOf({ APPLE_CLIENT_ID: 'com.pleaver.web' }));
    await expectError(verifier.verify({ idToken: 'not-a-jwt' }), 'INVALID_PROVIDER_TOKEN');
  });

  describe('네이버', () => {
    const verifier = new NaverOAuthVerifier(
      configOf({ NAVER_CLIENT_ID: 'id', NAVER_CLIENT_SECRET: 'secret' }),
    );

    it('code + state를 교환하고 프로필을 조회한다', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse({ access_token: 'naver-at' }))
        .mockResolvedValueOnce(
          jsonResponse({ resultcode: '00', response: { id: 'n-1', email: 'Fan@Naver.com' } }),
        );

      const profile = await verifier.verify({ code: 'code', state: 'state' });

      // 네이버는 이메일 인증 여부를 주지 않아 미인증으로 본다
      expect(profile).toEqual({
        providerUserId: 'n-1',
        email: 'fan@naver.com',
        emailVerified: false,
      });
      const [tokenUrl, tokenInit] = fetchMock.mock.calls[0];
      expect(tokenUrl).toBe('https://nid.naver.com/oauth2.0/token');
      expect((tokenInit?.body as URLSearchParams).toString()).toContain('state=state');
      expect(fetchMock.mock.calls[1][1]?.headers).toEqual({ Authorization: 'Bearer naver-at' });
    });

    it('200 + error 응답이면 INVALID_PROVIDER_TOKEN', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'invalid_request' }));
      await expectError(verifier.verify({ code: 'code', state: 's' }), 'INVALID_PROVIDER_TOKEN');
    });

    it('수단 서버 5xx · 네트워크 오류는 503', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({}, 502));
      await expectError(verifier.verify({ accessToken: 'at' }), 'OAUTH_PROVIDER_UNAVAILABLE');

      fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
      await expectError(verifier.verify({ accessToken: 'at' }), 'OAUTH_PROVIDER_UNAVAILABLE');
    });
  });

  describe('카카오', () => {
    const verifier = new KakaoOAuthVerifier(configOf({ KAKAO_REST_API_KEY: 'rest-key' }));

    it('ID Token이 없으면 Access Token으로 사용자 정보를 조회한다', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse({ access_token: 'kakao-at' }))
        .mockResolvedValueOnce(
          jsonResponse({
            id: 12345,
            kakao_account: {
              email: 'fan@kakao.com',
              is_email_valid: true,
              is_email_verified: true,
            },
          }),
        );

      const profile = await verifier.verify({ code: 'code', redirectUri: 'https://web/cb' });

      expect(profile).toEqual({
        providerUserId: '12345',
        email: 'fan@kakao.com',
        emailVerified: true,
      });
      expect((fetchMock.mock.calls[0][1]?.body as URLSearchParams).toString()).toContain(
        'client_id=rest-key',
      );
    });

    it('ID Token이 함께 와도 인증 여부를 알 수 있는 사용자 정보로 판단한다', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse({ access_token: 'kakao-at', id_token: 'x.y.z' }))
        .mockResolvedValueOnce(
          jsonResponse({
            id: 12345,
            kakao_account: {
              email: 'fan@kakao.com',
              is_email_valid: true,
              is_email_verified: false,
            },
          }),
        );

      const profile = await verifier.verify({ code: 'code', redirectUri: 'https://web/cb' });

      expect(profile).toEqual({
        providerUserId: '12345',
        email: 'fan@kakao.com',
        emailVerified: false,
      });
      expect(fetchMock.mock.calls[1][0]).toBe('https://kapi.kakao.com/v2/user/me');
    });

    it('유효하지 않은(마스킹된) 이메일은 저장하지 않는다', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse({ access_token: 'kakao-at' }))
        .mockResolvedValueOnce(
          jsonResponse({
            id: 12345,
            kakao_account: {
              email: 'ka***@kakao.com',
              is_email_valid: false,
              is_email_verified: true,
            },
          }),
        );

      const profile = await verifier.verify({ code: 'code', redirectUri: 'https://web/cb' });
      expect(profile).toEqual({ providerUserId: '12345', email: null, emailVerified: false });
    });

    it('code에 redirectUri가 없으면 INVALID_PROVIDER_TOKEN', async () => {
      await expectError(verifier.verify({ code: 'code' }), 'INVALID_PROVIDER_TOKEN');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('앱 Access Token만으로는 받지 않는다 (다른 앱 토큰 대입 방지)', async () => {
      await expectError(verifier.verify({ accessToken: 'at' }), 'INVALID_PROVIDER_TOKEN');
    });
  });
});

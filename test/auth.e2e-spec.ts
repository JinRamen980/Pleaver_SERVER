import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppException } from '../src/common/exceptions/app.exception.js';
import { ErrorCode } from '../src/common/exceptions/error-code.js';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter.js';
import { envSchema } from '../src/config/env.validation.js';
import { AppleOAuthVerifier } from '../src/infra/oauth/apple-oauth.verifier.js';
import { GoogleOAuthVerifier } from '../src/infra/oauth/google-oauth.verifier.js';
import { KakaoOAuthVerifier } from '../src/infra/oauth/kakao-oauth.verifier.js';
import { NaverOAuthVerifier } from '../src/infra/oauth/naver-oauth.verifier.js';
import { OAuthNonceStore } from '../src/infra/oauth/oauth-nonce.store.js';
import type { OAuthCredentials, OAuthProviderName } from '../src/infra/oauth/oauth.types.js';
import { AuthMailService } from '../src/modules/auth/auth-mail.service.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { AuthRepository } from '../src/modules/auth/auth.repository.js';
import { LoginAttemptLimiter } from '../src/modules/auth/login-attempt.limiter.js';
import { DevicesRepository } from '../src/modules/devices/devices.repository.js';
import { MediaRepository } from '../src/modules/media/media.repository.js';
import { UsersRepository } from '../src/modules/users/users.repository.js';
import {
  createAuthRepositoryFake,
  createUsersRepositoryFake,
  InMemoryLoginAttemptLimiter,
  InMemoryOAuthNonceStore,
  InMemoryStore,
} from './support/in-memory-auth.js';

/**
 * 소셜 수단 검증기 대신: idToken "{provider}:{sub}:{email}[:unverified]" 형식을 그대로 프로필로 쓴다.
 * 끝에 :unverified가 붙으면 수단이 인증하지 않은 이메일이다. nonce 소모는 실제 OAuthService가 한다.
 */
const fakeVerifier = (provider: OAuthProviderName) => ({
  provider,
  verify: (credentials: OAuthCredentials) => {
    const [tokenProvider, sub, email, flag] = (credentials.idToken ?? credentials.code ?? '').split(
      ':',
    );
    if (tokenProvider !== provider || !sub) {
      return Promise.reject(new AppException(ErrorCode.INVALID_PROVIDER_TOKEN));
    }
    return Promise.resolve({
      providerUserId: sub,
      email: email || null,
      emailVerified: !!email && flag !== 'unverified',
    });
  },
});

/** 인증 · 회원 흐름 (DB · Redis · 메일 · 소셜 수단 없이 실행) */
describe('인증 · 회원 (e2e)', () => {
  let app: INestApplication<App>;
  let store: InMemoryStore;
  const mails: { kind: 'verify' | 'reset'; to: string; token: string }[] = [];

  const http = () => request(app.getHttpServer());
  /** ID Token 로그인 본문에 새로 발급받은 nonce를 붙인다 */
  const withNonce = async <T extends object>(body: T) => {
    const res = await http().post('/auth/oauth/nonce').expect(200);
    return { ...body, nonce: res.body.nonce as string };
  };
  const lastMail = (kind: 'verify' | 'reset', to: string) =>
    mails.filter((mail) => mail.kind === kind && mail.to === to).at(-1)!.token;

  const onboard = (accessToken: string, nickname: string) =>
    http()
      .post('/users/me/onboarding')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ nickname, birthDate: '2000-01-01', agreements: { terms: true, privacy: true } });

  const signupAndVerify = async (email: string, password = 'P@ssw0rd!') => {
    await http().post('/auth/email/signup').send({ email, password }).expect(201);
    const res = await http()
      .post('/auth/email/verify')
      .send({ token: lastMail('verify', email) })
      .expect(200);
    return res.body as { accessToken: string; refreshToken: string; isNewUser: boolean };
  };

  beforeAll(async () => {
    store = new InMemoryStore();
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validationSchema: envSchema }),
        AuthModule,
      ],
    })
      .overrideProvider(AuthRepository)
      .useValue(createAuthRepositoryFake(store))
      .overrideProvider(UsersRepository)
      .useValue(createUsersRepositoryFake(store))
      .overrideProvider(DevicesRepository)
      .useValue({})
      .overrideProvider(MediaRepository)
      .useValue({ findOwned: () => Promise.resolve([]), markAttached: () => Promise.resolve() })
      .overrideProvider(LoginAttemptLimiter)
      .useValue(new InMemoryLoginAttemptLimiter())
      .overrideProvider(GoogleOAuthVerifier)
      .useValue(fakeVerifier('google'))
      .overrideProvider(KakaoOAuthVerifier)
      .useValue(fakeVerifier('kakao'))
      .overrideProvider(NaverOAuthVerifier)
      .useValue(fakeVerifier('naver'))
      .overrideProvider(AppleOAuthVerifier)
      .useValue(fakeVerifier('apple'))
      .overrideProvider(OAuthNonceStore)
      .useValue(new InMemoryOAuthNonceStore())
      .overrideProvider(AuthMailService)
      .useValue({
        sendEmailVerification: (to: string, token: string) => {
          mails.push({ kind: 'verify', to, token });
          return Promise.resolve();
        },
        sendPasswordReset: (to: string, token: string) => {
          mails.push({ kind: 'reset', to, token });
          return Promise.resolve();
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    // main.ts와 같은 검증 파이프
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        exceptionFactory: () => new AppException(ErrorCode.INVALID_INPUT),
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('이메일 가입 → 인증 → 가입 정보 입력 → 내 정보', async () => {
    const tokens = await signupAndVerify('fan@example.com');
    expect(tokens).toMatchObject({ expiresIn: 1800, isNewUser: true });
    expect(tokens.refreshToken).toMatch(/^rt_/);
    const auth = `Bearer ${tokens.accessToken}`;

    // 가입 정보 입력 전: 허용한 API만
    const before = await http().get('/users/me').set('Authorization', auth).expect(200);
    expect(before.body).toMatchObject({ nickname: null, onboarded: false });
    const blocked = await http()
      .patch('/users/me')
      .set('Authorization', auth)
      .send({ bio: '안녕' })
      .expect(403);
    expect(blocked.body.code).toBe('ONBOARDING_REQUIRED');

    const onboarded = await onboard(tokens.accessToken, '별빛팬').expect(200);
    expect(onboarded.body).toEqual({
      id: expect.stringMatching(/^usr_/),
      nickname: '별빛팬',
      roles: ['SPONSOR'],
    });

    await http()
      .patch('/users/me')
      .set('Authorization', auth)
      .send({ bio: '오늘도 화이팅', language: 'en' })
      .expect(200);
    const me = await http().get('/users/me').set('Authorization', auth).expect(200);
    expect(me.body).toMatchObject({
      nickname: '별빛팬',
      bio: '오늘도 화이팅',
      language: 'en',
      email: 'fan@example.com',
      roles: ['SPONSOR'],
      shelterId: null,
      authProviders: [{ provider: 'email', email: 'fan@example.com' }],
      onboarded: true,
      nicknameChangeableAt: null,
    });
  });

  it('가입 정보 입력 규칙: 닉네임 중복 · 만 14세 미만', async () => {
    const tokens = await signupAndVerify('young@example.com');
    const taken = await onboard(tokens.accessToken, '별빛팬').expect(409);
    expect(taken.body.code).toBe('NICKNAME_TAKEN');

    const availability = await http()
      .get('/users/nickname-availability')
      .query({ nickname: '별빛팬' })
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .expect(200);
    expect(availability.body).toEqual({ available: false, reason: 'TAKEN' });

    const young = await http()
      .post('/users/me/onboarding')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({
        nickname: '어린이',
        birthDate: `${new Date().getFullYear() - 10}-01-01`,
        agreements: { terms: true, privacy: true },
      })
      .expect(403);
    expect(young.body.code).toBe('UNDER_AGE_14');
  });

  it('이메일 로그인: 인증 전 403, 5회 실패하면 429', async () => {
    await http()
      .post('/auth/email/signup')
      .send({ email: 'wait@example.com', password: 'P@ssw0rd!' })
      .expect(201);
    const notVerified = await http()
      .post('/auth/email/login')
      .send({ email: 'wait@example.com', password: 'P@ssw0rd!' })
      .expect(403);
    expect(notVerified.body.code).toBe('EMAIL_NOT_VERIFIED');

    for (let i = 0; i < 4; i += 1) {
      const res = await http()
        .post('/auth/email/login')
        .send({ email: 'wait@example.com', password: 'Wr0ng!pass' })
        .expect(401);
      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    }
    await http()
      .post('/auth/email/login')
      .send({ email: 'wait@example.com', password: 'Wr0ng!pass' })
      .expect(429);
    const locked = await http()
      .post('/auth/email/login')
      .send({ email: 'wait@example.com', password: 'P@ssw0rd!' })
      .expect(429);
    expect(locked.body.code).toBe('TOO_MANY_ATTEMPTS');
  });

  it('가입 규칙: 약한 비밀번호 400, 가입된 이메일 409', async () => {
    const weak = await http()
      .post('/auth/email/signup')
      .send({ email: 'weak@example.com', password: 'password' })
      .expect(400);
    expect(weak.body.code).toBe('WEAK_PASSWORD');

    const exists = await http()
      .post('/auth/email/signup')
      .send({ email: 'FAN@example.com', password: 'P@ssw0rd!' })
      .expect(409);
    expect(exists.body.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('인증 전 재가입으로는 비밀번호를 바꿀 수 없다 (계정 선점 탈취 방지)', async () => {
    const email = 'victim@example.com';
    await http().post('/auth/email/signup').send({ email, password: 'V1ctim@pw' }).expect(201);
    // 공격자가 같은 이메일로 다른 비밀번호를 넣어 다시 가입
    await http().post('/auth/email/signup').send({ email, password: 'Att@cker1' }).expect(201);

    // 피해자는 가장 최근 메일의 링크로 인증한다
    await http()
      .post('/auth/email/verify')
      .send({ token: lastMail('verify', email) })
      .expect(200);

    await http().post('/auth/email/login').send({ email, password: 'Att@cker1' }).expect(401);
    await http().post('/auth/email/login').send({ email, password: 'V1ctim@pw' }).expect(200);
  });

  it('토큰 재발급: Rotation, 유예(10초)가 지나 이미 쓴 토큰이 오면 모든 세션 폐기', async () => {
    const login = await http()
      .post('/auth/email/login')
      .send({ email: 'fan@example.com', password: 'P@ssw0rd!' })
      .expect(200);
    expect(login.body.isNewUser).toBe(false);
    const first = login.body.refreshToken as string;

    const refreshed = await http()
      .post('/auth/token/refresh')
      .send({ refreshToken: first })
      .expect(200);
    expect(refreshed.body.refreshToken).not.toBe(first);
    expect(refreshed.body).not.toHaveProperty('isNewUser');

    // 다른 탭이 같은 토큰으로 바로 재발급: 401이지만 세션은 그대로
    const sameMoment = await http()
      .post('/auth/token/refresh')
      .send({ refreshToken: first })
      .expect(401);
    expect(sameMoment.body.code).toBe('INVALID_REFRESH_TOKEN');
    const next = await http()
      .post('/auth/token/refresh')
      .send({ refreshToken: refreshed.body.refreshToken })
      .expect(200);

    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(Date.now() + 11_000);
      const reused = await http()
        .post('/auth/token/refresh')
        .send({ refreshToken: first })
        .expect(401);
      expect(reused.body.code).toBe('REFRESH_TOKEN_REUSED');
    } finally {
      vi.useRealTimers();
    }

    // 탈취 의심으로 세션이 폐기돼 새 토큰도 못 쓴다
    const revoked = await http()
      .post('/auth/token/refresh')
      .send({ refreshToken: next.body.refreshToken })
      .expect(401);
    expect(revoked.body.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('로그아웃하면 Refresh Token과 그 세션의 Access Token을 더 쓸 수 없다', async () => {
    const login = await http()
      .post('/auth/email/login')
      .send({ email: 'fan@example.com', password: 'P@ssw0rd!' })
      .expect(200);
    await http()
      .post('/auth/logout')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .send({ refreshToken: login.body.refreshToken })
      .expect(204);
    // Access Token이 만료되기 전이어도 폐기된 세션이면 401
    await http()
      .get('/users/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(401);
    await http()
      .post('/auth/token/refresh')
      .send({ refreshToken: login.body.refreshToken })
      .expect(401);
  });

  it('비밀번호 재설정: 기존 세션 폐기, 새 비밀번호로 로그인', async () => {
    const login = await http()
      .post('/auth/email/login')
      .send({ email: 'fan@example.com', password: 'P@ssw0rd!' })
      .expect(200);

    await http()
      .post('/auth/password/reset-request')
      .send({ email: 'nobody@example.com' })
      .expect(204);
    await http()
      .post('/auth/password/reset-request')
      .send({ email: 'fan@example.com' })
      .expect(204);
    await http()
      .post('/auth/password/reset')
      .send({ token: lastMail('reset', 'fan@example.com'), newPassword: 'N3wP@ss!' })
      .expect(204);

    await http()
      .post('/auth/token/refresh')
      .send({ refreshToken: login.body.refreshToken })
      .expect(401);
    await http()
      .post('/auth/email/login')
      .send({ email: 'fan@example.com', password: 'P@ssw0rd!' })
      .expect(401);
    await http()
      .post('/auth/email/login')
      .send({ email: 'fan@example.com', password: 'N3wP@ss!' })
      .expect(200);

    const reused = await http()
      .post('/auth/password/reset')
      .send({ token: lastMail('reset', 'fan@example.com'), newPassword: 'N3wP@ss!2' })
      .expect(400);
    expect(reused.body.code).toBe('INVALID_TOKEN');
  });

  it('소셜 로그인: 처음이면 가입, 같은 이메일이 다른 수단에 있으면 409', async () => {
    const first = await http()
      .post('/auth/oauth/kakao')
      .send({ code: 'kakao:k-1:', redirectUri: 'http://localhost:5173/callback' })
      .expect(200);
    expect(first.body.isNewUser).toBe(true);

    const again = await http()
      .post('/auth/oauth/kakao')
      .send(await withNonce({ idToken: 'kakao:k-1:' }))
      .expect(200);
    expect(again.body.isNewUser).toBe(true); // 아직 가입 정보 입력 전

    const conflict = await http()
      .post('/auth/oauth/google')
      .send(await withNonce({ idToken: 'google:g-1:fan@example.com' }))
      .expect(409);
    expect(conflict.body.code).toBe('EMAIL_LINKED_OTHER_PROVIDER');

    const invalid = await http()
      .post('/auth/oauth/apple')
      .send(await withNonce({ idToken: 'google:g-1:' }))
      .expect(401);
    expect(invalid.body.code).toBe('INVALID_PROVIDER_TOKEN');

    await http()
      .post('/auth/oauth/line')
      .send(await withNonce({ idToken: 'x' }))
      .expect(400);
  });

  it('ID Token 로그인은 서버가 발급한 1회용 nonce가 필요하다', async () => {
    const issued = await http().post('/auth/oauth/nonce').expect(200);
    expect(issued.body).toEqual({
      nonce: expect.any(String),
      hashedNonce: expect.stringMatching(/^[0-9a-f]{64}$/),
      expiresIn: 600,
    });

    const missing = await http()
      .post('/auth/oauth/apple')
      .send({ idToken: 'apple:a-nonce:' })
      .expect(401);
    expect(missing.body.code).toBe('INVALID_PROVIDER_TOKEN');
    const unknown = await http()
      .post('/auth/oauth/apple')
      .send({ idToken: 'apple:a-nonce:', nonce: 'not-issued' })
      .expect(401);
    expect(unknown.body.code).toBe('INVALID_PROVIDER_TOKEN');

    const body = { idToken: 'apple:a-nonce:', nonce: issued.body.nonce as string };
    await http().post('/auth/oauth/apple').send(body).expect(200);
    // 같은 ID Token · nonce를 다시 보내도(재전송) 받지 않는다
    const replay = await http().post('/auth/oauth/apple').send(body).expect(401);
    expect(replay.body.code).toBe('INVALID_PROVIDER_TOKEN');
  });

  it('인증하지 않은 이메일(소셜 미인증 · 이메일 인증 전)로는 남의 가입을 막지 못한다', async () => {
    // 공격자: 피해자 이메일을 넣은 미인증 카카오 계정, 인증하지 않은 이메일 가입
    await http()
      .post('/auth/oauth/kakao')
      .send({ code: 'kakao:k-evil:owner@example.com:unverified', redirectUri: 'http://web/cb' })
      .expect(200);
    await http()
      .post('/auth/email/signup')
      .send({ email: 'owner2@example.com', password: 'Att@cker1' })
      .expect(201);

    // 피해자: 구글(인증된 이메일)로 가입하고 이메일 가입도 할 수 있다
    await http()
      .post('/auth/oauth/google')
      .send(await withNonce({ idToken: 'google:g-owner:owner@example.com' }))
      .expect(200);
    await http()
      .post('/auth/oauth/google')
      .send(await withNonce({ idToken: 'google:g-owner2:owner2@example.com' }))
      .expect(200);
  });

  it('로그인 수단 연결 · 해제 (마지막 수단은 해제 불가)', async () => {
    const login = await http()
      .post('/auth/oauth/naver')
      .send({ code: 'naver:n-1:', state: 'state' })
      .expect(200);
    await onboard(login.body.accessToken, '네이버팬').expect(200);
    const auth = `Bearer ${login.body.accessToken}`;

    const last = await http()
      .delete('/users/me/auth-providers/naver')
      .set('Authorization', auth)
      .expect(400);
    expect(last.body.code).toBe('LAST_PROVIDER');

    const taken = await http()
      .post('/users/me/auth-providers/kakao')
      .set('Authorization', auth)
      .send(await withNonce({ idToken: 'kakao:k-1:' }))
      .expect(409);
    expect(taken.body.code).toBe('PROVIDER_ALREADY_LINKED');

    await http()
      .post('/users/me/auth-providers/apple')
      .set('Authorization', auth)
      .send(await withNonce({ idToken: 'apple:a-1:hidden@privaterelay.appleid.com' }))
      .expect(204);
    await http().delete('/users/me/auth-providers/naver').set('Authorization', auth).expect(204);

    const me = await http().get('/users/me').set('Authorization', auth).expect(200);
    expect(me.body.authProviders).toEqual([
      { provider: 'apple', email: 'hidden@privaterelay.appleid.com' },
    ]);
  });

  it('탈퇴하면 토큰을 쓸 수 없고, 유예 중 다시 로그인하면 취소된다', async () => {
    const otherDevice = await http()
      .post('/auth/oauth/apple')
      .send(await withNonce({ idToken: 'apple:a-1:' }))
      .expect(200);
    const login = await http()
      .post('/auth/oauth/apple')
      .send(await withNonce({ idToken: 'apple:a-1:' }))
      .expect(200);
    const auth = `Bearer ${login.body.accessToken}`;

    const withdrawal = await http()
      .delete('/users/me')
      .set('Authorization', auth)
      .send({ reason: '잠시 쉬어요' })
      .expect(202);
    expect(new Date(withdrawal.body.deleteScheduledAt).getTime()).toBeGreaterThan(
      Date.now() + 29 * 86_400_000,
    );

    await http().get('/users/me').set('Authorization', auth).expect(401);
    await http()
      .post('/auth/token/refresh')
      .send({ refreshToken: login.body.refreshToken })
      .expect(401);

    const again = await http()
      .post('/auth/oauth/apple')
      .send(await withNonce({ idToken: 'apple:a-1:' }))
      .expect(200);
    expect(again.body.isNewUser).toBe(false);
    await http()
      .get('/users/me')
      .set('Authorization', `Bearer ${again.body.accessToken}`)
      .expect(200);

    // 탈퇴 때 모든 세션을 폐기했으므로 탈퇴를 취소해도 다른 기기의 이전 토큰은 살아나지 않는다
    await http()
      .post('/auth/token/refresh')
      .send({ refreshToken: otherDevice.body.refreshToken })
      .expect(401);
    await http()
      .get('/users/me')
      .set('Authorization', `Bearer ${otherDevice.body.accessToken}`)
      .expect(401);
  });
});

import { Test } from '@nestjs/testing';
import { AppException } from '../../common/exceptions/app.exception.js';
import { OAuthService } from '../../infra/oauth/oauth.service.js';
import { DevicesService } from '../devices/devices.service.js';
import { UsersService, type UserAuthState } from '../users/users.service.js';
import { AuthMailService } from './auth-mail.service.js';
import { AuthRepository } from './auth.repository.js';
import { AuthService } from './auth.service.js';
import { LoginAttemptLimiter } from './login-attempt.limiter.js';
import { PasswordHasher } from './password-hasher.js';
import { TokenService } from './token.service.js';
import { hashToken } from './token.util.js';

const NOW = new Date('2026-12-05T03:00:00Z');
const LATER = new Date(NOW.getTime() + 60_000);
const EARLIER = new Date(NOW.getTime() - 60_000);

const state = (overrides: Partial<UserAuthState> = {}): UserAuthState => ({
  id: 'usr_1',
  role: 'DONOR',
  onboarded: true,
  active: true,
  suspended: false,
  withdrawalPending: false,
  ...overrides,
});

const emailProvider = (overrides: Record<string, unknown> = {}) => ({
  id: 'aup_1',
  userId: 'usr_1',
  provider: 'EMAIL',
  providerUserId: 'fan@example.com',
  email: 'fan@example.com',
  passwordHash: 'hash',
  emailVerifiedAt: EARLIER,
  ...overrides,
});

const expectError = async (promise: Promise<unknown>, code: string) => {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppException);
  expect((error as AppException).error.code).toBe(code);
  return error as AppException;
};

describe('AuthService', () => {
  let service: AuthService;
  const repo = {
    findProvider: vi.fn(),
    findProviderOfUser: vi.fn(),
    findProvidersOfUser: vi.fn(),
    findProviderByEmail: vi.fn(),
    createUserWithProvider: vi.fn(),
    touchProvider: vi.fn(),
    findRefreshToken: vi.fn(),
    rotateRefreshToken: vi.fn(),
    revokeSession: vi.fn(),
    revokeAllSessions: vi.fn(),
    createAuthToken: vi.fn(),
    findAuthToken: vi.fn(),
    verifyEmail: vi.fn(),
    resetPassword: vi.fn(),
  };
  const users = { getAuthState: vi.fn(), cancelWithdrawal: vi.fn(), isOnboarded: vi.fn() };
  const tokens = { createSession: vi.fn(), newRefreshToken: vi.fn(), toResponse: vi.fn() };
  const oauth = { verify: vi.fn() };
  const hasher = { hash: vi.fn(), verify: vi.fn() };
  const limiter = { isLocked: vi.fn(), recordFailure: vi.fn(), reset: vi.fn() };
  const mail = { sendEmailVerification: vi.fn(), sendPasswordReset: vi.fn() };
  const devices = { remove: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    tokens.createSession.mockResolvedValue({
      accessToken: 'access',
      refreshToken: 'rt_new',
      expiresIn: 1800,
    });
    tokens.newRefreshToken.mockReturnValue({ raw: 'rt_next', record: { id: 'rft_2' } });
    tokens.toResponse.mockResolvedValue({
      accessToken: 'access',
      refreshToken: 'rt_next',
      expiresIn: 1800,
    });
    hasher.hash.mockResolvedValue('new-hash');
    mail.sendPasswordReset.mockResolvedValue(undefined);
    users.getAuthState.mockResolvedValue(state());
    repo.revokeSession.mockResolvedValue({ deviceId: null });

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: AuthRepository, useValue: repo },
        { provide: UsersService, useValue: users },
        { provide: TokenService, useValue: tokens },
        { provide: OAuthService, useValue: oauth },
        { provide: PasswordHasher, useValue: hasher },
        { provide: LoginAttemptLimiter, useValue: limiter },
        { provide: AuthMailService, useValue: mail },
        { provide: DevicesService, useValue: devices },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  describe('loginWithOAuth', () => {
    const credentials = { code: 'code', redirectUri: 'https://web/callback' };

    it('연결된 계정이면 로그인시키고 isNewUser는 가입 정보 입력 여부로 정한다', async () => {
      oauth.verify.mockResolvedValue({ providerUserId: 'k1', email: null, emailVerified: false });
      repo.findProvider.mockResolvedValue({ id: 'aup_1', userId: 'usr_1' });
      users.getAuthState.mockResolvedValue(state({ onboarded: false }));

      const result = await service.loginWithOAuth('kakao', credentials, NOW);

      expect(repo.findProvider).toHaveBeenCalledWith('KAKAO', 'k1');
      expect(result).toMatchObject({ accessToken: 'access', isNewUser: true });
      expect(tokens.createSession).toHaveBeenCalledWith('usr_1', 'DONOR', NOW);
    });

    it('처음 보는 계정이면 사용자와 로그인 수단을 만든다', async () => {
      oauth.verify.mockResolvedValue({
        providerUserId: 'g1',
        email: 'fan@gmail.com',
        emailVerified: true,
      });
      repo.findProvider.mockResolvedValue(null);
      repo.findProviderByEmail.mockResolvedValue(null);
      users.getAuthState.mockResolvedValue(state({ onboarded: false }));

      const result = await service.loginWithOAuth('google', credentials, NOW);

      expect(repo.createUserWithProvider).toHaveBeenCalledWith(
        expect.stringMatching(/^usr_/),
        expect.objectContaining({
          provider: 'GOOGLE',
          providerUserId: 'g1',
          email: 'fan@gmail.com',
          emailVerifiedAt: NOW,
        }),
      );
      expect(result.isNewUser).toBe(true);
    });

    it('수단이 인증하지 않은 이메일은 중복 판단에 쓰지 않고 미인증으로 저장한다', async () => {
      oauth.verify.mockResolvedValue({
        providerUserId: 'k9',
        email: 'victim@example.com',
        emailVerified: false,
      });
      repo.findProvider.mockResolvedValue(null);
      users.getAuthState.mockResolvedValue(state({ onboarded: false }));

      await service.loginWithOAuth('kakao', credentials, NOW);

      expect(repo.findProviderByEmail).not.toHaveBeenCalled();
      expect(repo.createUserWithProvider).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ email: 'victim@example.com', emailVerifiedAt: null }),
      );
    });

    it('같은 이메일이 다른 수단으로 가입돼 있으면 EMAIL_LINKED_OTHER_PROVIDER', async () => {
      oauth.verify.mockResolvedValue({
        providerUserId: 'g1',
        email: 'fan@example.com',
        emailVerified: true,
      });
      repo.findProvider.mockResolvedValue(null);
      repo.findProviderByEmail.mockResolvedValue(emailProvider());

      await expectError(
        service.loginWithOAuth('google', credentials, NOW),
        'EMAIL_LINKED_OTHER_PROVIDER',
      );
      expect(repo.createUserWithProvider).not.toHaveBeenCalled();
    });

    it('탈퇴 유예 중 로그인하면 탈퇴를 취소한다', async () => {
      oauth.verify.mockResolvedValue({ providerUserId: 'k1', email: null, emailVerified: false });
      repo.findProvider.mockResolvedValue({ id: 'aup_1', userId: 'usr_1' });
      users.getAuthState.mockResolvedValue(state({ active: false, withdrawalPending: true }));

      await service.loginWithOAuth('kakao', credentials, NOW);
      expect(users.cancelWithdrawal).toHaveBeenCalledWith('usr_1');
    });

    it('정지된 계정은 ACCOUNT_SUSPENDED', async () => {
      oauth.verify.mockResolvedValue({ providerUserId: 'k1', email: null, emailVerified: false });
      repo.findProvider.mockResolvedValue({ id: 'aup_1', userId: 'usr_1' });
      users.getAuthState.mockResolvedValue(state({ suspended: true }));

      await expectError(service.loginWithOAuth('kakao', credentials, NOW), 'ACCOUNT_SUSPENDED');
    });
  });

  describe('signupWithEmail', () => {
    const dto = { email: ' Fan@Example.com ', password: 'P@ssw0rd!' };

    it('약한 비밀번호면 WEAK_PASSWORD', async () => {
      await expectError(
        service.signupWithEmail({ ...dto, password: 'password' }, NOW),
        'WEAK_PASSWORD',
      );
    });

    it('이메일을 정규화해 가입시키고 24시간짜리 인증 메일을 보낸다', async () => {
      repo.findProvider.mockResolvedValue(null);
      repo.findProviderByEmail.mockResolvedValue(null);

      expect(await service.signupWithEmail(dto, NOW)).toEqual({ verificationSent: true });
      expect(repo.createUserWithProvider).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          provider: 'EMAIL',
          providerUserId: 'fan@example.com',
          passwordHash: 'new-hash',
        }),
      );
      expect(repo.createAuthToken).toHaveBeenCalledWith(
        expect.objectContaining({
          purpose: 'EMAIL_VERIFICATION',
          expiresAt: new Date(NOW.getTime() + 24 * 3_600_000),
        }),
      );
      const [to, token] = mail.sendEmailVerification.mock.calls[0] as [string, string];
      expect(to).toBe('fan@example.com');
      expect(token).toMatch(/^ev_/);
      // 원문은 메일로만, DB에는 해시만
      expect(repo.createAuthToken.mock.calls[0][0].tokenHash).toBe(hashToken(token));
    });

    it('인증까지 마친 이메일이면 EMAIL_ALREADY_EXISTS', async () => {
      repo.findProvider.mockResolvedValue(emailProvider());
      await expectError(service.signupWithEmail(dto, NOW), 'EMAIL_ALREADY_EXISTS');
    });

    it('인증 전 가입이면 비밀번호는 그대로 두고 인증 메일만 다시 보낸다 (선점 탈취 방지)', async () => {
      repo.findProvider.mockResolvedValue(emailProvider({ emailVerifiedAt: null }));
      repo.findProvidersOfUser.mockResolvedValue([emailProvider({ emailVerifiedAt: null })]);
      users.isOnboarded.mockResolvedValue(false);

      expect(await service.signupWithEmail(dto, NOW)).toEqual({ verificationSent: true });
      expect(hasher.hash).not.toHaveBeenCalled();
      expect(repo.createUserWithProvider).not.toHaveBeenCalled();
      expect(repo.createAuthToken).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'usr_1', purpose: 'EMAIL_VERIFICATION' }),
      );
      expect(mail.sendEmailVerification).toHaveBeenCalledWith(
        'fan@example.com',
        expect.any(String),
      );
    });

    it('다른 수단에 연결 중인(인증 전) 이메일이면 EMAIL_ALREADY_EXISTS', async () => {
      repo.findProvider.mockResolvedValue(emailProvider({ emailVerifiedAt: null }));
      repo.findProvidersOfUser.mockResolvedValue([
        emailProvider({ emailVerifiedAt: null }),
        { id: 'aup_2', provider: 'KAKAO' },
      ]);
      await expectError(service.signupWithEmail(dto, NOW), 'EMAIL_ALREADY_EXISTS');
      expect(mail.sendEmailVerification).not.toHaveBeenCalled();
    });

    it('소셜 계정이 같은 이메일을 쓰면 EMAIL_LINKED_OTHER_PROVIDER', async () => {
      repo.findProvider.mockResolvedValue(null);
      repo.findProviderByEmail.mockResolvedValue({ id: 'aup_9', provider: 'KAKAO' });
      await expectError(service.signupWithEmail(dto, NOW), 'EMAIL_LINKED_OTHER_PROVIDER');
    });
  });

  describe('verifyEmail', () => {
    it('만료된 링크면 410 TOKEN_EXPIRED', async () => {
      repo.findAuthToken.mockResolvedValue({
        id: 'atk_1',
        userId: 'usr_1',
        expiresAt: EARLIER,
        usedAt: null,
      });
      const error = await expectError(service.verifyEmail('ev_x', NOW), 'TOKEN_EXPIRED');
      expect(error.getStatus()).toBe(410);
    });

    it('없거나 이미 쓴 링크면 INVALID_TOKEN', async () => {
      repo.findAuthToken.mockResolvedValue({
        id: 'atk_1',
        userId: 'usr_1',
        expiresAt: LATER,
        usedAt: EARLIER,
      });
      await expectError(service.verifyEmail('ev_x', NOW), 'INVALID_TOKEN');
    });

    it('인증을 확정하고 로그인시킨다', async () => {
      repo.findAuthToken.mockResolvedValue({
        id: 'atk_1',
        userId: 'usr_1',
        expiresAt: LATER,
        usedAt: null,
      });
      repo.findProviderOfUser.mockResolvedValue(emailProvider({ emailVerifiedAt: null }));
      repo.verifyEmail.mockResolvedValue(true);
      users.getAuthState.mockResolvedValue(state({ onboarded: false }));

      const result = await service.verifyEmail('ev_x', NOW);
      expect(repo.findAuthToken).toHaveBeenCalledWith(hashToken('ev_x'), 'EMAIL_VERIFICATION');
      expect(repo.verifyEmail).toHaveBeenCalledWith('atk_1', 'aup_1', NOW);
      expect(result.isNewUser).toBe(true);
    });
  });

  describe('loginWithEmail', () => {
    const dto = { email: 'fan@example.com', password: 'P@ssw0rd!' };

    it('잠겨 있으면 비밀번호를 확인하지 않고 TOO_MANY_ATTEMPTS', async () => {
      limiter.isLocked.mockResolvedValue(true);
      await expectError(service.loginWithEmail(dto, NOW), 'TOO_MANY_ATTEMPTS');
      expect(hasher.verify).not.toHaveBeenCalled();
    });

    it('가입하지 않은 이메일도 해시 검사를 거쳐 INVALID_CREDENTIALS', async () => {
      repo.findProvider.mockResolvedValue(null);
      hasher.verify.mockResolvedValue(false);
      limiter.recordFailure.mockResolvedValue(false);

      await expectError(service.loginWithEmail(dto, NOW), 'INVALID_CREDENTIALS');
      expect(hasher.verify).toHaveBeenCalledWith(dto.password, undefined);
      expect(limiter.recordFailure).toHaveBeenCalledWith('fan@example.com');
    });

    it('5번째 실패로 잠기면 TOO_MANY_ATTEMPTS', async () => {
      repo.findProvider.mockResolvedValue(emailProvider());
      hasher.verify.mockResolvedValue(false);
      limiter.recordFailure.mockResolvedValue(true);
      await expectError(service.loginWithEmail(dto, NOW), 'TOO_MANY_ATTEMPTS');
    });

    it('비밀번호가 맞아도 인증 전이면 EMAIL_NOT_VERIFIED', async () => {
      repo.findProvider.mockResolvedValue(emailProvider({ emailVerifiedAt: null }));
      hasher.verify.mockResolvedValue(true);
      await expectError(service.loginWithEmail(dto, NOW), 'EMAIL_NOT_VERIFIED');
    });

    it('성공하면 실패 횟수를 지우고 로그인시킨다', async () => {
      repo.findProvider.mockResolvedValue(emailProvider());
      hasher.verify.mockResolvedValue(true);

      const result = await service.loginWithEmail(dto, NOW);
      expect(limiter.reset).toHaveBeenCalledWith('fan@example.com');
      expect(result).toMatchObject({ refreshToken: 'rt_new', isNewUser: false });
    });
  });

  describe('requestPasswordReset', () => {
    it('가입하지 않은 이메일이면 아무것도 하지 않는다', async () => {
      repo.findProvider.mockResolvedValue(null);
      await service.requestPasswordReset('none@example.com', NOW);
      expect(repo.createAuthToken).not.toHaveBeenCalled();
      expect(mail.sendPasswordReset).not.toHaveBeenCalled();
    });

    it('30분짜리 재설정 링크를 보낸다', async () => {
      repo.findProvider.mockResolvedValue(emailProvider());
      await service.requestPasswordReset('fan@example.com', NOW);
      expect(repo.createAuthToken).toHaveBeenCalledWith(
        expect.objectContaining({
          purpose: 'PASSWORD_RESET',
          expiresAt: new Date(NOW.getTime() + 30 * 60_000),
        }),
      );
      expect(mail.sendPasswordReset).toHaveBeenCalledWith(
        'fan@example.com',
        expect.stringMatching(/^pr_/),
      );
    });
  });

  describe('resetPassword', () => {
    it('약한 비밀번호면 WEAK_PASSWORD', async () => {
      await expectError(
        service.resetPassword({ token: 'pr_x', newPassword: 'short' }, NOW),
        'WEAK_PASSWORD',
      );
    });

    it('비밀번호를 바꾸고 세션을 모두 폐기한다 (repository 트랜잭션)', async () => {
      repo.findAuthToken.mockResolvedValue({
        id: 'atk_1',
        userId: 'usr_1',
        expiresAt: LATER,
        usedAt: null,
      });
      const provider = emailProvider();
      repo.findProviderOfUser.mockResolvedValue(provider);
      repo.resetPassword.mockResolvedValue(true);

      await service.resetPassword({ token: 'pr_x', newPassword: 'N3wP@ss!' }, NOW);
      expect(repo.resetPassword).toHaveBeenCalledWith('atk_1', provider, 'new-hash', NOW);
    });
  });

  describe('refresh', () => {
    const storedToken = (overrides: Record<string, unknown> = {}) => ({
      id: 'rft_1',
      sessionId: 'ses_1',
      expiresAt: LATER,
      usedAt: null,
      session: { userId: 'usr_1', revokedAt: null },
      ...overrides,
    });

    it('없는 토큰이면 INVALID_REFRESH_TOKEN', async () => {
      repo.findRefreshToken.mockResolvedValue(null);
      await expectError(service.refresh('rt_x', NOW), 'INVALID_REFRESH_TOKEN');
    });

    it('이전 토큰을 쓰고 같은 세션에 새 토큰을 발급한다', async () => {
      repo.findRefreshToken.mockResolvedValue(storedToken());
      repo.rotateRefreshToken.mockResolvedValue(true);

      const result = await service.refresh('rt_x', NOW);

      expect(repo.findRefreshToken).toHaveBeenCalledWith(hashToken('rt_x'));
      expect(repo.rotateRefreshToken).toHaveBeenCalledWith('rft_1', 'ses_1', { id: 'rft_2' }, NOW);
      expect(tokens.toResponse).toHaveBeenCalledWith('usr_1', 'DONOR', 'ses_1', 'rt_next');
      expect(result.refreshToken).toBe('rt_next');
    });

    it('유예(10초)가 지나 이미 쓴 토큰이 다시 오면 모든 세션을 폐기하고 REFRESH_TOKEN_REUSED', async () => {
      repo.findRefreshToken.mockResolvedValue(
        storedToken({ usedAt: new Date(NOW.getTime() - 10_001) }),
      );
      await expectError(service.refresh('rt_x', NOW), 'REFRESH_TOKEN_REUSED');
      expect(repo.revokeAllSessions).toHaveBeenCalledWith('usr_1', NOW);
      expect(repo.rotateRefreshToken).not.toHaveBeenCalled();
    });

    it('교체된 지 10초 안에 다시 오면 세션을 폐기하지 않고 INVALID_REFRESH_TOKEN (여러 탭)', async () => {
      repo.findRefreshToken.mockResolvedValue(
        storedToken({ usedAt: new Date(NOW.getTime() - 10_000) }),
      );
      await expectError(service.refresh('rt_x', NOW), 'INVALID_REFRESH_TOKEN');
      expect(repo.revokeAllSessions).not.toHaveBeenCalled();
      expect(repo.rotateRefreshToken).not.toHaveBeenCalled();
    });

    it('동시 요청에 져서 교체에 실패하면 세션을 폐기하지 않고 INVALID_REFRESH_TOKEN', async () => {
      repo.findRefreshToken.mockResolvedValue(storedToken());
      repo.rotateRefreshToken.mockResolvedValue(false);
      await expectError(service.refresh('rt_x', NOW), 'INVALID_REFRESH_TOKEN');
      expect(repo.revokeAllSessions).not.toHaveBeenCalled();
    });

    it('만료되거나 폐기된 세션이면 INVALID_REFRESH_TOKEN', async () => {
      repo.findRefreshToken.mockResolvedValue(storedToken({ expiresAt: EARLIER }));
      await expectError(service.refresh('rt_x', NOW), 'INVALID_REFRESH_TOKEN');

      repo.findRefreshToken.mockResolvedValue(
        storedToken({ session: { userId: 'usr_1', revokedAt: EARLIER } }),
      );
      await expectError(service.refresh('rt_x', NOW), 'INVALID_REFRESH_TOKEN');
    });

    it('탈퇴 요청한 사용자면 세션을 폐기하고 INVALID_REFRESH_TOKEN', async () => {
      repo.findRefreshToken.mockResolvedValue(storedToken());
      users.getAuthState.mockResolvedValue(state({ active: false, withdrawalPending: true }));
      await expectError(service.refresh('rt_x', NOW), 'INVALID_REFRESH_TOKEN');
      expect(repo.revokeSession).toHaveBeenCalledWith('ses_1', NOW);
    });
  });

  describe('logout', () => {
    it('내 세션이면 폐기하고 연결된 기기의 푸시 토큰을 지운다', async () => {
      repo.findRefreshToken.mockResolvedValue({
        id: 'rft_1',
        sessionId: 'ses_1',
        session: { userId: 'usr_1', revokedAt: null },
      });
      repo.revokeSession.mockResolvedValue({ deviceId: 'dev_1' });
      await service.logout({ id: 'usr_1', role: 'DONOR' }, 'rt_x', NOW);
      expect(repo.revokeSession).toHaveBeenCalledWith('ses_1', NOW);
      expect(devices.remove).toHaveBeenCalledWith('dev_1');
    });

    it('기기가 연결되지 않은 세션이면 기기는 건드리지 않는다', async () => {
      repo.findRefreshToken.mockResolvedValue({
        id: 'rft_1',
        sessionId: 'ses_1',
        session: { userId: 'usr_1', revokedAt: null },
      });
      await service.logout({ id: 'usr_1', role: 'DONOR' }, 'rt_x', NOW);
      expect(devices.remove).not.toHaveBeenCalled();
    });

    it('다른 사람의 토큰이면 아무것도 하지 않는다', async () => {
      repo.findRefreshToken.mockResolvedValue({
        id: 'rft_1',
        sessionId: 'ses_1',
        session: { userId: 'usr_2', revokedAt: null },
      });
      await service.logout({ id: 'usr_1', role: 'DONOR' }, 'rt_x', NOW);
      expect(repo.revokeSession).not.toHaveBeenCalled();
    });
  });
});

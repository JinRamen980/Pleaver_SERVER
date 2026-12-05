import { Test } from '@nestjs/testing';
import { AppException } from '../../common/exceptions/app.exception.js';
import { OAuthService } from '../../infra/oauth/oauth.service.js';
import { AuthProvidersService } from './auth-providers.service.js';
import { AuthRepository } from './auth.repository.js';
import { AuthService } from './auth.service.js';
import { PasswordHasher } from './password-hasher.js';

const NOW = new Date('2026-12-05T03:00:00Z');

const expectError = async (promise: Promise<unknown>, code: string) => {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppException);
  expect((error as AppException).error.code).toBe(code);
};

describe('AuthProvidersService', () => {
  let service: AuthProvidersService;
  const repo = {
    findProvider: vi.fn(),
    findProviderOfUser: vi.fn(),
    findProvidersOfUser: vi.fn(),
    createProvider: vi.fn(),
    deleteProvider: vi.fn(),
  };
  const authService = { sendEmailVerification: vi.fn() };
  const oauth = { verify: vi.fn() };
  const hasher = { hash: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    hasher.hash.mockResolvedValue('hash');
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthProvidersService,
        { provide: AuthRepository, useValue: repo },
        { provide: AuthService, useValue: authService },
        { provide: OAuthService, useValue: oauth },
        { provide: PasswordHasher, useValue: hasher },
      ],
    }).compile();
    service = moduleRef.get(AuthProvidersService);
  });

  describe('link', () => {
    beforeEach(() => {
      oauth.verify.mockResolvedValue({ providerUserId: 'a1', email: null, emailVerified: false });
    });

    it('다른 계정에 연결된 소셜 계정이면 PROVIDER_ALREADY_LINKED', async () => {
      repo.findProvider.mockResolvedValue({ id: 'aup_9', userId: 'usr_2' });
      await expectError(
        service.link('usr_1', 'apple', { idToken: 't' }, NOW),
        'PROVIDER_ALREADY_LINKED',
      );
    });

    it('이미 내 계정에 연결돼 있으면 그대로 성공', async () => {
      repo.findProvider.mockResolvedValue({ id: 'aup_9', userId: 'usr_1' });
      await service.link('usr_1', 'apple', { idToken: 't' }, NOW);
      expect(repo.createProvider).not.toHaveBeenCalled();
    });

    it('같은 종류의 다른 계정이 이미 연결돼 있으면 CONFLICT', async () => {
      repo.findProvider.mockResolvedValue(null);
      repo.findProviderOfUser.mockResolvedValue({ id: 'aup_3', provider: 'APPLE' });
      await expectError(service.link('usr_1', 'apple', { idToken: 't' }, NOW), 'CONFLICT');
    });

    it('소셜 계정을 연결한다', async () => {
      repo.findProvider.mockResolvedValue(null);
      repo.findProviderOfUser.mockResolvedValue(null);
      await service.link('usr_1', 'apple', { idToken: 't' }, NOW);
      expect(repo.createProvider).toHaveBeenCalledWith(
        'usr_1',
        expect.objectContaining({ provider: 'APPLE', providerUserId: 'a1' }),
      );
    });

    it('수단이 인증한 이메일만 인증된 이메일로 저장한다', async () => {
      repo.findProvider.mockResolvedValue(null);
      repo.findProviderOfUser.mockResolvedValue(null);

      oauth.verify.mockResolvedValue({
        providerUserId: 'k1',
        email: 'fan@kakao.com',
        emailVerified: false,
      });
      await service.link('usr_1', 'kakao', { idToken: 't' }, NOW);
      expect(repo.createProvider).toHaveBeenLastCalledWith(
        'usr_1',
        expect.objectContaining({ email: 'fan@kakao.com', emailVerifiedAt: null }),
      );

      oauth.verify.mockResolvedValue({
        providerUserId: 'g1',
        email: 'fan@gmail.com',
        emailVerified: true,
      });
      await service.link('usr_1', 'google', { idToken: 't' }, NOW);
      expect(repo.createProvider).toHaveBeenLastCalledWith(
        'usr_1',
        expect.objectContaining({ email: 'fan@gmail.com', emailVerifiedAt: NOW }),
      );
    });

    it('이메일은 인증 전 상태로 연결하고 인증 메일을 보낸다', async () => {
      repo.findProvider.mockResolvedValue(null);
      repo.findProviderOfUser.mockResolvedValue(null);
      await service.link(
        'usr_1',
        'email',
        { email: 'Fan@Example.com', password: 'P@ssw0rd!' },
        NOW,
      );
      expect(repo.createProvider).toHaveBeenCalledWith(
        'usr_1',
        expect.objectContaining({
          provider: 'EMAIL',
          providerUserId: 'fan@example.com',
          passwordHash: 'hash',
        }),
      );
      expect(authService.sendEmailVerification).toHaveBeenCalledWith(
        'usr_1',
        'fan@example.com',
        NOW,
      );
    });

    it('이메일 연결에 약한 비밀번호면 WEAK_PASSWORD', async () => {
      await expectError(
        service.link('usr_1', 'email', { email: 'fan@example.com', password: 'weak' }, NOW),
        'WEAK_PASSWORD',
      );
    });
  });

  describe('unlink', () => {
    it('마지막 수단이면 LAST_PROVIDER', async () => {
      repo.findProvidersOfUser.mockResolvedValue([{ id: 'aup_1', provider: 'KAKAO' }]);
      await expectError(service.unlink('usr_1', 'kakao'), 'LAST_PROVIDER');
    });

    it('인증하지 않은 이메일만 남으면 LAST_PROVIDER', async () => {
      repo.findProvidersOfUser.mockResolvedValue([
        { id: 'aup_1', provider: 'KAKAO' },
        { id: 'aup_2', provider: 'EMAIL', emailVerifiedAt: null },
      ]);
      await expectError(service.unlink('usr_1', 'kakao'), 'LAST_PROVIDER');
    });

    it('다른 수단이 남으면 해제한다', async () => {
      repo.findProvidersOfUser.mockResolvedValue([
        { id: 'aup_1', provider: 'KAKAO' },
        { id: 'aup_2', provider: 'EMAIL', emailVerifiedAt: NOW },
      ]);
      await service.unlink('usr_1', 'kakao');
      expect(repo.deleteProvider).toHaveBeenCalledWith('aup_1');
    });

    it('연결하지 않은 수단이면 NOT_FOUND', async () => {
      repo.findProvidersOfUser.mockResolvedValue([{ id: 'aup_1', provider: 'KAKAO' }]);
      await expectError(service.unlink('usr_1', 'naver'), 'NOT_FOUND');
    });
  });
});

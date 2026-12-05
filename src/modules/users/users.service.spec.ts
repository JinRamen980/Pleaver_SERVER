import { Test } from '@nestjs/testing';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { Prisma } from '../../generated/prisma/client.js';
import { MediaService } from '../media/media.service.js';
import { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

const NOW = new Date('2026-12-05T03:00:00Z');
const DAY_MS = 86_400_000;

const authState = (overrides: Record<string, unknown> = {}) => ({
  id: 'usr_1',
  role: 'DONOR',
  status: 'ACTIVE',
  suspendedUntil: null,
  onboardedAt: null,
  withdrawalRequestedAt: null,
  deletedAt: null,
  ...overrides,
});

const profile = (overrides: Record<string, unknown> = {}) => ({
  id: 'usr_1',
  nickname: '별빛팬',
  nicknameChangedAt: null,
  bio: null,
  language: 'ko',
  role: 'DONOR',
  onboardedAt: NOW,
  profileImage: null,
  shelter: null,
  authProviders: [{ provider: 'KAKAO', email: 'fan@example.com', emailVerifiedAt: null }],
  ...overrides,
});

const uniqueViolation = () =>
  new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'test' });

const expectError = async (promise: Promise<unknown>, code: string) => {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppException);
  expect((error as AppException).error.code).toBe(code);
};

describe('UsersService', () => {
  let service: UsersService;
  const repo = {
    findAuthState: vi.fn(),
    findProfile: vi.fn(),
    findSummaries: vi.fn(),
    findPublicProfile: vi.fn(),
    findIdByNickname: vi.fn(),
    findForNicknameChange: vi.fn(),
    completeOnboarding: vi.fn(),
    updateProfile: vi.fn(),
    requestWithdrawal: vi.fn(),
    cancelWithdrawal: vi.fn(),
    findIdentityVerification: vi.fn(),
    findOtherUserByIdentityVerification: vi.fn(),
    saveIdentityVerification: vi.fn(),
    hasUnsettledRevenue: vi.fn(),
    findMarketingAgreedAt: vi.fn(),
    agreeMarketing: vi.fn(),
    withdrawMarketing: vi.fn(),
    findMarketingAgreedIds: vi.fn(),
  };
  const media = { getOwnedMedia: vi.fn(), attach: vi.fn(), urlFor: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    media.urlFor.mockImplementation((file: { storageKey: string } | null) =>
      file ? `https://cdn.example.com/${file.storageKey}` : null,
    );
    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: UsersRepository, useValue: repo },
        { provide: MediaService, useValue: media },
      ],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  describe('getAuthState', () => {
    it('기간이 남은 정지는 suspended', async () => {
      repo.findAuthState.mockResolvedValue(
        authState({ status: 'SUSPENDED', suspendedUntil: new Date(NOW.getTime() + DAY_MS) }),
      );
      expect((await service.getAuthState('usr_1', NOW))?.suspended).toBe(true);
    });

    it('기간이 지난 정지는 suspended가 아니다', async () => {
      repo.findAuthState.mockResolvedValue(
        authState({ status: 'SUSPENDED', suspendedUntil: new Date(NOW.getTime() - 1) }),
      );
      expect((await service.getAuthState('usr_1', NOW))?.suspended).toBe(false);
    });

    it('sessionId를 넘기면 같은 조회로 세션이 살아 있는지 확인한다', async () => {
      repo.findAuthState.mockResolvedValue(authState({ authSessions: [{ id: 'ses_1' }] }));
      expect(await service.getAuthState('usr_1', NOW, 'ses_1')).toMatchObject({
        sessionActive: true,
      });
      expect(repo.findAuthState).toHaveBeenCalledWith('usr_1', 'ses_1');

      // 폐기된(또는 없는) 세션은 조회 결과가 비어 있다
      repo.findAuthState.mockResolvedValue(authState({ authSessions: [] }));
      expect(await service.getAuthState('usr_1', NOW, 'ses_1')).toMatchObject({
        sessionActive: false,
      });
    });

    it('탈퇴 요청한 계정은 active가 아니고 withdrawalPending', async () => {
      repo.findAuthState.mockResolvedValue(authState({ withdrawalRequestedAt: NOW }));
      const state = await service.getAuthState('usr_1', NOW);
      expect(state).toMatchObject({ active: false, withdrawalPending: true });
    });
  });

  describe('findPublicProfile', () => {
    it('공개 프로필에 이미지 URL과 소개를 담는다', async () => {
      repo.findPublicProfile.mockResolvedValue({
        id: 'usr_2',
        nickname: '뽀삐이모',
        bio: '오늘도 화이팅',
        profileImage: { purpose: 'PROFILE', storageKey: 'public/profile/p.jpg' },
      });
      media.urlFor.mockReturnValue('https://cdn.example.com/public/profile/p.jpg');

      await expect(service.findPublicProfile('usr_2')).resolves.toEqual({
        id: 'usr_2',
        nickname: '뽀삐이모',
        profileImageUrl: 'https://cdn.example.com/public/profile/p.jpg',
        bio: '오늘도 화이팅',
      });
    });

    it('없거나 탈퇴한 사용자면 null', async () => {
      repo.findPublicProfile.mockResolvedValue(null);
      await expect(service.findPublicProfile('usr_x')).resolves.toBeNull();
    });
  });

  describe('completeOnboarding', () => {
    const dto = {
      nickname: ' 별빛팬 ',
      birthDate: '2008-03-15',
      agreements: { terms: true, privacy: true, marketing: false },
    };

    it('닉네임을 정규화해 저장하고 SPONSOR 역할을 돌려준다', async () => {
      repo.findAuthState.mockResolvedValue(authState());
      repo.completeOnboarding.mockResolvedValue(true);

      const result = await service.completeOnboarding('usr_1', dto, NOW);

      expect(result).toEqual({ id: 'usr_1', nickname: '별빛팬', roles: ['SPONSOR'] });
      expect(repo.completeOnboarding).toHaveBeenCalledWith(
        'usr_1',
        expect.objectContaining({ nickname: '별빛팬', marketingAgreedAt: null, onboardedAt: NOW }),
      );
    });

    it('만 14세 미만이면 UNDER_AGE_14', async () => {
      await expectError(
        service.completeOnboarding('usr_1', { ...dto, birthDate: '2012-12-06' }, NOW),
        'UNDER_AGE_14',
      );
    });

    it('만 14세 생일 당일이면 가입할 수 있다', async () => {
      repo.findAuthState.mockResolvedValue(authState());
      repo.completeOnboarding.mockResolvedValue(true);
      await expect(
        service.completeOnboarding('usr_1', { ...dto, birthDate: '2012-12-05' }, NOW),
      ).resolves.toBeDefined();
    });

    it('필수 약관 미동의면 REQUIRED_AGREEMENT', async () => {
      await expectError(
        service.completeOnboarding(
          'usr_1',
          { ...dto, agreements: { terms: true, privacy: false } },
          NOW,
        ),
        'REQUIRED_AGREEMENT',
      );
    });

    it('닉네임 규칙 위반이면 INVALID_NICKNAME', async () => {
      await expectError(
        service.completeOnboarding('usr_1', { ...dto, nickname: '운영자' }, NOW),
        'INVALID_NICKNAME',
      );
    });

    it('닉네임 유니크 위반이면 NICKNAME_TAKEN', async () => {
      repo.findAuthState.mockResolvedValue(authState());
      repo.completeOnboarding.mockRejectedValue(uniqueViolation());
      await expectError(service.completeOnboarding('usr_1', dto, NOW), 'NICKNAME_TAKEN');
    });

    it('이미 입력했으면 ALREADY_ONBOARDED', async () => {
      repo.findAuthState.mockResolvedValue(authState({ onboardedAt: NOW }));
      repo.completeOnboarding.mockResolvedValue(false);
      await expectError(service.completeOnboarding('usr_1', dto, NOW), 'ALREADY_ONBOARDED');
    });
  });

  describe('checkNicknameAvailability', () => {
    it('다른 사람이 쓰면 TAKEN', async () => {
      repo.findIdByNickname.mockResolvedValue({ id: 'usr_2' });
      expect(await service.checkNicknameAvailability('usr_1', '별빛팬')).toEqual({
        available: false,
        reason: 'TAKEN',
      });
    });

    it('내 닉네임이면 사용 가능', async () => {
      repo.findIdByNickname.mockResolvedValue({ id: 'usr_1' });
      expect(await service.checkNicknameAvailability('usr_1', '별빛팬')).toEqual({
        available: true,
        reason: null,
      });
    });

    it('규칙 위반은 조회 없이 이유를 돌려준다', async () => {
      expect(await service.checkNicknameAvailability('usr_1', '별')).toEqual({
        available: false,
        reason: 'INVALID_LENGTH',
      });
      expect(repo.findIdByNickname).not.toHaveBeenCalled();
    });
  });

  describe('updateMe', () => {
    beforeEach(() => {
      repo.findProfile.mockResolvedValue(profile());
    });

    it('30일 안에 다시 바꾸면 NICKNAME_CHANGE_LIMIT', async () => {
      repo.findForNicknameChange.mockResolvedValue({
        nickname: '별빛팬',
        nicknameChangedAt: new Date(NOW.getTime() - 29 * DAY_MS),
      });
      await expectError(
        service.updateMe('usr_1', { nickname: '새닉네임' }, NOW),
        'NICKNAME_CHANGE_LIMIT',
      );
    });

    it('30일이 지나면 바꾸고 변경 시각을 남긴다', async () => {
      repo.findForNicknameChange.mockResolvedValue({
        nickname: '별빛팬',
        nicknameChangedAt: new Date(NOW.getTime() - 30 * DAY_MS),
      });
      await service.updateMe('usr_1', { nickname: '새닉네임' }, NOW);
      expect(repo.updateProfile).toHaveBeenCalledWith('usr_1', {
        nickname: '새닉네임',
        nicknameChangedAt: NOW,
      });
    });

    it('같은 닉네임이면 변경 제한에 걸리지 않고 저장하지 않는다', async () => {
      repo.findForNicknameChange.mockResolvedValue({ nickname: '별빛팬', nicknameChangedAt: NOW });
      await service.updateMe('usr_1', { nickname: '별빛팬' }, NOW);
      expect(repo.updateProfile).not.toHaveBeenCalled();
    });

    it('한 줄 소개가 50자를 넘으면 BIO_TOO_LONG', async () => {
      await expectError(service.updateMe('usr_1', { bio: 'a'.repeat(51) }, NOW), 'BIO_TOO_LONG');
    });

    it('내 프로필 이미지가 아니면 MEDIA_NOT_FOUND', async () => {
      media.getOwnedMedia.mockRejectedValue(new AppException(ErrorCode.MEDIA_NOT_FOUND));
      await expectError(
        service.updateMe('usr_1', { profileImageMediaId: 'med_1' }, NOW),
        'MEDIA_NOT_FOUND',
      );
      expect(media.getOwnedMedia).toHaveBeenCalledWith('usr_1', ['med_1'], {
        purpose: 'PROFILE',
        type: 'IMAGE',
      });
      expect(repo.updateProfile).not.toHaveBeenCalled();
    });

    it('프로필 이미지를 바꾸면 파일을 연결한 뒤 저장한다', async () => {
      media.getOwnedMedia.mockResolvedValue([{ id: 'med_1' }]);
      repo.findProfile.mockResolvedValue(profile());
      await service.updateMe('usr_1', { profileImageMediaId: 'med_1' }, NOW);
      expect(media.attach).toHaveBeenCalledWith(['med_1'], NOW);
      expect(repo.updateProfile).toHaveBeenCalledWith('usr_1', { profileImageId: 'med_1' });
      expect(media.attach.mock.invocationCallOrder[0]).toBeLessThan(
        repo.updateProfile.mock.invocationCallOrder[0],
      );
    });

    it('프로필 이미지를 지우면(null) 파일 확인 없이 비운다', async () => {
      repo.findProfile.mockResolvedValue(profile());
      await service.updateMe('usr_1', { profileImageMediaId: null }, NOW);
      expect(media.getOwnedMedia).not.toHaveBeenCalled();
      expect(media.attach).not.toHaveBeenCalled();
      expect(repo.updateProfile).toHaveBeenCalledWith('usr_1', { profileImageId: null });
    });

    it('응답은 CDN URL과 인증된 로그인 수단을 담는다', async () => {
      repo.findProfile.mockResolvedValue(
        profile({
          profileImage: { purpose: 'PROFILE', storageKey: 'profile/a.jpg' },
          authProviders: [
            { provider: 'KAKAO', email: 'fan@kakao.com', emailVerifiedAt: null },
            { provider: 'EMAIL', email: 'fan@example.com', emailVerifiedAt: null },
          ],
        }),
      );
      const me = await service.updateMe('usr_1', {}, NOW);
      expect(me.profileImageUrl).toBe('https://cdn.example.com/profile/a.jpg');
      expect(me.authProviders).toEqual([{ provider: 'kakao', email: 'fan@kakao.com' }]);
      expect(me.email).toBe('fan@kakao.com');
    });
  });

  describe('마케팅 수신 동의', () => {
    it('동의하면 동의 시각을 남기고, 거부하면 지운다', async () => {
      await service.setMarketingAgreement('usr_1', true, NOW);
      expect(repo.agreeMarketing).toHaveBeenCalledWith('usr_1', NOW);
      await service.setMarketingAgreement('usr_1', false, NOW);
      expect(repo.withdrawMarketing).toHaveBeenCalledWith('usr_1');
    });

    it('동의 시각이 있으면 동의한 것으로 본다', async () => {
      repo.findMarketingAgreedAt.mockResolvedValue({ marketingAgreedAt: NOW });
      expect(await service.isMarketingAgreed('usr_1')).toBe(true);
      repo.findMarketingAgreedAt.mockResolvedValue({ marketingAgreedAt: null });
      expect(await service.isMarketingAgreed('usr_1')).toBe(false);
    });
  });

  describe('requestWithdrawal', () => {
    it('30일 뒤로 탈퇴를 예약한다', async () => {
      repo.findAuthState.mockResolvedValue(authState());
      const result = await service.requestWithdrawal('usr_1', { reason: ' 그냥 ' }, NOW);
      const scheduledAt = new Date(NOW.getTime() + 30 * DAY_MS);
      expect(result).toEqual({ deleteScheduledAt: scheduledAt });
      expect(repo.requestWithdrawal).toHaveBeenCalledWith('usr_1', NOW, scheduledAt, '그냥');
    });

    it('보호소에 미지급 정산금이 있으면 UNSETTLED_REVENUE', async () => {
      repo.findAuthState.mockResolvedValue(authState({ role: 'SHELTER' }));
      repo.hasUnsettledRevenue.mockResolvedValue(true);
      await expectError(service.requestWithdrawal('usr_1', {}, NOW), 'UNSETTLED_REVENUE');
      expect(repo.requestWithdrawal).not.toHaveBeenCalled();
    });
  });

  describe('본인인증', () => {
    it('다른 계정이 쓴 본인인증 ID면 409 IDENTITY_VERIFICATION_IN_USE', async () => {
      repo.findOtherUserByIdentityVerification.mockResolvedValue({ id: 'usr_2' });
      await expectError(
        service.saveIdentityVerification('usr_1', 'iv_1', NOW),
        'IDENTITY_VERIFICATION_IN_USE',
      );
      expect(repo.saveIdentityVerification).not.toHaveBeenCalled();
    });

    it('저장한 본인인증 ID와 같을 때만 인증된 것으로 본다', async () => {
      repo.findIdentityVerification.mockResolvedValue({
        identityVerificationId: 'iv_1',
        identityVerifiedAt: NOW,
      });
      await expect(service.isIdentityVerified('usr_1', 'iv_1')).resolves.toBe(true);
      await expect(service.isIdentityVerified('usr_1', 'iv_2')).resolves.toBe(false);
    });
  });
});

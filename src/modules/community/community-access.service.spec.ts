import { Test } from '@nestjs/testing';
import { AppException } from '../../common/exceptions/app.exception.js';
import { CommunityAccessRepository } from './community-access.repository.js';
import { CommunityAccessService } from './community-access.service.js';

const NOW = new Date('2026-12-05T03:00:00Z');

const sponsorship = (userId: string, shelterId: string, startedAt: string, name = shelterId) => ({
  userId,
  shelterId,
  startedAt: new Date(startedAt),
  shelter: { name },
});

const expectCode = async (promise: Promise<unknown>, code: string) => {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppException);
  expect((error as AppException).error.code).toBe(code);
};

describe('CommunityAccessService', () => {
  let service: CommunityAccessService;
  const repo = {
    hasActiveSponsorship: vi.fn(),
    findActiveSponsorships: vi.fn(),
    findBlockRelatedUserIds: vi.fn(),
    isBlocking: vi.fn(),
    hasBlockBetween: vi.fn(),
    hasCommunityRestriction: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [CommunityAccessService, { provide: CommunityAccessRepository, useValue: repo }],
    }).compile();
    service = moduleRef.get(CommunityAccessService);
  });

  describe('assertSponsor', () => {
    it('후원 중인 보호소가 없으면 SUBSCRIPTION_REQUIRED', async () => {
      repo.hasActiveSponsorship.mockResolvedValue(false);
      await expectCode(service.assertSponsor('usr_1', NOW), 'SUBSCRIPTION_REQUIRED');
      expect(repo.hasActiveSponsorship).toHaveBeenCalledWith('usr_1', NOW);
    });

    it('후원 중이면 통과한다', async () => {
      repo.hasActiveSponsorship.mockResolvedValue(true);
      await expect(service.assertSponsor('usr_1', NOW)).resolves.toBeUndefined();
    });
  });

  it('커뮤니티 이용 제한 중이면 SUSPENDED', async () => {
    repo.hasCommunityRestriction.mockResolvedValue(true);
    await expectCode(service.assertNotRestricted('usr_1', NOW), 'SUSPENDED');
  });

  describe('getSponsoredDays', () => {
    beforeEach(() => {
      // 오래된 후원부터 온다
      repo.findActiveSponsorships.mockResolvedValue([
        sponsorship('usr_1', 'shl_a', '2026-11-01T00:00:00Z'),
        sponsorship('usr_2', 'shl_b', '2026-12-05T01:00:00Z'),
        sponsorship('usr_1', 'shl_b', '2026-12-01T00:00:00Z'),
      ]);
    });

    it('가장 오래된 후원 기준으로 사용자별 일수를 센다', async () => {
      const days = await service.getSponsoredDays(['usr_1', 'usr_2', 'usr_3', 'usr_1'], NOW);
      expect(repo.findActiveSponsorships).toHaveBeenCalledWith(['usr_1', 'usr_2', 'usr_3'], NOW);
      expect(Object.fromEntries(days)).toEqual({ usr_1: 35, usr_2: 1 });
    });

    it('보호소를 지정하면 그 보호소 후원만 센다', async () => {
      const days = await service.getSponsoredDays(['usr_1', 'usr_2'], NOW, 'shl_b');
      expect(Object.fromEntries(days)).toEqual({ usr_1: 5, usr_2: 1 });
    });

    it('대상이 없으면 조회하지 않는다', async () => {
      expect((await service.getSponsoredDays([], NOW)).size).toBe(0);
      expect(repo.findActiveSponsorships).not.toHaveBeenCalled();
    });
  });

  it('후원 보호소 요약은 개수와 가장 먼저 후원한 보호소 이름', async () => {
    repo.findActiveSponsorships.mockResolvedValue([
      sponsorship('usr_1', 'shl_a', '2026-11-01T00:00:00Z', '행복한 보호소'),
      sponsorship('usr_1', 'shl_b', '2026-12-01T00:00:00Z', '푸른 보호소'),
    ]);
    await expect(service.getSponsoredShelterSummary('usr_1', NOW)).resolves.toEqual({
      count: 2,
      firstShelterName: '행복한 보호소',
    });

    repo.findActiveSponsorships.mockResolvedValue([]);
    await expect(service.getSponsoredShelterSummary('usr_1', NOW)).resolves.toEqual({
      count: 0,
      firstShelterName: null,
    });
  });
});

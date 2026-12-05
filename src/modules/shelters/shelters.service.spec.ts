import { Test } from '@nestjs/testing';
import { MediaService } from '../media/media.service.js';
import { SheltersRepository } from './shelters.repository.js';
import { SheltersService } from './shelters.service.js';

const NOW = new Date('2026-12-05T03:00:00Z');

const shelterRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'shl_1',
  ownerUserId: 'usr_1',
  name: '행복한 보호소',
  verified: true,
  sido: '광주광역시',
  sigungu: '광산구',
  isPublished: true,
  publishAt: null,
  adminStatus: 'NORMAL',
  allowMediaSave: false,
  welcomeMessage: null,
  profileImage: { purpose: 'PROFILE', storageKey: 'public/profile/a.jpg' },
  ...overrides,
});

describe('SheltersService (공통 조회)', () => {
  let service: SheltersService;
  const repo = {
    findSummaryByOwner: vi.fn(),
    findSummaryById: vi.fn(),
    findSummariesByIds: vi.fn(),
  };
  const mediaService = {
    urlFor: vi.fn((m: { storageKey: string } | null) => (m ? `cdn/${m.storageKey}` : null)),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        SheltersService,
        { provide: SheltersRepository, useValue: repo },
        { provide: MediaService, useValue: mediaService },
      ],
    }).compile();
    service = moduleRef.get(SheltersService);
  });

  it('내 보호소가 없으면 404 SHELTER_NOT_FOUND', async () => {
    repo.findSummaryByOwner.mockResolvedValue(null);
    await expect(service.getMyShelterId('usr_1')).rejects.toMatchObject({
      error: { code: 'SHELTER_NOT_FOUND' },
    });
  });

  it('내 보호소 요약에 지역·이미지 URL·공개 여부를 담는다', async () => {
    repo.findSummaryByOwner.mockResolvedValue(shelterRow());
    const shelter = await service.getMyShelter('usr_1', NOW);
    expect(shelter).toMatchObject({
      id: 'shl_1',
      region: '광주광역시 광산구',
      profileImageUrl: 'cdn/public/profile/a.jpg',
      isPublic: true,
    });
  });

  it('운영 정지된 보호소는 쓰기 API에서 403 SHELTER_SUSPENDED', async () => {
    repo.findSummaryByOwner.mockResolvedValue(shelterRow({ adminStatus: 'SUSPENDED' }));
    await expect(service.getMyActiveShelter('usr_1', NOW)).rejects.toMatchObject({
      error: { code: 'SHELTER_SUSPENDED' },
    });
  });

  it.each([
    ['비공개', { isPublished: false }],
    ['공개 예정 시각 전', { publishAt: new Date('2026-12-06T00:00:00Z') }],
    ['운영 정지', { adminStatus: 'SUSPENDED' }],
  ])('%s 보호소는 assertPublished에서 404', async (_, overrides) => {
    repo.findSummaryById.mockResolvedValue(shelterRow(overrides));
    await expect(service.assertPublished('shl_1', NOW)).rejects.toMatchObject({
      error: { code: 'SHELTER_NOT_FOUND' },
    });
  });

  it('공개 예정 시각이 지난 보호소는 공개 보호소다', async () => {
    repo.findSummaryById.mockResolvedValue(shelterRow({ publishAt: new Date('2026-12-01') }));
    await expect(service.assertPublished('shl_1', NOW)).resolves.toMatchObject({ id: 'shl_1' });
  });

  it('요약은 요청한 순서로, 없는 ID는 빼고 돌려준다', async () => {
    repo.findSummariesByIds.mockResolvedValue([
      shelterRow({ id: 'shl_2', name: 'B' }),
      shelterRow({ id: 'shl_1', name: 'A' }),
    ]);
    const result = await service.findSummariesByIds(['shl_1', 'shl_9', 'shl_2', 'shl_1']);
    expect(repo.findSummariesByIds).toHaveBeenCalledWith(['shl_1', 'shl_9', 'shl_2']);
    expect(result.map((s) => s.id)).toEqual(['shl_1', 'shl_2']);
  });
});

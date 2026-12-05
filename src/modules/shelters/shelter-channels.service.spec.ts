import { Test } from '@nestjs/testing';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { MediaService } from '../media/media.service.js';
import {
  decodeShelterCursor,
  encodeShelterCursor,
  ShelterChannelsService,
  sponsoredDays,
} from './shelter-channels.service.js';
import { SheltersRepository } from './shelters.repository.js';
import { SheltersService } from './shelters.service.js';

const NOW = new Date('2026-12-05T03:00:00Z');

const channelRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'shl_1',
  ownerUserId: 'usr_owner',
  name: '행복한 보호소',
  verified: true,
  sido: '광주광역시',
  sigungu: '광산구',
  isPublished: true,
  publishAt: null,
  adminStatus: 'NORMAL',
  allowMediaSave: false,
  welcomeMessage: null,
  profileImage: null,
  operationType: 'PRIVATE',
  intro: null,
  address: '광주광역시 광산구 송정로 1',
  showDetailAddress: false,
  contact: '062-000-0000',
  consultationHours: null,
  bannerImage: null,
  ...overrides,
});

const STATS = { animalCount: 40, urgentAnimalCount: 3, sponsorCount: 128, isLive: false };

describe('ShelterChannelsService', () => {
  let service: ShelterChannelsService;
  const repo = {
    findChannelById: vi.fn(),
    updateChannel: vi.fn(),
    findStats: vi.fn(),
    searchPublic: vi.fn(),
    findSummariesByIds: vi.fn(),
    findCurrentSponsorship: vi.fn(),
  };
  const sheltersService = { getMyShelter: vi.fn(), getMyActiveShelter: vi.fn() };
  const mediaService = {
    getOwnedMedia: vi.fn(),
    attach: vi.fn(),
    urlFor: vi.fn((m: { storageKey: string } | null) => (m ? `cdn/${m.storageKey}` : null)),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    repo.findStats.mockResolvedValue(new Map([['shl_1', STATS]]));
    repo.findCurrentSponsorship.mockResolvedValue(null);
    const moduleRef = await Test.createTestingModule({
      providers: [
        ShelterChannelsService,
        { provide: SheltersRepository, useValue: repo },
        { provide: SheltersService, useValue: sheltersService },
        { provide: MediaService, useValue: mediaService },
      ],
    }).compile();
    service = moduleRef.get(ShelterChannelsService);
  });

  describe('getChannel', () => {
    it('상세 주소를 공개하지 않으면 address는 null, 통계는 함께 준다', async () => {
      repo.findChannelById.mockResolvedValue(channelRow());
      const result = await service.getChannel('shl_1', undefined, NOW);
      expect(result).toMatchObject({
        shelterId: 'shl_1',
        region: '광주광역시 광산구',
        address: null,
        ...STATS,
        mySponsorship: null,
      });
      expect(repo.findCurrentSponsorship).not.toHaveBeenCalled();
    });

    it('비공개 채널은 다른 사람에게 404 SHELTER_NOT_FOUND', async () => {
      repo.findChannelById.mockResolvedValue(channelRow({ isPublished: false }));
      await expect(service.getChannel('shl_1', 'usr_2', NOW)).rejects.toMatchObject({
        error: { code: 'SHELTER_NOT_FOUND' },
      });
    });

    it('공개 예정 시각 전이거나 운영 정지면 숨긴다', async () => {
      repo.findChannelById.mockResolvedValue(
        channelRow({ publishAt: new Date('2026-12-10T00:00:00Z') }),
      );
      await expect(service.getChannel('shl_1', undefined, NOW)).rejects.toBeInstanceOf(
        AppException,
      );
      repo.findChannelById.mockResolvedValue(channelRow({ adminStatus: 'SUSPENDED' }));
      await expect(service.getChannel('shl_1', undefined, NOW)).rejects.toBeInstanceOf(
        AppException,
      );
    });

    it('보호소 본인은 비공개여도 보고, 상세 주소도 보인다', async () => {
      repo.findChannelById.mockResolvedValue(channelRow({ isPublished: false }));
      const result = await service.getChannel('shl_1', 'usr_owner', NOW);
      expect(result.address).toBe('광주광역시 광산구 송정로 1');
      expect(repo.findCurrentSponsorship).not.toHaveBeenCalled();
    });

    it('0원 후원도 내 후원으로 보여 주고 후원 일수는 시작일을 1일째로 센다', async () => {
      repo.findChannelById.mockResolvedValue(channelRow());
      repo.findCurrentSponsorship.mockResolvedValue({
        status: 'ACTIVE',
        monthlyAmount: 0,
        startedAt: new Date('2026-12-01T10:00:00Z'),
      });
      const result = await service.getChannel('shl_1', 'usr_2', NOW);
      expect(result.mySponsorship).toEqual({
        status: 'ACTIVE',
        monthlyAmount: 0,
        sponsoredDays: 4,
      });
    });
  });

  describe('updateMyChannel', () => {
    beforeEach(() => {
      sheltersService.getMyActiveShelter.mockResolvedValue({ id: 'shl_1' });
      repo.updateChannel.mockResolvedValue(channelRow());
    });

    it('운영 정지 중이면 막는다', async () => {
      sheltersService.getMyActiveShelter.mockRejectedValue(
        new AppException(ErrorCode.SHELTER_SUSPENDED),
      );
      await expect(service.updateMyChannel('usr_owner', { name: '새 이름' })).rejects.toMatchObject(
        { error: { code: 'SHELTER_SUSPENDED' } },
      );
      expect(repo.updateChannel).not.toHaveBeenCalled();
    });

    it('직접 공개하면 공개 예정 시각을 지운다', async () => {
      await service.updateMyChannel('usr_owner', { isPublished: true }, NOW);
      expect(repo.updateChannel).toHaveBeenCalledWith(
        'shl_1',
        expect.objectContaining({ isPublished: true, publishAt: null }),
      );
    });

    it('빈 문자열은 null로 지우고, 이미지 null은 삭제 · 새 이미지는 본인 파일인지 확인한다', async () => {
      await service.updateMyChannel(
        'usr_owner',
        { intro: '', profileImageMediaId: null, bannerImageMediaId: 'med_banner' },
        NOW,
      );
      expect(mediaService.getOwnedMedia).toHaveBeenCalledWith('usr_owner', ['med_banner'], {
        purpose: 'PROFILE',
        type: 'IMAGE',
      });
      const data = repo.updateChannel.mock.calls[0][1];
      expect(data).toMatchObject({
        intro: null,
        profileImageId: null,
        bannerImageId: 'med_banner',
      });
      expect(data).not.toHaveProperty('publishAt');
      expect(mediaService.attach).toHaveBeenCalledWith(['med_banner'], NOW);
    });
  });

  describe('search', () => {
    const row = (id: string, urgentAnimalCount: number) => ({
      id,
      name: id,
      animalCount: 10,
      urgentAnimalCount,
      sponsorCount: 0,
      isLive: false,
    });

    it('limit+1건으로 다음 페이지를 판단하고 마지막 항목의 정렬 값으로 커서를 만든다', async () => {
      repo.searchPublic.mockResolvedValue([row('shl_3', 5), row('shl_2', 2), row('shl_1', 1)]);
      repo.findSummariesByIds.mockImplementation((ids: string[]) =>
        Promise.resolve(ids.map((id) => channelRow({ id }))),
      );
      const result = await service.search({ limit: 2, sort: 'URGENT' }, NOW);

      expect(result.items.map((item) => item.shelterId)).toEqual(['shl_3', 'shl_2']);
      expect(result.hasNext).toBe(true);
      expect(decodeShelterCursor(result.nextCursor!, 'URGENT')).toEqual({ value: 2, id: 'shl_2' });
      expect(repo.searchPublic).toHaveBeenCalledWith(
        { query: undefined, sido: undefined, sigungu: undefined },
        'URGENT',
        undefined,
        3,
        NOW,
      );
    });

    it('정렬과 맞지 않는 커서는 400 INVALID_INPUT', async () => {
      const nameCursor = encodeShelterCursor({ value: '행복', id: 'shl_1' });
      await expect(
        service.search({ limit: 20, sort: 'URGENT', cursor: nameCursor }),
      ).rejects.toMatchObject({ error: { code: 'INVALID_INPUT' } });
      await expect(
        service.search({ limit: 20, sort: 'NAME', cursor: 'not-a-cursor' }),
      ).rejects.toMatchObject({ error: { code: 'INVALID_INPUT' } });
    });
  });

  it('sponsoredDays: 당일은 1일, 하루 지나면 2일', () => {
    expect(sponsoredDays(NOW, NOW)).toBe(1);
    expect(sponsoredDays(new Date('2026-12-04T03:00:00Z'), NOW)).toBe(2);
  });
});

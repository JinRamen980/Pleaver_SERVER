import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import { AppException } from '../../common/exceptions/app.exception.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PushSender } from '../../infra/push/push-sender.js';
import { QueueName } from '../../infra/queue/queue.constants.js';
import { DevicesService } from '../devices/devices.service.js';
import { MediaService } from '../media/media.service.js';
import { UsersService } from '../users/users.service.js';
import { NotificationsRepository } from './notifications.repository.js';
import { NotificationsService } from './notifications.service.js';

const NOW = new Date('2026-12-05T03:00:00Z');

const expectError = async (promise: Promise<unknown>, code: string) => {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppException);
  expect((error as AppException).error.code).toBe(code);
};

const shelter = (id: string, name: string) => ({ id, name, profileImage: null });
const userSetting = (overrides: Record<string, unknown> = {}) => ({
  pushEnabled: true,
  newFollower: true,
  adoptionStatus: true,
  favoriteAnimal: true,
  nearbyUrgentAnimal: true,
  ...overrides,
});
const shelterSetting = (overrides: Record<string, unknown> = {}) => ({
  message: true,
  live: true,
  post: true,
  adoption: true,
  ...overrides,
});

describe('NotificationsService', () => {
  let service: NotificationsService;
  const repo = {
    findUserSetting: vi.fn(),
    findShelterSettings: vi.fn(),
    findSponsoredShelters: vi.fn(),
    saveSettings: vi.fn(),
    findPushPreferences: vi.fn(),
  };
  const users = {
    isMarketingAgreed: vi.fn(),
    setMarketingAgreement: vi.fn(),
    findMarketingAgreedUserIds: vi.fn(),
  };
  const devices = { findPushTargets: vi.fn(), removeByPushTokens: vi.fn() };
  const media = { urlFor: vi.fn() };
  const pushSender = { send: vi.fn() };
  const queue = { addBulk: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    repo.findUserSetting.mockResolvedValue(null);
    repo.findShelterSettings.mockResolvedValue([]);
    repo.findSponsoredShelters.mockResolvedValue([]);
    repo.findPushPreferences.mockResolvedValue({ settings: [], shelterSettings: [] });
    users.isMarketingAgreed.mockResolvedValue(false);
    media.urlFor.mockReturnValue(null);
    devices.removeByPushTokens.mockResolvedValue(0);

    const moduleRef = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: NotificationsRepository, useValue: repo },
        { provide: UsersService, useValue: users },
        { provide: DevicesService, useValue: devices },
        { provide: MediaService, useValue: media },
        { provide: PushSender, useValue: pushSender },
        { provide: getQueueToken(QueueName.NOTIFICATION_PUSH), useValue: queue },
      ],
    }).compile();
    service = moduleRef.get(NotificationsService);
  });

  describe('getSettings', () => {
    it('설정 행이 없으면 모두 기본값 true, 마케팅은 동의 여부를 따른다', async () => {
      users.isMarketingAgreed.mockResolvedValue(true);
      const result = await service.getSettings('usr_1', NOW);
      expect(result).toEqual({
        pushEnabled: true,
        marketing: true,
        newFollower: true,
        adoptionStatus: true,
        favoriteAnimal: true,
        nearbyUrgentAnimal: true,
        shelters: [],
      });
    });

    it('후원 중인 보호소는 기본값으로, 저장한 설정은 그 값으로 이름순으로 보여 준다', async () => {
      repo.findSponsoredShelters.mockResolvedValue([
        shelter('shl_2', '햇살보호소'),
        shelter('shl_1', '가나보호소'),
      ]);
      repo.findShelterSettings.mockResolvedValue([
        { ...shelterSetting({ live: false }), shelter: shelter('shl_2', '햇살보호소') },
        { ...shelterSetting({ post: false }), shelter: shelter('shl_3', '다람보호소') },
      ]);

      const result = await service.getSettings('usr_1', NOW);

      expect(result.shelters.map((s) => [s.shelterId, s.live, s.post])).toEqual([
        ['shl_1', true, true],
        ['shl_3', true, false],
        ['shl_2', false, true],
      ]);
      expect(repo.findSponsoredShelters).toHaveBeenCalledWith('usr_1', NOW);
    });
  });

  describe('updateSettings', () => {
    it('보낸 항목만 저장하고 같은 보호소는 합친다', async () => {
      await service.updateSettings(
        'usr_1',
        {
          pushEnabled: false,
          shelters: [
            { shelterId: 'shl_1', message: false },
            { shelterId: 'shl_1', live: false },
          ],
        },
        NOW,
      );
      expect(repo.saveSettings).toHaveBeenCalledWith('usr_1', { pushEnabled: false }, [
        { shelterId: 'shl_1', message: false, live: false },
      ]);
      expect(users.setMarketingAgreement).not.toHaveBeenCalled();
    });

    it('marketing은 회원의 마케팅 수신 동의로 저장한다', async () => {
      await service.updateSettings('usr_1', { marketing: true }, NOW);
      expect(users.setMarketingAgreement).toHaveBeenCalledWith('usr_1', true, NOW);
      expect(repo.saveSettings).not.toHaveBeenCalled();
    });

    it('없는 보호소면 SHELTER_NOT_FOUND', async () => {
      repo.saveSettings.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('fk', { code: 'P2003', clientVersion: 'test' }),
      );
      await expectError(
        service.updateSettings('usr_1', { shelters: [{ shelterId: 'shl_x', post: false }] }, NOW),
        'SHELTER_NOT_FOUND',
      );
    });
  });

  describe('enqueue', () => {
    it('수신자를 500명씩 나눠 결정적인 작업 ID로 넣는다', async () => {
      const userIds = Array.from({ length: 1001 }, (_, i) => `usr_${i}`);
      await service.enqueue({
        key: 'msg:01',
        userIds: [...userIds, 'usr_0'],
        category: 'MESSAGE',
        shelterId: 'shl_1',
        title: '새 소식',
        body: '안녕',
      });

      const jobs = queue.addBulk.mock.calls[0][0] as {
        data: { userIds: string[] };
        opts: { jobId: string };
      }[];
      expect(jobs.map((job) => job.opts.jobId)).toEqual([
        'MESSAGE-msg_01-0',
        'MESSAGE-msg_01-1',
        'MESSAGE-msg_01-2',
      ]);
      expect(jobs.map((job) => job.data.userIds.length)).toEqual([500, 500, 1]);
      expect(jobs[0].data).toMatchObject({
        category: 'MESSAGE',
        shelterId: 'shl_1',
        title: '새 소식',
      });
    });

    it('보호소 분류인데 shelterId가 없으면 던진다', async () => {
      await expect(
        service.enqueue({ key: 'k', userIds: ['usr_1'], category: 'LIVE', title: 't', body: 'b' }),
      ).rejects.toThrow('shelterId');
    });

    it('수신자가 없으면 넣지 않는다', async () => {
      await service.enqueue({ key: 'k', userIds: [], category: 'SYSTEM', title: 't', body: 'b' });
      expect(queue.addBulk).not.toHaveBeenCalled();
    });
  });

  describe('filterRecipients', () => {
    it('전체 푸시를 끈 사용자는 어떤 분류도 받지 않는다', async () => {
      repo.findPushPreferences.mockResolvedValue({
        settings: [{ userId: 'usr_1', ...userSetting({ pushEnabled: false }) }],
        shelterSettings: [],
      });
      expect(await service.filterRecipients(['usr_1', 'usr_2'], 'SYSTEM')).toEqual(['usr_2']);
    });

    it('보호소 분류는 해당 보호소 설정을 본다', async () => {
      repo.findPushPreferences.mockResolvedValue({
        settings: [],
        shelterSettings: [{ userId: 'usr_1', ...shelterSetting({ live: false }) }],
      });
      expect(await service.filterRecipients(['usr_1', 'usr_2'], 'LIVE', 'shl_1')).toEqual([
        'usr_2',
      ]);
      expect(repo.findPushPreferences).toHaveBeenCalledWith(['usr_1', 'usr_2'], 'shl_1');
    });

    it('사용자 분류는 사용자 설정 항목을 본다', async () => {
      repo.findPushPreferences.mockResolvedValue({
        settings: [{ userId: 'usr_2', ...userSetting({ favoriteAnimal: false }) }],
        shelterSettings: [],
      });
      expect(await service.filterRecipients(['usr_1', 'usr_2'], 'FAVORITE_ANIMAL')).toEqual([
        'usr_1',
      ]);
      expect(repo.findPushPreferences).toHaveBeenCalledWith(['usr_1', 'usr_2'], undefined);
    });

    it('마케팅은 수신 동의한 사용자만', async () => {
      users.findMarketingAgreedUserIds.mockResolvedValue(['usr_2']);
      expect(await service.filterRecipients(['usr_1', 'usr_2'], 'MARKETING')).toEqual(['usr_2']);
    });
  });

  describe('dispatch', () => {
    const job = {
      userIds: ['usr_1', 'usr_2'],
      category: 'MESSAGE' as const,
      shelterId: 'shl_1',
      title: '새 소식',
      body: '안녕',
      data: { messageId: 'msg_1' },
      link: '/chats/shl_1',
    };

    it('기기마다 보내고 FCM이 무효라고 한 토큰은 지운다', async () => {
      devices.findPushTargets.mockResolvedValue([
        { id: 'dev_1', userId: 'usr_1', platform: 'WEB', pushToken: 't1', language: 'ko' },
        { id: 'dev_2', userId: 'usr_2', platform: 'WEB', pushToken: 't2', language: 'ko' },
        { id: 'dev_3', userId: 'usr_2', platform: 'IOS', pushToken: 't3', language: 'en' },
      ]);
      pushSender.send.mockResolvedValue([
        { token: 't1', ok: true },
        { token: 't2', ok: false, error: 'UNREGISTERED' },
        { token: 't3', ok: false, error: 'RETRYABLE' },
      ]);
      devices.removeByPushTokens.mockResolvedValue(1);

      const result = await service.dispatch(job);

      expect(result).toEqual({ recipients: 2, sent: 1, failed: 2, removedTokens: 1 });
      expect(pushSender.send.mock.calls[0][0][0]).toEqual({
        token: 't1',
        title: '새 소식',
        body: '안녕',
        data: { messageId: 'msg_1', category: 'MESSAGE' },
        link: '/chats/shl_1',
      });
      expect(devices.removeByPushTokens).toHaveBeenCalledWith(['t2']);
    });

    it('보낼 기기가 없으면 발송하지 않는다', async () => {
      devices.findPushTargets.mockResolvedValue([]);
      const result = await service.dispatch(job);
      expect(result).toEqual({ recipients: 2, sent: 0, failed: 0, removedTokens: 0 });
      expect(pushSender.send).not.toHaveBeenCalled();
    });
  });
});

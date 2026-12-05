import { Test } from '@nestjs/testing';
import { Prisma } from '../../generated/prisma/client.js';
import { DevicesRepository } from './devices.repository.js';
import { DevicesService } from './devices.service.js';

const uniqueViolation = () =>
  new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'test' });

describe('DevicesService', () => {
  let service: DevicesService;
  const repo = {
    upsert: vi.fn(),
    deleteById: vi.fn(),
    deleteByPushTokens: vi.fn(),
    findByUserIds: vi.fn(),
  };
  const dto = { deviceId: 'web-1', platform: 'WEB', pushToken: 'fcm-token' } as const;

  beforeEach(async () => {
    vi.resetAllMocks();
    repo.upsert.mockResolvedValue('dev_1');
    const moduleRef = await Test.createTestingModule({
      providers: [DevicesService, { provide: DevicesRepository, useValue: repo }],
    }).compile();
    service = moduleRef.get(DevicesService);
  });

  describe('register', () => {
    it('기본값(언어 ko)을 채워 세션과 함께 upsert한다', async () => {
      await service.register('usr_1', 'ses_1', dto);
      expect(repo.upsert).toHaveBeenCalledWith({
        newId: expect.stringMatching(/^dev_/),
        userId: 'usr_1',
        clientDeviceId: 'web-1',
        platform: 'WEB',
        pushToken: 'fcm-token',
        appVersion: null,
        language: 'ko',
        sessionId: 'ses_1',
      });
    });

    it('동시 등록으로 유니크 충돌이 나면 한 번 다시 시도한다', async () => {
      repo.upsert.mockRejectedValueOnce(uniqueViolation()).mockResolvedValueOnce('dev_1');
      await service.register('usr_1', undefined, { ...dto, language: 'en', appVersion: '1.0.0' });
      expect(repo.upsert).toHaveBeenCalledTimes(2);
      expect(repo.upsert.mock.calls[1][0]).toMatchObject({ language: 'en', appVersion: '1.0.0' });
    });

    it('다른 에러는 그대로 던진다', async () => {
      repo.upsert.mockRejectedValue(new Error('db down'));
      await expect(service.register('usr_1', undefined, dto)).rejects.toThrow('db down');
      expect(repo.upsert).toHaveBeenCalledTimes(1);
    });
  });

  it('무효 토큰 삭제는 중복을 빼고, 빈 목록이면 조회하지 않는다', async () => {
    repo.deleteByPushTokens.mockResolvedValue(1);
    expect(await service.removeByPushTokens([])).toBe(0);
    expect(repo.deleteByPushTokens).not.toHaveBeenCalled();
    await service.removeByPushTokens(['a', 'a']);
    expect(repo.deleteByPushTokens).toHaveBeenCalledWith(['a']);
  });
});

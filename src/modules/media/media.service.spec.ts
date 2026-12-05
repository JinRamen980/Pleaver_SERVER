import { Test } from '@nestjs/testing';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ObjectStorage } from '../../infra/storage/object-storage.js';
import { MediaRepository } from './media.repository.js';
import { MediaService } from './media.service.js';

const NOW = new Date('2026-12-05T03:00:00Z');
const MB = 1024 * 1024;

const expectError = async (promise: Promise<unknown>, code: string) => {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppException);
  expect((error as AppException).error.code).toBe(code);
};

const media = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  ownerUserId: 'usr_1',
  purpose: 'MESSAGE',
  type: 'IMAGE',
  contentType: 'image/jpeg',
  size: 100,
  storageKey: `public/message/202612/${id}.jpg`,
  status: 'PENDING',
  width: null,
  height: null,
  durationMs: null,
  thumbnailKey: null,
  ...overrides,
});

describe('MediaService', () => {
  let service: MediaService;
  const repo = { create: vi.fn(), findOwned: vi.fn(), markAttached: vi.fn() };
  const storage = {
    isConfigured: vi.fn(),
    createUploadUrl: vi.fn(),
    createDownloadUrl: vi.fn(),
    publicUrl: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    storage.isConfigured.mockReturnValue(true);
    storage.createUploadUrl.mockResolvedValue('https://s3/presigned');
    storage.publicUrl.mockImplementation((key: string) => `https://cdn/${key}`);
    const moduleRef = await Test.createTestingModule({
      providers: [
        MediaService,
        { provide: MediaRepository, useValue: repo },
        { provide: ObjectStorage, useValue: storage },
      ],
    }).compile();
    service = moduleRef.get(MediaService);
  });

  describe('createUploadUrl', () => {
    const dto = { purpose: 'MESSAGE', type: 'IMAGE', contentType: 'image/jpeg', size: 2 * MB };

    it('PENDING 파일을 만들고 서명 URL과 만료 정보를 돌려준다', async () => {
      const result = await service.createUploadUrl('usr_1', dto as never, NOW);

      expect(result).toEqual({
        mediaId: expect.stringMatching(/^med_/),
        uploadUrl: 'https://s3/presigned',
        expiresIn: 600,
        expiresAt: new Date(NOW.getTime() + 600_000),
      });
      const key = `public/message/202612/${result.mediaId}.jpg`;
      expect(storage.createUploadUrl).toHaveBeenCalledWith({
        key,
        contentType: 'image/jpeg',
        contentLength: 2 * MB,
        expiresIn: 600,
      });
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ id: result.mediaId, ownerUserId: 'usr_1', storageKey: key }),
      );
    });

    it('증빙 서류는 private/ 아래에 둔다', async () => {
      const result = await service.createUploadUrl(
        'usr_1',
        {
          purpose: 'DOCUMENT',
          type: 'DOCUMENT',
          contentType: 'application/pdf',
          size: MB,
        } as never,
        NOW,
      );
      expect(storage.createUploadUrl).toHaveBeenCalledWith(
        expect.objectContaining({ key: `private/document/202612/${result.mediaId}.pdf` }),
      );
    });

    it('형식별 최대 크기를 넘으면 FILE_TOO_LARGE', async () => {
      await expectError(
        service.createUploadUrl('usr_1', { ...dto, size: 20 * MB + 1 } as never, NOW),
        'FILE_TOO_LARGE',
      );
      await expectError(
        service.createUploadUrl(
          'usr_1',
          { ...dto, type: 'VIDEO', contentType: 'video/mp4', size: 500 * MB + 1 } as never,
          NOW,
        ),
        'FILE_TOO_LARGE',
      );
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('허용하지 않는 MIME이나 용도에 맞지 않는 형식이면 UNSUPPORTED_TYPE', async () => {
      await expectError(
        service.createUploadUrl('usr_1', { ...dto, contentType: 'image/heic' } as never, NOW),
        'UNSUPPORTED_TYPE',
      );
      await expectError(
        service.createUploadUrl(
          'usr_1',
          { ...dto, type: 'VIDEO', contentType: 'image/jpeg' } as never,
          NOW,
        ),
        'UNSUPPORTED_TYPE',
      );
      await expectError(
        service.createUploadUrl(
          'usr_1',
          { purpose: 'PROFILE', type: 'VIDEO', contentType: 'video/mp4', size: MB } as never,
          NOW,
        ),
        'UNSUPPORTED_TYPE',
      );
    });

    it('스토리지가 설정되지 않았으면 STORAGE_UNAVAILABLE', async () => {
      storage.isConfigured.mockReturnValue(false);
      await expectError(service.createUploadUrl('usr_1', dto as never, NOW), 'STORAGE_UNAVAILABLE');
    });
  });

  describe('getOwnedMedia', () => {
    it('요청 순서대로 돌려주고 중복은 한 번만 조회한다', async () => {
      repo.findOwned.mockResolvedValue([media('med_2'), media('med_1')]);
      const result = await service.getOwnedMedia('usr_1', ['med_1', 'med_2', 'med_1'], {
        purpose: 'MESSAGE',
        type: ['IMAGE', 'VIDEO'],
      });
      expect(result.map((item) => item.id)).toEqual(['med_1', 'med_2']);
      expect(repo.findOwned).toHaveBeenCalledWith('usr_1', ['med_1', 'med_2'], {
        purposes: ['MESSAGE'],
        types: ['IMAGE', 'VIDEO'],
      });
    });

    it('하나라도 없으면 MEDIA_NOT_FOUND', async () => {
      repo.findOwned.mockResolvedValue([media('med_1')]);
      await expectError(service.getOwnedMedia('usr_1', ['med_1', 'med_9']), 'MEDIA_NOT_FOUND');
    });

    it('빈 목록이면 조회하지 않는다', async () => {
      expect(await service.getOwnedMedia('usr_1', [])).toEqual([]);
      expect(repo.findOwned).not.toHaveBeenCalled();
    });
  });

  describe('URL', () => {
    it('공개 파일은 CDN URL, 비공개 파일은 null', () => {
      expect(service.urlFor({ purpose: 'PROFILE', storageKey: 'public/profile/a.jpg' })).toBe(
        'https://cdn/public/profile/a.jpg',
      );
      expect(service.urlFor({ purpose: 'DOCUMENT', storageKey: 'private/document/a.pdf' })).toBe(
        null,
      );
      expect(service.urlFor(null)).toBeNull();
    });

    it('toDto는 썸네일 URL까지 채운다', () => {
      const dto = service.toDto(
        media('med_1', { type: 'VIDEO', thumbnailKey: 'public/thumb/med_1.jpg' }) as never,
      );
      expect(dto).toMatchObject({
        id: 'med_1',
        type: 'VIDEO',
        url: 'https://cdn/public/message/202612/med_1.jpg',
        thumbnailUrl: 'https://cdn/public/thumb/med_1.jpg',
      });
    });
  });

  it('attach는 중복을 빼고 ATTACHED로 바꾼다', async () => {
    await service.attach(['med_1', 'med_1', 'med_2'], NOW);
    expect(repo.markAttached).toHaveBeenCalledWith(['med_1', 'med_2'], NOW);
  });
});

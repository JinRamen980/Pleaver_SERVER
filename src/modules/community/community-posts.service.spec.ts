import { Test } from '@nestjs/testing';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { decodeCursor } from '../../common/utils/cursor.js';
import { MediaService } from '../media/media.service.js';
import { SheltersService } from '../shelters/shelters.service.js';
import { CommunityAccessService } from './community-access.service.js';
import { CommunityPostsRepository, type NewCommunityPost } from './community-posts.repository.js';
import { CommunityPostsService } from './community-posts.service.js';

const NOW = new Date('2026-12-05T03:00:00Z');

const postRow = (id: string, likeCount = 0) => ({
  id,
  board: 'FREE',
  text: '오늘 산책 #산책',
  likeCount,
  viewCount: 3,
  createdAt: NOW,
  authorUserId: 'usr_1',
  author: { id: 'usr_1', nickname: '뽀삐이모', profileImage: null },
  shelter: null,
  animal: null,
  media: [],
  likes: [],
  _count: { comments: 0 },
});

describe('CommunityPostsService', () => {
  let service: CommunityPostsService;
  const repo = {
    findLatest: vi.fn(),
    findPopular: vi.fn(),
    findVisibleById: vi.fn(),
    findVisibleAuthor: vi.fn(),
    incrementViewCount: vi.fn(),
    create: vi.fn(),
    findOwned: vi.fn(),
    update: vi.fn(),
    softDelete: vi.fn(),
    addLike: vi.fn(),
    removeLike: vi.fn(),
    findAnimal: vi.fn(),
  };
  const access = {
    getHiddenUserIds: vi.fn(),
    assertNotRestricted: vi.fn(),
    getSponsoredDays: vi.fn(),
  };
  const sheltersService = { assertPublished: vi.fn() };
  const mediaService = {
    getOwnedMedia: vi.fn(),
    attach: vi.fn(),
    urlFor: vi.fn(() => null),
    toDto: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    access.getHiddenUserIds.mockResolvedValue([]);
    access.getSponsoredDays.mockResolvedValue(new Map());
    mediaService.getOwnedMedia.mockResolvedValue([]);
    const moduleRef = await Test.createTestingModule({
      providers: [
        CommunityPostsService,
        { provide: CommunityPostsRepository, useValue: repo },
        { provide: CommunityAccessService, useValue: access },
        { provide: SheltersService, useValue: sheltersService },
        { provide: MediaService, useValue: mediaService },
      ],
    }).compile();
    service = moduleRef.get(CommunityPostsService);
  });

  describe('create', () => {
    it('후원 여부와 관계없이 작성하고, 본문에서 해시태그를 뽑아 저장한다', async () => {
      const result = await service.create(
        'usr_1',
        { board: 'FREE', text: '안녕 #첫글 #첫글' },
        NOW,
      );
      expect(result.postId).toMatch(/^cpt_/);
      const saved = repo.create.mock.calls[0][0] as NewCommunityPost;
      expect(saved).toMatchObject({ authorUserId: 'usr_1', shelterId: null, mediaIds: [] });
      expect(saved.hashtags.map((tag) => tag.name)).toEqual(['첫글']);
    });

    it('금칙어가 있으면 400 FORBIDDEN_WORD', async () => {
      await expect(
        service.create('usr_1', { board: 'FREE', text: '이 시발 뭐야' }),
      ).rejects.toMatchObject({ error: { code: 'FORBIDDEN_WORD' } });
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('커뮤니티 이용 제한 중이면 막는다', async () => {
      access.assertNotRestricted.mockRejectedValue(new AppException(ErrorCode.SUSPENDED));
      await expect(service.create('usr_1', { board: 'FREE', text: '글' })).rejects.toMatchObject({
        error: { code: 'SUSPENDED' },
      });
    });

    it('공개되지 않은 보호소는 태그할 수 없다', async () => {
      sheltersService.assertPublished.mockRejectedValue(
        new AppException(ErrorCode.SHELTER_NOT_FOUND),
      );
      await expect(
        service.create('usr_1', { board: 'ADOPTION_REVIEW', text: '후기', shelterId: 'shl_x' }),
      ).rejects.toMatchObject({ error: { code: 'SHELTER_NOT_FOUND' } });
    });
  });

  describe('findAll', () => {
    it('인기순은 좋아요 수 + id 커서를 만든다', async () => {
      repo.findPopular.mockResolvedValue([
        postRow('cpt_3', 9),
        postRow('cpt_2', 5),
        postRow('cpt_1', 1),
      ]);
      const result = await service.findAll('usr_2', { limit: 2, sort: 'POPULAR' }, NOW);
      expect(result.items).toHaveLength(2);
      expect(result.hasNext).toBe(true);
      expect(decodeCursor(result.nextCursor!, { likeCount: 'number', id: 'string' })).toEqual({
        likeCount: 5,
        id: 'cpt_2',
      });
    });

    it('최신순은 마지막 id가 커서', async () => {
      repo.findLatest.mockResolvedValue([postRow('cpt_2'), postRow('cpt_1')]);
      const result = await service.findAll('usr_2', { limit: 1, sort: 'LATEST' }, NOW);
      expect(result.nextCursor).toBe('cpt_2');
      expect(result.items[0]).toMatchObject({ postId: 'cpt_2', hashtags: ['산책'], liked: false });
    });
  });

  describe('remove', () => {
    it('본인 글만 지우고, 운영자는 누구 글이든 지운다', async () => {
      repo.softDelete.mockResolvedValue(1);
      await service.remove({ id: 'usr_1', role: 'DONOR' }, 'cpt_1', NOW);
      expect(repo.softDelete).toHaveBeenLastCalledWith('cpt_1', NOW, 'usr_1');
      await service.remove({ id: 'adm_1', role: 'ADMIN' }, 'cpt_1', NOW);
      expect(repo.softDelete).toHaveBeenLastCalledWith('cpt_1', NOW, undefined);
    });

    it('지울 글이 없으면 404 NOT_FOUND', async () => {
      repo.softDelete.mockResolvedValue(0);
      await expect(
        service.remove({ id: 'usr_2', role: 'DONOR' }, 'cpt_1', NOW),
      ).rejects.toMatchObject({ error: { code: 'NOT_FOUND' } });
    });
  });

  it('볼 수 없는 글에는 좋아요할 수 없다', async () => {
    repo.findVisibleAuthor.mockResolvedValue(null);
    await expect(service.like('usr_2', 'cpt_1')).rejects.toMatchObject({
      error: { code: 'NOT_FOUND' },
    });
    expect(repo.addLike).not.toHaveBeenCalled();
  });
});

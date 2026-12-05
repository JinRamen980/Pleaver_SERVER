import { Injectable } from '@nestjs/common';
import type { CommunityBoard, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

const MEDIA_FIELDS = {
  id: true,
  type: true,
  contentType: true,
  width: true,
  height: true,
  durationMs: true,
  purpose: true,
  storageKey: true,
  thumbnailKey: true,
} satisfies Prisma.MediaSelect;

const postSelect = (viewerId: string) =>
  ({
    id: true,
    board: true,
    text: true,
    likeCount: true,
    viewCount: true,
    createdAt: true,
    authorUserId: true,
    author: {
      select: {
        id: true,
        nickname: true,
        profileImage: { select: { purpose: true, storageKey: true } },
      },
    },
    shelter: { select: { id: true, name: true } },
    animal: { select: { id: true, name: true } },
    media: { orderBy: { sortOrder: 'asc' }, select: { media: { select: MEDIA_FIELDS } } },
    likes: { where: { userId: viewerId }, select: { userId: true }, take: 1 },
    _count: { select: { comments: { where: { deletedAt: null, hiddenAt: null } } } },
  }) satisfies Prisma.PostSelect;

export type CommunityPostRecord = Prisma.PostGetPayload<{
  select: ReturnType<typeof postSelect>;
}>;

/** 목록 조건. hiddenUserIds(차단 관계) 글은 항상 뺀다 */
export interface CommunityPostFilter {
  hiddenUserIds: string[];
  board?: CommunityBoard;
  /** 정규화한 해시태그 이름 */
  hashtag?: string;
  shelterId?: string;
  authorUserId?: string;
}

export interface NewHashtag {
  id: string;
  name: string;
}

export interface NewCommunityPost {
  id: string;
  authorUserId: string;
  board: CommunityBoard;
  text: string;
  shelterId: string | null;
  animalId: string | null;
  mediaIds: string[];
  hashtags: NewHashtag[];
}

export interface CommunityPostChanges {
  board?: CommunityBoard;
  text?: string;
  /** 보내면 첨부 전체를 이 목록으로 바꾼다 */
  mediaIds?: string[];
  /** 본문을 바꾸면 본문에서 다시 뽑은 해시태그 */
  hashtags?: NewHashtag[];
}

export interface PostLikeCursor {
  likedAt: Date;
  postId: string;
}

export interface PopularHashtagRecord {
  name: string;
  postCount: number;
}

/** 삭제 · 숨김되지 않은 커뮤니티 글 (작성자가 탈퇴했거나 차단 관계면 제외) */
const visibleWhere = (filter: CommunityPostFilter): Prisma.PostWhereInput => ({
  type: 'COMMUNITY',
  deletedAt: null,
  hiddenAt: null,
  author: { deletedAt: null },
  AND: [
    ...(filter.hiddenUserIds.length ? [{ authorUserId: { notIn: filter.hiddenUserIds } }] : []),
    ...(filter.authorUserId ? [{ authorUserId: filter.authorUserId }] : []),
  ],
  ...(filter.board && { board: filter.board }),
  ...(filter.shelterId && { shelterId: filter.shelterId }),
  ...(filter.hashtag && { hashtags: { some: { hashtag: { name: filter.hashtag } } } }),
});

/** 커뮤니티 글 · 좋아요 · 해시태그 (posts 테이블의 type = COMMUNITY 행) */
@Injectable()
export class CommunityPostsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** 최신순 (id < cursor) */
  findLatest(
    filter: CommunityPostFilter,
    viewerId: string,
    cursorId: string | undefined,
    take: number,
  ): Promise<CommunityPostRecord[]> {
    return this.prisma.post.findMany({
      where: { ...visibleWhere(filter), ...(cursorId && { id: { lt: cursorId } }) },
      orderBy: { id: 'desc' },
      take,
      select: postSelect(viewerId),
    });
  }

  /** 좋아요순 (좋아요 수 → id 내림차순) */
  findPopular(
    filter: CommunityPostFilter,
    viewerId: string,
    cursor: { likeCount: number; id: string } | undefined,
    take: number,
  ): Promise<CommunityPostRecord[]> {
    return this.prisma.post.findMany({
      where: {
        ...visibleWhere(filter),
        ...(cursor && {
          OR: [
            { likeCount: { lt: cursor.likeCount } },
            { likeCount: cursor.likeCount, id: { lt: cursor.id } },
          ],
        }),
      },
      orderBy: [{ likeCount: 'desc' }, { id: 'desc' }],
      take,
      select: postSelect(viewerId),
    });
  }

  /** likerId가 좋아요한 글 (좋아요한 시각 최신순) */
  findLikedBy(
    likerId: string,
    filter: CommunityPostFilter,
    viewerId: string,
    cursor: PostLikeCursor | undefined,
    take: number,
  ): Promise<{ createdAt: Date; post: CommunityPostRecord }[]> {
    return this.prisma.postLike.findMany({
      where: {
        userId: likerId,
        post: visibleWhere(filter),
        ...(cursor && {
          OR: [
            { createdAt: { lt: cursor.likedAt } },
            { createdAt: cursor.likedAt, postId: { lt: cursor.postId } },
          ],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { postId: 'desc' }],
      take,
      select: { createdAt: true, post: { select: postSelect(viewerId) } },
    });
  }

  findVisibleById(
    id: string,
    hiddenUserIds: string[],
    viewerId: string,
  ): Promise<CommunityPostRecord | null> {
    return this.prisma.post.findFirst({
      where: { id, ...visibleWhere({ hiddenUserIds }) },
      select: postSelect(viewerId),
    });
  }

  findVisibleByIds(
    ids: string[],
    hiddenUserIds: string[],
    viewerId: string,
  ): Promise<CommunityPostRecord[]> {
    return this.prisma.post.findMany({
      where: { id: { in: ids }, ...visibleWhere({ hiddenUserIds }) },
      select: postSelect(viewerId),
    });
  }

  /** 볼 수 있는 글의 작성자 (좋아요 · 댓글 전 확인) */
  findVisibleAuthor(
    id: string,
    hiddenUserIds: string[],
  ): Promise<{ id: string; authorUserId: string } | null> {
    return this.prisma.post.findFirst({
      where: { id, ...visibleWhere({ hiddenUserIds }) },
      select: { id: true, authorUserId: true },
    });
  }

  async incrementViewCount(id: string): Promise<void> {
    await this.prisma.post.updateMany({
      where: { id, type: 'COMMUNITY' },
      data: { viewCount: { increment: 1 } },
    });
  }

  /** 작성자의 게시판별 글 수 (삭제 · 숨김 제외) */
  async countByBoard(authorUserId: string): Promise<{ board: CommunityBoard; count: number }[]> {
    const groups = await this.prisma.post.groupBy({
      by: ['board'],
      where: { authorUserId, type: 'COMMUNITY', deletedAt: null, hiddenAt: null },
      _count: { _all: true },
    });
    return groups
      .filter((group): group is typeof group & { board: CommunityBoard } => group.board !== null)
      .map((group) => ({ board: group.board, count: group._count._all }));
  }

  /** 글 · 첨부 · 해시태그를 한 트랜잭션에 저장한다 */
  async create(post: NewCommunityPost): Promise<void> {
    const { mediaIds, hashtags, ...data } = post;
    await this.prisma.$transaction(async (tx) => {
      await tx.post.create({
        data: {
          ...data,
          type: 'COMMUNITY',
          media: { create: mediaIds.map((mediaId, sortOrder) => ({ mediaId, sortOrder })) },
        },
      });
      await this.attachHashtags(tx, post.id, hashtags);
    });
  }

  /** 수정할 수 있는 내 글 (삭제 · 숨김 제외) */
  findOwned(id: string, authorUserId: string): Promise<{ id: string } | null> {
    return this.prisma.post.findFirst({
      where: { id, authorUserId, type: 'COMMUNITY', deletedAt: null, hiddenAt: null },
      select: { id: true },
    });
  }

  async update(id: string, changes: CommunityPostChanges): Promise<void> {
    const { mediaIds, hashtags, ...data } = changes;
    await this.prisma.$transaction(async (tx) => {
      await tx.post.update({ where: { id }, data });
      if (mediaIds) {
        await tx.postMedia.deleteMany({ where: { postId: id } });
        await tx.postMedia.createMany({
          data: mediaIds.map((mediaId, sortOrder) => ({ postId: id, mediaId, sortOrder })),
        });
      }
      if (hashtags) {
        // 남는 태그는 그대로 두어 인기 해시태그 집계 시각(created_at)을 유지한다
        await tx.postHashtag.deleteMany({
          where: { postId: id, hashtag: { name: { notIn: hashtags.map((tag) => tag.name) } } },
        });
        await this.attachHashtags(tx, id, hashtags);
      }
    });
  }

  /** 삭제 표시. authorUserId를 넘기면 그 사용자의 글만. 지운 행 수 */
  async softDelete(id: string, now: Date, authorUserId?: string): Promise<number> {
    const { count } = await this.prisma.post.updateMany({
      where: { id, type: 'COMMUNITY', deletedAt: null, ...(authorUserId && { authorUserId }) },
      data: { deletedAt: now },
    });
    return count;
  }

  /** 좋아요 (멱등). 새로 눌렀을 때만 like_count를 올린다 */
  async addLike(postId: string, userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.postLike.createMany({
        data: [{ postId, userId }],
        skipDuplicates: true,
      });
      if (count) {
        await tx.post.update({ where: { id: postId }, data: { likeCount: { increment: 1 } } });
      }
    });
  }

  /** 좋아요 취소 (멱등) */
  async removeLike(postId: string, userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.postLike.deleteMany({ where: { postId, userId } });
      if (count) {
        await tx.post.updateMany({
          where: { id: postId, likeCount: { gt: 0 } },
          data: { likeCount: { decrement: 1 } },
        });
      }
    });
  }

  /** since 이후 커뮤니티 글에 많이 달린 해시태그 */
  async findPopularHashtags(since: Date, limit: number): Promise<PopularHashtagRecord[]> {
    const groups = await this.prisma.postHashtag.groupBy({
      by: ['hashtagId'],
      where: {
        createdAt: { gte: since },
        post: { type: 'COMMUNITY', deletedAt: null, hiddenAt: null },
      },
      _count: { _all: true },
      orderBy: [{ _count: { hashtagId: 'desc' } }, { hashtagId: 'asc' }],
      take: limit,
    });
    if (!groups.length) return [];
    const hashtags = await this.prisma.hashtag.findMany({
      where: { id: { in: groups.map((group) => group.hashtagId) } },
      select: { id: true, name: true },
    });
    const nameById = new Map(hashtags.map((tag) => [tag.id, tag.name]));
    return groups.flatMap((group) => {
      const name = nameById.get(group.hashtagId);
      return name ? [{ name, postCount: group._count._all }] : [];
    });
  }

  /** TEMP: shelters 모듈이 병렬 개발 중이라 태그할 보호소를 직접 조회한다 (머지 후 SheltersService로) */
  findShelter(id: string): Promise<{ id: string } | null> {
    return this.prisma.shelter.findUnique({ where: { id }, select: { id: true } });
  }

  /** TEMP: animals 모듈이 병렬 개발 중이라 태그할 동물을 직접 조회한다 (머지 후 AnimalsService로) */
  findAnimal(id: string): Promise<{ id: string; shelterId: string } | null> {
    return this.prisma.animal.findFirst({
      where: { id, hiddenAt: null },
      select: { id: true, shelterId: true },
    });
  }

  private async attachHashtags(
    tx: Prisma.TransactionClient,
    postId: string,
    hashtags: NewHashtag[],
  ): Promise<void> {
    if (!hashtags.length) return;
    await tx.hashtag.createMany({ data: hashtags, skipDuplicates: true });
    const rows = await tx.hashtag.findMany({
      where: { name: { in: hashtags.map((tag) => tag.name) } },
      select: { id: true },
    });
    await tx.postHashtag.createMany({
      data: rows.map((row) => ({ postId, hashtagId: row.id })),
      skipDuplicates: true,
    });
  }
}

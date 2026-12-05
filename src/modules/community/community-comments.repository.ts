import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

const LIVE = { deletedAt: null, hiddenAt: null } as const;

const commentSelect = (viewerId: string) =>
  ({
    id: true,
    parentCommentId: true,
    text: true,
    deletedAt: true,
    hiddenAt: true,
    createdAt: true,
    user: {
      select: {
        id: true,
        nickname: true,
        profileImage: { select: { purpose: true, storageKey: true } },
      },
    },
    likes: { where: { userId: viewerId }, select: { userId: true }, take: 1 },
    _count: { select: { replies: { where: LIVE }, likes: true } },
  }) satisfies Prisma.CommentSelect;

export type CommentRecord = Prisma.CommentGetPayload<{
  select: ReturnType<typeof commentSelect>;
}>;

export interface NewComment {
  id: string;
  postId: string;
  userId: string;
  parentCommentId: string | null;
  text: string;
}

/** 커뮤니티 글의 댓글 · 대댓글 · 댓글 좋아요 (comments 테이블은 보호소 게시물과 공통) */
@Injectable()
export class CommunityCommentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 댓글(parentCommentId = null, 최신순 id < cursor) 또는 대댓글(오래된 순 id > cursor).
   * 삭제 · 숨김된 댓글은 살아 있는 대댓글이 있을 때만 자리를 남긴다. 차단 관계 사용자의 댓글은 뺀다
   */
  findPage(
    postId: string,
    parentCommentId: string | null,
    hiddenUserIds: string[],
    viewerId: string,
    cursorId: string | undefined,
    take: number,
  ): Promise<CommentRecord[]> {
    const isReplies = parentCommentId !== null;
    return this.prisma.comment.findMany({
      where: {
        postId,
        parentCommentId,
        ...(hiddenUserIds.length && { userId: { notIn: hiddenUserIds } }),
        OR: [LIVE, { replies: { some: LIVE } }],
        ...(cursorId && { id: isReplies ? { gt: cursorId } : { lt: cursorId } }),
      },
      orderBy: { id: isReplies ? 'asc' : 'desc' },
      take,
      select: commentSelect(viewerId),
    });
  }

  /** 대댓글을 달 수 있는 부모 댓글 (같은 글, 삭제 · 숨김 제외) */
  findParent(
    id: string,
    postId: string,
  ): Promise<{ id: string; parentCommentId: string | null } | null> {
    return this.prisma.comment.findFirst({
      where: { id, postId, ...LIVE },
      select: { id: true, parentCommentId: true },
    });
  }

  async create(comment: NewComment): Promise<void> {
    await this.prisma.comment.create({ data: comment });
  }

  /** 삭제할 커뮤니티 댓글과 글쓴이 */
  findForDelete(
    id: string,
  ): Promise<{ id: string; userId: string; post: { authorUserId: string } } | null> {
    return this.prisma.comment.findFirst({
      where: { id, deletedAt: null, post: { type: 'COMMUNITY' } },
      select: { id: true, userId: true, post: { select: { authorUserId: true } } },
    });
  }

  /** 삭제 표시 (대댓글이 있으면 목록에 "삭제된 댓글"로 자리만 남는다) */
  async softDelete(id: string, now: Date): Promise<void> {
    await this.prisma.comment.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: now },
    });
  }

  /** 좋아요할 수 있는 댓글 (댓글 · 글 모두 보이고 차단 관계가 아님) */
  findLikable(id: string, hiddenUserIds: string[]): Promise<{ id: string } | null> {
    const notHidden = hiddenUserIds.length ? { notIn: hiddenUserIds } : undefined;
    return this.prisma.comment.findFirst({
      where: {
        id,
        ...LIVE,
        ...(notHidden && { userId: notHidden }),
        post: {
          type: 'COMMUNITY',
          ...LIVE,
          ...(notHidden && { authorUserId: notHidden }),
        },
      },
      select: { id: true },
    });
  }

  async addLike(commentId: string, userId: string): Promise<void> {
    await this.prisma.commentLike.createMany({
      data: [{ commentId, userId }],
      skipDuplicates: true,
    });
  }

  async removeLike(commentId: string, userId: string): Promise<void> {
    await this.prisma.commentLike.deleteMany({ where: { commentId, userId } });
  }
}

import { Injectable } from '@nestjs/common';
import type { CursorPage } from '../../common/dto/cursor-pagination.dto.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { decodeCursor, encodeCursor } from '../../common/utils/cursor.js';
import { createId } from '../../common/utils/id.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { MediaService } from '../media/media.service.js';
import { SheltersService } from '../shelters/shelters.service.js';
import { CommunityAccessService } from './community-access.service.js';
import {
  type CommunityPostChanges,
  type CommunityPostRecord,
  CommunityPostsRepository,
  type NewHashtag,
} from './community-posts.repository.js';
import { containsForbiddenWord, extractHashtags, normalizeHashtag } from './community.policy.js';
import type { CommunityPostQueryDto } from './dto/community-post-query.dto.js';
import {
  CommunityPostResponseDto,
  type CommunityAuthorResponseDto,
} from './dto/community-post-response.dto.js';
import type {
  CreateCommunityPostDto,
  CreatedCommunityPostResponseDto,
} from './dto/create-community-post.dto.js';
import type { UpdateCommunityPostDto } from './dto/update-community-post.dto.js';

const toHashtags = (text: string): NewHashtag[] =>
  extractHashtags(text).map((name) => ({ id: createId('tag'), name }));

/**
 * 커뮤니티 게시글 · 좋아요.
 * MVP: 후원 기능이 빠져 있어 "후원 중인 보호소 1곳 이상" 작성 조건(assertSponsor)은 적용하지 않는다.
 */
@Injectable()
export class CommunityPostsService {
  constructor(
    private readonly postsRepository: CommunityPostsRepository,
    private readonly accessService: CommunityAccessService,
    private readonly sheltersService: SheltersService,
    private readonly mediaService: MediaService,
  ) {}

  async findAll(
    viewerId: string,
    query: CommunityPostQueryDto,
    now = new Date(),
  ): Promise<CursorPage<CommunityPostResponseDto>> {
    const filter = {
      hiddenUserIds: await this.accessService.getHiddenUserIds(viewerId),
      board: query.board,
      hashtag: query.hashtag ? normalizeHashtag(query.hashtag) : undefined,
      shelterId: query.shelterId,
    };
    const take = query.limit + 1;
    let rows: CommunityPostRecord[];
    if (query.sort === 'POPULAR') {
      const cursor = query.cursor
        ? decodeCursor(query.cursor, { likeCount: 'number', id: 'string' })
        : undefined;
      rows = await this.postsRepository.findPopular(filter, viewerId, cursor, take);
    } else {
      rows = await this.postsRepository.findLatest(filter, viewerId, query.cursor, take);
    }

    const hasNext = rows.length > query.limit;
    const page = rows.slice(0, query.limit);
    const last = page[page.length - 1];
    let nextCursor: string | null = null;
    if (hasNext && last) {
      nextCursor =
        query.sort === 'POPULAR'
          ? encodeCursor({ likeCount: last.likeCount, id: last.id })
          : last.id;
    }
    return { items: await this.toResponses(page, now), nextCursor, hasNext };
  }

  /** 상세 (조회수 +1). 삭제·숨김·차단 관계 글이면 404 NOT_FOUND */
  async findOne(
    viewerId: string,
    postId: string,
    now = new Date(),
  ): Promise<CommunityPostResponseDto> {
    const hiddenUserIds = await this.accessService.getHiddenUserIds(viewerId);
    const post = await this.postsRepository.findVisibleById(postId, hiddenUserIds, viewerId);
    if (!post) throw new AppException(ErrorCode.NOT_FOUND);
    await this.postsRepository.incrementViewCount(postId);
    const [response] = await this.toResponses([{ ...post, viewCount: post.viewCount + 1 }], now);
    return response;
  }

  async create(
    userId: string,
    dto: CreateCommunityPostDto,
    now = new Date(),
  ): Promise<CreatedCommunityPostResponseDto> {
    await this.accessService.assertNotRestricted(userId, now);
    if (containsForbiddenWord(dto.text)) throw new AppException(ErrorCode.FORBIDDEN_WORD);

    const shelterId = dto.shelterId ?? null;
    if (shelterId) await this.sheltersService.assertPublished(shelterId, now);
    const animalId = dto.animalId ?? null;
    if (animalId) {
      const animal = await this.postsRepository.findAnimal(animalId);
      if (!animal || (shelterId && animal.shelterId !== shelterId)) {
        throw new AppException(ErrorCode.ANIMAL_NOT_FOUND);
      }
    }
    const mediaIds = await this.checkMedia(userId, dto.mediaIds ?? []);

    const id = createId('cpt');
    await this.postsRepository.create({
      id,
      authorUserId: userId,
      board: dto.board,
      text: dto.text,
      shelterId,
      animalId,
      mediaIds,
      hashtags: toHashtags(dto.text),
    });
    await this.mediaService.attach(mediaIds, now);
    return { postId: id };
  }

  /** 내 글 수정. 남의 글·삭제된 글이면 404 NOT_FOUND */
  async update(
    userId: string,
    postId: string,
    dto: UpdateCommunityPostDto,
    now = new Date(),
  ): Promise<CommunityPostResponseDto> {
    await this.accessService.assertNotRestricted(userId, now);
    if (!(await this.postsRepository.findOwned(postId, userId))) {
      throw new AppException(ErrorCode.NOT_FOUND);
    }
    if (dto.text !== undefined && containsForbiddenWord(dto.text)) {
      throw new AppException(ErrorCode.FORBIDDEN_WORD);
    }
    const changes: CommunityPostChanges = { board: dto.board };
    if (dto.text !== undefined) {
      changes.text = dto.text;
      changes.hashtags = toHashtags(dto.text);
    }
    if (dto.mediaIds) changes.mediaIds = await this.checkMedia(userId, dto.mediaIds);

    await this.postsRepository.update(postId, changes);
    if (changes.mediaIds) await this.mediaService.attach(changes.mediaIds, now);
    return this.findOne(userId, postId, now);
  }

  /** 삭제: 작성자 본인 또는 운영자 */
  async remove(user: AuthUser, postId: string, now = new Date()): Promise<void> {
    const deleted = await this.postsRepository.softDelete(
      postId,
      now,
      user.role === 'ADMIN' ? undefined : user.id,
    );
    if (!deleted) throw new AppException(ErrorCode.NOT_FOUND);
  }

  async like(userId: string, postId: string): Promise<void> {
    await this.assertVisible(userId, postId);
    await this.postsRepository.addLike(postId, userId);
  }

  async unlike(userId: string, postId: string): Promise<void> {
    await this.assertVisible(userId, postId);
    await this.postsRepository.removeLike(postId, userId);
  }

  /** 볼 수 있는 글이 아니면 404 NOT_FOUND. 글쓴이 ID를 돌려준다 */
  async assertVisible(userId: string, postId: string): Promise<{ authorUserId: string }> {
    const hiddenUserIds = await this.accessService.getHiddenUserIds(userId);
    const post = await this.postsRepository.findVisibleAuthor(postId, hiddenUserIds);
    if (!post) throw new AppException(ErrorCode.NOT_FOUND);
    return post;
  }

  /** 본인이 올린 게시물용 사진·영상인지 확인하고 중복을 뺀 순서를 돌려준다 */
  private async checkMedia(userId: string, mediaIds: string[]): Promise<string[]> {
    const media = await this.mediaService.getOwnedMedia(userId, mediaIds, { purpose: 'POST' });
    return media.map((item) => item.id);
  }

  private async toResponses(
    posts: CommunityPostRecord[],
    now: Date,
  ): Promise<CommunityPostResponseDto[]> {
    const sponsoredDays = await this.accessService.getSponsoredDays(
      posts.map((post) => post.authorUserId),
      now,
    );
    return posts.map((post) => {
      const author: CommunityAuthorResponseDto = {
        userId: post.author.id,
        nickname: post.author.nickname,
        profileImageUrl: this.mediaService.urlFor(post.author.profileImage),
        sponsoredDays: sponsoredDays.get(post.author.id) ?? null,
      };
      return CommunityPostResponseDto.from({
        id: post.id,
        // COMMUNITY 글은 항상 게시판이 있다
        board: post.board ?? 'FREE',
        author,
        text: post.text,
        media: post.media.map(({ media }) => this.mediaService.toDto(media)),
        hashtags: extractHashtags(post.text),
        shelter: post.shelter,
        animal: post.animal,
        likeCount: post.likeCount,
        commentCount: post._count.comments,
        viewCount: post.viewCount,
        liked: post.likes.length > 0,
        createdAt: post.createdAt,
      });
    });
  }
}

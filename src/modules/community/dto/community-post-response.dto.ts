import { ApiProperty } from '@nestjs/swagger';
import type { CommunityBoard } from '../../../generated/prisma/client.js';
import { MediaResponseDto } from '../../media/dto/media-response.dto.js';
import { COMMUNITY_BOARDS } from '../community.constants.js';

/** 글·댓글 작성자 */
export class CommunityAuthorResponseDto {
  userId: string;

  @ApiProperty({ type: String, nullable: true })
  nickname: string | null;

  @ApiProperty({ type: String, nullable: true })
  profileImageUrl: string | null;

  /** 후원 일수 (D+N, 후원 중인 보호소 중 가장 오래된 후원 기준). 후원 중이 아니면 null */
  @ApiProperty({ type: Number, nullable: true, example: 128 })
  sponsoredDays: number | null;
}

export class TaggedShelterResponseDto {
  shelterId: string;
  name: string;
}

export class TaggedAnimalResponseDto {
  animalId: string;
  name: string;
}

export interface CommunityPostSource {
  id: string;
  board: CommunityBoard;
  author: CommunityAuthorResponseDto;
  text: string;
  media: MediaResponseDto[];
  hashtags: string[];
  shelter: { id: string; name: string } | null;
  animal: { id: string; name: string } | null;
  likeCount: number;
  commentCount: number;
  viewCount: number;
  liked: boolean;
  createdAt: Date;
}

/** 커뮤니티 게시글 (목록 항목 · 상세 공통) */
export class CommunityPostResponseDto {
  /** 게시글 ID (cpt_) */
  postId: string;

  @ApiProperty({ enum: COMMUNITY_BOARDS })
  board: CommunityBoard;

  author: CommunityAuthorResponseDto;

  text: string;

  media: MediaResponseDto[];

  /** 해시태그 (# 없이) */
  hashtags: string[];

  @ApiProperty({ type: TaggedShelterResponseDto, nullable: true })
  taggedShelter: TaggedShelterResponseDto | null;

  @ApiProperty({ type: TaggedAnimalResponseDto, nullable: true })
  taggedAnimal: TaggedAnimalResponseDto | null;

  likeCount: number;

  /** 삭제·숨김되지 않은 댓글·대댓글 수 */
  commentCount: number;

  viewCount: number;

  /** 내가 좋아요했는지 */
  liked: boolean;

  createdAt: Date;

  static from(post: CommunityPostSource): CommunityPostResponseDto {
    const dto = new CommunityPostResponseDto();
    dto.postId = post.id;
    dto.board = post.board;
    dto.author = post.author;
    dto.text = post.text;
    dto.media = post.media;
    dto.hashtags = post.hashtags;
    dto.taggedShelter = post.shelter && { shelterId: post.shelter.id, name: post.shelter.name };
    dto.taggedAnimal = post.animal && { animalId: post.animal.id, name: post.animal.name };
    dto.likeCount = post.likeCount;
    dto.commentCount = post.commentCount;
    dto.viewCount = post.viewCount;
    dto.liked = post.liked;
    dto.createdAt = post.createdAt;
    return dto;
  }
}

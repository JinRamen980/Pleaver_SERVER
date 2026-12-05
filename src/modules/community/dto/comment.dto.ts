import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { CursorPaginationQueryDto } from '../../../common/dto/cursor-pagination.dto.js';
import { COMMENT_TEXT_MAX_LENGTH } from '../community.constants.js';
import { CommunityAuthorResponseDto } from './community-post-response.dto.js';
import { trim } from './create-community-post.dto.js';

/** 댓글 목록 조회. parentCommentId를 넣으면 그 댓글의 대댓글 (오래된 순) */
export class CommentQueryDto extends CursorPaginationQueryDto {
  /** 부모 댓글 ID. 생략하면 댓글 (최신순) */
  @IsOptional()
  @IsString()
  parentCommentId?: string;
}

/** 댓글 작성 (대댓글은 1단계까지) */
export class CreateCommentDto {
  @ApiProperty({ maxLength: COMMENT_TEXT_MAX_LENGTH, example: '저도요!' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(COMMENT_TEXT_MAX_LENGTH)
  text: string;

  /** 대댓글이면 부모 댓글 ID (부모는 대댓글이 아니어야 한다) */
  @IsOptional()
  @IsString()
  parentCommentId?: string;
}

export class CreatedCommentResponseDto {
  /** 댓글 ID (cmt_) */
  commentId: string;
}

export interface CommentSource {
  id: string;
  parentCommentId: string | null;
  author: CommunityAuthorResponseDto;
  text: string;
  /** 삭제·숨김됐지만 대댓글이 남아 자리만 보여 주는 댓글 */
  removed: boolean;
  replyCount: number;
  likeCount: number;
  liked: boolean;
  createdAt: Date;
}

export class CommentResponseDto {
  commentId: string;

  /** 대댓글이면 부모 댓글 ID */
  @ApiProperty({ type: String, nullable: true })
  parentCommentId: string | null;

  /** 삭제된 댓글이면 null */
  @ApiProperty({ type: CommunityAuthorResponseDto, nullable: true })
  author: CommunityAuthorResponseDto | null;

  /** 삭제된 댓글이면 null ("삭제된 댓글입니다"로 표시) */
  @ApiProperty({ type: String, nullable: true })
  text: string | null;

  /** 삭제된 댓글 (대댓글이 남아 있어 자리만 보여 줌) */
  isDeleted: boolean;

  /** 대댓글 수 */
  replyCount: number;

  likeCount: number;

  /** 내가 좋아요했는지 */
  liked: boolean;

  createdAt: Date;

  static from(comment: CommentSource): CommentResponseDto {
    const dto = new CommentResponseDto();
    dto.commentId = comment.id;
    dto.parentCommentId = comment.parentCommentId;
    dto.author = comment.removed ? null : comment.author;
    dto.text = comment.removed ? null : comment.text;
    dto.isDeleted = comment.removed;
    dto.replyCount = comment.replyCount;
    dto.likeCount = comment.likeCount;
    dto.liked = comment.liked;
    dto.createdAt = comment.createdAt;
    return dto;
  }
}

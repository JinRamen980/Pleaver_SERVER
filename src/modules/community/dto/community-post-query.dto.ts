import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CursorPaginationQueryDto } from '../../../common/dto/cursor-pagination.dto.js';
import type { CommunityBoard } from '../../../generated/prisma/client.js';
import {
  COMMUNITY_BOARDS,
  COMMUNITY_POST_SORTS,
  type CommunityPostSort,
  HASHTAG_MAX_LENGTH,
} from '../community.constants.js';

/** 게시판 필터 + 커서 (작성 글 목록 등) */
export class BoardPostQueryDto extends CursorPaginationQueryDto {
  /** 게시판. 생략하면 전체 */
  @ApiPropertyOptional({ enum: COMMUNITY_BOARDS })
  @IsOptional()
  @IsIn(COMMUNITY_BOARDS)
  board?: CommunityBoard;
}

/** 커뮤니티 게시글 목록 조회 */
export class CommunityPostQueryDto extends BoardPostQueryDto {
  @ApiPropertyOptional({ enum: COMMUNITY_POST_SORTS, default: 'LATEST' })
  @IsOptional()
  @IsIn(COMMUNITY_POST_SORTS)
  sort: CommunityPostSort = 'LATEST';

  /** 해시태그 (# 없이, 대소문자 무시) */
  @IsOptional()
  @IsString()
  @MaxLength(HASHTAG_MAX_LENGTH + 1)
  hashtag?: string;

  /** 태그한 보호소 ID */
  @IsOptional()
  @IsString()
  shelterId?: string;
}

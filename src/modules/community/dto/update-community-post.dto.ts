import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import type { CommunityBoard } from '../../../generated/prisma/client.js';
import {
  COMMUNITY_BOARDS,
  POST_MEDIA_MAX_COUNT,
  POST_TEXT_MAX_LENGTH,
} from '../community.constants.js';
import { trim } from './create-community-post.dto.js';

const isPresent = (_: object, value: unknown) => value !== undefined;

/** 커뮤니티 게시글 수정 (바꾸는 필드만, null 불가) */
export class UpdateCommunityPostDto {
  @ApiPropertyOptional({ enum: COMMUNITY_BOARDS })
  @ValidateIf(isPresent)
  @IsIn(COMMUNITY_BOARDS)
  board?: CommunityBoard;

  /** 본문 (해시태그를 다시 추출한다) */
  @ApiPropertyOptional({ maxLength: POST_TEXT_MAX_LENGTH })
  @ValidateIf(isPresent)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(POST_TEXT_MAX_LENGTH)
  text?: string;

  /** 첨부 파일 ID 전체 (보낸 목록으로 바꾼다, 빈 배열이면 모두 삭제) */
  @ValidateIf(isPresent)
  @IsArray()
  @ArrayMaxSize(POST_MEDIA_MAX_COUNT)
  @IsString({ each: true })
  mediaIds?: string[];
}

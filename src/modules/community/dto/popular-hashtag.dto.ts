import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  POPULAR_HASHTAG_DEFAULT_LIMIT,
  POPULAR_HASHTAG_MAX_LIMIT,
} from '../community.constants.js';

/** 인기 해시태그 조회 */
export class PopularHashtagQueryDto {
  @ApiPropertyOptional({
    description: '개수',
    default: POPULAR_HASHTAG_DEFAULT_LIMIT,
    minimum: 1,
    maximum: POPULAR_HASHTAG_MAX_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(POPULAR_HASHTAG_MAX_LIMIT)
  limit: number = POPULAR_HASHTAG_DEFAULT_LIMIT;
}

export class PopularHashtagResponseDto {
  /** 해시태그 (# 없이) */
  name: string;

  /** 최근 7일 동안 이 태그를 단 커뮤니티 글 수 */
  postCount: number;
}

export class PopularHashtagListResponseDto {
  items: PopularHashtagResponseDto[];
}

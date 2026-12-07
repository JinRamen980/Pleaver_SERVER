import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 50;

/** 커서 페이지네이션 요청: ?cursor={nextCursor}&limit=20 (최대 50) */
export class CursorPaginationQueryDto {
  /** 이전 응답의 nextCursor. 첫 페이지면 생략 */
  @IsOptional()
  @IsString()
  cursor?: string;

  // 기본값이 있어 swagger 플러그인이 필수로 잡으므로 선택 항목으로 명시한다.
  @ApiPropertyOptional({
    description: '페이지 크기',
    default: DEFAULT_PAGE_LIMIT,
    minimum: 1,
    maximum: MAX_PAGE_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_LIMIT)
  limit: number = DEFAULT_PAGE_LIMIT;
}

/** 커서 페이지네이션 응답 */
export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
  hasNext: boolean;
}

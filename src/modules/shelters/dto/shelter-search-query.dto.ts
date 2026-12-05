import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CursorPaginationQueryDto } from '../../../common/dto/cursor-pagination.dto.js';
import {
  REGION_MAX_LENGTH,
  SHELTER_NAME_MAX_LENGTH,
  SHELTER_SORTS,
  type ShelterSort,
} from '../shelters.constants.js';
import { trim } from './create-shelter-application.dto.js';

/** 보호소 검색·지역별 목록 */
export class ShelterSearchQueryDto extends CursorPaginationQueryDto {
  /** 보호소명 검색 */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(SHELTER_NAME_MAX_LENGTH)
  query?: string;

  /** 시·도 (예: 광주광역시) */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(REGION_MAX_LENGTH)
  sido?: string;

  /** 시·군·구 (예: 광산구) */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(REGION_MAX_LENGTH)
  sigungu?: string;

  /** URGENT 긴급 동물 많은 순(기본) · SPONSORS 후원자 많은 순 · NAME 이름순 */
  @ApiPropertyOptional({ enum: SHELTER_SORTS, default: 'URGENT' })
  @IsOptional()
  @IsIn(SHELTER_SORTS)
  sort: ShelterSort = 'URGENT';
}

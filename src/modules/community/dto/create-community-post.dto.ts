import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import type { CommunityBoard } from '../../../generated/prisma/client.js';
import {
  COMMUNITY_BOARDS,
  POST_MEDIA_MAX_COUNT,
  POST_TEXT_MAX_LENGTH,
} from '../community.constants.js';

export const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** 커뮤니티 게시글 작성 */
export class CreateCommunityPostDto {
  @ApiProperty({ enum: COMMUNITY_BOARDS })
  @IsIn(COMMUNITY_BOARDS)
  board: CommunityBoard;

  /** 본문 (해시태그는 본문의 #태그에서 자동 추출) */
  @ApiProperty({ maxLength: POST_TEXT_MAX_LENGTH, example: '뽀삐 입양 한 달 후기예요 #입양후기' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(POST_TEXT_MAX_LENGTH)
  text: string;

  /** 첨부 파일 ID (용도 POST 사진·영상, 최대 10개, 이 순서대로 노출) */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(POST_MEDIA_MAX_COUNT)
  @IsString({ each: true })
  mediaIds?: string[];

  /** 태그할 보호소 ID (선택) */
  @IsOptional()
  @IsString()
  shelterId?: string;

  /** 태그할 동물 ID (선택). 보호소를 함께 보내면 그 보호소의 동물이어야 한다 */
  @IsOptional()
  @IsString()
  animalId?: string;
}

export class CreatedCommunityPostResponseDto {
  /** 게시글 ID (cpt_) */
  postId: string;
}

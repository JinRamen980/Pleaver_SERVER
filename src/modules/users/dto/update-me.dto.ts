import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { type Language, LANGUAGES } from '../users.constants.js';

/** 내 프로필 수정. 바꾸는 필드만 보낸다 */
export class UpdateMeDto {
  /** 새 닉네임 (30일에 1회) */
  @IsOptional()
  @IsString()
  @MaxLength(50)
  nickname?: string;

  /** 프로필 이미지 (POST /media/upload-url로 올린 이미지). null이면 삭제 */
  @ApiPropertyOptional({ type: String, nullable: true })
  @ValidateIf((_, value) => value !== null)
  @IsOptional()
  @IsString()
  profileImageMediaId?: string | null;

  /** 한 줄 소개 (50자). null이면 삭제 */
  @ApiPropertyOptional({ type: String, nullable: true })
  @ValidateIf((_, value) => value !== null)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string | null;

  /** 서비스 언어 */
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: Language;
}

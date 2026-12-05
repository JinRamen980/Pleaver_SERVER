import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  CONSULTATION_HOURS_MAX_LENGTH,
  CONTACT_MAX_LENGTH,
  INTRO_MAX_LENGTH,
  REGION_MAX_LENGTH,
  SHELTER_NAME_MAX_LENGTH,
  WELCOME_MESSAGE_MAX_LENGTH,
} from '../shelters.constants.js';
import { trim } from './create-shelter-application.dto.js';

/**
 * 보호소 채널 설정. 바꾸는 필드만 보낸다.
 * 문자열 선택 항목(intro·welcomeMessage·consultationHours)은 빈 문자열, 이미지는 null을 보내면 지운다.
 */
export class UpdateShelterChannelDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(SHELTER_NAME_MAX_LENGTH)
  name?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(INTRO_MAX_LENGTH)
  intro?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(CONTACT_MAX_LENGTH)
  contact?: string;

  /** 지역 표시·필터용 시·도 (승인 시 주소 앞부분으로 채워진다) */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(REGION_MAX_LENGTH)
  sido?: string;

  /** 시·군·구 (세종특별자치시처럼 없으면 빈 문자열) */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(REGION_MAX_LENGTH)
  sigungu?: string;

  /** POST /media/upload-url (purpose PROFILE)로 올린 이미지 ID. null이면 삭제 */
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  profileImageMediaId?: string | null;

  /** 배너 이미지 (purpose PROFILE). null이면 삭제 */
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  bannerImageMediaId?: string | null;

  /** 상세 주소 공개 여부 (끄면 시·군·구까지만 표시, 무단 유기 방지) */
  @IsOptional()
  @IsBoolean()
  showDetailAddress?: boolean;

  /** 후원자가 채팅 사진·영상을 저장할 수 있는지 */
  @IsOptional()
  @IsBoolean()
  allowMediaSave?: boolean;

  /** 후원 시작 시 자동으로 보내는 환영 메시지 */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(WELCOME_MESSAGE_MAX_LENGTH)
  welcomeMessage?: string;

  /** 상담 가능 시간 안내 (예: 평일 10:00~18:00) */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(CONSULTATION_HOURS_MAX_LENGTH)
  consultationHours?: string;

  /** 채널 공개. true여야 검색·후원이 열린다 (켜면 공개 예정 시각을 지우고 바로 공개) */
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

import { ApiProperty } from '@nestjs/swagger';
import type { ShelterOperationType, SponsorshipStatus } from '../../../generated/prisma/client.js';
import { SHELTER_OPERATION_TYPES } from '../shelters.constants.js';

/** 채널 통계 (보호 동물 수 · 후원자 수 · 방송 여부) */
export interface ShelterStats {
  animalCount: number;
  urgentAnimalCount: number;
  sponsorCount: number;
  isLive: boolean;
}

/** 로그인한 사용자의 이 보호소 후원 */
export class MyShelterSponsorshipDto {
  @ApiProperty({ enum: ['ACTIVE', 'GRACE_PERIOD', 'CANCELED', 'EXPIRED'] })
  status: SponsorshipStatus;

  /** 월 후원액 (원, 0원 후원이면 0) */
  monthlyAmount: number;

  /** 후원 일수 (시작일 = 1일째) */
  sponsoredDays: number;
}

/** 보호소 채널 */
export class ShelterChannelResponseDto implements ShelterStats {
  shelterId: string;

  name: string;

  /** 인증 배지 */
  verified: boolean;

  @ApiProperty({ enum: SHELTER_OPERATION_TYPES })
  operationType: ShelterOperationType;

  @ApiProperty({ type: String, nullable: true })
  intro: string | null;

  /** "광주광역시 광산구" */
  region: string;

  /** 상세 주소. 보호소가 공개하지 않으면 null (보호소 본인에게는 항상 보인다) */
  @ApiProperty({ type: String, nullable: true })
  address: string | null;

  contact: string;

  @ApiProperty({ type: String, nullable: true })
  profileImageUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  bannerImageUrl: string | null;

  @ApiProperty({ type: String, nullable: true })
  consultationHours: string | null;

  animalCount: number;

  /** 안락사 예정 동물 수 */
  urgentAnimalCount: number;

  sponsorCount: number;

  isLive: boolean;

  /** 비로그인·미후원이면 null */
  @ApiProperty({ type: MyShelterSponsorshipDto, nullable: true })
  mySponsorship: MyShelterSponsorshipDto | null;
}

/** 보호소 본인의 채널 (설정 화면) */
export class MyShelterChannelResponseDto extends ShelterChannelResponseDto {
  showDetailAddress: boolean;

  allowMediaSave: boolean;

  @ApiProperty({ type: String, nullable: true })
  welcomeMessage: string | null;

  isPublished: boolean;

  /** 공개 예정 시각 (승인 시 운영자가 지정) */
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  publishAt: Date | null;

  /** 검색·후원이 실제로 열려 있는지 (공개 + 공개 예정 시각 지남 + 운영 정지 아님) */
  isPublic: boolean;
}

/** 보호소 목록 항목 */
export class ShelterListItemDto implements ShelterStats {
  shelterId: string;

  name: string;

  verified: boolean;

  region: string;

  @ApiProperty({ type: String, nullable: true })
  profileImageUrl: string | null;

  animalCount: number;

  urgentAnimalCount: number;

  sponsorCount: number;

  isLive: boolean;
}

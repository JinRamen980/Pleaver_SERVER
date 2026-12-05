import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MAX_SHELTER_SETTINGS_PER_UPDATE } from '../notifications.constants.js';

/** 보내지 않은 값만 건너뛴다 (null은 막는다) */
const isPresent = (_: object, value: unknown) => value !== undefined;

export class UpdateShelterNotificationSettingDto {
  /** 보호소 ID */
  @IsString()
  @IsNotEmpty()
  shelterId: string;

  /** 보호소 메시지(채팅) */
  @ValidateIf(isPresent)
  @IsBoolean()
  message?: boolean;

  /** 라이브 시작 */
  @ValidateIf(isPresent)
  @IsBoolean()
  live?: boolean;

  /** 새 게시물 */
  @ValidateIf(isPresent)
  @IsBoolean()
  post?: boolean;

  /** 입양 공고 */
  @ValidateIf(isPresent)
  @IsBoolean()
  adoption?: boolean;
}

/** 알림 설정 변경. 바꾸는 항목만 보낸다 */
export class UpdateNotificationSettingsDto {
  /** 전체 푸시 on/off (끄면 모든 푸시를 받지 않는다) */
  @ValidateIf(isPresent)
  @IsBoolean()
  pushEnabled?: boolean;

  /** 마케팅 정보 수신 동의 */
  @ValidateIf(isPresent)
  @IsBoolean()
  marketing?: boolean;

  /** 새 팔로워 */
  @ValidateIf(isPresent)
  @IsBoolean()
  newFollower?: boolean;

  /** 내 입양 신청 상태 변경 */
  @ValidateIf(isPresent)
  @IsBoolean()
  adoptionStatus?: boolean;

  /** 찜한 동물 소식 */
  @ValidateIf(isPresent)
  @IsBoolean()
  favoriteAnimal?: boolean;

  /** 근처 긴급 보호 동물 */
  @ValidateIf(isPresent)
  @IsBoolean()
  nearbyUrgentAnimal?: boolean;

  /** 보호소별 설정 (바꾸는 보호소만, 최대 100곳) */
  @ValidateIf(isPresent)
  @IsArray()
  @ArrayMaxSize(MAX_SHELTER_SETTINGS_PER_UPDATE)
  @ValidateNested({ each: true })
  @Type(() => UpdateShelterNotificationSettingDto)
  shelters?: UpdateShelterNotificationSettingDto[];
}

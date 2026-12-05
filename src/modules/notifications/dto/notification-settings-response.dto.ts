import { ApiProperty } from '@nestjs/swagger';

export class ShelterNotificationSettingResponseDto {
  /** 보호소 ID */
  shelterId: string;

  /** 보호소 이름 */
  shelterName: string;

  /** 보호소 프로필 이미지 URL */
  @ApiProperty({ type: String, nullable: true })
  shelterProfileImageUrl: string | null;

  /** 보호소 메시지(채팅) */
  message: boolean;

  /** 라이브 시작 */
  live: boolean;

  /** 새 게시물 */
  post: boolean;

  /** 입양 공고 */
  adoption: boolean;
}

export interface NotificationSettingsSource {
  pushEnabled: boolean;
  marketing: boolean;
  newFollower: boolean;
  adoptionStatus: boolean;
  favoriteAnimal: boolean;
  nearbyUrgentAnimal: boolean;
  shelters: ShelterNotificationSettingResponseDto[];
}

/** 알림 설정 전체 (조회·변경 응답 같은 형식) */
export class NotificationSettingsResponseDto {
  /** 전체 푸시 on/off */
  pushEnabled: boolean;

  /** 마케팅 정보 수신 동의 */
  marketing: boolean;

  /** 새 팔로워 */
  newFollower: boolean;

  /** 내 입양 신청 상태 변경 */
  adoptionStatus: boolean;

  /** 찜한 동물 소식 */
  favoriteAnimal: boolean;

  /** 근처 긴급 보호 동물 */
  nearbyUrgentAnimal: boolean;

  /** 보호소별 설정 (후원 중인 보호소 + 설정을 바꾼 보호소, 이름순) */
  shelters: ShelterNotificationSettingResponseDto[];

  static from(source: NotificationSettingsSource): NotificationSettingsResponseDto {
    return Object.assign(new NotificationSettingsResponseDto(), source);
  }
}

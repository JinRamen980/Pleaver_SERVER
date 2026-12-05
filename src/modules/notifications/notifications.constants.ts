/**
 * 푸시 알림 분류. 분류마다 확인하는 알림 설정이 다르다.
 * - 보호소별 설정: MESSAGE · LIVE · POST · ADOPTION (shelterId 필수)
 * - 사용자 설정: NEW_FOLLOWER · ADOPTION_STATUS · FAVORITE_ANIMAL · NEARBY_URGENT_ANIMAL
 * - MARKETING: 마케팅 수신 동의(users.marketing_agreed_at)
 * - SYSTEM: 결제·계정 등 서비스 알림 (전체 푸시 설정만 확인)
 */
export const NOTIFICATION_CATEGORIES = [
  'MESSAGE',
  'LIVE',
  'POST',
  'ADOPTION',
  'NEW_FOLLOWER',
  'ADOPTION_STATUS',
  'FAVORITE_ANIMAL',
  'NEARBY_URGENT_ANIMAL',
  'MARKETING',
  'SYSTEM',
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export type ShelterSettingField = 'message' | 'live' | 'post' | 'adoption';
export type UserSettingField =
  'newFollower' | 'adoptionStatus' | 'favoriteAnimal' | 'nearbyUrgentAnimal';

/** 보호소별 설정을 확인하는 분류 → 설정 필드 */
export const SHELTER_CATEGORY_FIELD: Partial<Record<NotificationCategory, ShelterSettingField>> = {
  MESSAGE: 'message',
  LIVE: 'live',
  POST: 'post',
  ADOPTION: 'adoption',
};

/** 사용자 설정을 확인하는 분류 → 설정 필드 */
export const USER_CATEGORY_FIELD: Partial<Record<NotificationCategory, UserSettingField>> = {
  NEW_FOLLOWER: 'newFollower',
  ADOPTION_STATUS: 'adoptionStatus',
  FAVORITE_ANIMAL: 'favoriteAnimal',
  NEARBY_URGENT_ANIMAL: 'nearbyUrgentAnimal',
};

/** 푸시 작업 하나에 담는 최대 수신자 수 (넘으면 작업을 나눈다) */
export const PUSH_JOB_BATCH_SIZE = 500;
/** 알림 설정 변경 한 번에 바꿀 수 있는 보호소 수 */
export const MAX_SHELTER_SETTINGS_PER_UPDATE = 100;

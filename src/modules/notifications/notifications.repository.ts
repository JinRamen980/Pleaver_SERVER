import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { ShelterSettingField, UserSettingField } from './notifications.constants.js';

const SHELTER_SUMMARY_SELECT = {
  id: true,
  name: true,
  profileImage: { select: { purpose: true, storageKey: true } },
} satisfies Prisma.ShelterSelect;

export type ShelterSummaryRecord = Prisma.ShelterGetPayload<{
  select: typeof SHELTER_SUMMARY_SELECT;
}>;

export type UserSettingValues = Record<UserSettingField | 'pushEnabled', boolean>;
export type ShelterSettingValues = Record<ShelterSettingField, boolean>;

export interface ShelterSettingRecord extends ShelterSettingValues {
  shelter: ShelterSummaryRecord;
}

export interface ShelterSettingChange extends Partial<ShelterSettingValues> {
  shelterId: string;
}

export interface PushPreferenceRecords {
  settings: (UserSettingValues & { userId: string })[];
  shelterSettings: (ShelterSettingValues & { userId: string })[];
}

const USER_SETTING_SELECT = {
  pushEnabled: true,
  newFollower: true,
  adoptionStatus: true,
  favoriteAnimal: true,
  nearbyUrgentAnimal: true,
} satisfies Prisma.NotificationSettingSelect;

const SHELTER_SETTING_SELECT = {
  message: true,
  live: true,
  post: true,
  adoption: true,
} satisfies Prisma.ShelterNotificationSettingSelect;

/** 사용자 · 보호소별 알림 설정 (행이 없으면 모두 기본값 true) */
@Injectable()
export class NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserSetting(userId: string): Promise<UserSettingValues | null> {
    return this.prisma.notificationSetting.findUnique({
      where: { userId },
      select: USER_SETTING_SELECT,
    });
  }

  findShelterSettings(userId: string): Promise<ShelterSettingRecord[]> {
    return this.prisma.shelterNotificationSetting.findMany({
      where: { userId },
      select: { ...SHELTER_SETTING_SELECT, shelter: { select: SHELTER_SUMMARY_SELECT } },
    });
  }

  /**
   * 지금 후원 중인(이용 기간이 남은) 보호소. 알림 설정 화면에 기본값으로 보여 준다.
   * sponsorships 모듈이 생기면 SponsorshipsService 조회로 옮길 대상이다.
   */
  async findSponsoredShelters(userId: string, now: Date): Promise<ShelterSummaryRecord[]> {
    const sponsorships = await this.prisma.sponsorship.findMany({
      where: {
        userId,
        OR: [
          { status: { in: ['ACTIVE', 'GRACE_PERIOD'] } },
          { status: 'CANCELED', expiresAt: { gt: now } },
        ],
      },
      select: { shelter: { select: SHELTER_SUMMARY_SELECT } },
    });
    return sponsorships.map((sponsorship) => sponsorship.shelter);
  }

  /**
   * 설정 저장 (한 트랜잭션). 없는 보호소면 외래 키 위반(P2003)으로 전체가 취소된다.
   */
  async saveSettings(
    userId: string,
    userSetting: Partial<UserSettingValues>,
    shelterSettings: ShelterSettingChange[],
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(userSetting).length) {
        await tx.notificationSetting.upsert({
          where: { userId },
          create: { userId, ...userSetting },
          update: userSetting,
        });
      }
      for (const { shelterId, ...fields } of shelterSettings) {
        await tx.shelterNotificationSetting.upsert({
          where: { userId_shelterId: { userId, shelterId } },
          create: { userId, shelterId, ...fields },
          update: fields,
        });
      }
    });
  }

  /** 푸시 발송 대상 필터용: 사용자 설정과 (있으면) 해당 보호소 설정 */
  async findPushPreferences(userIds: string[], shelterId?: string): Promise<PushPreferenceRecords> {
    const [settings, shelterSettings] = await Promise.all([
      this.prisma.notificationSetting.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, ...USER_SETTING_SELECT },
      }),
      shelterId
        ? this.prisma.shelterNotificationSetting.findMany({
            where: { userId: { in: userIds }, shelterId },
            select: { userId: true, ...SHELTER_SETTING_SELECT },
          })
        : Promise.resolve([]),
    ]);
    return { settings, shelterSettings };
  }
}

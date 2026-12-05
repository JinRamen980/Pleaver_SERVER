import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

const AUTH_STATE_SELECT = {
  id: true,
  role: true,
  status: true,
  suspendedUntil: true,
  onboardedAt: true,
  withdrawalRequestedAt: true,
  deletedAt: true,
} satisfies Prisma.UserSelect;

const PROFILE_SELECT = {
  id: true,
  nickname: true,
  nicknameChangedAt: true,
  bio: true,
  language: true,
  role: true,
  onboardedAt: true,
  profileImage: { select: { purpose: true, storageKey: true } },
  shelter: { select: { id: true } },
  authProviders: {
    select: { provider: true, email: true, emailVerifiedAt: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.UserSelect;

const SUMMARY_SELECT = {
  id: true,
  nickname: true,
  profileImage: { select: { purpose: true, storageKey: true } },
} satisfies Prisma.UserSelect;

export type UserAuthStateRecord = Prisma.UserGetPayload<{ select: typeof AUTH_STATE_SELECT }>;
export type UserProfileRecord = Prisma.UserGetPayload<{ select: typeof PROFILE_SELECT }>;
export type UserSummaryRecord = Prisma.UserGetPayload<{ select: typeof SUMMARY_SELECT }>;

export interface OnboardingData {
  nickname: string;
  birthDate: Date;
  termsAgreedAt: Date;
  privacyAgreedAt: Date;
  marketingAgreedAt: Date | null;
  onboardedAt: Date;
}

export interface ProfileUpdateData {
  nickname?: string;
  nicknameChangedAt?: Date;
  bio?: string | null;
  language?: string;
  profileImageId?: string | null;
}

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAuthState(id: string): Promise<UserAuthStateRecord | null> {
    return this.prisma.user.findUnique({ where: { id }, select: AUTH_STATE_SELECT });
  }

  findProfile(id: string): Promise<UserProfileRecord | null> {
    return this.prisma.user.findUnique({ where: { id, deletedAt: null }, select: PROFILE_SELECT });
  }

  findSummaries(ids: string[]): Promise<UserSummaryRecord[]> {
    return this.prisma.user.findMany({ where: { id: { in: ids } }, select: SUMMARY_SELECT });
  }

  findIdByNickname(nickname: string): Promise<{ id: string } | null> {
    return this.prisma.user.findUnique({ where: { nickname }, select: { id: true } });
  }

  findForNicknameChange(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: { nickname: true, nicknameChangedAt: true },
    });
  }

  /** 가입 정보 입력. 이미 입력했으면 false (닉네임 중복은 P2002) */
  async completeOnboarding(id: string, data: OnboardingData): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: { id, onboardedAt: null },
      data,
    });
    return count > 0;
  }

  async updateProfile(id: string, data: ProfileUpdateData): Promise<void> {
    await this.prisma.user.update({ where: { id }, data });
  }

  findMarketingAgreedAt(id: string): Promise<{ marketingAgreedAt: Date | null } | null> {
    return this.prisma.user.findUnique({ where: { id }, select: { marketingAgreedAt: true } });
  }

  /** 마케팅 수신 동의. 이미 동의했으면 처음 동의 시각을 유지한다 */
  async agreeMarketing(id: string, at: Date): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id, marketingAgreedAt: null },
      data: { marketingAgreedAt: at },
    });
  }

  async withdrawMarketing(id: string): Promise<void> {
    await this.prisma.user.update({ where: { id }, data: { marketingAgreedAt: null } });
  }

  async findMarketingAgreedIds(ids: string[]): Promise<string[]> {
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids }, marketingAgreedAt: { not: null } },
      select: { id: true },
    });
    return users.map((user) => user.id);
  }

  async requestWithdrawal(
    id: string,
    requestedAt: Date,
    scheduledAt: Date,
    reason: string | null,
  ): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: {
        withdrawalRequestedAt: requestedAt,
        withdrawalScheduledAt: scheduledAt,
        withdrawalReason: reason,
      },
    });
  }

  async cancelWithdrawal(id: string): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { withdrawalRequestedAt: null, withdrawalScheduledAt: null, withdrawalReason: null },
    });
  }

  /**
   * 보호소 운영자의 미지급 정산금(PAID가 아닌 정산) 여부.
   * settlements 모듈이 생기면 SettlementsService 조회로 옮길 대상이다.
   */
  async hasUnsettledRevenue(userId: string): Promise<boolean> {
    const count = await this.prisma.settlement.count({
      where: { shelter: { ownerUserId: userId }, status: { not: 'PAID' }, payoutAmount: { gt: 0 } },
    });
    return count > 0;
  }
}

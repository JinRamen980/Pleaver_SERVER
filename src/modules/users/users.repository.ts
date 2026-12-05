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

const PUBLIC_PROFILE_SELECT = { ...SUMMARY_SELECT, bio: true } satisfies Prisma.UserSelect;

export type UserAuthStateRecord = Prisma.UserGetPayload<{ select: typeof AUTH_STATE_SELECT }> & {
  /** sessionId를 넘겼을 때만: 폐기되지 않은 그 세션 (없으면 빈 배열) */
  authSessions?: { id: string }[];
};
export type UserProfileRecord = Prisma.UserGetPayload<{ select: typeof PROFILE_SELECT }>;
export type UserSummaryRecord = Prisma.UserGetPayload<{ select: typeof SUMMARY_SELECT }>;
export type UserPublicProfileRecord = Prisma.UserGetPayload<{
  select: typeof PUBLIC_PROFILE_SELECT;
}>;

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

  /** 사용자 상태. sessionId를 넘기면 그 세션이 살아 있는지도 같은 쿼리로 가져온다 */
  findAuthState(id: string, sessionId?: string): Promise<UserAuthStateRecord | null> {
    if (!sessionId) {
      return this.prisma.user.findUnique({ where: { id }, select: AUTH_STATE_SELECT });
    }
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        ...AUTH_STATE_SELECT,
        authSessions: { where: { id: sessionId, revokedAt: null }, select: { id: true } },
      },
    });
  }

  findProfile(id: string): Promise<UserProfileRecord | null> {
    return this.prisma.user.findUnique({ where: { id, deletedAt: null }, select: PROFILE_SELECT });
  }

  findSummaries(ids: string[]): Promise<UserSummaryRecord[]> {
    return this.prisma.user.findMany({ where: { id: { in: ids } }, select: SUMMARY_SELECT });
  }

  /** 탈퇴(요청 포함)하지 않고 가입 정보를 입력한 사용자 */
  findPublicProfile(id: string): Promise<UserPublicProfileRecord | null> {
    return this.prisma.user.findUnique({
      where: { id, deletedAt: null, withdrawalRequestedAt: null, onboardedAt: { not: null } },
      select: PUBLIC_PROFILE_SELECT,
    });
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

  /** 탈퇴 요청: 탈퇴 예약을 기록하고 계정의 모든 세션을 폐기한다 */
  async requestWithdrawal(
    id: string,
    requestedAt: Date,
    scheduledAt: Date,
    reason: string | null,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: {
          withdrawalRequestedAt: requestedAt,
          withdrawalScheduledAt: scheduledAt,
          withdrawalReason: reason,
        },
      }),
      // 모든 기기에서 로그아웃: 유예 중 다시 로그인해 탈퇴를 취소해도 이전 Refresh Token은 살아나지 않는다.
      // 탈퇴 기록과 원자적으로 처리하려고 auth 모듈 서비스 대신 같은 트랜잭션에서 폐기한다
      this.prisma.authSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: requestedAt },
      }),
    ]);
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

  findIdentityVerification(
    id: string,
  ): Promise<{ identityVerificationId: string | null; identityVerifiedAt: Date | null } | null> {
    return this.prisma.user.findUnique({
      where: { id },
      select: { identityVerificationId: true, identityVerifiedAt: true },
    });
  }

  /** 이 본인인증 ID를 저장한 다른 사용자 */
  findOtherUserByIdentityVerification(
    identityVerificationId: string,
    exceptUserId: string,
  ): Promise<{ id: string } | null> {
    return this.prisma.user.findFirst({
      where: { identityVerificationId, id: { not: exceptUserId } },
      select: { id: true },
    });
  }

  async saveIdentityVerification(
    id: string,
    identityVerificationId: string,
    verifiedAt: Date,
  ): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { identityVerificationId, identityVerifiedAt: verifiedAt },
    });
  }

  /** 로그인 수단에 있는 이메일 (인증된 것 먼저) */
  async findProviderEmails(userId: string): Promise<string[]> {
    const providers = await this.prisma.authProvider.findMany({
      where: { userId, email: { not: null } },
      select: { email: true, emailVerifiedAt: true },
      orderBy: { createdAt: 'asc' },
    });
    return providers
      .sort((a, b) => Number(b.emailVerifiedAt !== null) - Number(a.emailVerifiedAt !== null))
      .flatMap((provider) => (provider.email ? [provider.email] : []));
  }
}

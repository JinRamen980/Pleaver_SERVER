import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import type { Role } from '../../common/types/auth-user.js';
import { getAge } from '../../common/utils/age.js';
import { isUniqueViolation } from '../../common/utils/prisma-error.js';
import { MediaService } from '../media/media.service.js';
import type { CompleteOnboardingDto } from './dto/complete-onboarding.dto.js';
import type { NicknameAvailabilityResponseDto } from './dto/nickname-availability.dto.js';
import { OnboardingResponseDto } from './dto/onboarding-response.dto.js';
import type { UpdateMeDto } from './dto/update-me.dto.js';
import { UserMeResponseDto } from './dto/user-me-response.dto.js';
import type { WithdrawalResponseDto, WithdrawDto } from './dto/withdraw.dto.js';
import { checkNicknameRule, normalizeNickname } from './nickname.policy.js';
import {
  BIO_MAX_LENGTH,
  MIN_SIGNUP_AGE,
  NICKNAME_CHANGE_INTERVAL_DAYS,
  WITHDRAWAL_GRACE_DAYS,
} from './users.constants.js';
import {
  type ProfileUpdateData,
  type UserAuthStateRecord,
  UsersRepository,
  type UserSummaryRecord,
} from './users.repository.js';

const DAY_MS = 86_400_000;

/** 요청마다 인증 가드가 확인하는 사용자 상태 */
export interface UserAuthState {
  id: string;
  role: Role;
  onboarded: boolean;
  /** 탈퇴(요청 포함)하지 않은 계정 */
  active: boolean;
  /** 이용 정지(기간 정지 중 · 영구 정지) */
  suspended: boolean;
  /** 탈퇴 요청 후 유예 기간 중 (다시 로그인하면 취소) */
  withdrawalPending: boolean;
  /** sessionId를 넘겨 조회했을 때만: 그 세션이 폐기되지 않았는지 */
  sessionActive?: boolean;
}

/** 다른 모듈에 보여 줄 사용자 요약 */
export interface UserSummary {
  id: string;
  nickname: string | null;
  profileImageUrl: string | null;
}

/** 다른 사용자에게 보여 주는 공개 프로필 */
export interface UserPublicProfile extends UserSummary {
  bio: string | null;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly mediaService: MediaService,
  ) {}

  /**
   * 인증 가드·로그인에서 쓰는 사용자 상태. 없는 사용자면 null.
   * sessionId를 넘기면 sessionActive(세션이 폐기되지 않았는지)도 채운다
   */
  async getAuthState(
    userId: string,
    now = new Date(),
    sessionId?: string,
  ): Promise<UserAuthState | null> {
    const user = await this.usersRepository.findAuthState(userId, sessionId);
    if (!user) return null;
    const state = this.toAuthState(user, now);
    return sessionId ? { ...state, sessionActive: (user.authSessions?.length ?? 0) > 0 } : state;
  }

  async isOnboarded(userId: string): Promise<boolean> {
    return (await this.getAuthState(userId))?.onboarded ?? false;
  }

  async findSummaryById(userId: string): Promise<UserSummary | null> {
    const [summary] = await this.findSummariesByIds([userId]);
    return summary ?? null;
  }

  async findSummariesByIds(userIds: string[]): Promise<UserSummary[]> {
    if (!userIds.length) return [];
    const users = await this.usersRepository.findSummaries([...new Set(userIds)]);
    return users.map((user) => this.toSummary(user));
  }

  /** 공개 프로필. 없거나 탈퇴(요청 포함)했거나 가입 정보를 입력하지 않은 사용자면 null */
  async findPublicProfile(userId: string): Promise<UserPublicProfile | null> {
    const user = await this.usersRepository.findPublicProfile(userId);
    return user ? { ...this.toSummary(user), bio: user.bio } : null;
  }

  async getMe(userId: string): Promise<UserMeResponseDto> {
    const user = await this.usersRepository.findProfile(userId);
    if (!user) throw new AppException(ErrorCode.USER_NOT_FOUND);
    return UserMeResponseDto.from(user, this.mediaService.urlFor(user.profileImage));
  }

  async completeOnboarding(
    userId: string,
    dto: CompleteOnboardingDto,
    now = new Date(),
  ): Promise<OnboardingResponseDto> {
    const nickname = this.validateNickname(dto.nickname);
    if (getAge(dto.birthDate, now) < MIN_SIGNUP_AGE) {
      throw new AppException(ErrorCode.UNDER_AGE_14);
    }
    if (dto.agreements.terms !== true || dto.agreements.privacy !== true) {
      throw new AppException(ErrorCode.REQUIRED_AGREEMENT);
    }

    const state = await this.usersRepository.findAuthState(userId);
    if (!state) throw new AppException(ErrorCode.USER_NOT_FOUND);

    let updated: boolean;
    try {
      updated = await this.usersRepository.completeOnboarding(userId, {
        nickname,
        birthDate: new Date(`${dto.birthDate}T00:00:00Z`),
        termsAgreedAt: now,
        privacyAgreedAt: now,
        marketingAgreedAt: dto.agreements.marketing ? now : null,
        onboardedAt: now,
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppException(ErrorCode.NICKNAME_TAKEN);
      throw error;
    }
    if (!updated) throw new AppException(ErrorCode.ALREADY_ONBOARDED);

    return OnboardingResponseDto.from({ id: userId, nickname, role: state.role });
  }

  async checkNicknameAvailability(
    userId: string,
    rawNickname: string,
  ): Promise<NicknameAvailabilityResponseDto> {
    const nickname = normalizeNickname(rawNickname);
    const reason = checkNicknameRule(nickname);
    if (reason) return { available: false, reason };

    const owner = await this.usersRepository.findIdByNickname(nickname);
    if (owner && owner.id !== userId) return { available: false, reason: 'TAKEN' };
    return { available: true, reason: null };
  }

  async updateMe(userId: string, dto: UpdateMeDto, now = new Date()): Promise<UserMeResponseDto> {
    const data: ProfileUpdateData = {};

    if (dto.nickname !== undefined) {
      const nickname = this.validateNickname(dto.nickname);
      const current = await this.usersRepository.findForNicknameChange(userId);
      if (!current) throw new AppException(ErrorCode.USER_NOT_FOUND);
      if (current.nickname !== nickname) {
        const changeableAt = current.nicknameChangedAt
          ? current.nicknameChangedAt.getTime() + NICKNAME_CHANGE_INTERVAL_DAYS * DAY_MS
          : 0;
        if (changeableAt > now.getTime()) {
          throw new AppException(ErrorCode.NICKNAME_CHANGE_LIMIT);
        }
        data.nickname = nickname;
        data.nicknameChangedAt = now;
      }
    }

    if (dto.bio !== undefined) {
      const bio = dto.bio?.trim() || null;
      if (bio && [...bio].length > BIO_MAX_LENGTH) throw new AppException(ErrorCode.BIO_TOO_LONG);
      data.bio = bio;
    }

    if (dto.language !== undefined) data.language = dto.language;

    if (dto.profileImageMediaId !== undefined) {
      if (dto.profileImageMediaId !== null) {
        await this.mediaService.getOwnedMedia(userId, [dto.profileImageMediaId], {
          purpose: 'PROFILE',
          type: 'IMAGE',
        });
      }
      data.profileImageId = dto.profileImageMediaId;
    }

    if (Object.keys(data).length) {
      // 참조를 저장하기 전에 연결해 둔다 (미사용 파일 정리에 지워지지 않게)
      if (data.profileImageId) await this.mediaService.attach([data.profileImageId], now);
      try {
        await this.usersRepository.updateProfile(userId, data);
      } catch (error) {
        if (isUniqueViolation(error)) throw new AppException(ErrorCode.NICKNAME_TAKEN);
        throw error;
      }
    }
    return this.getMe(userId);
  }

  /** 마케팅 수신 동의 여부 (알림 설정의 marketing) */
  async isMarketingAgreed(userId: string): Promise<boolean> {
    const user = await this.usersRepository.findMarketingAgreedAt(userId);
    if (!user) throw new AppException(ErrorCode.USER_NOT_FOUND);
    return user.marketingAgreedAt !== null;
  }

  /** 마케팅 수신 동의 변경 (users.marketing_agreed_at) */
  async setMarketingAgreement(userId: string, agreed: boolean, now = new Date()): Promise<void> {
    if (agreed) {
      await this.usersRepository.agreeMarketing(userId, now);
    } else {
      await this.usersRepository.withdrawMarketing(userId);
    }
  }

  /** 마케팅 푸시를 받을 수 있는(수신 동의한) 사용자 */
  async findMarketingAgreedUserIds(userIds: string[]): Promise<string[]> {
    if (!userIds.length) return [];
    return this.usersRepository.findMarketingAgreedIds([...new Set(userIds)]);
  }

  /**
   * 탈퇴 요청: 30일 유예 후 삭제(삭제 배치는 별도). 모든 세션을 폐기(모든 기기에서 로그아웃)하고,
   * 유예 중에는 인증 가드가 요청을 막고,
   * 다시 로그인하면 취소된다. 진행 중인 정기 후원 해지 예약은 sponsorships 모듈 몫이다.
   */
  async requestWithdrawal(
    userId: string,
    dto: WithdrawDto,
    now = new Date(),
  ): Promise<WithdrawalResponseDto> {
    const state = await this.usersRepository.findAuthState(userId);
    if (!state || state.deletedAt) throw new AppException(ErrorCode.USER_NOT_FOUND);
    if (state.role === 'SHELTER' && (await this.usersRepository.hasUnsettledRevenue(userId))) {
      throw new AppException(ErrorCode.UNSETTLED_REVENUE);
    }

    const scheduledAt = new Date(now.getTime() + WITHDRAWAL_GRACE_DAYS * DAY_MS);
    await this.usersRepository.requestWithdrawal(
      userId,
      now,
      scheduledAt,
      dto.reason?.trim() || null,
    );
    return { deleteScheduledAt: scheduledAt };
  }

  /** 유예 기간 중 다시 로그인하면 탈퇴를 취소한다 */
  async cancelWithdrawal(userId: string): Promise<void> {
    await this.usersRepository.cancelWithdrawal(userId);
  }

  /**
   * PortOne 본인인증 결과를 사용자에 저장한다 (검증은 호출하는 쪽에서 끝낸 뒤).
   * 다른 계정이 이미 쓴 본인인증 ID면 409 IDENTITY_VERIFICATION_IN_USE
   */
  async saveIdentityVerification(
    userId: string,
    identityVerificationId: string,
    verifiedAt: Date,
  ): Promise<void> {
    const other = await this.usersRepository.findOtherUserByIdentityVerification(
      identityVerificationId,
      userId,
    );
    if (other) throw new AppException(ErrorCode.IDENTITY_VERIFICATION_IN_USE);
    await this.usersRepository.saveIdentityVerification(userId, identityVerificationId, verifiedAt);
  }

  /** 마지막 본인인증. 인증하지 않았으면 null */
  async getIdentityVerification(
    userId: string,
  ): Promise<{ identityVerificationId: string; verifiedAt: Date } | null> {
    const user = await this.usersRepository.findIdentityVerification(userId);
    if (!user?.identityVerificationId || !user.identityVerifiedAt) return null;
    return {
      identityVerificationId: user.identityVerificationId,
      verifiedAt: user.identityVerifiedAt,
    };
  }

  /** 이 본인인증 ID로 본인인증을 마친 사용자인지 (입점·입양 신청에서 확인) */
  async isIdentityVerified(userId: string, identityVerificationId: string): Promise<boolean> {
    const verification = await this.getIdentityVerification(userId);
    return verification?.identityVerificationId === identityVerificationId;
  }

  /** 안내 메일을 보낼 이메일 (로그인 수단의 이메일, 인증된 것 우선). 없으면 null */
  async findContactEmail(userId: string): Promise<string | null> {
    const [email] = await this.usersRepository.findProviderEmails(userId);
    return email ?? null;
  }

  private validateNickname(rawNickname: string): string {
    const nickname = normalizeNickname(rawNickname);
    if (checkNicknameRule(nickname)) throw new AppException(ErrorCode.INVALID_NICKNAME);
    return nickname;
  }

  private toAuthState(user: UserAuthStateRecord, now: Date): UserAuthState {
    const suspended =
      user.status === 'BANNED' ||
      (user.status === 'SUSPENDED' && (!user.suspendedUntil || user.suspendedUntil > now));
    return {
      id: user.id,
      role: user.role,
      onboarded: user.onboardedAt !== null,
      active: user.deletedAt === null && user.withdrawalRequestedAt === null,
      suspended,
      withdrawalPending: user.deletedAt === null && user.withdrawalRequestedAt !== null,
    };
  }

  private toSummary(user: UserSummaryRecord): UserSummary {
    return {
      id: user.id,
      nickname: user.nickname,
      profileImageUrl: this.mediaService.urlFor(user.profileImage),
    };
  }
}

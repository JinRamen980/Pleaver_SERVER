import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { CommunityAccessRepository } from './community-access.repository.js';
import { countSponsoredDays } from './community.policy.js';

/** 후원 중인 보호소 요약 (프로필) */
export interface SponsoredShelterSummary {
  /** 후원 중인 보호소 수 */
  count: number;
  /** 가장 먼저 후원한 보호소 이름 ("○○ 보호소 외 N곳") */
  firstShelterName: string | null;
}

/**
 * 커뮤니티 이용 조건 (후원 중인 보호소 1곳 이상 · 차단 · 제재) 과 후원 일수.
 * 커뮤니티 · 프로필 · 피드 모듈은 후원/차단 데이터를 이 service로만 읽는다.
 * 내부 조회는 임시(CommunityAccessRepository 참고)라, 후원·신고 모듈이 머지되면 여기만 바꾸면 된다.
 */
@Injectable()
export class CommunityAccessService {
  constructor(private readonly accessRepository: CommunityAccessRepository) {}

  /** 후원 중인 보호소가 1곳 이상인지 */
  isSponsor(userId: string, now = new Date()): Promise<boolean> {
    return this.accessRepository.hasActiveSponsorship(userId, now);
  }

  /** 후원 중인 보호소가 없으면 403 SUBSCRIPTION_REQUIRED */
  async assertSponsor(userId: string, now = new Date()): Promise<void> {
    if (!(await this.isSponsor(userId, now))) {
      throw new AppException(ErrorCode.SUBSCRIPTION_REQUIRED);
    }
  }

  /** 커뮤니티 이용 제한(정지) 중이면 403 SUSPENDED */
  async assertNotRestricted(userId: string, now = new Date()): Promise<void> {
    if (await this.accessRepository.hasCommunityRestriction(userId, now)) {
      throw new AppException(ErrorCode.SUSPENDED);
    }
  }

  /**
   * 사용자별 후원 일수 (D+N). 후원 중이 아니면 맵에 없다.
   * shelterId를 넘기면 그 보호소 후원만, 아니면 후원 중인 보호소 중 가장 오래된 후원 기준.
   */
  async getSponsoredDays(
    userIds: string[],
    now = new Date(),
    shelterId?: string,
  ): Promise<Map<string, number>> {
    const days = new Map<string, number>();
    const uniqueIds = [...new Set(userIds)];
    if (!uniqueIds.length) return days;

    const sponsorships = await this.accessRepository.findActiveSponsorships(uniqueIds, now);
    for (const sponsorship of sponsorships) {
      if (shelterId && sponsorship.shelterId !== shelterId) continue;
      // 오래된 후원부터 오므로 처음 본 값이 가장 긴 후원이다
      if (!days.has(sponsorship.userId)) {
        days.set(sponsorship.userId, countSponsoredDays(sponsorship.startedAt, now));
      }
    }
    return days;
  }

  async getSponsoredShelterSummary(
    userId: string,
    now = new Date(),
  ): Promise<SponsoredShelterSummary> {
    const sponsorships = await this.accessRepository.findActiveSponsorships([userId], now);
    return {
      count: sponsorships.length,
      firstShelterName: sponsorships[0]?.shelter.name ?? null,
    };
  }

  /** 후원 중인 보호소 ID (오래된 후원부터) */
  async getSponsoredShelterIds(userId: string, now = new Date()): Promise<string[]> {
    const sponsorships = await this.accessRepository.findActiveSponsorships([userId], now);
    return sponsorships.map((sponsorship) => sponsorship.shelterId);
  }

  /** 글·댓글·목록에서 숨길 사용자 (내가 차단했거나 나를 차단한 사용자) */
  getHiddenUserIds(userId: string): Promise<string[]> {
    return this.accessRepository.findBlockRelatedUserIds(userId);
  }

  /** 내가 상대를 차단했는지 */
  isBlocking(userId: string, targetUserId: string): Promise<boolean> {
    return this.accessRepository.isBlocking(userId, targetUserId);
  }

  /** 어느 쪽이든 차단 관계인지 */
  hasBlockBetween(userA: string, userB: string): Promise<boolean> {
    return this.accessRepository.hasBlockBetween(userA, userB);
  }
}

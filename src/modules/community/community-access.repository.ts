import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

/** 이용 중인 후원: 정기 후원 중 · 결제 유예 · 해지 예약(만료 전) */
const activeSponsorshipWhere = (now: Date): Prisma.SponsorshipWhereInput => ({
  OR: [
    { status: { in: ['ACTIVE', 'GRACE_PERIOD'] } },
    { status: 'CANCELED', expiresAt: { gt: now } },
  ],
});

export interface ActiveSponsorshipRecord {
  userId: string;
  shelterId: string;
  startedAt: Date;
  shelter: { name: string };
}

/**
 * 커뮤니티 이용 조건(후원 여부 · 후원 일수 · 차단 · 제재) 확인용 임시 조회.
 *
 * TEMP(통합 예정): sponsorships 모듈(후원)과 reports 모듈(차단 · 제재)이 다른 브랜치에서 병렬로
 * 만들어지고 있어 아직 쓸 수 있는 service가 없다. 그 모듈들이 머지되면 이 repository를 없애고
 * CommunityAccessService가 SponsorshipsService · 차단/제재 service를 호출하도록 바꾼다.
 */
@Injectable()
export class CommunityAccessRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** TEMP: sponsorships 테이블 직접 조회 */
  async hasActiveSponsorship(userId: string, now: Date): Promise<boolean> {
    const found = await this.prisma.sponsorship.findFirst({
      where: { userId, ...activeSponsorshipWhere(now) },
      select: { id: true },
    });
    return found !== null;
  }

  /** TEMP: sponsorships 테이블 직접 조회. 오래된 후원부터 */
  findActiveSponsorships(userIds: string[], now: Date): Promise<ActiveSponsorshipRecord[]> {
    return this.prisma.sponsorship.findMany({
      where: { userId: { in: userIds }, ...activeSponsorshipWhere(now) },
      orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
      select: {
        userId: true,
        shelterId: true,
        startedAt: true,
        shelter: { select: { name: true } },
      },
    });
  }

  /** TEMP: user_blocks 직접 조회. 내가 차단했거나 나를 차단한 사용자 ID */
  async findBlockRelatedUserIds(userId: string): Promise<string[]> {
    const blocks = await this.prisma.userBlock.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    return [...new Set(blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)))];
  }

  /** TEMP: user_blocks 직접 조회. blocker가 blocked를 차단했는지 */
  async isBlocking(blockerId: string, blockedId: string): Promise<boolean> {
    const found = await this.prisma.userBlock.findUnique({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      select: { blockerId: true },
    });
    return found !== null;
  }

  /** TEMP: user_blocks 직접 조회. 두 사용자 사이에 어느 쪽이든 차단이 있는지 */
  async hasBlockBetween(userA: string, userB: string): Promise<boolean> {
    const found = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userA, blockedId: userB },
          { blockerId: userB, blockedId: userA },
        ],
      },
      select: { blockerId: true },
    });
    return found !== null;
  }

  /**
   * TEMP: sanctions 직접 조회. 지금 커뮤니티 이용을 막는 제재(정지 · 영구 정지)가 있는지.
   * restrictions가 비어 있으면 전체 제한으로 본다
   */
  async hasCommunityRestriction(userId: string, now: Date): Promise<boolean> {
    const found = await this.prisma.sanction.findFirst({
      where: {
        userId,
        type: { in: ['SUSPEND', 'BAN'] },
        liftedAt: null,
        startsAt: { lte: now },
        AND: [
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
          { OR: [{ restrictions: { isEmpty: true } }, { restrictions: { has: 'COMMUNITY' } }] },
        ],
      },
      select: { id: true },
    });
    return found !== null;
  }
}

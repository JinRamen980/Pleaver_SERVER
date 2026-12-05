import { Injectable } from '@nestjs/common';
import { Prisma, type SponsorshipStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { ShelterStats } from './dto/shelter-channel-response.dto.js';
import type { ShelterSort } from './shelters.constants.js';

const IMAGE_SELECT = { select: { purpose: true, storageKey: true } } as const;

const SUMMARY_SELECT = {
  id: true,
  ownerUserId: true,
  name: true,
  verified: true,
  sido: true,
  sigungu: true,
  isPublished: true,
  publishAt: true,
  adminStatus: true,
  allowMediaSave: true,
  welcomeMessage: true,
  profileImage: IMAGE_SELECT,
} satisfies Prisma.ShelterSelect;

const CHANNEL_SELECT = {
  ...SUMMARY_SELECT,
  operationType: true,
  intro: true,
  address: true,
  showDetailAddress: true,
  contact: true,
  consultationHours: true,
  bannerImage: IMAGE_SELECT,
} satisfies Prisma.ShelterSelect;

export type ShelterSummaryRecord = Prisma.ShelterGetPayload<{ select: typeof SUMMARY_SELECT }>;
export type ShelterChannelRecord = Prisma.ShelterGetPayload<{ select: typeof CHANNEL_SELECT }>;

export interface ShelterSearchFilter {
  query?: string;
  sido?: string;
  sigungu?: string;
}

/** 정렬 기준 값 + id (커서) */
export interface ShelterSearchKey {
  value: number | string;
  id: string;
}

export interface ShelterSearchRow extends ShelterStats {
  id: string;
  name: string;
}

export interface SponsorshipSummaryRecord {
  status: SponsorshipStatus;
  monthlyAmount: number;
  startedAt: Date;
}

/** 검색·후원이 가능한 공개 보호소 조건 (공개 + 공개 예정 시각 지남 + 운영 정지 아님) */
export const publicShelterWhere = (now: Date): Prisma.ShelterWhereInput => ({
  isPublished: true,
  adminStatus: { not: 'SUSPENDED' },
  OR: [{ publishAt: null }, { publishAt: { lte: now } }],
});

/** LIKE 패턴의 와일드카드 문자를 이스케이프한다 */
const escapeLike = (value: string): string => value.replace(/[\\%_]/g, (char) => `\\${char}`);

/**
 * 채널 통계 열 (shelters s 기준).
 * animals·sponsorships·lives는 각 모듈의 테이블이지만, 목록 정렬에 필요해 한 쿼리로 함께 센다.
 * - 보호 동물: 입양 완료·공고 종료 제외 / 긴급: 안락사 예정
 * - 후원자: 정기 후원 중·결제 유예 중, 해지 예약은 이용 기간(expires_at)까지
 */
const statsColumns = (now: Date) => Prisma.sql`
  (SELECT count(*)::int FROM animals a
    WHERE a.shelter_id = s.id AND a.status NOT IN ('ADOPTED', 'CLOSED')) AS "animalCount",
  (SELECT count(*)::int FROM animals a
    WHERE a.shelter_id = s.id AND a.status = 'EUTHANASIA_SCHEDULED') AS "urgentAnimalCount",
  (SELECT count(DISTINCT sp.user_id)::int FROM sponsorships sp
    WHERE sp.shelter_id = s.id
      AND (sp.status IN ('ACTIVE', 'GRACE_PERIOD')
        OR (sp.status = 'CANCELED' AND sp.expires_at > ${now}))) AS "sponsorCount",
  EXISTS (SELECT 1 FROM lives l WHERE l.shelter_id = s.id AND l.status = 'LIVE') AS "isLive"`;

/** 정렬별 열·방향 (커서 비교도 같은 방향) */
const SORT_SQL: Record<ShelterSort, { column: Prisma.Sql; descending: boolean }> = {
  URGENT: { column: Prisma.sql`t."urgentAnimalCount"`, descending: true },
  SPONSORS: { column: Prisma.sql`t."sponsorCount"`, descending: true },
  NAME: { column: Prisma.sql`t.name`, descending: false },
};

@Injectable()
export class SheltersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findSummaryByOwner(ownerUserId: string): Promise<ShelterSummaryRecord | null> {
    return this.prisma.shelter.findUnique({ where: { ownerUserId }, select: SUMMARY_SELECT });
  }

  findSummaryById(id: string): Promise<ShelterSummaryRecord | null> {
    return this.prisma.shelter.findUnique({ where: { id }, select: SUMMARY_SELECT });
  }

  findSummariesByIds(ids: string[]): Promise<ShelterSummaryRecord[]> {
    return this.prisma.shelter.findMany({ where: { id: { in: ids } }, select: SUMMARY_SELECT });
  }

  // ── 채널 ──────────────────────────────────────

  findChannelById(id: string): Promise<ShelterChannelRecord | null> {
    return this.prisma.shelter.findUnique({ where: { id }, select: CHANNEL_SELECT });
  }

  updateChannel(
    id: string,
    data: Prisma.ShelterUncheckedUpdateInput,
  ): Promise<ShelterChannelRecord> {
    return this.prisma.shelter.update({ where: { id }, data, select: CHANNEL_SELECT });
  }

  async findStats(ids: string[], now: Date): Promise<Map<string, ShelterStats>> {
    if (!ids.length) return new Map();
    const rows = await this.prisma.$queryRaw<(ShelterStats & { id: string })[]>`
      SELECT s.id, ${statsColumns(now)}
      FROM shelters s
      WHERE s.id IN (${Prisma.join(ids)})`;
    return new Map(rows.map(({ id, ...stats }) => [id, stats]));
  }

  /**
   * 공개 보호소 검색. 정렬 기준 값 + id 로 keyset 페이지네이션 (after 다음부터 take건)
   */
  searchPublic(
    filter: ShelterSearchFilter,
    sort: ShelterSort,
    after: ShelterSearchKey | undefined,
    take: number,
    now: Date,
  ): Promise<ShelterSearchRow[]> {
    const conditions = [
      Prisma.sql`s.is_published`,
      Prisma.sql`s.admin_status <> 'SUSPENDED'`,
      Prisma.sql`(s.publish_at IS NULL OR s.publish_at <= ${now})`,
    ];
    if (filter.query) {
      conditions.push(Prisma.sql`s.name ILIKE ${`%${escapeLike(filter.query)}%`} ESCAPE '\\'`);
    }
    if (filter.sido) conditions.push(Prisma.sql`s.sido = ${filter.sido}`);
    if (filter.sigungu) conditions.push(Prisma.sql`s.sigungu = ${filter.sigungu}`);

    const { column, descending } = SORT_SQL[sort];
    const direction = descending ? Prisma.sql`DESC` : Prisma.sql`ASC`;
    const keyset = after
      ? descending
        ? Prisma.sql`WHERE (${column}, t.id) < (${after.value}, ${after.id})`
        : Prisma.sql`WHERE (${column}, t.id) > (${after.value}, ${after.id})`
      : Prisma.empty;

    return this.prisma.$queryRaw<ShelterSearchRow[]>`
      SELECT * FROM (
        SELECT s.id, s.name, ${statsColumns(now)}
        FROM shelters s
        WHERE ${Prisma.join(conditions, ' AND ')}
      ) t
      ${keyset}
      ORDER BY ${column} ${direction}, t.id ${direction}
      LIMIT ${take}`;
  }

  /**
   * 사용자의 이 보호소 후원 (이용 중인 것). sponsorships 모듈이 생기면 SponsorshipsService로 옮긴다.
   */
  findCurrentSponsorship(
    userId: string,
    shelterId: string,
    now: Date,
  ): Promise<SponsorshipSummaryRecord | null> {
    return this.prisma.sponsorship.findFirst({
      where: {
        userId,
        shelterId,
        OR: [
          { status: { in: ['ACTIVE', 'GRACE_PERIOD'] } },
          { status: 'CANCELED', expiresAt: { gt: now } },
        ],
      },
      orderBy: { startedAt: 'desc' },
      select: { status: true, monthlyAmount: true, startedAt: true },
    });
  }
}

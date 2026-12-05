import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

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

export type ShelterSummaryRecord = Prisma.ShelterGetPayload<{ select: typeof SUMMARY_SELECT }>;

/** 검색·후원이 가능한 공개 보호소 조건 (공개 + 공개 예정 시각 지남 + 운영 정지 아님) */
export const publicShelterWhere = (now: Date): Prisma.ShelterWhereInput => ({
  isPublished: true,
  adminStatus: { not: 'SUSPENDED' },
  OR: [{ publishAt: null }, { publishAt: { lte: now } }],
});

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
}

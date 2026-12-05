import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

const INQUIRY_SELECT = {
  id: true,
  category: true,
  title: true,
  body: true,
  status: true,
  answer: true,
  answeredAt: true,
  createdAt: true,
} satisfies Prisma.InquirySelect;

export type InquiryRecord = Prisma.InquiryGetPayload<{ select: typeof INQUIRY_SELECT }>;

export interface NewInquiry {
  id: string;
  userId: string;
  category: string;
  title: string;
  body: string;
}

@Injectable()
export class InquiriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(inquiry: NewInquiry): Promise<InquiryRecord> {
    return this.prisma.inquiry.create({ data: inquiry, select: INQUIRY_SELECT });
  }

  /** 내 문의 (id < cursor, 최신순, take개) */
  findByUser(userId: string, cursor: string | undefined, take: number): Promise<InquiryRecord[]> {
    return this.prisma.inquiry.findMany({
      where: { userId, ...(cursor && { id: { lt: cursor } }) },
      orderBy: { id: 'desc' },
      take,
      select: INQUIRY_SELECT,
    });
  }
}

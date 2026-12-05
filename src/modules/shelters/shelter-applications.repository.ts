import { Injectable } from '@nestjs/common';
import type {
  Prisma,
  ShelterApplicationStatus,
  ShelterDocumentType,
  ShelterOperationType,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { IN_PROGRESS_APPLICATION_STATUSES } from './shelters.constants.js';

const APPLICATION_SELECT = {
  id: true,
  userId: true,
  status: true,
  name: true,
  representative: true,
  address: true,
  contact: true,
  operationType: true,
  intro: true,
  profileImage: { select: { purpose: true, storageKey: true } },
  identityVerificationId: true,
  foundedAt: true,
  businessNumber: true,
  bankCode: true,
  accountLast4: true,
  accountHolderName: true,
  reason: true,
  revisionDueAt: true,
  submittedAt: true,
  reviewStartedAt: true,
  siteCheckedAt: true,
  revisionRequestedAt: true,
  reviewedAt: true,
  shelterId: true,
  createdAt: true,
  documents: {
    select: {
      type: true,
      mediaId: true,
      media: { select: { contentType: true, storageKey: true } },
    },
    orderBy: { sortOrder: 'asc' },
  },
  revisionItems: {
    select: { id: true, documentType: true, comment: true, resolvedAt: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.ShelterApplicationSelect;

const ADMIN_DETAIL_SELECT = {
  ...APPLICATION_SELECT,
  user: { select: { id: true, nickname: true } },
  memos: {
    select: {
      id: true,
      content: true,
      createdAt: true,
      author: { select: { id: true, nickname: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.ShelterApplicationSelect;

const ADMIN_LIST_SELECT = {
  id: true,
  name: true,
  representative: true,
  operationType: true,
  address: true,
  status: true,
  submittedAt: true,
  revisionDueAt: true,
  documents: { select: { media: { select: { storageKey: true } } }, orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.ShelterApplicationSelect;

const APPROVAL_SELECT = {
  id: true,
  userId: true,
  status: true,
  name: true,
  representative: true,
  address: true,
  contact: true,
  operationType: true,
  intro: true,
  profileImageId: true,
  foundedAt: true,
  businessNumber: true,
  bankCode: true,
  accountNumberEncrypted: true,
  accountLast4: true,
  accountHolderName: true,
} satisfies Prisma.ShelterApplicationSelect;

const MEMO_SELECT = {
  id: true,
  content: true,
  createdAt: true,
  author: { select: { id: true, nickname: true } },
} satisfies Prisma.ShelterApplicationMemoSelect;

export type ShelterApplicationRecord = Prisma.ShelterApplicationGetPayload<{
  select: typeof APPLICATION_SELECT;
}>;
export type AdminShelterApplicationRecord = Prisma.ShelterApplicationGetPayload<{
  select: typeof ADMIN_DETAIL_SELECT;
}>;
export type AdminShelterApplicationListRecord = Prisma.ShelterApplicationGetPayload<{
  select: typeof ADMIN_LIST_SELECT;
}>;
export type ShelterApplicationApprovalRecord = Prisma.ShelterApplicationGetPayload<{
  select: typeof APPROVAL_SELECT;
}>;
export type ShelterApplicationMemoRecord = Prisma.ShelterApplicationMemoGetPayload<{
  select: typeof MEMO_SELECT;
}>;

export interface ApplicationDocumentInput {
  type: ShelterDocumentType;
  mediaId: string;
}

/** 신청서 내용 (보완 제출 시 일부만) */
export interface ApplicationFields {
  name: string;
  representative: string;
  address: string;
  contact: string;
  operationType: ShelterOperationType;
  intro: string | null;
  profileImageId: string | null;
  identityVerificationId: string;
  foundedAt: Date | null;
  businessNumber: string | null;
  bankCode: string;
  accountNumberEncrypted: string;
  accountLast4: string;
  accountHolderName: string;
}

export interface NewShelterApplication extends ApplicationFields {
  id: string;
  userId: string;
  submittedAt: Date;
  documents: ApplicationDocumentInput[];
}

export interface ApplicationFilter {
  status?: ShelterApplicationStatus;
  query?: string;
  region?: string;
}

export interface DecisionUpdate {
  status: ShelterApplicationStatus;
  reviewerUserId: string;
  reason?: string | null;
  reviewStartedAt?: Date;
  siteCheckedAt?: Date;
  revisionRequestedAt?: Date;
  revisionDueAt?: Date | null;
  reviewedAt?: Date;
}

export interface NewRevisionItem {
  id: string;
  documentType: ShelterDocumentType | null;
  comment: string;
}

/** 승인 시 함께 만드는 보호소 채널 · 정산 계좌 */
export interface ApprovalData {
  reviewerUserId: string;
  reviewedAt: Date;
  shelter: Prisma.ShelterUncheckedCreateInput;
  settlementAccount: Omit<Prisma.SettlementAccountUncheckedCreateInput, 'shelterId'> | null;
}

const toDocumentRows = (documents: ApplicationDocumentInput[]) =>
  documents.map((document, index) => ({ ...document, sortOrder: index }));

@Injectable()
export class ShelterApplicationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 신청 생성. 신청자 users 행을 잠가 동시 제출을 직렬화하고, 진행 중인 신청이 있으면 만들지 않고 null.
   */
  create(application: NewShelterApplication): Promise<{
    id: string;
    status: ShelterApplicationStatus;
  } | null> {
    const { documents, ...data } = application;
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${application.userId} FOR UPDATE`;
      const inProgress = await tx.shelterApplication.findFirst({
        where: {
          userId: application.userId,
          status: { in: [...IN_PROGRESS_APPLICATION_STATUSES] },
        },
        select: { id: true },
      });
      if (inProgress) return null;
      return tx.shelterApplication.create({
        data: { ...data, documents: { create: toDocumentRows(documents) } },
        select: { id: true, status: true },
      });
    });
  }

  /** 가장 최근 신청 */
  findLatestByUser(userId: string): Promise<ShelterApplicationRecord | null> {
    return this.prisma.shelterApplication.findFirst({
      where: { userId },
      orderBy: { id: 'desc' },
      select: APPLICATION_SELECT,
    });
  }

  findStatusForUser(
    id: string,
    userId: string,
  ): Promise<{ id: string; status: ShelterApplicationStatus } | null> {
    return this.prisma.shelterApplication.findFirst({
      where: { id, userId },
      select: { id: true, status: true },
    });
  }

  /**
   * 보완 제출: NEEDS_REVISION일 때만 바꾸고 PENDING으로 되돌린다. 남은 보완 항목은 해소 처리.
   * documents가 있으면 서류 전체를 바꾼다. 상태가 바뀌어 처리하지 못하면 false
   */
  resubmit(
    id: string,
    fields: Partial<ApplicationFields>,
    documents: ApplicationDocumentInput[] | undefined,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.shelterApplication.updateMany({
        where: { id, status: 'NEEDS_REVISION' },
        data: {
          ...fields,
          status: 'PENDING',
          submittedAt: now,
          reason: null,
          revisionDueAt: null,
        },
      });
      if (!count) return false;
      if (documents) {
        await tx.shelterApplicationDocument.deleteMany({ where: { applicationId: id } });
        await tx.shelterApplicationDocument.createMany({
          data: toDocumentRows(documents).map((row) => ({ ...row, applicationId: id })),
        });
      }
      await tx.shelterApplicationRevisionItem.updateMany({
        where: { applicationId: id, resolvedAt: null },
        data: { resolvedAt: now },
      });
      return true;
    });
  }

  // ── 관리자 ────────────────────────────────────

  findAdminPage(
    filter: ApplicationFilter,
    cursor: string | undefined,
    take: number,
  ): Promise<AdminShelterApplicationListRecord[]> {
    return this.prisma.shelterApplication.findMany({
      where: { ...this.filterWhere(filter), ...(cursor && { id: { lt: cursor } }) },
      orderBy: { id: 'desc' },
      take,
      select: ADMIN_LIST_SELECT,
    });
  }

  /** 상태별 신청 수 (상태 조건은 빼고 검색어·지역만 적용) */
  async countByStatus(
    filter: Omit<ApplicationFilter, 'status'>,
  ): Promise<Partial<Record<ShelterApplicationStatus, number>>> {
    const groups = await this.prisma.shelterApplication.groupBy({
      by: ['status'],
      where: this.filterWhere(filter),
      _count: { _all: true },
    });
    return Object.fromEntries(groups.map((group) => [group.status, group._count._all]));
  }

  findAdminDetail(id: string): Promise<AdminShelterApplicationRecord | null> {
    return this.prisma.shelterApplication.findUnique({
      where: { id },
      select: ADMIN_DETAIL_SELECT,
    });
  }

  findForApproval(id: string): Promise<ShelterApplicationApprovalRecord | null> {
    return this.prisma.shelterApplication.findUnique({ where: { id }, select: APPROVAL_SELECT });
  }

  createMemo(memo: {
    id: string;
    applicationId: string;
    authorUserId: string;
    content: string;
  }): Promise<ShelterApplicationMemoRecord> {
    return this.prisma.shelterApplicationMemo.create({ data: memo, select: MEMO_SELECT });
  }

  /**
   * 심사 상태 변경 (승인 제외). 현재 상태가 from 중 하나일 때만 바꾸고, 보완 항목이 있으면 함께 만든다.
   * 상태가 맞지 않으면 false
   */
  applyDecision(
    id: string,
    from: readonly ShelterApplicationStatus[],
    update: DecisionUpdate,
    revisionItems: NewRevisionItem[] = [],
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.shelterApplication.updateMany({
        where: { id, status: { in: [...from] } },
        data: update,
      });
      if (!count) return false;
      if (revisionItems.length) {
        await tx.shelterApplicationRevisionItem.createMany({
          data: revisionItems.map((item) => ({ ...item, applicationId: id })),
        });
      }
      return true;
    });
  }

  /**
   * 승인 (한 트랜잭션): 신청 APPROVED → 보호소 채널 생성 → 신청에 채널 연결 → 신청자 역할 SHELTER → 정산 계좌 생성.
   * 사용자 역할·정산 계좌는 users·settlements 모듈의 테이블이지만 승인과 원자적으로 처리해야 해서 여기서 함께 쓴다.
   * 현재 상태가 from이 아니면 false. 이미 보호소가 있는 사용자면 유니크 위반(P2002)
   */
  approve(
    id: string,
    userId: string,
    from: readonly ShelterApplicationStatus[],
    data: ApprovalData,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.shelterApplication.updateMany({
        where: { id, status: { in: [...from] } },
        data: {
          status: 'APPROVED',
          reviewerUserId: data.reviewerUserId,
          reviewedAt: data.reviewedAt,
          reason: null,
        },
      });
      if (!count) return false;
      const shelter = await tx.shelter.create({ data: data.shelter, select: { id: true } });
      await tx.shelterApplication.update({ where: { id }, data: { shelterId: shelter.id } });
      await tx.user.update({ where: { id: userId }, data: { role: 'SHELTER' } });
      if (data.settlementAccount) {
        await tx.settlementAccount.create({
          data: { ...data.settlementAccount, shelterId: shelter.id },
        });
      }
      return true;
    });
  }

  private filterWhere(filter: ApplicationFilter): Prisma.ShelterApplicationWhereInput {
    return {
      ...(filter.status && { status: filter.status }),
      ...(filter.query && {
        OR: [
          { name: { contains: filter.query, mode: 'insensitive' } },
          { representative: { contains: filter.query, mode: 'insensitive' } },
        ],
      }),
      ...(filter.region && { address: { contains: filter.region } }),
    };
  }
}

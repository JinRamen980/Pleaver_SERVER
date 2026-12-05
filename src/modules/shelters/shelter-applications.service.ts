import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { createId } from '../../common/utils/id.js';
import { isUniqueViolation } from '../../common/utils/prisma-error.js';
import { DataCipher } from '../../infra/crypto/data-cipher.js';
import { MediaService } from '../media/media.service.js';
import { UsersService } from '../users/users.service.js';
import {
  AdminShelterApplicationDetailDto,
  type AdminShelterApplicationPageDto,
  type AdminShelterApplicationQueryDto,
  type CreateShelterApplicationMemoDto,
  ReviewShelterApplicationDto,
  type ReviewShelterApplicationResponseDto,
  ShelterApplicationMemoResponseDto,
} from './dto/admin-shelter-application.dto.js';
import type {
  CreateShelterApplicationDto,
  SettlementAccountInputDto,
  ShelterDocumentInputDto,
} from './dto/create-shelter-application.dto.js';
import {
  ShelterApplicationResponseDto,
  ShelterApplicationStatusResponseDto,
} from './dto/shelter-application-response.dto.js';
import type { UpdateShelterApplicationDto } from './dto/update-shelter-application.dto.js';
import { ShelterNotifier } from './shelter-notifier.js';
import {
  type ApplicationFields,
  type DecisionUpdate,
  type ShelterApplicationApprovalRecord,
  ShelterApplicationsRepository,
} from './shelter-applications.repository.js';
import { SheltersRepository } from './shelters.repository.js';
import {
  DECISION_TRANSITIONS,
  INSTITUTION_DOCUMENT_TYPES,
  SHELTER_APPLICATION_STATUSES,
} from './shelters.constants.js';

/** 주소 앞 두 단어 → 시·도, 시·군·구 (보호소가 채널 설정에서 고칠 수 있다) */
export const parseRegion = (address: string): { sido: string; sigungu: string } => {
  const [sido = '', sigungu = ''] = address.trim().split(/\s+/);
  return { sido, sigungu };
};

const toDate = (value: string | undefined): Date | null | undefined =>
  value === undefined ? undefined : new Date(`${value}T00:00:00Z`);

/**
 * 보호소 입점 신청 · 운영자 심사.
 * 신청 → (검토 시작 · 현장 확인) → 승인 / 반려 / 보완 요청 → 보완 제출 시 다시 PENDING
 */
@Injectable()
export class ShelterApplicationsService {
  constructor(
    private readonly applicationsRepository: ShelterApplicationsRepository,
    private readonly sheltersRepository: SheltersRepository,
    private readonly usersService: UsersService,
    private readonly mediaService: MediaService,
    private readonly cipher: DataCipher,
    private readonly notifier: ShelterNotifier,
  ) {}

  // ── 신청자 ────────────────────────────────────

  async apply(
    userId: string,
    dto: CreateShelterApplicationDto,
    now = new Date(),
  ): Promise<ShelterApplicationStatusResponseDto> {
    if (await this.sheltersRepository.findSummaryByOwner(userId)) {
      throw new AppException(ErrorCode.ALREADY_SHELTER);
    }
    this.assertInstitutionDocument(dto.documents);
    await this.assertIdentityVerified(userId, dto.identityVerificationId);
    await this.checkMedia(userId, dto.profileImageMediaId, dto.documents);

    const fields: ApplicationFields = {
      name: dto.name,
      representative: dto.representative,
      address: dto.address,
      contact: dto.contact,
      operationType: dto.operationType,
      intro: dto.intro || null,
      profileImageId: dto.profileImageMediaId ?? null,
      identityVerificationId: dto.identityVerificationId,
      foundedAt: toDate(dto.foundedAt) ?? null,
      businessNumber: dto.businessNumber ?? null,
      ...this.encryptAccount(dto.settlementAccount),
    };
    await this.attachMedia(dto.profileImageMediaId, dto.documents, now);

    const created = await this.applicationsRepository.create({
      ...fields,
      id: createId('app'),
      userId,
      submittedAt: now,
      documents: dto.documents.map(({ type, mediaId }) => ({ type, mediaId })),
    });
    if (!created) throw new AppException(ErrorCode.APPLICATION_IN_PROGRESS);
    return ShelterApplicationStatusResponseDto.from(created);
  }

  /** 내 신청 상태 (가장 최근 신청). 신청한 적 없으면 404 APPLICATION_NOT_FOUND */
  async getMine(userId: string): Promise<ShelterApplicationResponseDto> {
    const application = await this.applicationsRepository.findLatestByUser(userId);
    if (!application) throw new AppException(ErrorCode.APPLICATION_NOT_FOUND);
    return ShelterApplicationResponseDto.from(application, {
      profileImageUrl: this.mediaService.urlFor(application.profileImage),
    });
  }

  /** 보완 제출: NEEDS_REVISION일 때만, 보낸 필드만 바꾸고 PENDING으로 */
  async resubmit(
    userId: string,
    applicationId: string,
    dto: UpdateShelterApplicationDto,
    now = new Date(),
  ): Promise<ShelterApplicationStatusResponseDto> {
    const application = await this.applicationsRepository.findStatusForUser(applicationId, userId);
    if (!application) throw new AppException(ErrorCode.APPLICATION_NOT_FOUND);
    if (application.status !== 'NEEDS_REVISION') throw new AppException(ErrorCode.NOT_EDITABLE);

    if (dto.documents) this.assertInstitutionDocument(dto.documents);
    if (dto.identityVerificationId !== undefined) {
      await this.assertIdentityVerified(userId, dto.identityVerificationId);
    }
    await this.checkMedia(userId, dto.profileImageMediaId, dto.documents ?? []);

    const fields: Partial<ApplicationFields> = {
      name: dto.name,
      representative: dto.representative,
      address: dto.address,
      contact: dto.contact,
      operationType: dto.operationType,
      intro: dto.intro === undefined ? undefined : dto.intro || null,
      profileImageId: dto.profileImageMediaId,
      identityVerificationId: dto.identityVerificationId,
      foundedAt: toDate(dto.foundedAt),
      businessNumber: dto.businessNumber,
      ...(dto.settlementAccount && this.encryptAccount(dto.settlementAccount)),
    };
    await this.attachMedia(dto.profileImageMediaId, dto.documents ?? [], now);

    const documents = dto.documents?.map(({ type, mediaId }) => ({ type, mediaId }));
    const updated = await this.applicationsRepository.resubmit(
      applicationId,
      Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)),
      documents,
      now,
    );
    if (!updated) throw new AppException(ErrorCode.NOT_EDITABLE);
    return ShelterApplicationStatusResponseDto.from({ id: applicationId, status: 'PENDING' });
  }

  // ── 운영자 ────────────────────────────────────

  async findForAdmin(
    query: AdminShelterApplicationQueryDto,
  ): Promise<AdminShelterApplicationPageDto> {
    const filter = { query: query.query || undefined, region: query.region || undefined };
    const [rows, counts] = await Promise.all([
      this.applicationsRepository.findAdminPage(
        { ...filter, status: query.status },
        query.cursor,
        query.limit + 1,
      ),
      this.applicationsRepository.countByStatus(filter),
    ]);
    const hasNext = rows.length > query.limit;
    const page = rows.slice(0, query.limit);
    const items = await Promise.all(
      page.map(async (row) => ({
        applicationId: row.id,
        name: row.name,
        representative: row.representative,
        operationType: row.operationType,
        address: row.address,
        documentUrls: await Promise.all(
          row.documents.map((document) => this.mediaService.signedUrlFor(document.media)),
        ),
        status: row.status,
        submittedAt: row.submittedAt,
        revisionDueAt: row.revisionDueAt,
      })),
    );
    const statusCounts = Object.fromEntries(
      SHELTER_APPLICATION_STATUSES.map((status) => [status, counts[status] ?? 0]),
    ) as unknown as AdminShelterApplicationPageDto['statusCounts'];
    return {
      items,
      nextCursor: hasNext ? page[page.length - 1].id : null,
      hasNext,
      statusCounts,
    };
  }

  async getForAdmin(applicationId: string): Promise<AdminShelterApplicationDetailDto> {
    const application = await this.applicationsRepository.findAdminDetail(applicationId);
    if (!application) throw new AppException(ErrorCode.APPLICATION_NOT_FOUND);
    const documentUrls = await Promise.all(
      application.documents.map((document) => this.mediaService.signedUrlFor(document.media)),
    );
    return AdminShelterApplicationDetailDto.fromAdmin(application, {
      profileImageUrl: this.mediaService.urlFor(application.profileImage),
      documentUrls,
    });
  }

  async addMemo(
    adminUserId: string,
    applicationId: string,
    dto: CreateShelterApplicationMemoDto,
  ): Promise<ShelterApplicationMemoResponseDto> {
    if (!(await this.applicationsRepository.findForApproval(applicationId))) {
      throw new AppException(ErrorCode.APPLICATION_NOT_FOUND);
    }
    const memo = await this.applicationsRepository.createMemo({
      id: createId('sam'),
      applicationId,
      authorUserId: adminUserId,
      content: dto.content,
    });
    return ShelterApplicationMemoResponseDto.from(memo);
  }

  /** 심사 처리. 현재 상태에서 할 수 없는 처리면 409 INVALID_APPLICATION_STATUS */
  async review(
    adminUserId: string,
    applicationId: string,
    dto: ReviewShelterApplicationDto,
    now = new Date(),
  ): Promise<ReviewShelterApplicationResponseDto> {
    const application = await this.applicationsRepository.findForApproval(applicationId);
    if (!application) throw new AppException(ErrorCode.APPLICATION_NOT_FOUND);

    const transition = DECISION_TRANSITIONS[dto.decision];
    if (!transition.from.includes(application.status)) {
      throw new AppException(ErrorCode.INVALID_APPLICATION_STATUS);
    }

    const reason = dto.reason || null;
    let shelterId: string | null = null;
    if (dto.decision === 'APPROVE') {
      shelterId = await this.approve(adminUserId, application, dto, now);
    } else {
      const update: DecisionUpdate = { status: transition.to, reviewerUserId: adminUserId };
      const items = dto.items ?? [];
      switch (dto.decision) {
        case 'START_REVIEW':
          update.reviewStartedAt = now;
          break;
        case 'SITE_CHECK':
          update.siteCheckedAt = now;
          break;
        case 'REQUEST_REVISION':
          if (!reason && !items.length) throw new AppException(ErrorCode.REASON_REQUIRED);
          update.reason = reason;
          update.revisionRequestedAt = now;
          update.revisionDueAt = dto.dueAt ? new Date(dto.dueAt) : null;
          break;
        case 'REJECT':
          if (!reason) throw new AppException(ErrorCode.REASON_REQUIRED);
          update.reason = reason;
          update.reviewedAt = now;
          break;
      }
      const updated = await this.applicationsRepository.applyDecision(
        applicationId,
        transition.from,
        update,
        dto.decision === 'REQUEST_REVISION'
          ? items.map((item) => ({
              id: createId('sri'),
              documentType: item.documentType ?? null,
              comment: item.comment,
            }))
          : [],
      );
      if (!updated) throw new AppException(ErrorCode.INVALID_APPLICATION_STATUS);
    }

    await this.notifier.applicationReviewed(application, transition.to, reason, now);
    return { applicationId, status: transition.to, shelterId };
  }

  /** 승인: 보호소 채널(인증 배지) · 정산 계좌 생성, 신청자 역할 SHELTER */
  private async approve(
    adminUserId: string,
    application: ShelterApplicationApprovalRecord,
    dto: ReviewShelterApplicationDto,
    now: Date,
  ): Promise<string> {
    const shelterId = createId('shl');
    const publishAt = dto.publishAt ? new Date(dto.publishAt) : null;
    const { bankCode, accountNumberEncrypted, accountLast4, accountHolderName } = application;
    const settlementAccount =
      bankCode && accountNumberEncrypted && accountLast4 && accountHolderName
        ? {
            bankCode,
            accountNumberEncrypted,
            accountLast4,
            holderName: accountHolderName,
            businessNumber: application.businessNumber,
            verified: true,
            verifiedAt: now,
          }
        : null;

    let approved: boolean;
    try {
      approved = await this.applicationsRepository.approve(
        application.id,
        application.userId,
        DECISION_TRANSITIONS.APPROVE.from,
        {
          reviewerUserId: adminUserId,
          reviewedAt: now,
          shelter: {
            id: shelterId,
            ownerUserId: application.userId,
            name: application.name,
            representative: application.representative,
            operationType: application.operationType,
            intro: application.intro,
            address: application.address,
            ...parseRegion(application.address),
            contact: application.contact,
            profileImageId: application.profileImageId,
            foundedAt: application.foundedAt,
            verified: true,
            isPublished: publishAt !== null,
            publishAt,
          },
          settlementAccount,
        },
      );
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppException(ErrorCode.ALREADY_SHELTER);
      throw error;
    }
    if (!approved) throw new AppException(ErrorCode.INVALID_APPLICATION_STATUS);
    return shelterId;
  }

  // ── 공통 검사 ─────────────────────────────────

  private assertInstitutionDocument(documents: ShelterDocumentInputDto[]): void {
    const mediaIds = documents.map((document) => document.mediaId);
    if (new Set(mediaIds).size !== mediaIds.length) {
      throw new AppException(
        ErrorCode.INVALID_INPUT,
        '같은 서류 파일을 여러 번 첨부할 수 없습니다.',
      );
    }
    if (!documents.some((document) => INSTITUTION_DOCUMENT_TYPES.includes(document.type))) {
      throw new AppException(ErrorCode.DOCUMENT_REQUIRED);
    }
  }

  private async assertIdentityVerified(userId: string, identityVerificationId: string) {
    if (!(await this.usersService.isIdentityVerified(userId, identityVerificationId))) {
      throw new AppException(ErrorCode.IDENTITY_NOT_VERIFIED);
    }
  }

  /** 본인이 올린 파일인지 확인 (없으면 404 MEDIA_NOT_FOUND) */
  private async checkMedia(
    userId: string,
    profileImageMediaId: string | undefined,
    documents: ShelterDocumentInputDto[],
  ): Promise<void> {
    if (profileImageMediaId) {
      await this.mediaService.getOwnedMedia(userId, [profileImageMediaId], {
        purpose: 'PROFILE',
        type: 'IMAGE',
      });
    }
    if (documents.length) {
      await this.mediaService.getOwnedMedia(
        userId,
        documents.map((document) => document.mediaId),
        { purpose: 'DOCUMENT', type: 'DOCUMENT' },
      );
    }
  }

  private async attachMedia(
    profileImageMediaId: string | undefined,
    documents: ShelterDocumentInputDto[],
    now: Date,
  ): Promise<void> {
    const ids = [
      ...(profileImageMediaId ? [profileImageMediaId] : []),
      ...documents.map((document) => document.mediaId),
    ];
    await this.mediaService.attach(ids, now);
  }

  private encryptAccount(account: SettlementAccountInputDto) {
    return {
      bankCode: account.bankCode,
      accountNumberEncrypted: this.cipher.encrypt(account.accountNumber),
      accountLast4: account.accountNumber.slice(-4),
      accountHolderName: account.holderName,
    };
  }
}

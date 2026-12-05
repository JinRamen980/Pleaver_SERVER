import { ApiProperty } from '@nestjs/swagger';
import type {
  ShelterApplicationStatus,
  ShelterDocumentType,
  ShelterOperationType,
} from '../../../generated/prisma/client.js';
import {
  SHELTER_APPLICATION_STATUSES,
  SHELTER_DOCUMENT_TYPES,
  SHELTER_OPERATION_TYPES,
} from '../shelters.constants.js';

/** 신청 생성·보완 제출 결과 */
export class ShelterApplicationStatusResponseDto {
  applicationId: string;

  @ApiProperty({ enum: SHELTER_APPLICATION_STATUSES })
  status: ShelterApplicationStatus;

  static from(application: {
    id: string;
    status: ShelterApplicationStatus;
  }): ShelterApplicationStatusResponseDto {
    const dto = new ShelterApplicationStatusResponseDto();
    dto.applicationId = application.id;
    dto.status = application.status;
    return dto;
  }
}

export class ShelterApplicationDocumentResponseDto {
  @ApiProperty({ enum: SHELTER_DOCUMENT_TYPES })
  type: ShelterDocumentType;

  mediaId: string;

  /** MIME 타입 */
  contentType: string;

  /** 열람용 서명 URL (운영자 상세에서만, 몇 분 뒤 만료). 신청자 조회에서는 null */
  @ApiProperty({ type: String, nullable: true })
  url: string | null;
}

/** 보완 요청 항목 */
export class ShelterRevisionItemResponseDto {
  id: string;

  /** 서류 종류. null이면 신청 정보 항목 */
  @ApiProperty({ enum: SHELTER_DOCUMENT_TYPES, nullable: true })
  documentType: ShelterDocumentType | null;

  comment: string;

  /** 보완 제출로 해소된 시각 (null이면 아직 보완 필요) */
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  resolvedAt: Date | null;

  createdAt: Date;
}

/** 정산 계좌 요약 (계좌번호는 뒤 4자리만) */
export class SettlementAccountSummaryDto {
  /** 은행 코드 */
  bankCode: string;

  /** 계좌번호 뒤 4자리 */
  accountLast4: string;

  /** 예금주 */
  holderName: string;
}

export interface ShelterApplicationSource {
  id: string;
  status: ShelterApplicationStatus;
  name: string;
  representative: string;
  address: string;
  contact: string;
  operationType: ShelterOperationType;
  intro: string | null;
  foundedAt: Date | null;
  businessNumber: string | null;
  bankCode: string | null;
  accountLast4: string | null;
  accountHolderName: string | null;
  identityVerificationId: string;
  reason: string | null;
  revisionDueAt: Date | null;
  submittedAt: Date;
  reviewStartedAt: Date | null;
  siteCheckedAt: Date | null;
  revisionRequestedAt: Date | null;
  reviewedAt: Date | null;
  shelterId: string | null;
  createdAt: Date;
  documents: { type: ShelterDocumentType; mediaId: string; media: { contentType: string } }[];
  revisionItems: ShelterRevisionItemResponseDto[];
}

/** 입점 신청 (신청자 본인 조회 · 운영자 상세 공통 필드) */
export class ShelterApplicationResponseDto {
  applicationId: string;

  /** PENDING 대기, REVIEWING 검토 중, SITE_CHECK 현장 확인, NEEDS_REVISION 보완 요청, APPROVED 승인, REJECTED 반려 */
  @ApiProperty({ enum: SHELTER_APPLICATION_STATUSES })
  status: ShelterApplicationStatus;

  /** 반려·보완 요청 사유 */
  @ApiProperty({ type: String, nullable: true })
  reason: string | null;

  /** 보완 요청 항목 (최근 요청 순서가 아니라 등록 순) */
  revisionItems: ShelterRevisionItemResponseDto[];

  /** 보완 제출 기한 */
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  revisionDueAt: Date | null;

  /** 제출 시각 (보완 제출 시 갱신) */
  submittedAt: Date;

  /** 검토 시작 */
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  reviewStartedAt: Date | null;

  /** 현장 확인 */
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  siteCheckedAt: Date | null;

  /** 보완 요청 */
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  revisionRequestedAt: Date | null;

  /** 승인·반려 시각 */
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  reviewedAt: Date | null;

  /** 승인으로 만든 보호소 채널 */
  @ApiProperty({ type: String, nullable: true })
  shelterId: string | null;

  name: string;

  representative: string;

  address: string;

  contact: string;

  @ApiProperty({ enum: SHELTER_OPERATION_TYPES })
  operationType: ShelterOperationType;

  @ApiProperty({ type: String, nullable: true })
  intro: string | null;

  @ApiProperty({ type: String, nullable: true })
  profileImageUrl: string | null;

  /** 설립일 (yyyy-MM-dd) */
  @ApiProperty({ type: String, format: 'date', nullable: true })
  foundedAt: string | null;

  /** 사업자등록번호·고유번호 */
  @ApiProperty({ type: String, nullable: true })
  businessNumber: string | null;

  documents: ShelterApplicationDocumentResponseDto[];

  @ApiProperty({ type: SettlementAccountSummaryDto, nullable: true })
  settlementAccount: SettlementAccountSummaryDto | null;

  createdAt: Date;

  static from(
    application: ShelterApplicationSource,
    urls: { profileImageUrl: string | null; documentUrls?: (string | null)[] },
  ): ShelterApplicationResponseDto {
    return Object.assign(new ShelterApplicationResponseDto(), toFields(application, urls));
  }
}

export const toFields = (
  application: ShelterApplicationSource,
  urls: { profileImageUrl: string | null; documentUrls?: (string | null)[] },
) => ({
  applicationId: application.id,
  status: application.status,
  reason: application.reason,
  revisionItems: application.revisionItems.map((item) => ({
    id: item.id,
    documentType: item.documentType,
    comment: item.comment,
    resolvedAt: item.resolvedAt,
    createdAt: item.createdAt,
  })),
  revisionDueAt: application.revisionDueAt,
  submittedAt: application.submittedAt,
  reviewStartedAt: application.reviewStartedAt,
  siteCheckedAt: application.siteCheckedAt,
  revisionRequestedAt: application.revisionRequestedAt,
  reviewedAt: application.reviewedAt,
  shelterId: application.shelterId,
  name: application.name,
  representative: application.representative,
  address: application.address,
  contact: application.contact,
  operationType: application.operationType,
  intro: application.intro,
  profileImageUrl: urls.profileImageUrl,
  foundedAt: application.foundedAt ? application.foundedAt.toISOString().slice(0, 10) : null,
  businessNumber: application.businessNumber,
  documents: application.documents.map((document, index) => ({
    type: document.type,
    mediaId: document.mediaId,
    contentType: document.media.contentType,
    url: urls.documentUrls?.[index] ?? null,
  })),
  settlementAccount:
    application.bankCode && application.accountLast4 && application.accountHolderName
      ? {
          bankCode: application.bankCode,
          accountLast4: application.accountLast4,
          holderName: application.accountHolderName,
        }
      : null,
  createdAt: application.createdAt,
});

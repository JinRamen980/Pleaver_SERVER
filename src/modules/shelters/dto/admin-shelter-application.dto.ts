import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CursorPaginationQueryDto } from '../../../common/dto/cursor-pagination.dto.js';
import type {
  ShelterApplicationStatus,
  ShelterDocumentType,
  ShelterOperationType,
} from '../../../generated/prisma/client.js';
import {
  MAX_REVISION_ITEMS,
  MEMO_MAX_LENGTH,
  REGION_MAX_LENGTH,
  REVIEW_REASON_MAX_LENGTH,
  SHELTER_APPLICATION_DECISIONS,
  SHELTER_APPLICATION_STATUSES,
  SHELTER_DOCUMENT_TYPES,
  SHELTER_NAME_MAX_LENGTH,
  SHELTER_OPERATION_TYPES,
  type ShelterApplicationDecision,
} from '../shelters.constants.js';
import { trim } from './create-shelter-application.dto.js';
import {
  ShelterApplicationResponseDto,
  type ShelterApplicationSource,
  toFields,
} from './shelter-application-response.dto.js';

// ── 요청 ─────────────────────────────────────────

/** [관리자] 입점 신청 목록 조회 */
export class AdminShelterApplicationQueryDto extends CursorPaginationQueryDto {
  @ApiPropertyOptional({ enum: SHELTER_APPLICATION_STATUSES })
  @IsOptional()
  @IsIn(SHELTER_APPLICATION_STATUSES)
  status?: ShelterApplicationStatus;

  /** 보호소명·대표자 검색 */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(SHELTER_NAME_MAX_LENGTH)
  query?: string;

  /** 지역 (주소에 포함된 시·도 또는 시·군·구, 예: 광주광역시) */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(REGION_MAX_LENGTH)
  region?: string;
}

/** 보완 요청 항목 */
export class RevisionItemInputDto {
  /** 서류 종류. 생략하면 신청 정보 항목 */
  @ApiPropertyOptional({ enum: SHELTER_DOCUMENT_TYPES })
  @IsOptional()
  @IsIn(SHELTER_DOCUMENT_TYPES)
  documentType?: ShelterDocumentType;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(REVIEW_REASON_MAX_LENGTH)
  comment: string;
}

/** [관리자] 입점 심사 처리 */
export class ReviewShelterApplicationDto {
  /**
   * START_REVIEW 검토 시작, SITE_CHECK 현장 확인, REQUEST_REVISION 보완 요청, APPROVE 승인, REJECT 반려.
   * REJECT는 reason, REQUEST_REVISION은 reason 또는 items가 필요하다 (없으면 400 REASON_REQUIRED)
   */
  @ApiProperty({ enum: SHELTER_APPLICATION_DECISIONS })
  @IsIn(SHELTER_APPLICATION_DECISIONS)
  decision: ShelterApplicationDecision;

  /** 반려·보완 요청 사유 (신청자에게 보인다) */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(REVIEW_REASON_MAX_LENGTH)
  reason?: string;

  /** REQUEST_REVISION: 서류 종류별 보완 항목 */
  @ApiPropertyOptional({ type: [RevisionItemInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_REVISION_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => RevisionItemInputDto)
  items?: RevisionItemInputDto[];

  /** REQUEST_REVISION: 보완 제출 기한 */
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  dueAt?: string;

  /** APPROVE: 채널 공개 예정 시각. 지정하면 그 시각부터 검색·후원이 열리고, 생략하면 보호소가 직접 공개한다 */
  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  publishAt?: string;
}

/** [관리자] 심사 메모 작성 */
export class CreateShelterApplicationMemoDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(MEMO_MAX_LENGTH)
  content: string;
}

// ── 응답 ─────────────────────────────────────────

/** [관리자] 입점 신청 목록 항목 */
export class AdminShelterApplicationListItemDto {
  applicationId: string;

  name: string;

  representative: string;

  @ApiProperty({ enum: SHELTER_OPERATION_TYPES })
  operationType: ShelterOperationType;

  address: string;

  /** 증빙 서류 열람용 서명 URL (몇 분 뒤 만료) */
  documentUrls: string[];

  @ApiProperty({ enum: SHELTER_APPLICATION_STATUSES })
  status: ShelterApplicationStatus;

  submittedAt: Date;

  /** 보완 제출 기한 */
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  revisionDueAt: Date | null;
}

/** 상태별 신청 수 (검색어·지역 조건 적용) */
export class ShelterApplicationStatusCountsDto {
  PENDING: number;
  REVIEWING: number;
  SITE_CHECK: number;
  NEEDS_REVISION: number;
  APPROVED: number;
  REJECTED: number;
}

export class AdminShelterApplicationPageDto {
  items: AdminShelterApplicationListItemDto[];

  /** 다음 페이지 요청 시 ?cursor= 로 전달. 마지막 페이지면 null */
  @ApiProperty({ type: String, nullable: true })
  nextCursor: string | null;

  hasNext: boolean;

  statusCounts: ShelterApplicationStatusCountsDto;
}

export class ShelterApplicationMemoResponseDto {
  id: string;

  content: string;

  /** 작성한 운영자 */
  authorUserId: string;

  @ApiProperty({ type: String, nullable: true })
  authorNickname: string | null;

  createdAt: Date;

  static from(memo: {
    id: string;
    content: string;
    createdAt: Date;
    author: { id: string; nickname: string | null };
  }): ShelterApplicationMemoResponseDto {
    const dto = new ShelterApplicationMemoResponseDto();
    dto.id = memo.id;
    dto.content = memo.content;
    dto.authorUserId = memo.author.id;
    dto.authorNickname = memo.author.nickname;
    dto.createdAt = memo.createdAt;
    return dto;
  }
}

export class ShelterApplicantDto {
  userId: string;

  @ApiProperty({ type: String, nullable: true })
  nickname: string | null;

  /** 신청에 쓴 본인인증 ID */
  identityVerificationId: string;
}

export interface AdminShelterApplicationSource extends ShelterApplicationSource {
  user: { id: string; nickname: string | null };
  memos: {
    id: string;
    content: string;
    createdAt: Date;
    author: { id: string; nickname: string | null };
  }[];
}

/** [관리자] 입점 신청 상세 (서류는 서명 URL 포함) */
export class AdminShelterApplicationDetailDto extends ShelterApplicationResponseDto {
  applicant: ShelterApplicantDto;

  /** 심사 메모 (오래된 순) */
  memos: ShelterApplicationMemoResponseDto[];

  static fromAdmin(
    application: AdminShelterApplicationSource,
    urls: { profileImageUrl: string | null; documentUrls: (string | null)[] },
  ): AdminShelterApplicationDetailDto {
    return Object.assign(new AdminShelterApplicationDetailDto(), {
      ...toFields(application, urls),
      applicant: {
        userId: application.user.id,
        nickname: application.user.nickname,
        identityVerificationId: application.identityVerificationId,
      },
      memos: application.memos.map((memo) => ShelterApplicationMemoResponseDto.from(memo)),
    });
  }
}

/** [관리자] 심사 처리 결과 */
export class ReviewShelterApplicationResponseDto {
  applicationId: string;

  @ApiProperty({ enum: SHELTER_APPLICATION_STATUSES })
  status: ShelterApplicationStatus;

  /** 승인으로 만든 보호소 (승인일 때만) */
  @ApiProperty({ type: String, nullable: true })
  shelterId: string | null;
}

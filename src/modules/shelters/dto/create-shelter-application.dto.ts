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
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import type {
  ShelterDocumentType,
  ShelterOperationType,
} from '../../../generated/prisma/client.js';
import {
  ADDRESS_MAX_LENGTH,
  CONTACT_MAX_LENGTH,
  INTRO_MAX_LENGTH,
  MAX_APPLICATION_DOCUMENTS,
  REPRESENTATIVE_MAX_LENGTH,
  SHELTER_DOCUMENT_TYPES,
  SHELTER_NAME_MAX_LENGTH,
  SHELTER_OPERATION_TYPES,
} from '../shelters.constants.js';

export const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** 숫자만 남긴다 (사업자등록번호·계좌번호의 하이픈 제거) */
const digitsOnly = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/[\s-]/g, '') : value;

/** 입점 증빙 서류 */
export class ShelterDocumentInputDto {
  @ApiProperty({ enum: SHELTER_DOCUMENT_TYPES })
  @IsIn(SHELTER_DOCUMENT_TYPES)
  type: ShelterDocumentType;

  /** POST /media/upload-url (purpose DOCUMENT)로 올린 파일 ID */
  @IsString()
  @IsNotEmpty()
  mediaId: string;
}

/** 정산 계좌 (기관 명의). 계좌번호는 암호화해 저장하고 응답에는 뒤 4자리만 보인다 */
export class SettlementAccountInputDto {
  /** 은행 코드 (금융결제원 표준 3자리, 예: 004 KB국민) */
  @ApiProperty({ example: '004' })
  @Matches(/^\d{3}$/)
  bankCode: string;

  /** 계좌번호 (하이픈 허용) */
  @ApiProperty({ example: '123-456-789012' })
  @Transform(digitsOnly)
  @Matches(/^\d{8,20}$/)
  accountNumber: string;

  /** 예금주 (기관명) */
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(SHELTER_NAME_MAX_LENGTH)
  holderName: string;
}

/** 보호소 입점 신청 */
export class CreateShelterApplicationDto {
  /** 보호소명 */
  @ApiProperty({ example: '행복한 보호소', maxLength: SHELTER_NAME_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(SHELTER_NAME_MAX_LENGTH)
  name: string;

  /** 대표자 */
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(REPRESENTATIVE_MAX_LENGTH)
  representative: string;

  /** 주소 ("시·도 시·군·구 ..." 순서, 승인 시 앞 두 단어로 지역을 정한다) */
  @ApiProperty({ example: '광주광역시 광산구 ...' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(ADDRESS_MAX_LENGTH)
  address: string;

  /** 연락처 */
  @ApiProperty({ example: '062-000-0000' })
  @Transform(trim)
  @Matches(/^[0-9+\-() ]{7,30}$/)
  @MaxLength(CONTACT_MAX_LENGTH)
  contact: string;

  /** PUBLIC_CENTER: 지자체 동물보호센터, PRIVATE: 민간 보호소 */
  @ApiProperty({ enum: SHELTER_OPERATION_TYPES })
  @IsIn(SHELTER_OPERATION_TYPES)
  operationType: ShelterOperationType;

  /** 소개 */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(INTRO_MAX_LENGTH)
  intro?: string;

  /** 대표 사진 (purpose PROFILE) */
  @IsOptional()
  @IsString()
  profileImageMediaId?: string;

  /** 증빙 서류. 기관 증빙(지정서·사업자등록증·고유번호증) 하나는 필수 (없으면 400 DOCUMENT_REQUIRED) */
  @ApiProperty({ type: [ShelterDocumentInputDto] })
  @IsArray()
  @ArrayMaxSize(MAX_APPLICATION_DOCUMENTS)
  @ValidateNested({ each: true })
  @Type(() => ShelterDocumentInputDto)
  documents: ShelterDocumentInputDto[];

  /** 담당자 휴대폰 본인인증 ID (POST /identity-verifications/{id}/verify를 마친 값) */
  @IsString()
  @IsNotEmpty()
  identityVerificationId: string;

  /** 설립일 (yyyy-MM-dd) */
  @ApiPropertyOptional({ example: '2015-03-01', format: 'date' })
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  foundedAt?: string;

  /** 사업자등록번호 또는 고유번호 (10자리, 하이픈 허용) */
  @ApiPropertyOptional({ example: '123-45-67890' })
  @IsOptional()
  @Transform(digitsOnly)
  @Matches(/^\d{10}$/)
  businessNumber?: string;

  /** 정산 계좌 (기관 명의) */
  @ValidateNested()
  @Type(() => SettlementAccountInputDto)
  settlementAccount: SettlementAccountInputDto;
}

import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import {
  INQUIRY_BODY_MAX_LENGTH,
  INQUIRY_CATEGORY_MAX_LENGTH,
  INQUIRY_TITLE_MAX_LENGTH,
} from '../inquiries.constants.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** 1:1 문의 작성 */
export class CreateInquiryDto {
  /** 문의 유형 (아직 고정 목록 없음, 예: PAYMENT · ACCOUNT · SHELTER · ETC) */
  @ApiProperty({ example: 'PAYMENT', maxLength: INQUIRY_CATEGORY_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(INQUIRY_CATEGORY_MAX_LENGTH)
  category: string;

  /** 제목 */
  @ApiProperty({ maxLength: INQUIRY_TITLE_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(INQUIRY_TITLE_MAX_LENGTH)
  title: string;

  /** 내용 */
  @ApiProperty({ maxLength: INQUIRY_BODY_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(INQUIRY_BODY_MAX_LENGTH)
  body: string;
}

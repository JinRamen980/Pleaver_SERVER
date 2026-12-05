import { ApiProperty } from '@nestjs/swagger';
import type { InquiryStatus } from '../../../generated/prisma/client.js';
import { INQUIRY_STATUSES } from '../inquiries.constants.js';

export interface InquirySource {
  id: string;
  category: string;
  title: string;
  body: string;
  status: InquiryStatus;
  answer: string | null;
  answeredAt: Date | null;
  createdAt: Date;
}

export class InquiryResponseDto {
  /** 문의 ID */
  id: string;

  /** 문의 유형 */
  category: string;

  title: string;

  body: string;

  /** OPEN: 답변 대기, ANSWERED: 답변 완료, CLOSED: 종료 */
  @ApiProperty({ enum: INQUIRY_STATUSES })
  status: InquiryStatus;

  /** 답변 */
  @ApiProperty({ type: String, nullable: true })
  answer: string | null;

  /** 답변 시각 */
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  answeredAt: Date | null;

  createdAt: Date;

  static from(inquiry: InquirySource): InquiryResponseDto {
    const dto = new InquiryResponseDto();
    dto.id = inquiry.id;
    dto.category = inquiry.category;
    dto.title = inquiry.title;
    dto.body = inquiry.body;
    dto.status = inquiry.status;
    dto.answer = inquiry.answer;
    dto.answeredAt = inquiry.answeredAt;
    dto.createdAt = inquiry.createdAt;
    return dto;
  }
}

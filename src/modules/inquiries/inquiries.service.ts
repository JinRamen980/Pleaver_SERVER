import { Injectable } from '@nestjs/common';
import type {
  CursorPage,
  CursorPaginationQueryDto,
} from '../../common/dto/cursor-pagination.dto.js';
import { createId } from '../../common/utils/id.js';
import type { CreateInquiryDto } from './dto/create-inquiry.dto.js';
import { InquiryResponseDto } from './dto/inquiry-response.dto.js';
import { InquiriesRepository } from './inquiries.repository.js';

/** 고객센터 1:1 문의 (답변은 운영자 기능에서) */
@Injectable()
export class InquiriesService {
  constructor(private readonly inquiriesRepository: InquiriesRepository) {}

  async create(userId: string, dto: CreateInquiryDto): Promise<InquiryResponseDto> {
    const inquiry = await this.inquiriesRepository.create({
      id: createId('inq'),
      userId,
      category: dto.category,
      title: dto.title,
      body: dto.body,
    });
    return InquiryResponseDto.from(inquiry);
  }

  async findMine(
    userId: string,
    query: CursorPaginationQueryDto,
  ): Promise<CursorPage<InquiryResponseDto>> {
    const rows = await this.inquiriesRepository.findByUser(userId, query.cursor, query.limit + 1);
    const hasNext = rows.length > query.limit;
    const items = rows.slice(0, query.limit).map((row) => InquiryResponseDto.from(row));
    return { items, nextCursor: hasNext ? items[items.length - 1].id : null, hasNext };
  }
}

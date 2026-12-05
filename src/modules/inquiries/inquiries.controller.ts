import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiCursorPageResponse } from '../../common/decorators/api-cursor-page-response.decorator.js';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import {
  type CursorPage,
  CursorPaginationQueryDto,
} from '../../common/dto/cursor-pagination.dto.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { CreateInquiryDto } from './dto/create-inquiry.dto.js';
import { InquiryResponseDto } from './dto/inquiry-response.dto.js';
import { InquiriesService } from './inquiries.service.js';

@ApiTags('고객센터')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('inquiries')
export class InquiriesController {
  constructor(private readonly inquiriesService: InquiriesService) {}

  /** 1:1 문의 작성 */
  @Post()
  @ApiErrorResponse(
    ErrorCode.INVALID_INPUT,
    ErrorCode.UNAUTHORIZED,
    ErrorCode.TOKEN_EXPIRED,
    ErrorCode.ONBOARDING_REQUIRED,
    ErrorCode.ACCOUNT_SUSPENDED,
  )
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateInquiryDto,
  ): Promise<InquiryResponseDto> {
    return this.inquiriesService.create(user.id, dto);
  }

  /** 내 문의 목록 (최신순) */
  @Get('me')
  @ApiCursorPageResponse(InquiryResponseDto)
  @ApiErrorResponse(
    ErrorCode.UNAUTHORIZED,
    ErrorCode.TOKEN_EXPIRED,
    ErrorCode.ONBOARDING_REQUIRED,
    ErrorCode.ACCOUNT_SUSPENDED,
  )
  findMine(
    @CurrentUser() user: AuthUser,
    @Query() query: CursorPaginationQueryDto,
  ): Promise<CursorPage<InquiryResponseDto>> {
    return this.inquiriesService.findMine(user.id, query);
  }
}

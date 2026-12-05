import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import {
  AdminShelterApplicationDetailDto,
  AdminShelterApplicationPageDto,
  AdminShelterApplicationQueryDto,
  CreateShelterApplicationMemoDto,
  ReviewShelterApplicationDto,
  ReviewShelterApplicationResponseDto,
  ShelterApplicationMemoResponseDto,
} from './dto/admin-shelter-application.dto.js';
import { ShelterApplicationsService } from './shelter-applications.service.js';

const ADMIN_AUTH_ERRORS = [
  ErrorCode.UNAUTHORIZED,
  ErrorCode.TOKEN_EXPIRED,
  ErrorCode.ACCOUNT_SUSPENDED,
  ErrorCode.FORBIDDEN,
] as const;

@ApiTags('[관리자] 보호소 입점 심사')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(['ADMIN'])
@Controller('admin/shelter-applications')
export class AdminShelterApplicationsController {
  constructor(private readonly applicationsService: ShelterApplicationsService) {}

  /** [관리자] 입점 신청 목록 (상태·검색어·지역 필터, 상태별 건수 포함) */
  @Get()
  @ApiErrorResponse(ErrorCode.INVALID_INPUT, ...ADMIN_AUTH_ERRORS)
  findAll(
    @Query() query: AdminShelterApplicationQueryDto,
  ): Promise<AdminShelterApplicationPageDto> {
    return this.applicationsService.findForAdmin(query);
  }

  /** [관리자] 입점 신청 상세 (서류 열람 URL · 심사 메모 포함) */
  @Get(':applicationId')
  @ApiErrorResponse(...ADMIN_AUTH_ERRORS, ErrorCode.APPLICATION_NOT_FOUND)
  findOne(
    @Param('applicationId') applicationId: string,
  ): Promise<AdminShelterApplicationDetailDto> {
    return this.applicationsService.getForAdmin(applicationId);
  }

  /** [관리자] 입점 심사 처리 (검토 시작 · 현장 확인 · 보완 요청 · 승인 · 반려) */
  @Patch(':applicationId')
  @ApiErrorResponse(
    ErrorCode.INVALID_INPUT,
    ErrorCode.REASON_REQUIRED,
    ...ADMIN_AUTH_ERRORS,
    ErrorCode.APPLICATION_NOT_FOUND,
    ErrorCode.INVALID_APPLICATION_STATUS,
    ErrorCode.ALREADY_SHELTER,
  )
  review(
    @CurrentUser() user: AuthUser,
    @Param('applicationId') applicationId: string,
    @Body() dto: ReviewShelterApplicationDto,
  ): Promise<ReviewShelterApplicationResponseDto> {
    return this.applicationsService.review(user.id, applicationId, dto);
  }

  /** [관리자] 심사 메모 작성 (운영자끼리만 보인다) */
  @Post(':applicationId/memos')
  @ApiErrorResponse(ErrorCode.INVALID_INPUT, ...ADMIN_AUTH_ERRORS, ErrorCode.APPLICATION_NOT_FOUND)
  addMemo(
    @CurrentUser() user: AuthUser,
    @Param('applicationId') applicationId: string,
    @Body() dto: CreateShelterApplicationMemoDto,
  ): Promise<ShelterApplicationMemoResponseDto> {
    return this.applicationsService.addMemo(user.id, applicationId, dto);
  }
}

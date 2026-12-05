import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { CreateShelterApplicationDto } from './dto/create-shelter-application.dto.js';
import {
  ShelterApplicationResponseDto,
  ShelterApplicationStatusResponseDto,
} from './dto/shelter-application-response.dto.js';
import { UpdateShelterApplicationDto } from './dto/update-shelter-application.dto.js';
import { ShelterApplicationsService } from './shelter-applications.service.js';

@ApiTags('보호소 입점')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('shelter-applications')
export class ShelterApplicationsController {
  constructor(private readonly applicationsService: ShelterApplicationsService) {}

  /** 보호소 입점 신청 (휴대폰 본인인증 · 기관 증빙 서류 필요, 진행 중인 신청은 1건만) */
  @Post()
  @ApiErrorResponse(
    ErrorCode.INVALID_INPUT,
    ErrorCode.DOCUMENT_REQUIRED,
    ErrorCode.UNAUTHORIZED,
    ErrorCode.TOKEN_EXPIRED,
    ErrorCode.ONBOARDING_REQUIRED,
    ErrorCode.ACCOUNT_SUSPENDED,
    ErrorCode.IDENTITY_NOT_VERIFIED,
    ErrorCode.MEDIA_NOT_FOUND,
    ErrorCode.ALREADY_SHELTER,
    ErrorCode.APPLICATION_IN_PROGRESS,
  )
  apply(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateShelterApplicationDto,
  ): Promise<ShelterApplicationStatusResponseDto> {
    return this.applicationsService.apply(user.id, dto);
  }

  /** 내 입점 신청 상태 (가장 최근 신청, 보완 요청 항목 포함) */
  @Get('me')
  @ApiErrorResponse(
    ErrorCode.UNAUTHORIZED,
    ErrorCode.TOKEN_EXPIRED,
    ErrorCode.ONBOARDING_REQUIRED,
    ErrorCode.ACCOUNT_SUSPENDED,
    ErrorCode.APPLICATION_NOT_FOUND,
  )
  getMine(@CurrentUser() user: AuthUser): Promise<ShelterApplicationResponseDto> {
    return this.applicationsService.getMine(user.id);
  }

  /** 신청 보완 제출 (보완 요청 상태일 때만, 바꾸는 필드만 보낸다) */
  @Patch(':applicationId')
  @ApiErrorResponse(
    ErrorCode.INVALID_INPUT,
    ErrorCode.DOCUMENT_REQUIRED,
    ErrorCode.UNAUTHORIZED,
    ErrorCode.TOKEN_EXPIRED,
    ErrorCode.ONBOARDING_REQUIRED,
    ErrorCode.ACCOUNT_SUSPENDED,
    ErrorCode.IDENTITY_NOT_VERIFIED,
    ErrorCode.APPLICATION_NOT_FOUND,
    ErrorCode.MEDIA_NOT_FOUND,
    ErrorCode.NOT_EDITABLE,
  )
  resubmit(
    @CurrentUser() user: AuthUser,
    @Param('applicationId') applicationId: string,
    @Body() dto: UpdateShelterApplicationDto,
  ): Promise<ShelterApplicationStatusResponseDto> {
    return this.applicationsService.resubmit(user.id, applicationId, dto);
  }
}

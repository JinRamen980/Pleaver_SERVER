import { Controller, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { IdentityVerificationResponseDto } from './dto/identity-verification-response.dto.js';
import { IdentityVerificationsService } from './identity-verifications.service.js';

@ApiTags('본인인증')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('identity-verifications')
export class IdentityVerificationsController {
  constructor(private readonly identityVerificationsService: IdentityVerificationsService) {}

  /** 휴대폰 본인인증 확인 (PortOne SDK로 인증을 마친 뒤 호출, 입점·입양 신청 전에 필요) */
  @Post(':identityVerificationId/verify')
  @HttpCode(HttpStatus.OK)
  @ApiErrorResponse(
    ErrorCode.UNAUTHORIZED,
    ErrorCode.TOKEN_EXPIRED,
    ErrorCode.ONBOARDING_REQUIRED,
    ErrorCode.ACCOUNT_SUSPENDED,
    ErrorCode.IDENTITY_VERIFICATION_FAILED,
    ErrorCode.IDENTITY_VERIFICATION_NOT_FOUND,
    ErrorCode.IDENTITY_VERIFICATION_IN_USE,
    ErrorCode.PORTONE_UNAVAILABLE,
  )
  verify(
    @CurrentUser() user: AuthUser,
    @Param('identityVerificationId') identityVerificationId: string,
  ): Promise<IdentityVerificationResponseDto> {
    return this.identityVerificationsService.verify(user.id, identityVerificationId);
  }
}

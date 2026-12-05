import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { CreateUploadUrlDto, UploadUrlResponseDto } from './dto/create-upload-url.dto.js';
import { MediaService } from './media.service.js';

@ApiTags('공통')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  /** 미디어 업로드 URL 발급 (Presigned URL로 스토리지에 직접 업로드) */
  @Post('upload-url')
  @HttpCode(HttpStatus.OK)
  @ApiErrorResponse(
    ErrorCode.FILE_TOO_LARGE,
    ErrorCode.UNSUPPORTED_TYPE,
    ErrorCode.INVALID_INPUT,
    ErrorCode.UNAUTHORIZED,
    ErrorCode.TOKEN_EXPIRED,
    ErrorCode.ONBOARDING_REQUIRED,
    ErrorCode.ACCOUNT_SUSPENDED,
    ErrorCode.STORAGE_UNAVAILABLE,
  )
  createUploadUrl(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateUploadUrlDto,
  ): Promise<UploadUrlResponseDto> {
    return this.mediaService.createUploadUrl(user.id, dto);
  }
}

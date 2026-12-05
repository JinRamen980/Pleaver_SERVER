import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { NotificationSettingsResponseDto } from './dto/notification-settings-response.dto.js';
import { UpdateNotificationSettingsDto } from './dto/update-notification-settings.dto.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('공통')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users/me/notification-settings')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  /** 알림 설정 조회 (후원 중인 보호소는 기본값으로 포함) */
  @Get()
  @ApiErrorResponse(
    ErrorCode.UNAUTHORIZED,
    ErrorCode.TOKEN_EXPIRED,
    ErrorCode.ONBOARDING_REQUIRED,
    ErrorCode.ACCOUNT_SUSPENDED,
  )
  getSettings(@CurrentUser() user: AuthUser): Promise<NotificationSettingsResponseDto> {
    return this.notificationsService.getSettings(user.id);
  }

  /** 알림 설정 변경 (바꾸는 항목만). 변경된 전체 설정을 돌려준다 */
  @Patch()
  @ApiErrorResponse(
    ErrorCode.INVALID_INPUT,
    ErrorCode.UNAUTHORIZED,
    ErrorCode.TOKEN_EXPIRED,
    ErrorCode.ONBOARDING_REQUIRED,
    ErrorCode.ACCOUNT_SUSPENDED,
    ErrorCode.SHELTER_NOT_FOUND,
  )
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateNotificationSettingsDto,
  ): Promise<NotificationSettingsResponseDto> {
    return this.notificationsService.updateSettings(user.id, dto);
  }
}

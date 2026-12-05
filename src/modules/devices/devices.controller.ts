import { Body, Controller, HttpCode, HttpStatus, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AllowWithoutOnboarding } from '../../common/decorators/allow-without-onboarding.decorator.js';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { DevicesService } from './devices.service.js';
import { RegisterDeviceDto } from './dto/register-device.dto.js';

@ApiTags('공통')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('devices')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  /** 푸시 토큰 등록 (앱 실행·로그인 시, 토큰이 바뀔 때). 같은 토큰이 다른 계정에 있으면 옮긴다 */
  @Put('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @AllowWithoutOnboarding()
  @ApiErrorResponse(
    ErrorCode.INVALID_INPUT,
    ErrorCode.UNAUTHORIZED,
    ErrorCode.TOKEN_EXPIRED,
    ErrorCode.ACCOUNT_SUSPENDED,
  )
  async register(@CurrentUser() user: AuthUser, @Body() dto: RegisterDeviceDto): Promise<void> {
    await this.devicesService.register(user.id, user.sessionId, dto);
  }
}

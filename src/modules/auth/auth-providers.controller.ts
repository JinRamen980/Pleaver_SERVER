import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { AuthProvidersService } from './auth-providers.service.js';
import { AuthProviderParamDto, LinkAuthProviderDto } from './dto/link-auth-provider.dto.js';

/** 로그인 수단 연결·해제. 인증 로직을 쓰므로 auth 모듈에 둔다 */
@ApiTags('회원')
@ApiBearerAuth()
@ApiErrorResponse(
  ErrorCode.UNAUTHORIZED,
  ErrorCode.TOKEN_EXPIRED,
  ErrorCode.ACCOUNT_SUSPENDED,
  ErrorCode.ONBOARDING_REQUIRED,
)
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users/me/auth-providers')
export class AuthProvidersController {
  constructor(private readonly authProvidersService: AuthProvidersService) {}

  /** 로그인 수단 연결 (소셜은 소셜 로그인과 같은 값, email은 email + password로 인증 메일 발송) */
  @Post(':provider')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiErrorResponse(
    ErrorCode.PROVIDER_ALREADY_LINKED,
    ErrorCode.CONFLICT,
    ErrorCode.INVALID_PROVIDER_TOKEN,
    ErrorCode.WEAK_PASSWORD,
  )
  link(
    @CurrentUser() user: AuthUser,
    @Param() { provider }: AuthProviderParamDto,
    @Body() dto: LinkAuthProviderDto,
  ): Promise<void> {
    return this.authProvidersService.link(user.id, provider, dto);
  }

  /** 로그인 수단 해제 (마지막 수단은 해제 불가) */
  @Delete(':provider')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiErrorResponse(ErrorCode.LAST_PROVIDER, ErrorCode.NOT_FOUND)
  unlink(
    @CurrentUser() user: AuthUser,
    @Param() { provider }: AuthProviderParamDto,
  ): Promise<void> {
    return this.authProvidersService.unlink(user.id, provider);
  }
}

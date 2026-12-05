import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AllowWithoutOnboarding } from '../../common/decorators/allow-without-onboarding.decorator.js';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { CompleteOnboardingDto } from './dto/complete-onboarding.dto.js';
import {
  NicknameAvailabilityQueryDto,
  NicknameAvailabilityResponseDto,
} from './dto/nickname-availability.dto.js';
import { OnboardingResponseDto } from './dto/onboarding-response.dto.js';
import { UpdateMeDto } from './dto/update-me.dto.js';
import { UserMeResponseDto } from './dto/user-me-response.dto.js';
import { WithdrawalResponseDto, WithdrawDto } from './dto/withdraw.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('회원')
@ApiBearerAuth()
@ApiErrorResponse(ErrorCode.UNAUTHORIZED, ErrorCode.TOKEN_EXPIRED, ErrorCode.ACCOUNT_SUSPENDED)
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /** 가입 정보 입력 (최초 로그인 후 한 번) */
  @Post('me/onboarding')
  @HttpCode(HttpStatus.OK)
  @AllowWithoutOnboarding()
  @ApiErrorResponse(
    ErrorCode.NICKNAME_TAKEN,
    ErrorCode.INVALID_NICKNAME,
    ErrorCode.UNDER_AGE_14,
    ErrorCode.REQUIRED_AGREEMENT,
    ErrorCode.ALREADY_ONBOARDED,
  )
  completeOnboarding(
    @CurrentUser() user: AuthUser,
    @Body() dto: CompleteOnboardingDto,
  ): Promise<OnboardingResponseDto> {
    return this.usersService.completeOnboarding(user.id, dto);
  }

  /** 닉네임 중복 확인 */
  @Get('nickname-availability')
  @AllowWithoutOnboarding()
  checkNicknameAvailability(
    @CurrentUser() user: AuthUser,
    @Query() query: NicknameAvailabilityQueryDto,
  ): Promise<NicknameAvailabilityResponseDto> {
    return this.usersService.checkNicknameAvailability(user.id, query.nickname);
  }

  /** 내 정보 조회 */
  @Get('me')
  @AllowWithoutOnboarding()
  getMe(@CurrentUser() user: AuthUser): Promise<UserMeResponseDto> {
    return this.usersService.getMe(user.id);
  }

  /** 내 프로필 수정 (바꾸는 필드만) */
  @Patch('me')
  @ApiErrorResponse(
    ErrorCode.NICKNAME_TAKEN,
    ErrorCode.INVALID_NICKNAME,
    ErrorCode.NICKNAME_CHANGE_LIMIT,
    ErrorCode.BIO_TOO_LONG,
    ErrorCode.MEDIA_NOT_FOUND,
    ErrorCode.ONBOARDING_REQUIRED,
  )
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto): Promise<UserMeResponseDto> {
    return this.usersService.updateMe(user.id, dto);
  }

  /** 회원 탈퇴 (30일 유예, 기간 안에 다시 로그인하면 취소) */
  @Delete('me')
  @HttpCode(HttpStatus.ACCEPTED)
  @AllowWithoutOnboarding()
  @ApiErrorResponse(ErrorCode.UNSETTLED_REVENUE)
  withdraw(
    @CurrentUser() user: AuthUser,
    @Body() dto: WithdrawDto,
  ): Promise<WithdrawalResponseDto> {
    return this.usersService.requestWithdrawal(user.id, dto);
  }
}

import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AllowWithoutOnboarding } from '../../common/decorators/allow-without-onboarding.decorator.js';
import { ApiCursorPageResponse } from '../../common/decorators/api-cursor-page-response.decorator.js';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { OptionalUser } from '../../common/decorators/optional-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import type { CursorPage } from '../../common/dto/cursor-pagination.dto.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import {
  MyShelterChannelResponseDto,
  ShelterChannelResponseDto,
  ShelterListItemDto,
} from './dto/shelter-channel-response.dto.js';
import { ShelterSearchQueryDto } from './dto/shelter-search-query.dto.js';
import { UpdateShelterChannelDto } from './dto/update-shelter-channel.dto.js';
import { ShelterChannelsService } from './shelter-channels.service.js';

const SHELTER_AUTH_ERRORS = [
  ErrorCode.UNAUTHORIZED,
  ErrorCode.TOKEN_EXPIRED,
  ErrorCode.ONBOARDING_REQUIRED,
  ErrorCode.ACCOUNT_SUSPENDED,
  ErrorCode.FORBIDDEN,
] as const;

@ApiTags('보호소 채널')
@Controller('shelters')
export class SheltersController {
  constructor(private readonly channelsService: ShelterChannelsService) {}

  /** 보호소 검색 · 지역별 목록 (공개 채널만) */
  @Get()
  @ApiCursorPageResponse(ShelterListItemDto)
  @ApiErrorResponse(ErrorCode.INVALID_INPUT)
  search(@Query() query: ShelterSearchQueryDto): Promise<CursorPage<ShelterListItemDto>> {
    return this.channelsService.search(query);
  }

  /** 내 보호소 채널 (설정 화면) */
  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['SHELTER'])
  @ApiErrorResponse(...SHELTER_AUTH_ERRORS, ErrorCode.SHELTER_NOT_FOUND)
  getMine(@CurrentUser() user: AuthUser): Promise<MyShelterChannelResponseDto> {
    return this.channelsService.getMyChannel(user.id);
  }

  /** 보호소 채널 설정 (바꾸는 필드만, isPublished: true여야 검색·후원 가능) */
  @Patch('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['SHELTER'])
  @ApiErrorResponse(
    ErrorCode.INVALID_INPUT,
    ...SHELTER_AUTH_ERRORS,
    ErrorCode.SHELTER_SUSPENDED,
    ErrorCode.SHELTER_NOT_FOUND,
    ErrorCode.MEDIA_NOT_FOUND,
  )
  updateMine(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateShelterChannelDto,
  ): Promise<MyShelterChannelResponseDto> {
    return this.channelsService.updateMyChannel(user.id, dto);
  }

  /** 보호소 채널 조회 (공개, 로그인하면 내 후원 정보 포함) */
  @Get(':shelterId')
  @ApiBearerAuth()
  @UseGuards(OptionalJwtAuthGuard)
  @AllowWithoutOnboarding()
  @ApiErrorResponse(
    ErrorCode.UNAUTHORIZED,
    ErrorCode.TOKEN_EXPIRED,
    ErrorCode.ACCOUNT_SUSPENDED,
    ErrorCode.SHELTER_NOT_FOUND,
  )
  findOne(
    @Param('shelterId') shelterId: string,
    @OptionalUser() user: AuthUser | undefined,
  ): Promise<ShelterChannelResponseDto> {
    return this.channelsService.getChannel(shelterId, user?.id);
  }
}

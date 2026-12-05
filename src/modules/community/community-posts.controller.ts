import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiCursorPageResponse } from '../../common/decorators/api-cursor-page-response.decorator.js';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { CursorPage } from '../../common/dto/cursor-pagination.dto.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { CommunityPostsService } from './community-posts.service.js';
import { CommunityPostQueryDto } from './dto/community-post-query.dto.js';
import { CommunityPostResponseDto } from './dto/community-post-response.dto.js';
import {
  CreateCommunityPostDto,
  CreatedCommunityPostResponseDto,
} from './dto/create-community-post.dto.js';
import { UpdateCommunityPostDto } from './dto/update-community-post.dto.js';

const AUTH_ERRORS = [
  ErrorCode.UNAUTHORIZED,
  ErrorCode.TOKEN_EXPIRED,
  ErrorCode.ONBOARDING_REQUIRED,
  ErrorCode.ACCOUNT_SUSPENDED,
] as const;

@ApiTags('커뮤니티')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class CommunityPostsController {
  constructor(private readonly postsService: CommunityPostsService) {}

  /** 커뮤니티 게시글 목록 (게시판 · 최신순/좋아요순 · 해시태그 · 태그한 보호소) */
  @Get('community/posts')
  @ApiCursorPageResponse(CommunityPostResponseDto)
  @ApiErrorResponse(ErrorCode.INVALID_INPUT, ...AUTH_ERRORS)
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: CommunityPostQueryDto,
  ): Promise<CursorPage<CommunityPostResponseDto>> {
    return this.postsService.findAll(user.id, query);
  }

  /** 커뮤니티 게시글 작성 (해시태그는 본문에서 자동 추출) */
  @Post('community/posts')
  @ApiErrorResponse(
    ErrorCode.INVALID_INPUT,
    ErrorCode.FORBIDDEN_WORD,
    ...AUTH_ERRORS,
    ErrorCode.SUSPENDED,
    ErrorCode.MEDIA_NOT_FOUND,
    ErrorCode.SHELTER_NOT_FOUND,
    ErrorCode.ANIMAL_NOT_FOUND,
  )
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCommunityPostDto,
  ): Promise<CreatedCommunityPostResponseDto> {
    return this.postsService.create(user.id, dto);
  }

  /** 커뮤니티 게시글 상세 (조회수 +1) */
  @Get('community/posts/:postId')
  @ApiErrorResponse(...AUTH_ERRORS, ErrorCode.NOT_FOUND)
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
  ): Promise<CommunityPostResponseDto> {
    return this.postsService.findOne(user.id, postId);
  }

  /** 내 게시글 수정 (바꾸는 필드만) */
  @Patch('community/posts/:postId')
  @ApiErrorResponse(
    ErrorCode.INVALID_INPUT,
    ErrorCode.FORBIDDEN_WORD,
    ...AUTH_ERRORS,
    ErrorCode.SUSPENDED,
    ErrorCode.NOT_FOUND,
    ErrorCode.MEDIA_NOT_FOUND,
  )
  update(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Body() dto: UpdateCommunityPostDto,
  ): Promise<CommunityPostResponseDto> {
    return this.postsService.update(user.id, postId, dto);
  }

  /** 게시글 삭제 (작성자 · 운영자) */
  @Delete('community/posts/:postId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiErrorResponse(...AUTH_ERRORS, ErrorCode.NOT_FOUND)
  remove(@CurrentUser() user: AuthUser, @Param('postId') postId: string): Promise<void> {
    return this.postsService.remove(user, postId);
  }

  /** 게시글 좋아요 (멱등) */
  @Put('posts/:postId/like')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiErrorResponse(...AUTH_ERRORS, ErrorCode.NOT_FOUND)
  like(@CurrentUser() user: AuthUser, @Param('postId') postId: string): Promise<void> {
    return this.postsService.like(user.id, postId);
  }

  /** 게시글 좋아요 취소 (멱등) */
  @Delete('posts/:postId/like')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiErrorResponse(...AUTH_ERRORS, ErrorCode.NOT_FOUND)
  unlike(@CurrentUser() user: AuthUser, @Param('postId') postId: string): Promise<void> {
    return this.postsService.unlike(user.id, postId);
  }
}

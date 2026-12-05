import { Body, Controller, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AllowWithoutOnboarding } from '../../common/decorators/allow-without-onboarding.decorator.js';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { AuthService } from './auth.service.js';
import {
  EmailLoginDto,
  EmailSignupDto,
  EmailSignupResponseDto,
  PasswordResetDto,
  PasswordResetRequestDto,
  VerifyEmailDto,
} from './dto/email-auth.dto.js';
import {
  OAuthCredentialsDto,
  OAuthNonceResponseDto,
  OAuthProviderParamDto,
} from './dto/oauth-login.dto.js';
import { LoginResponseDto, RefreshTokenDto, TokenResponseDto } from './dto/token.dto.js';

@ApiTags('인증')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * ID Token 로그인용 nonce 발급 (1회용, 10분). 수단의 로그인 요청에는 hashedNonce를 넘기고,
   * POST /auth/oauth/{provider}에는 idToken과 nonce 원문을 보낸다.
   * (oauth/:provider보다 먼저 선언해야 경로가 겹치지 않는다)
   */
  @Post('oauth/nonce')
  @HttpCode(HttpStatus.OK)
  issueOAuthNonce(): Promise<OAuthNonceResponseDto> {
    return this.authService.issueOAuthNonce();
  }

  /**
   * 소셜 로그인 (처음이면 가입, isNewUser: true면 가입 정보 입력으로).
   * idToken으로 로그인하면 POST /auth/oauth/nonce로 받은 nonce가 필요하다
   */
  @Post('oauth/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiErrorResponse(
    ErrorCode.INVALID_PROVIDER_TOKEN,
    ErrorCode.EMAIL_LINKED_OTHER_PROVIDER,
    ErrorCode.ACCOUNT_SUSPENDED,
    ErrorCode.OAUTH_PROVIDER_UNAVAILABLE,
  )
  loginWithOAuth(
    @Param() { provider }: OAuthProviderParamDto,
    @Body() dto: OAuthCredentialsDto,
  ): Promise<LoginResponseDto> {
    return this.authService.loginWithOAuth(provider, dto);
  }

  /** 이메일 회원가입 (인증 메일 발송, 링크 24시간) */
  @Post('email/signup')
  @ApiErrorResponse(
    ErrorCode.EMAIL_ALREADY_EXISTS,
    ErrorCode.EMAIL_LINKED_OTHER_PROVIDER,
    ErrorCode.WEAK_PASSWORD,
  )
  signupWithEmail(@Body() dto: EmailSignupDto): Promise<EmailSignupResponseDto> {
    return this.authService.signupWithEmail(dto);
  }

  /** 이메일 인증 확인 (가입 확정 + 토큰 발급) */
  @Post('email/verify')
  @HttpCode(HttpStatus.OK)
  @ApiErrorResponse(ErrorCode.INVALID_TOKEN, ErrorCode.LINK_TOKEN_EXPIRED)
  verifyEmail(@Body() dto: VerifyEmailDto): Promise<LoginResponseDto> {
    return this.authService.verifyEmail(dto.token);
  }

  /** 이메일 로그인 (10분 안에 5회 실패하면 10분 잠금) */
  @Post('email/login')
  @HttpCode(HttpStatus.OK)
  @ApiErrorResponse(
    ErrorCode.INVALID_CREDENTIALS,
    ErrorCode.EMAIL_NOT_VERIFIED,
    ErrorCode.ACCOUNT_SUSPENDED,
    ErrorCode.TOO_MANY_ATTEMPTS,
  )
  loginWithEmail(@Body() dto: EmailLoginDto): Promise<LoginResponseDto> {
    return this.authService.loginWithEmail(dto);
  }

  /** 비밀번호 재설정 메일 요청 (가입 여부와 상관없이 항상 204, 링크 30분) */
  @Post('password/reset-request')
  @HttpCode(HttpStatus.NO_CONTENT)
  requestPasswordReset(@Body() dto: PasswordResetRequestDto): Promise<void> {
    return this.authService.requestPasswordReset(dto.email);
  }

  /** 비밀번호 재설정 (성공하면 모든 기기에서 로그아웃) */
  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiErrorResponse(ErrorCode.INVALID_TOKEN, ErrorCode.LINK_TOKEN_EXPIRED, ErrorCode.WEAK_PASSWORD)
  resetPassword(@Body() dto: PasswordResetDto): Promise<void> {
    return this.authService.resetPassword(dto);
  }

  /**
   * 토큰 재발급 (Refresh Token Rotation). 이미 쓴 토큰이 교체 후 10초 안에 다시 오면(여러 탭 · 재시도)
   * 세션을 유지한 채 401 INVALID_REFRESH_TOKEN, 그 뒤에 오면 탈취로 보고 모든 세션을 폐기하고
   * 401 REFRESH_TOKEN_REUSED. 웹은 재발급을 탭 간 한 번만 실행(Web Locks)하는 것을 권장한다
   */
  @Post('token/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiErrorResponse(
    ErrorCode.INVALID_REFRESH_TOKEN,
    ErrorCode.REFRESH_TOKEN_REUSED,
    ErrorCode.ACCOUNT_SUSPENDED,
  )
  refresh(@Body() dto: RefreshTokenDto): Promise<TokenResponseDto> {
    return this.authService.refresh(dto.refreshToken);
  }

  /** 로그아웃 (Refresh Token 폐기, 해당 기기 푸시 토큰 삭제) */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @AllowWithoutOnboarding()
  @ApiBearerAuth()
  @ApiErrorResponse(ErrorCode.UNAUTHORIZED, ErrorCode.TOKEN_EXPIRED)
  logout(@CurrentUser() user: AuthUser, @Body() dto: RefreshTokenDto): Promise<void> {
    return this.authService.logout(user, dto.refreshToken);
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode, type ErrorDefinition } from '../../common/exceptions/error-code.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { normalizeEmail } from '../../common/utils/email.js';
import { createId } from '../../common/utils/id.js';
import { isUniqueViolation } from '../../common/utils/prisma-error.js';
import type { AuthProviderType } from '../../generated/prisma/client.js';
import { OAuthService } from '../../infra/oauth/oauth.service.js';
import type { OAuthCredentials, OAuthProviderName } from '../../infra/oauth/oauth.types.js';
import { DevicesService } from '../devices/devices.service.js';
import { UsersService } from '../users/users.service.js';
import { AuthMailService } from './auth-mail.service.js';
import {
  EMAIL_VERIFICATION_TTL_HOURS,
  PASSWORD_RESET_TTL_MINUTES,
  REFRESH_REUSE_GRACE_SECONDS,
  TOKEN_PREFIX,
} from './auth.constants.js';
import { type AuthProviderRecord, AuthRepository } from './auth.repository.js';
import type {
  EmailLoginDto,
  EmailSignupDto,
  EmailSignupResponseDto,
  PasswordResetDto,
} from './dto/email-auth.dto.js';
import type { OAuthNonceResponseDto } from './dto/oauth-login.dto.js';
import type { LoginResponseDto, TokenResponseDto } from './dto/token.dto.js';
import { LoginAttemptLimiter } from './login-attempt.limiter.js';
import { PasswordHasher } from './password-hasher.js';
import { isStrongPassword } from './password.policy.js';
import { TokenService } from './token.service.js';
import { generateOpaqueToken, hashToken } from './token.util.js';

export const toProviderType = (name: OAuthProviderName | 'email'): AuthProviderType =>
  name.toUpperCase() as AuthProviderType;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly authRepository: AuthRepository,
    private readonly usersService: UsersService,
    private readonly tokenService: TokenService,
    private readonly oauthService: OAuthService,
    private readonly passwordHasher: PasswordHasher,
    private readonly loginAttemptLimiter: LoginAttemptLimiter,
    private readonly authMailService: AuthMailService,
    private readonly devicesService: DevicesService,
  ) {}

  /** ID Token 로그인용 1회용 nonce 발급 (10분) */
  issueOAuthNonce(): Promise<OAuthNonceResponseDto> {
    return this.oauthService.issueNonce();
  }

  /** 소셜 로그인. 처음 보는 계정이면 가입시키고, 같은 이메일이 다른 수단으로 가입돼 있으면 409 */
  async loginWithOAuth(
    providerName: OAuthProviderName,
    credentials: OAuthCredentials,
    now = new Date(),
  ): Promise<LoginResponseDto> {
    const profile = await this.oauthService.verify(providerName, credentials);
    const provider = toProviderType(providerName);

    const linked = await this.authRepository.findProvider(provider, profile.providerUserId);
    if (linked) {
      await this.authRepository.touchProvider(linked.id, now);
      return this.login(linked.userId, now);
    }

    // 수단이 인증하지 않은 이메일은 남의 이메일일 수 있어 중복 판단에 쓰지 않는다
    if (
      profile.emailVerified &&
      profile.email &&
      (await this.authRepository.findProviderByEmail(profile.email))
    ) {
      throw new AppException(ErrorCode.EMAIL_LINKED_OTHER_PROVIDER);
    }

    const userId = createId('usr');
    try {
      await this.authRepository.createUserWithProvider(userId, {
        id: createId('aup'),
        provider,
        providerUserId: profile.providerUserId,
        email: profile.email,
        emailVerifiedAt: profile.emailVerified ? now : null,
      });
    } catch (error) {
      // 같은 계정으로 동시에 처음 로그인한 경우
      if (isUniqueViolation(error)) throw new AppException(ErrorCode.CONFLICT);
      throw error;
    }
    return this.login(userId, now);
  }

  /**
   * 이메일 회원가입: 인증 메일 발송 (링크 24시간). 인증 전 가입을 다시 하면 메일만 다시 보낸다
   * (이전 링크는 무효). 이메일 소유를 증명하기 전에 받은 비밀번호로 기존 비밀번호를 바꾸면
   * 남이 바꿔 둔 비밀번호가 피해자의 인증으로 확정되므로 비밀번호는 그대로 둔다.
   * 비밀번호를 잊었으면 비밀번호 재설정(메일 소유 확인)을 쓴다.
   */
  async signupWithEmail(dto: EmailSignupDto, now = new Date()): Promise<EmailSignupResponseDto> {
    if (!isStrongPassword(dto.password)) throw new AppException(ErrorCode.WEAK_PASSWORD);
    const email = normalizeEmail(dto.email);

    const existing = await this.authRepository.findProvider('EMAIL', email);
    let userId: string;
    if (existing) {
      if (existing.emailVerifiedAt || !(await this.isPendingEmailSignup(existing))) {
        throw new AppException(ErrorCode.EMAIL_ALREADY_EXISTS);
      }
      userId = existing.userId;
    } else {
      if (await this.authRepository.findProviderByEmail(email)) {
        throw new AppException(ErrorCode.EMAIL_LINKED_OTHER_PROVIDER);
      }
      userId = createId('usr');
      try {
        await this.authRepository.createUserWithProvider(userId, {
          id: createId('aup'),
          provider: 'EMAIL',
          providerUserId: email,
          email,
          passwordHash: await this.passwordHasher.hash(dto.password),
        });
      } catch (error) {
        if (isUniqueViolation(error)) throw new AppException(ErrorCode.EMAIL_ALREADY_EXISTS);
        throw error;
      }
    }

    await this.sendEmailVerification(userId, email, now);
    return { verificationSent: true };
  }

  /** 이메일 인증 메일 발송 (가입 · 로그인 수단 연결) */
  async sendEmailVerification(userId: string, email: string, now = new Date()): Promise<void> {
    const token = generateOpaqueToken(TOKEN_PREFIX.EMAIL_VERIFICATION);
    await this.authRepository.createAuthToken({
      id: createId('atk'),
      userId,
      purpose: 'EMAIL_VERIFICATION',
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TTL_HOURS * 3_600_000),
    });
    await this.authMailService.sendEmailVerification(email, token);
  }

  /** 이메일 인증 확인: 가입(또는 수단 연결)을 확정하고 로그인시킨다 */
  async verifyEmail(rawToken: string, now = new Date()): Promise<LoginResponseDto> {
    const token = await this.findValidAuthToken(rawToken, 'EMAIL_VERIFICATION', now);
    const provider = await this.authRepository.findProviderOfUser(token.userId, 'EMAIL');
    if (!provider) throw new AppException(ErrorCode.INVALID_TOKEN);

    if (!(await this.authRepository.verifyEmail(token.id, provider.id, now))) {
      throw new AppException(ErrorCode.INVALID_TOKEN);
    }
    return this.login(token.userId, now);
  }

  /** 이메일 로그인. 10분 안에 5회 실패하면 10분 잠금 */
  async loginWithEmail(dto: EmailLoginDto, now = new Date()): Promise<LoginResponseDto> {
    const email = normalizeEmail(dto.email);
    if (await this.loginAttemptLimiter.isLocked(email)) {
      throw new AppException(ErrorCode.TOO_MANY_ATTEMPTS);
    }

    const provider = await this.authRepository.findProvider('EMAIL', email);
    const valid = await this.passwordHasher.verify(dto.password, provider?.passwordHash);
    if (!provider || !valid) {
      const locked = await this.loginAttemptLimiter.recordFailure(email);
      throw new AppException(locked ? ErrorCode.TOO_MANY_ATTEMPTS : ErrorCode.INVALID_CREDENTIALS);
    }
    await this.loginAttemptLimiter.reset(email);

    if (!provider.emailVerifiedAt) throw new AppException(ErrorCode.EMAIL_NOT_VERIFIED);
    await this.authRepository.touchProvider(provider.id, now);
    return this.login(provider.userId, now, ErrorCode.INVALID_CREDENTIALS);
  }

  /** 비밀번호 재설정 메일 요청. 가입 여부를 드러내지 않도록 결과와 상관없이 성공으로 끝낸다 */
  async requestPasswordReset(rawEmail: string, now = new Date()): Promise<void> {
    const email = normalizeEmail(rawEmail);
    const provider = await this.authRepository.findProvider('EMAIL', email);
    if (!provider) return;

    const token = generateOpaqueToken(TOKEN_PREFIX.PASSWORD_RESET);
    await this.authRepository.createAuthToken({
      id: createId('atk'),
      userId: provider.userId,
      purpose: 'PASSWORD_RESET',
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MINUTES * 60_000),
    });
    // 발송 실패·지연이 응답에 드러나지 않게 기다리지 않는다
    this.authMailService.sendPasswordReset(email, token).catch((error: unknown) => {
      this.logger.error(
        '비밀번호 재설정 메일 발송 실패',
        error instanceof Error ? error.stack : '',
      );
    });
  }

  /** 비밀번호 재설정. 성공하면 계정의 모든 Refresh Token(세션)을 폐기한다 */
  async resetPassword(dto: PasswordResetDto, now = new Date()): Promise<void> {
    if (!isStrongPassword(dto.newPassword)) throw new AppException(ErrorCode.WEAK_PASSWORD);
    const token = await this.findValidAuthToken(dto.token, 'PASSWORD_RESET', now);
    const provider = await this.authRepository.findProviderOfUser(token.userId, 'EMAIL');
    if (!provider) throw new AppException(ErrorCode.INVALID_TOKEN);

    const passwordHash = await this.passwordHasher.hash(dto.newPassword);
    if (!(await this.authRepository.resetPassword(token.id, provider, passwordHash, now))) {
      throw new AppException(ErrorCode.INVALID_TOKEN);
    }
    await this.loginAttemptLimiter.reset(provider.providerUserId);
  }

  /**
   * 토큰 재발급 (Rotation). 이미 쓴 토큰이 다시 오면 탈취로 보고 계정의 모든 세션을 폐기한다.
   * 단, 교체된 지 REFRESH_REUSE_GRACE_SECONDS 안이면 여러 탭의 동시 재발급 · 네트워크 재시도로 보고
   * 폐기 없이 INVALID_REFRESH_TOKEN만 돌려준다 (클라이언트는 공유 저장소의 새 토큰을 다시 읽는다).
   */
  async refresh(rawToken: string, now = new Date()): Promise<TokenResponseDto> {
    const token = await this.authRepository.findRefreshToken(hashToken(rawToken));
    if (!token) throw new AppException(ErrorCode.INVALID_REFRESH_TOKEN);

    const { userId, revokedAt } = token.session;
    if (token.usedAt) {
      if (this.isWithinReuseGrace(token.usedAt, now)) {
        throw new AppException(ErrorCode.INVALID_REFRESH_TOKEN);
      }
      await this.revokeAllForReuse(userId, now);
    }
    if (revokedAt || token.expiresAt <= now) {
      throw new AppException(ErrorCode.INVALID_REFRESH_TOKEN);
    }

    const state = await this.usersService.getAuthState(userId, now);
    if (!state?.active || state.suspended) {
      await this.endSession(token.sessionId, now);
      throw new AppException(
        state?.suspended ? ErrorCode.ACCOUNT_SUSPENDED : ErrorCode.INVALID_REFRESH_TOKEN,
      );
    }

    const next = this.tokenService.newRefreshToken(now);
    const rotated = await this.authRepository.rotateRefreshToken(
      token.id,
      token.sessionId,
      next.record,
      now,
    );
    // 같은 토큰으로 온 동시 요청에 졌다: 방금 교체됐으므로 유예 안이다
    if (!rotated) throw new AppException(ErrorCode.INVALID_REFRESH_TOKEN);

    return this.tokenService.toResponse(userId, state.role, token.sessionId, next.raw);
  }

  /** 로그아웃: 해당 세션의 Refresh Token 폐기 + 기기 푸시 토큰 삭제. 없는 토큰이어도 성공 */
  async logout(user: AuthUser, rawToken: string, now = new Date()): Promise<void> {
    const token = await this.authRepository.findRefreshToken(hashToken(rawToken));
    if (!token || token.session.userId !== user.id || token.session.revokedAt) return;
    await this.endSession(token.sessionId, now);
  }

  /** 세션 폐기 + 그 세션 기기의 푸시 토큰 삭제 */
  private async endSession(sessionId: string, now: Date): Promise<void> {
    const { deviceId } = await this.authRepository.revokeSession(sessionId, now);
    if (deviceId) await this.devicesService.remove(deviceId);
  }

  /** 로그인 확정: 사용자 상태 확인 → (유예 중이면) 탈퇴 취소 → 세션 발급 */
  private async login(
    userId: string,
    now: Date,
    inactiveError: ErrorDefinition = ErrorCode.UNAUTHORIZED,
  ): Promise<LoginResponseDto> {
    const state = await this.usersService.getAuthState(userId, now);
    if (!state || (!state.active && !state.withdrawalPending))
      throw new AppException(inactiveError);
    if (state.suspended) throw new AppException(ErrorCode.ACCOUNT_SUSPENDED);
    if (state.withdrawalPending) {
      await this.usersService.cancelWithdrawal(userId);
      this.logger.log(`탈퇴 유예 중 로그인으로 탈퇴 취소: ${userId}`);
    }

    const tokens = await this.tokenService.createSession(userId, state.role, now);
    return { ...tokens, isNewUser: !state.onboarded };
  }

  private isWithinReuseGrace(usedAt: Date, now: Date): boolean {
    return now.getTime() - usedAt.getTime() <= REFRESH_REUSE_GRACE_SECONDS * 1000;
  }

  private async revokeAllForReuse(userId: string, now: Date): Promise<never> {
    await this.authRepository.revokeAllSessions(userId, now);
    this.logger.warn(`Refresh Token 재사용 탐지, 모든 세션 폐기: ${userId}`);
    throw new AppException(ErrorCode.REFRESH_TOKEN_REUSED);
  }

  private async findValidAuthToken(
    rawToken: string,
    purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET',
    now: Date,
  ) {
    const token = await this.authRepository.findAuthToken(hashToken(rawToken), purpose);
    if (!token || token.usedAt) throw new AppException(ErrorCode.INVALID_TOKEN);
    if (token.expiresAt <= now) throw new AppException(ErrorCode.LINK_TOKEN_EXPIRED);
    return token;
  }

  /** 인증 전 이메일 가입만 있는 계정인지 (다른 수단에 연결 중인 이메일은 아님) */
  private async isPendingEmailSignup(provider: AuthProviderRecord): Promise<boolean> {
    const providers = await this.authRepository.findProvidersOfUser(provider.userId);
    if (providers.length > 1) return false;
    return !(await this.usersService.isOnboarded(provider.userId));
  }
}

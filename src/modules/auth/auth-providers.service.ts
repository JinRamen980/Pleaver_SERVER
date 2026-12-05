import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { normalizeEmail } from '../../common/utils/email.js';
import { createId } from '../../common/utils/id.js';
import { isUniqueViolation } from '../../common/utils/prisma-error.js';
import { OAuthService } from '../../infra/oauth/oauth.service.js';
import type { AuthProviderName } from './auth.constants.js';
import { type NewAuthProvider, AuthRepository } from './auth.repository.js';
import { AuthService, toProviderType } from './auth.service.js';
import type { LinkAuthProviderDto } from './dto/link-auth-provider.dto.js';
import { PasswordHasher } from './password-hasher.js';
import { isStrongPassword } from './password.policy.js';

/** 로그인 수단 연결 · 해제 (한 계정에 수단 종류별 1개, 마지막 수단은 해제 불가) */
@Injectable()
export class AuthProvidersService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly authService: AuthService,
    private readonly oauthService: OAuthService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async link(
    userId: string,
    providerName: AuthProviderName,
    dto: LinkAuthProviderDto,
    now = new Date(),
  ): Promise<void> {
    if (providerName === 'email') return this.linkEmail(userId, dto, now);

    const provider = toProviderType(providerName);
    const profile = await this.oauthService.verify(providerName, dto);
    const linked = await this.authRepository.findProvider(provider, profile.providerUserId);
    if (linked) {
      if (linked.userId === userId) return; // 이미 내 계정에 연결됨
      throw new AppException(ErrorCode.PROVIDER_ALREADY_LINKED);
    }
    await this.ensureTypeNotLinked(userId, providerName);
    await this.create(userId, {
      id: createId('aup'),
      provider,
      providerUserId: profile.providerUserId,
      email: profile.email,
      emailVerifiedAt: profile.emailVerified ? now : null,
    });
  }

  async unlink(userId: string, providerName: AuthProviderName): Promise<void> {
    const provider = toProviderType(providerName);
    const providers = await this.authRepository.findProvidersOfUser(userId);
    const target = providers.find((item) => item.provider === provider);
    if (!target) throw new AppException(ErrorCode.NOT_FOUND, '연결되지 않은 로그인 수단입니다.');

    // 인증하지 않은 이메일로는 로그인할 수 없으므로 남은 수단으로 치지 않는다
    const usable = providers.filter(
      (item) => item.id !== target.id && (item.provider !== 'EMAIL' || item.emailVerifiedAt),
    );
    if (!usable.length) throw new AppException(ErrorCode.LAST_PROVIDER);
    await this.authRepository.deleteProvider(target.id);
  }

  /** 이메일 수단 연결: 인증 메일을 보내고, 링크를 누르면(POST /auth/email/verify) 사용할 수 있다 */
  private async linkEmail(userId: string, dto: LinkAuthProviderDto, now: Date): Promise<void> {
    if (!dto.email || !dto.password) {
      throw new AppException(ErrorCode.INVALID_INPUT, 'email과 password를 입력해 주세요.');
    }
    if (!isStrongPassword(dto.password)) throw new AppException(ErrorCode.WEAK_PASSWORD);
    const email = normalizeEmail(dto.email);

    const linked = await this.authRepository.findProvider('EMAIL', email);
    if (linked && linked.userId !== userId) {
      throw new AppException(ErrorCode.PROVIDER_ALREADY_LINKED);
    }
    await this.ensureTypeNotLinked(userId, 'email');
    await this.create(userId, {
      id: createId('aup'),
      provider: 'EMAIL',
      providerUserId: email,
      email,
      passwordHash: await this.passwordHasher.hash(dto.password),
    });
    await this.authService.sendEmailVerification(userId, email, now);
  }

  private async ensureTypeNotLinked(userId: string, providerName: AuthProviderName) {
    if (await this.authRepository.findProviderOfUser(userId, toProviderType(providerName))) {
      throw new AppException(ErrorCode.CONFLICT, '이미 연결된 종류의 로그인 수단입니다.');
    }
  }

  private async create(userId: string, provider: NewAuthProvider): Promise<void> {
    try {
      await this.authRepository.createProvider(userId, provider);
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppException(ErrorCode.PROVIDER_ALREADY_LINKED);
      throw error;
    }
  }
}

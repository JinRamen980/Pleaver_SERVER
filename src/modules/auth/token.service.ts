import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { AccessTokenPayload, Role } from '../../common/types/auth-user.js';
import { createId } from '../../common/utils/id.js';
import type { Env } from '../../config/env.validation.js';
import { REFRESH_TOKEN_TTL_DAYS, TOKEN_PREFIX } from './auth.constants.js';
import { AuthRepository, type NewRefreshToken } from './auth.repository.js';
import type { TokenResponseDto } from './dto/token.dto.js';
import { generateOpaqueToken, hashToken } from './token.util.js';

const UNIT_SECONDS = { s: 1, m: 60, h: 3_600, d: 86_400 } as const;

/** Access Token(JWT) 서명과 세션·Refresh Token 발급 */
@Injectable()
export class TokenService {
  private readonly accessTokenTtlSeconds: number;

  constructor(
    private readonly jwtService: JwtService,
    private readonly authRepository: AuthRepository,
    config: ConfigService<Env, true>,
  ) {
    // env 검증에서 30m · 1h 형식을 보장한다
    const expiresIn = config.get('JWT_ACCESS_EXPIRES_IN', { infer: true });
    const amount = Number.parseInt(expiresIn, 10);
    const unit = expiresIn.at(-1) as keyof typeof UNIT_SECONDS;
    this.accessTokenTtlSeconds = amount * UNIT_SECONDS[unit];
  }

  /** 로그인: 새 세션(기기 1대)을 만들고 토큰을 발급한다 */
  async createSession(userId: string, role: Role, now = new Date()): Promise<TokenResponseDto> {
    const sessionId = createId('ses');
    const { raw, record } = this.newRefreshToken(now);
    await this.authRepository.createSession(sessionId, userId, record);
    return this.toResponse(userId, role, sessionId, raw);
  }

  /** 재발급용 새 Refresh Token (원문 · 저장할 해시) */
  newRefreshToken(now = new Date()): { raw: string; record: NewRefreshToken } {
    const raw = generateOpaqueToken(TOKEN_PREFIX.REFRESH);
    return {
      raw,
      record: {
        id: createId('rft'),
        tokenHash: hashToken(raw),
        expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_DAYS * 86_400_000),
      },
    };
  }

  async toResponse(
    userId: string,
    role: Role,
    sessionId: string,
    refreshToken: string,
  ): Promise<TokenResponseDto> {
    const payload: AccessTokenPayload = { sub: userId, role, sid: sessionId };
    return {
      accessToken: await this.jwtService.signAsync(payload),
      refreshToken,
      expiresIn: this.accessTokenTtlSeconds,
    };
  }
}

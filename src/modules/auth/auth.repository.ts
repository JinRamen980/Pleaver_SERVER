import { Injectable } from '@nestjs/common';
import type { AuthProviderType, AuthTokenPurpose, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

const PROVIDER_SELECT = {
  id: true,
  userId: true,
  provider: true,
  providerUserId: true,
  email: true,
  passwordHash: true,
  emailVerifiedAt: true,
} satisfies Prisma.AuthProviderSelect;

export type AuthProviderRecord = Prisma.AuthProviderGetPayload<{ select: typeof PROVIDER_SELECT }>;

export interface NewAuthProvider {
  id: string;
  provider: AuthProviderType;
  providerUserId: string;
  email: string | null;
  passwordHash?: string;
  emailVerifiedAt?: Date | null;
}

export interface NewRefreshToken {
  id: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface RefreshTokenRecord {
  id: string;
  sessionId: string;
  expiresAt: Date;
  usedAt: Date | null;
  session: { userId: string; revokedAt: Date | null };
}

export interface NewAuthToken {
  id: string;
  userId: string;
  purpose: AuthTokenPurpose;
  tokenHash: string;
  expiresAt: Date;
}

export interface AuthTokenRecord {
  id: string;
  userId: string;
  expiresAt: Date;
  usedAt: Date | null;
}

/** 로그인 수단 · 세션 · Refresh Token · 이메일 인증/재설정 토큰 */
@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ── 로그인 수단 ────────────────────────────────

  findProvider(
    provider: AuthProviderType,
    providerUserId: string,
  ): Promise<AuthProviderRecord | null> {
    return this.prisma.authProvider.findUnique({
      where: { provider_providerUserId: { provider, providerUserId } },
      select: PROVIDER_SELECT,
    });
  }

  findProviderOfUser(
    userId: string,
    provider: AuthProviderType,
  ): Promise<AuthProviderRecord | null> {
    return this.prisma.authProvider.findUnique({
      where: { userId_provider: { userId, provider } },
      select: PROVIDER_SELECT,
    });
  }

  findProvidersOfUser(userId: string): Promise<AuthProviderRecord[]> {
    return this.prisma.authProvider.findMany({ where: { userId }, select: PROVIDER_SELECT });
  }

  /**
   * 같은 이메일을 쓰는 다른 사용자의 로그인 수단. 인증된 이메일만 찾는다
   * (이메일 수단은 인증 완료, 소셜 수단은 수단이 인증한 이메일일 때 emailVerifiedAt이 있다).
   * 인증하지 않은 이메일로 남의 가입을 막지 못하게 하기 위해서다.
   */
  findProviderByEmail(email: string, excludeUserId?: string): Promise<AuthProviderRecord | null> {
    return this.prisma.authProvider.findFirst({
      where: {
        email,
        emailVerifiedAt: { not: null },
        ...(excludeUserId && { userId: { not: excludeUserId } }),
      },
      select: PROVIDER_SELECT,
    });
  }

  /** 가입: 사용자와 첫 로그인 수단을 함께 만든다 */
  async createUserWithProvider(userId: string, provider: NewAuthProvider): Promise<void> {
    await this.prisma.user.create({
      data: { id: userId, authProviders: { create: provider } },
    });
  }

  async createProvider(userId: string, provider: NewAuthProvider): Promise<void> {
    await this.prisma.authProvider.create({ data: { ...provider, userId } });
  }

  async touchProvider(providerId: string, at: Date): Promise<void> {
    await this.prisma.authProvider.update({ where: { id: providerId }, data: { lastUsedAt: at } });
  }

  async deleteProvider(providerId: string): Promise<void> {
    await this.prisma.authProvider.delete({ where: { id: providerId } });
  }

  // ── 세션 · Refresh Token ──────────────────────

  async createSession(sessionId: string, userId: string, token: NewRefreshToken): Promise<void> {
    await this.prisma.authSession.create({
      data: { id: sessionId, userId, refreshTokens: { create: token } },
    });
  }

  findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        sessionId: true,
        expiresAt: true,
        usedAt: true,
        session: { select: { userId: true, revokedAt: true } },
      },
    });
  }

  /**
   * Rotation: 이전 토큰을 사용 처리하고 같은 세션에 새 토큰을 만든다.
   * 이전 토큰이 이미 쓰였으면(동시 요청 포함) 아무것도 바꾸지 않고 false.
   */
  rotateRefreshToken(oldTokenId: string, sessionId: string, next: NewRefreshToken, at: Date) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.refreshToken.updateMany({
        where: { id: oldTokenId, usedAt: null },
        data: { usedAt: at },
      });
      if (count === 0) return false;
      await tx.refreshToken.create({ data: { ...next, sessionId } });
      await tx.authSession.update({ where: { id: sessionId }, data: { lastUsedAt: at } });
      return true;
    });
  }

  /** 세션 하나 폐기 (로그아웃). 세션에 연결된 기기의 푸시 토큰도 지운다 */
  async revokeSession(sessionId: string, at: Date): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const session = await tx.authSession.update({
        where: { id: sessionId },
        data: { revokedAt: at },
        select: { deviceId: true },
      });
      if (session.deviceId) {
        await tx.device.deleteMany({ where: { id: session.deviceId } });
      }
    });
  }

  /** 계정의 모든 세션 폐기 (재사용 탐지 · 비밀번호 재설정) */
  async revokeAllSessions(userId: string, at: Date): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: at },
    });
  }

  // ── 이메일 인증 · 비밀번호 재설정 토큰 ────────

  /** 새 토큰을 만들고, 같은 용도의 쓰지 않은 이전 토큰은 무효로 만든다 */
  async createAuthToken(token: NewAuthToken): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.authToken.updateMany({
        where: { userId: token.userId, purpose: token.purpose, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.authToken.create({ data: token }),
    ]);
  }

  findAuthToken(tokenHash: string, purpose: AuthTokenPurpose): Promise<AuthTokenRecord | null> {
    return this.prisma.authToken.findFirst({
      where: { tokenHash, purpose },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });
  }

  /** 이메일 인증 확정. 토큰이 이미 쓰였으면 false */
  verifyEmail(tokenId: string, providerId: string, at: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.authToken.updateMany({
        where: { id: tokenId, usedAt: null },
        data: { usedAt: at },
      });
      if (count === 0) return false;
      await tx.authProvider.update({ where: { id: providerId }, data: { emailVerifiedAt: at } });
      return true;
    });
  }

  /**
   * 비밀번호 재설정: 토큰 사용 → 비밀번호 변경 → 모든 세션 폐기.
   * 메일을 받았으니 이메일도 인증된 것으로 본다. 토큰이 이미 쓰였으면 false
   */
  resetPassword(
    tokenId: string,
    provider: { id: string; userId: string; emailVerifiedAt: Date | null },
    passwordHash: string,
    at: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.authToken.updateMany({
        where: { id: tokenId, usedAt: null },
        data: { usedAt: at },
      });
      if (count === 0) return false;
      await tx.authProvider.update({
        where: { id: provider.id },
        data: { passwordHash, emailVerifiedAt: provider.emailVerifiedAt ?? at },
      });
      await tx.authSession.updateMany({
        where: { userId: provider.userId, revokedAt: null },
        data: { revokedAt: at },
      });
      return true;
    });
  }
}

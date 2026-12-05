import { randomBytes } from 'node:crypto';
import { Prisma } from '../../src/generated/prisma/client.js';
import { hashNonce } from '../../src/infra/oauth/oauth-nonce.store.js';
import type {
  AuthProviderRecord,
  NewAuthProvider,
  NewAuthToken,
  NewRefreshToken,
} from '../../src/modules/auth/auth.repository.js';
import type {
  OnboardingData,
  ProfileUpdateData,
} from '../../src/modules/users/users.repository.js';

/** e2e 테스트용 메모리 저장소 (DB 없이 auth · users repository를 대신한다) */
interface UserRow {
  id: string;
  nickname: string | null;
  nicknameChangedAt: Date | null;
  bio: string | null;
  language: string;
  role: 'DONOR' | 'SHELTER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
  suspendedUntil: Date | null;
  onboardedAt: Date | null;
  withdrawalRequestedAt: Date | null;
  deletedAt: Date | null;
  profileImageId: string | null;
}

interface SessionRow {
  id: string;
  userId: string;
  revokedAt: Date | null;
}

interface RefreshTokenRow extends NewRefreshToken {
  sessionId: string;
  usedAt: Date | null;
}

interface AuthTokenRow extends NewAuthToken {
  usedAt: Date | null;
}

const uniqueViolation = () =>
  new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'test' });

export class InMemoryStore {
  users = new Map<string, UserRow>();
  providers: (AuthProviderRecord & { createdAt: number })[] = [];
  sessions = new Map<string, SessionRow>();
  refreshTokens: RefreshTokenRow[] = [];
  authTokens: AuthTokenRow[] = [];
}

export const createAuthRepositoryFake = (store: InMemoryStore) => ({
  findProvider: (provider: string, providerUserId: string) =>
    Promise.resolve(
      store.providers.find((p) => p.provider === provider && p.providerUserId === providerUserId) ??
        null,
    ),
  findProviderOfUser: (userId: string, provider: string) =>
    Promise.resolve(
      store.providers.find((p) => p.userId === userId && p.provider === provider) ?? null,
    ),
  findProvidersOfUser: (userId: string) =>
    Promise.resolve(store.providers.filter((p) => p.userId === userId)),
  findProviderByEmail: (email: string, excludeUserId?: string) =>
    Promise.resolve(
      store.providers.find(
        (p) => p.email === email && p.emailVerifiedAt && p.userId !== excludeUserId,
      ) ?? null,
    ),
  createUserWithProvider: (userId: string, provider: NewAuthProvider) => {
    store.users.set(userId, {
      id: userId,
      nickname: null,
      nicknameChangedAt: null,
      bio: null,
      language: 'ko',
      role: 'DONOR',
      status: 'ACTIVE',
      suspendedUntil: null,
      onboardedAt: null,
      withdrawalRequestedAt: null,
      deletedAt: null,
      profileImageId: null,
    });
    return createProvider(store, userId, provider);
  },
  createProvider: (userId: string, provider: NewAuthProvider) =>
    createProvider(store, userId, provider),
  touchProvider: () => Promise.resolve(),
  deleteProvider: (providerId: string) => {
    store.providers = store.providers.filter((p) => p.id !== providerId);
    return Promise.resolve();
  },
  createSession: (sessionId: string, userId: string, token: NewRefreshToken) => {
    store.sessions.set(sessionId, { id: sessionId, userId, revokedAt: null });
    store.refreshTokens.push({ ...token, sessionId, usedAt: null });
    return Promise.resolve();
  },
  findRefreshToken: (tokenHash: string) => {
    const token = store.refreshTokens.find((t) => t.tokenHash === tokenHash);
    if (!token) return Promise.resolve(null);
    const session = store.sessions.get(token.sessionId)!;
    return Promise.resolve({
      ...token,
      session: { userId: session.userId, revokedAt: session.revokedAt },
    });
  },
  rotateRefreshToken: (oldId: string, sessionId: string, next: NewRefreshToken, at: Date) => {
    const old = store.refreshTokens.find((t) => t.id === oldId)!;
    if (old.usedAt) return Promise.resolve(false);
    old.usedAt = at;
    store.refreshTokens.push({ ...next, sessionId, usedAt: null });
    return Promise.resolve(true);
  },
  revokeSession: (sessionId: string, at: Date) => {
    store.sessions.get(sessionId)!.revokedAt = at;
    return Promise.resolve({ deviceId: null });
  },
  revokeAllSessions: (userId: string, at: Date) => {
    revokeAll(store, userId, at);
    return Promise.resolve();
  },
  createAuthToken: (token: NewAuthToken) => {
    for (const t of store.authTokens) {
      if (t.userId === token.userId && t.purpose === token.purpose && !t.usedAt) {
        t.usedAt = new Date();
      }
    }
    store.authTokens.push({ ...token, usedAt: null });
    return Promise.resolve();
  },
  findAuthToken: (tokenHash: string, purpose: string) =>
    Promise.resolve(
      store.authTokens.find((t) => t.tokenHash === tokenHash && t.purpose === purpose) ?? null,
    ),
  verifyEmail: (tokenId: string, providerId: string, at: Date) => {
    const token = store.authTokens.find((t) => t.id === tokenId)!;
    if (token.usedAt) return Promise.resolve(false);
    token.usedAt = at;
    store.providers.find((p) => p.id === providerId)!.emailVerifiedAt = at;
    return Promise.resolve(true);
  },
  resetPassword: (
    tokenId: string,
    provider: { id: string; userId: string },
    passwordHash: string,
    at: Date,
  ) => {
    const token = store.authTokens.find((t) => t.id === tokenId)!;
    if (token.usedAt) return Promise.resolve(false);
    token.usedAt = at;
    const row = store.providers.find((p) => p.id === provider.id)!;
    row.passwordHash = passwordHash;
    row.emailVerifiedAt ??= at;
    revokeAll(store, provider.userId, at);
    return Promise.resolve(true);
  },
});

export const createUsersRepositoryFake = (store: InMemoryStore) => ({
  findAuthState: (id: string, sessionId?: string) => {
    const user = store.users.get(id);
    if (!user) return Promise.resolve(null);
    if (!sessionId) return Promise.resolve(user);
    const session = store.sessions.get(sessionId);
    const active = session && session.userId === id && !session.revokedAt;
    return Promise.resolve({ ...user, authSessions: active ? [{ id: sessionId }] : [] });
  },
  findProfile: (id: string) => {
    const user = store.users.get(id);
    if (!user || user.deletedAt) return Promise.resolve(null);
    return Promise.resolve({
      ...user,
      profileImage: null,
      shelter: null,
      authProviders: store.providers
        .filter((p) => p.userId === id)
        .map((p) => ({ provider: p.provider, email: p.email, emailVerifiedAt: p.emailVerifiedAt })),
    });
  },
  findSummaries: () => Promise.resolve([]),
  findIdByNickname: (nickname: string) => {
    const user = [...store.users.values()].find((u) => u.nickname === nickname);
    return Promise.resolve(user ? { id: user.id } : null);
  },
  findForNicknameChange: (id: string) => Promise.resolve(store.users.get(id) ?? null),
  completeOnboarding: (id: string, data: OnboardingData) => {
    if ([...store.users.values()].some((u) => u.nickname === data.nickname && u.id !== id)) {
      return Promise.reject(uniqueViolation());
    }
    const user = store.users.get(id)!;
    if (user.onboardedAt) return Promise.resolve(false);
    Object.assign(user, { nickname: data.nickname, onboardedAt: data.onboardedAt });
    return Promise.resolve(true);
  },
  updateProfile: (id: string, data: ProfileUpdateData) => {
    Object.assign(store.users.get(id)!, data);
    return Promise.resolve();
  },
  requestWithdrawal: (id: string, requestedAt: Date) => {
    store.users.get(id)!.withdrawalRequestedAt = requestedAt;
    revokeAll(store, id, requestedAt);
    return Promise.resolve();
  },
  cancelWithdrawal: (id: string) => {
    store.users.get(id)!.withdrawalRequestedAt = null;
    return Promise.resolve();
  },
  hasUnsettledRevenue: () => Promise.resolve(false),
  findMarketingAgreedAt: () => Promise.resolve({ marketingAgreedAt: null }),
  agreeMarketing: () => Promise.resolve(),
  withdrawMarketing: () => Promise.resolve(),
  findMarketingAgreedIds: () => Promise.resolve([]),
});

const createProvider = (store: InMemoryStore, userId: string, provider: NewAuthProvider) => {
  const duplicated = store.providers.some(
    (p) =>
      (p.provider === provider.provider && p.providerUserId === provider.providerUserId) ||
      (p.userId === userId && p.provider === provider.provider),
  );
  if (duplicated) return Promise.reject(uniqueViolation());
  store.providers.push({
    id: provider.id,
    userId,
    provider: provider.provider,
    providerUserId: provider.providerUserId,
    email: provider.email,
    passwordHash: provider.passwordHash ?? null,
    emailVerifiedAt: provider.emailVerifiedAt ?? null,
    createdAt: store.providers.length,
  });
  return Promise.resolve();
};

const revokeAll = (store: InMemoryStore, userId: string, at: Date) => {
  for (const session of store.sessions.values()) {
    if (session.userId === userId && !session.revokedAt) session.revokedAt = at;
  }
};

/** 로그인 실패 제한 (Redis 대신 메모리) */
export class InMemoryLoginAttemptLimiter {
  private failures = new Map<string, number>();
  private locked = new Set<string>();

  isLocked(email: string) {
    return Promise.resolve(this.locked.has(email));
  }

  recordFailure(email: string) {
    const count = (this.failures.get(email) ?? 0) + 1;
    this.failures.set(email, count);
    if (count >= 5) this.locked.add(email);
    return Promise.resolve(count >= 5);
  }

  reset(email: string) {
    this.failures.delete(email);
    return Promise.resolve();
  }
}

/** 소셜 로그인 nonce (Redis 대신 메모리, 만료는 다루지 않는다) */
export class InMemoryOAuthNonceStore {
  private nonces = new Set<string>();

  issue() {
    const nonce = randomBytes(32).toString('base64url');
    this.nonces.add(nonce);
    return Promise.resolve({ nonce, hashedNonce: hashNonce(nonce), expiresIn: 600 });
  }

  consume(nonce: string) {
    return Promise.resolve(this.nonces.delete(nonce));
  }
}

export const OAUTH_PROVIDERS = ['google', 'kakao', 'naver', 'apple'] as const;
export type OAuthProviderName = (typeof OAUTH_PROVIDERS)[number];

/**
 * 클라이언트가 보내는 소셜 로그인 정보. 수단마다 쓰는 값이 다르다.
 * - google: code + redirectUri (웹) 또는 idToken + nonce (앱)
 * - kakao: code + redirectUri (웹) 또는 idToken + nonce (앱)
 * - naver: code + state (웹) 또는 accessToken (앱)
 * - apple: idToken + nonce
 *
 * nonce는 POST /auth/oauth/nonce로 발급받은 원문이다. 수단에는 그 SHA-256 hex(hashedNonce)를 넘긴다.
 */
export interface OAuthCredentials {
  idToken?: string;
  accessToken?: string;
  code?: string;
  redirectUri?: string;
  state?: string;
  nonce?: string;
}

/** 검증을 마친 소셜 계정 정보 */
export interface OAuthProfile {
  /** 수단 안에서의 사용자 고유 ID (sub) */
  providerUserId: string;
  email: string | null;
  emailVerified: boolean;
}

/** 수단 하나를 검증하는 구현. 실패하면 AppException(INVALID_PROVIDER_TOKEN)을 던진다 */
export interface OAuthVerifier {
  readonly provider: OAuthProviderName;
  verify(credentials: OAuthCredentials): Promise<OAuthProfile>;
}

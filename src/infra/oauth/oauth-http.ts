import { createRemoteJWKSet, type JWTPayload, jwtVerify } from 'jose';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { hashNonce } from './oauth-nonce.store.js';

const TIMEOUT_MS = 5_000;

/**
 * 소셜 수단 서버 호출. 네트워크 오류·5xx는 503, 4xx는 401 INVALID_PROVIDER_TOKEN.
 * 응답 본문은 토큰을 담고 있어 로그에 남기지 않는다.
 */
export const requestJson = async <T>(url: string, init: RequestInit = {}): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new AppException(ErrorCode.OAUTH_PROVIDER_UNAVAILABLE);
  }
  if (response.status >= 500) throw new AppException(ErrorCode.OAUTH_PROVIDER_UNAVAILABLE);
  if (!response.ok) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
  return (await response.json()) as T;
};

export const postForm = <T>(url: string, params: Record<string, string | undefined>): Promise<T> =>
  requestJson<T>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: new URLSearchParams(
      Object.entries(params).filter((entry): entry is [string, string] => entry[1] !== undefined),
    ),
  });

export const getWithBearer = <T>(url: string, accessToken: string): Promise<T> =>
  requestJson<T>(url, { headers: { Authorization: `Bearer ${accessToken}` } });

/** OIDC ID Token 검증기 (JWKS는 jose가 캐시한다) */
export class IdTokenVerifier {
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(
    jwksUrl: string,
    private readonly issuer: string | string[],
  ) {
    this.jwks = createRemoteJWKSet(new URL(jwksUrl), { timeoutDuration: TIMEOUT_MS });
  }

  /** expectedNonce를 넘기면 nonce 클레임이 그 값과 같아야 한다 (서버 발급 nonce의 해시) */
  async verify(idToken: string, audience: string[], expectedNonce?: string): Promise<JWTPayload> {
    let payload: JWTPayload;
    try {
      ({ payload } = await jwtVerify(idToken, this.jwks, { issuer: this.issuer, audience }));
    } catch {
      throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
    }
    if (!payload.sub) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
    if (expectedNonce !== undefined && payload.nonce !== expectedNonce) {
      throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
    }
    return payload;
  }
}

/** 쉼표로 구분한 환경 변수 → 배열 */
export const splitList = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

export const isTrue = (value: unknown): boolean => value === true || value === 'true';

/**
 * ID Token 직접 검증 경로에서 ID Token에 실려 있어야 할 nonce(서버 발급 nonce 원문의 해시).
 * 직접 경로는 토큰만 손에 넣으면 재전송할 수 있으므로 nonce를 반드시 요구한다
 */
export const expectedNonceOf = (nonce: string | undefined): string => {
  if (!nonce) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN, 'nonce가 필요합니다.');
  return hashNonce(nonce);
};

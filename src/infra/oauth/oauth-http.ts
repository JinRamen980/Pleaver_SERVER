import { createRemoteJWKSet, type JWTPayload, jwtVerify } from 'jose';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';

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

  async verify(idToken: string, audience: string[], nonce?: string): Promise<JWTPayload> {
    let payload: JWTPayload;
    try {
      ({ payload } = await jwtVerify(idToken, this.jwks, { issuer: this.issuer, audience }));
    } catch {
      throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
    }
    if (!payload.sub) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
    if (nonce !== undefined && payload.nonce !== nonce) {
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

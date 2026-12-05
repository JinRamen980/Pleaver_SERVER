import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import type { PortOneIdentityVerification } from './portone.types.js';

const DEFAULT_TIMEOUT_MS = 10_000;

export interface PortOneClientOptions {
  /** PortOne V2 API Secret (`Authorization: PortOne {secret}`) */
  apiSecret?: string;
  /** 하위 상점 ID (선택, 요청에 storeId로 붙인다) */
  storeId?: string;
  baseUrl?: string;
  timeoutMs?: number;
}

export interface PortOneRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** 경로 변수는 호출하는 쪽에서 encodeURIComponent로 넣는다 */
  path: string;
  query?: Record<string, string | undefined>;
  body?: unknown;
}

/**
 * PortOne이 4xx로 거절한 요청. type은 PortOne 에러 타입(예: IDENTITY_VERIFICATION_NOT_FOUND).
 * 호출하는 서비스가 도메인 에러로 바꾼다
 */
export class PortOneApiError extends Error {
  constructor(
    readonly status: number,
    readonly type: string | undefined,
    message: string,
  ) {
    super(message);
    this.name = 'PortOneApiError';
  }
}

/**
 * PortOne V2 REST API 클라이언트 (https://api.portone.io). 본인인증·결제(빌링키) 모듈이 함께 쓴다.
 * - API Secret이 없거나 네트워크 오류·5xx면 503 PORTONE_UNAVAILABLE
 * - 4xx면 PortOneApiError
 * 요청·응답 본문은 개인정보·결제 정보를 담고 있어 로그에 남기지 않는다.
 */
export class PortOneClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(private readonly options: PortOneClientOptions) {
    this.baseUrl = (options.baseUrl ?? 'https://api.portone.io').replace(/\/$/, '');
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  isConfigured(): boolean {
    return Boolean(this.options.apiSecret);
  }

  /** 본인인증 단건 조회: GET /identity-verifications/{identityVerificationId} */
  getIdentityVerification(identityVerificationId: string): Promise<PortOneIdentityVerification> {
    return this.request<PortOneIdentityVerification>({
      path: `/identity-verifications/${encodeURIComponent(identityVerificationId)}`,
      query: { storeId: this.options.storeId },
    });
  }

  /** 공통 요청. 새 API(결제·빌링키 등)는 이 메서드를 감싸 추가한다 */
  async request<T>({ method = 'GET', path, query, body }: PortOneRequest): Promise<T> {
    if (!this.options.apiSecret) throw new AppException(ErrorCode.PORTONE_UNAVAILABLE);

    const url = new URL(`${this.baseUrl}${path}`);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, value);
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          Authorization: `PortOne ${this.options.apiSecret}`,
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new AppException(ErrorCode.PORTONE_UNAVAILABLE);
    }

    if (response.status >= 500) throw new AppException(ErrorCode.PORTONE_UNAVAILABLE);
    if (!response.ok) {
      const error = (await response.json().catch(() => ({}))) as {
        type?: string;
        message?: string;
      };
      throw new PortOneApiError(
        response.status,
        error.type,
        error.message ?? `PortOne 요청 실패 (${response.status})`,
      );
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }
}

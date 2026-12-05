import { Logger } from '@nestjs/common';
import { importPKCS8, SignJWT } from 'jose';
import {
  maskToken,
  type PushError,
  type PushMessage,
  type PushResult,
  PushSender,
} from './push-sender.js';

export interface FcmOptions {
  projectId: string;
  clientEmail: string;
  /** 서비스 계정 비공개 키 (PEM). 환경 변수의 \n 이스케이프도 받는다 */
  privateKey: string;
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
/** 동시에 보내는 요청 수 */
const CONCURRENCY = 50;
/** 액세스 토큰을 만료 몇 초 전에 새로 받을지 */
const TOKEN_REFRESH_MARGIN_SEC = 60;

interface FcmErrorBody {
  error?: {
    status?: string;
    message?: string;
    details?: { errorCode?: string }[];
  };
}

/**
 * FCM HTTP v1 발송. 서비스 계정 JWT(jose)로 OAuth2 액세스 토큰을 받아 캐시하고,
 * 토큰마다 messages:send를 호출한다 (v1에는 다중 토큰 발송이 없다).
 */
export class FcmPushSender extends PushSender {
  private readonly logger = new Logger(FcmPushSender.name);
  private accessToken: { value: string; expiresAt: number } | null = null;

  constructor(
    private readonly options: FcmOptions,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    super();
  }

  async send(messages: PushMessage[]): Promise<PushResult[]> {
    if (!messages.length) return [];
    const accessToken = await this.getAccessToken();
    const results: PushResult[] = [];
    for (let i = 0; i < messages.length; i += CONCURRENCY) {
      const chunk = messages.slice(i, i + CONCURRENCY);
      results.push(...(await Promise.all(chunk.map((m) => this.sendOne(m, accessToken)))));
    }
    return results;
  }

  private async sendOne(message: PushMessage, accessToken: string): Promise<PushResult> {
    const url = `https://fcm.googleapis.com/v1/projects/${this.options.projectId}/messages:send`;
    let response: Response;
    try {
      response = await this.fetchFn(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: this.toFcmMessage(message) }),
      });
    } catch (error) {
      this.logger.warn(`FCM 요청 실패: ${maskToken(message.token)} ${String(error)}`);
      return { token: message.token, ok: false, error: 'RETRYABLE' };
    }
    if (response.ok) return { token: message.token, ok: true };

    const body = (await response.json().catch(() => ({}))) as FcmErrorBody;
    const error = FcmPushSender.classify(response.status, body);
    if (error !== 'UNREGISTERED') {
      this.logger.warn(
        `FCM 발송 실패(${response.status} ${body.error?.status ?? ''}): ${maskToken(message.token)}`,
      );
    }
    return { token: message.token, ok: false, error };
  }

  private toFcmMessage(message: PushMessage) {
    return {
      token: message.token,
      notification: { title: message.title, body: message.body },
      ...(message.data && { data: message.data }),
      ...(message.link && { webpush: { fcm_options: { link: message.link } } }),
    };
  }

  static classify(status: number, body: FcmErrorBody): PushError {
    const errorCodes = (body.error?.details ?? []).map((detail) => detail.errorCode);
    if (
      status === 404 ||
      errorCodes.includes('UNREGISTERED') ||
      errorCodes.includes('SENDER_ID_MISMATCH')
    ) {
      return 'UNREGISTERED';
    }
    if (status === 429 || status >= 500) return 'RETRYABLE';
    return 'FAILED';
  }

  /** 서비스 계정 JWT → OAuth2 액세스 토큰 (만료 전까지 재사용) */
  private async getAccessToken(): Promise<string> {
    const nowSec = Math.floor(Date.now() / 1000);
    if (this.accessToken && this.accessToken.expiresAt - TOKEN_REFRESH_MARGIN_SEC > nowSec) {
      return this.accessToken.value;
    }

    const key = await importPKCS8(this.options.privateKey.replace(/\\n/g, '\n'), 'RS256');
    const assertion = await new SignJWT({ scope: SCOPE })
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
      .setIssuer(this.options.clientEmail)
      .setAudience(TOKEN_URL)
      .setIssuedAt(nowSec)
      .setExpirationTime(nowSec + 3600)
      .sign(key);

    const response = await this.fetchFn(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!response.ok) {
      throw new Error(`FCM 액세스 토큰 발급 실패: ${response.status}`);
    }
    const token = (await response.json()) as { access_token: string; expires_in: number };
    this.accessToken = { value: token.access_token, expiresAt: nowSec + token.expires_in };
    return token.access_token;
  }
}

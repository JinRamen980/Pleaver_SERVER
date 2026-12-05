import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { normalizeEmail } from '../../common/utils/email.js';
import type { Env } from '../../config/env.validation.js';
import { expectedNonceOf, IdTokenVerifier, isTrue, postForm, splitList } from './oauth-http.js';
import type { OAuthCredentials, OAuthProfile, OAuthVerifier } from './oauth.types.js';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/**
 * Google: 웹은 authorization code를 교환해 받은 ID Token, 그 밖에는 ID Token을 직접 검증한다.
 * 직접 경로는 서버 발급 nonce(해시)가 실려 있어야 한다
 */
@Injectable()
export class GoogleOAuthVerifier implements OAuthVerifier {
  readonly provider = 'google';
  private readonly idTokenVerifier = new IdTokenVerifier(JWKS_URL, ISSUERS);

  constructor(private readonly config: ConfigService<Env, true>) {}

  async verify(credentials: OAuthCredentials): Promise<OAuthProfile> {
    const clientIds = splitList(this.config.get('GOOGLE_CLIENT_ID', { infer: true }));
    if (!clientIds.length) throw new AppException(ErrorCode.OAUTH_PROVIDER_UNAVAILABLE);

    let idToken: string | undefined;
    let expectedNonce: string | undefined;
    if (credentials.code) {
      // 우리 시크릿으로 직접 교환한 토큰이라 재전송 걱정이 없다
      idToken = await this.exchangeCode(clientIds[0], credentials.code, credentials.redirectUri);
    } else {
      if (!credentials.idToken) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
      idToken = credentials.idToken;
      expectedNonce = expectedNonceOf(credentials.nonce);
    }

    const payload = await this.idTokenVerifier.verify(idToken, clientIds, expectedNonce);
    const email = typeof payload.email === 'string' ? normalizeEmail(payload.email) : null;
    return {
      providerUserId: payload.sub!,
      email,
      emailVerified: email !== null && isTrue(payload.email_verified),
    };
  }

  private async exchangeCode(
    clientId: string,
    code: string,
    redirectUri: string | undefined,
  ): Promise<string> {
    const clientSecret = this.config.get('GOOGLE_CLIENT_SECRET', { infer: true });
    if (!clientSecret) throw new AppException(ErrorCode.OAUTH_PROVIDER_UNAVAILABLE);
    if (!redirectUri) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);

    const result = await postForm<{ id_token?: string }>(TOKEN_URL, {
      grant_type: 'authorization_code',
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
    });
    if (!result.id_token) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
    return result.id_token;
  }
}

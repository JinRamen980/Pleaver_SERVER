import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { normalizeEmail } from '../../common/utils/email.js';
import type { Env } from '../../config/env.validation.js';
import { getWithBearer, IdTokenVerifier, isTrue, postForm } from './oauth-http.js';
import type { OAuthCredentials, OAuthProfile, OAuthVerifier } from './oauth.types.js';

const TOKEN_URL = 'https://kauth.kakao.com/oauth/token';
const USER_ME_URL = 'https://kapi.kakao.com/v2/user/me';
const JWKS_URL = 'https://kauth.kakao.com/.well-known/jwks.json';
const ISSUER = 'https://kauth.kakao.com';

interface KakaoTokenResponse {
  access_token?: string;
  id_token?: string;
}

interface KakaoUserResponse {
  id?: number;
  kakao_account?: { email?: string; is_email_valid?: boolean; is_email_verified?: boolean };
}

/**
 * 카카오: 웹은 authorization code를 교환한다. OIDC를 켜서 ID Token이 오면 그것을 검증하고,
 * 없으면 Access Token으로 사용자 정보를 조회한다. 앱 SDK가 준 ID Token도 받는다.
 */
@Injectable()
export class KakaoOAuthVerifier implements OAuthVerifier {
  readonly provider = 'kakao';
  private readonly idTokenVerifier = new IdTokenVerifier(JWKS_URL, ISSUER);

  constructor(private readonly config: ConfigService<Env, true>) {}

  async verify(credentials: OAuthCredentials): Promise<OAuthProfile> {
    const restApiKey = this.config.get('KAKAO_REST_API_KEY', { infer: true });
    if (!restApiKey) throw new AppException(ErrorCode.OAUTH_PROVIDER_UNAVAILABLE);

    if (credentials.code) {
      const tokens = await this.exchangeCode(restApiKey, credentials.code, credentials.redirectUri);
      if (tokens.id_token) {
        return this.verifyIdToken(tokens.id_token, restApiKey, credentials.nonce);
      }
      if (!tokens.access_token) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
      return this.fetchProfile(tokens.access_token);
    }
    if (credentials.idToken) {
      return this.verifyIdToken(credentials.idToken, restApiKey, credentials.nonce);
    }
    throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
  }

  private async verifyIdToken(
    idToken: string,
    restApiKey: string,
    nonce: string | undefined,
  ): Promise<OAuthProfile> {
    const payload = await this.idTokenVerifier.verify(idToken, [restApiKey], nonce);
    const email = typeof payload.email === 'string' ? normalizeEmail(payload.email) : null;
    // 카카오 ID Token의 email은 인증된 이메일만 담긴다
    return { providerUserId: payload.sub!, email, emailVerified: email !== null };
  }

  private exchangeCode(
    restApiKey: string,
    code: string,
    redirectUri: string | undefined,
  ): Promise<KakaoTokenResponse> {
    if (!redirectUri) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
    return postForm<KakaoTokenResponse>(TOKEN_URL, {
      grant_type: 'authorization_code',
      client_id: restApiKey,
      client_secret: this.config.get('KAKAO_CLIENT_SECRET', { infer: true }),
      redirect_uri: redirectUri,
      code,
    });
  }

  private async fetchProfile(accessToken: string): Promise<OAuthProfile> {
    const user = await getWithBearer<KakaoUserResponse>(USER_ME_URL, accessToken);
    if (!user.id) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
    const account = user.kakao_account;
    const email =
      account?.email && account.is_email_valid !== false ? normalizeEmail(account.email) : null;
    return {
      providerUserId: String(user.id),
      email,
      emailVerified: email !== null && isTrue(account?.is_email_verified),
    };
  }
}

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { normalizeEmail } from '../../common/utils/email.js';
import type { Env } from '../../config/env.validation.js';
import { expectedNonceOf, getWithBearer, IdTokenVerifier, isTrue, postForm } from './oauth-http.js';
import type { OAuthCredentials, OAuthProfile, OAuthVerifier } from './oauth.types.js';

const TOKEN_URL = 'https://kauth.kakao.com/oauth/token';
const USER_ME_URL = 'https://kapi.kakao.com/v2/user/me';
const JWKS_URL = 'https://kauth.kakao.com/.well-known/jwks.json';
const ISSUER = 'https://kauth.kakao.com';

interface KakaoTokenResponse {
  access_token?: string;
}

interface KakaoUserResponse {
  id?: number;
  kakao_account?: { email?: string; is_email_valid?: boolean; is_email_verified?: boolean };
}

/**
 * 카카오: 웹은 authorization code를 교환해 받은 Access Token으로 사용자 정보(/v2/user/me)를 조회한다.
 * 앱 SDK가 준 ID Token도 받는다 (서버 발급 nonce(해시)가 실려 있어야 한다).
 *
 * 이메일 인증 여부 (https://developers.kakao.com/docs/latest/ko/kakaologin/rest-api#kakaoaccount,
 * #request-token-response-id-token, common#policy-user-info-email):
 * - /v2/user/me는 is_email_valid(유효 여부) · is_email_verified(인증 여부)를 준다. 둘 다 true일 때만 인증된 이메일로 본다.
 * - ID Token의 email은 "유효한 이메일 값이 있는 경우에만 제공"될 뿐 인증 여부 클레임(email_verified)이 없다.
 *   그래서 ID Token 경로의 이메일은 미인증으로 본다.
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
      // 우리 키·시크릿으로 교환한 Access Token이므로 그대로 믿고, 인증 여부를 알 수 있는 사용자 정보를 쓴다
      const tokens = await this.exchangeCode(restApiKey, credentials.code, credentials.redirectUri);
      if (!tokens.access_token) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
      return this.fetchProfile(tokens.access_token);
    }
    if (credentials.idToken) {
      return this.verifyIdToken(
        credentials.idToken,
        restApiKey,
        expectedNonceOf(credentials.nonce),
      );
    }
    throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
  }

  private async verifyIdToken(
    idToken: string,
    restApiKey: string,
    expectedNonce: string,
  ): Promise<OAuthProfile> {
    const payload = await this.idTokenVerifier.verify(idToken, [restApiKey], expectedNonce);
    const email = typeof payload.email === 'string' ? normalizeEmail(payload.email) : null;
    // ID Token에는 이메일 인증 여부가 없어 미인증으로 본다 (클래스 주석 참고)
    return { providerUserId: payload.sub!, email, emailVerified: false };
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
    // 유효하지 않은 이메일은 마스킹돼 오므로 저장하지 않는다
    const email =
      account?.email && isTrue(account.is_email_valid) ? normalizeEmail(account.email) : null;
    return {
      providerUserId: String(user.id),
      email,
      emailVerified: email !== null && isTrue(account?.is_email_verified),
    };
  }
}

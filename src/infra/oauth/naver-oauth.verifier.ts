import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { normalizeEmail } from '../../common/utils/email.js';
import type { Env } from '../../config/env.validation.js';
import { getWithBearer, postForm } from './oauth-http.js';
import type { OAuthCredentials, OAuthProfile, OAuthVerifier } from './oauth.types.js';

const TOKEN_URL = 'https://nid.naver.com/oauth2.0/token';
const PROFILE_URL = 'https://openapi.naver.com/v1/nid/me';

interface NaverTokenResponse {
  access_token?: string;
  error?: string;
}

interface NaverProfileResponse {
  resultcode?: string;
  response?: { id?: string; email?: string };
}

/** 네이버: 웹은 authorization code + state를 교환하고, 앱은 Access Token을 보낸다. 프로필 API로 확인 */
@Injectable()
export class NaverOAuthVerifier implements OAuthVerifier {
  readonly provider = 'naver';

  constructor(private readonly config: ConfigService<Env, true>) {}

  async verify(credentials: OAuthCredentials): Promise<OAuthProfile> {
    const accessToken = credentials.code
      ? await this.exchangeCode(credentials.code, credentials.state)
      : credentials.accessToken;
    if (!accessToken) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);

    const profile = await getWithBearer<NaverProfileResponse>(PROFILE_URL, accessToken);
    const id = profile.response?.id;
    if (profile.resultcode !== '00' || !id) {
      throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
    }
    const email = profile.response?.email ? normalizeEmail(profile.response.email) : null;
    // 네이버 회원 프로필 조회 API(https://developers.naver.com/docs/login/profile/profile.md)는
    // 이메일 인증 여부 필드를 주지 않고, 인증을 보장한다는 문서도 없어 미인증으로 본다
    return { providerUserId: id, email, emailVerified: false };
  }

  private async exchangeCode(code: string, state: string | undefined): Promise<string> {
    const clientId = this.config.get('NAVER_CLIENT_ID', { infer: true });
    const clientSecret = this.config.get('NAVER_CLIENT_SECRET', { infer: true });
    if (!clientId || !clientSecret) {
      throw new AppException(ErrorCode.OAUTH_PROVIDER_UNAVAILABLE);
    }
    if (!state) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);

    // 네이버는 실패해도 200 + error 필드로 응답한다
    const result = await postForm<NaverTokenResponse>(TOKEN_URL, {
      grant_type: 'authorization_code',
      client_id: clientId,
      client_secret: clientSecret,
      code,
      state,
    });
    if (result.error || !result.access_token) {
      throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);
    }
    return result.access_token;
  }
}

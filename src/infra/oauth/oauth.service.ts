import { Injectable } from '@nestjs/common';
import { AppleOAuthVerifier } from './apple-oauth.verifier.js';
import { GoogleOAuthVerifier } from './google-oauth.verifier.js';
import { KakaoOAuthVerifier } from './kakao-oauth.verifier.js';
import { NaverOAuthVerifier } from './naver-oauth.verifier.js';
import type {
  OAuthCredentials,
  OAuthProfile,
  OAuthProviderName,
  OAuthVerifier,
} from './oauth.types.js';

/** 소셜 로그인 수단별 검증기를 묶은 진입점. 서비스는 이것만 의존한다 */
@Injectable()
export class OAuthService {
  private readonly verifiers: Record<OAuthProviderName, OAuthVerifier>;

  constructor(
    google: GoogleOAuthVerifier,
    kakao: KakaoOAuthVerifier,
    naver: NaverOAuthVerifier,
    apple: AppleOAuthVerifier,
  ) {
    this.verifiers = { google, kakao, naver, apple };
  }

  verify(provider: OAuthProviderName, credentials: OAuthCredentials): Promise<OAuthProfile> {
    return this.verifiers[provider].verify(credentials);
  }
}

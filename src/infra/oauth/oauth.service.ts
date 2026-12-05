import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { AppleOAuthVerifier } from './apple-oauth.verifier.js';
import { GoogleOAuthVerifier } from './google-oauth.verifier.js';
import { KakaoOAuthVerifier } from './kakao-oauth.verifier.js';
import { NaverOAuthVerifier } from './naver-oauth.verifier.js';
import { type IssuedNonce, OAuthNonceStore } from './oauth-nonce.store.js';
import type {
  OAuthCredentials,
  OAuthProfile,
  OAuthProviderName,
  OAuthVerifier,
} from './oauth.types.js';

/** ID Token을 직접 받는 수단 (네이버는 ID Token이 없다) */
const ID_TOKEN_PROVIDERS: readonly OAuthProviderName[] = ['google', 'kakao', 'apple'];

/** 소셜 로그인 수단별 검증기를 묶은 진입점. 서비스는 이것만 의존한다 */
@Injectable()
export class OAuthService {
  private readonly verifiers: Record<OAuthProviderName, OAuthVerifier>;

  constructor(
    google: GoogleOAuthVerifier,
    kakao: KakaoOAuthVerifier,
    naver: NaverOAuthVerifier,
    apple: AppleOAuthVerifier,
    private readonly nonceStore: OAuthNonceStore,
  ) {
    this.verifiers = { google, kakao, naver, apple };
  }

  /** ID Token 직접 검증 경로에 쓸 1회용 nonce 발급 */
  issueNonce(): Promise<IssuedNonce> {
    return this.nonceStore.issue();
  }

  /**
   * 소셜 계정 검증. ID Token 직접 경로(code 없이 idToken)는 서버가 발급한 nonce 원문을 함께 보내야 하고,
   * 검증 전에 nonce를 소모해 같은 토큰 · nonce의 재전송을 막는다 (ID Token의 nonce 클레임 = 원문 해시는 검증기가 확인).
   */
  async verify(provider: OAuthProviderName, credentials: OAuthCredentials): Promise<OAuthProfile> {
    if (ID_TOKEN_PROVIDERS.includes(provider) && credentials.idToken && !credentials.code) {
      if (!credentials.nonce || !(await this.nonceStore.consume(credentials.nonce))) {
        throw new AppException(
          ErrorCode.INVALID_PROVIDER_TOKEN,
          'nonce가 없거나 만료되었습니다. nonce를 다시 발급받아 주세요.',
        );
      }
    }
    return this.verifiers[provider].verify(credentials);
  }
}

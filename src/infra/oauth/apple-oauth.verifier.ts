import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ErrorCode } from '../../common/exceptions/error-code.js';
import { normalizeEmail } from '../../common/utils/email.js';
import type { Env } from '../../config/env.validation.js';
import { expectedNonceOf, IdTokenVerifier, isTrue, splitList } from './oauth-http.js';
import type { OAuthCredentials, OAuthProfile, OAuthVerifier } from './oauth.types.js';

const JWKS_URL = 'https://appleid.apple.com/auth/keys';
const ISSUER = 'https://appleid.apple.com';

/**
 * Apple: Sign in with Apple JS가 준 Identity Token을 Apple JWKS로 검증.
 * code 교환 없이 ID Token만 받으므로 서버 발급 nonce(해시)가 실려 있어야 한다
 */
@Injectable()
export class AppleOAuthVerifier implements OAuthVerifier {
  readonly provider = 'apple';
  private readonly idTokenVerifier = new IdTokenVerifier(JWKS_URL, ISSUER);

  constructor(private readonly config: ConfigService<Env, true>) {}

  async verify(credentials: OAuthCredentials): Promise<OAuthProfile> {
    const clientIds = splitList(this.config.get('APPLE_CLIENT_ID', { infer: true }));
    if (!clientIds.length) throw new AppException(ErrorCode.OAUTH_PROVIDER_UNAVAILABLE);
    if (!credentials.idToken) throw new AppException(ErrorCode.INVALID_PROVIDER_TOKEN);

    const payload = await this.idTokenVerifier.verify(
      credentials.idToken,
      clientIds,
      expectedNonceOf(credentials.nonce),
    );
    const email = typeof payload.email === 'string' ? normalizeEmail(payload.email) : null;
    return {
      providerUserId: payload.sub!,
      email,
      emailVerified: email !== null && isTrue(payload.email_verified),
    };
  }
}

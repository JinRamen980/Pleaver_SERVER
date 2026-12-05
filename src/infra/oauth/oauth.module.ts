import { Module } from '@nestjs/common';
import { AppleOAuthVerifier } from './apple-oauth.verifier.js';
import { GoogleOAuthVerifier } from './google-oauth.verifier.js';
import { KakaoOAuthVerifier } from './kakao-oauth.verifier.js';
import { NaverOAuthVerifier } from './naver-oauth.verifier.js';
import { OAuthNonceStore } from './oauth-nonce.store.js';
import { OAuthService } from './oauth.service.js';

/** 소셜 로그인 검증 (Google · 카카오 · 네이버 · Apple) */
@Module({
  providers: [
    GoogleOAuthVerifier,
    KakaoOAuthVerifier,
    NaverOAuthVerifier,
    AppleOAuthVerifier,
    OAuthNonceStore,
    OAuthService,
  ],
  exports: [OAuthService],
})
export class OAuthModule {}

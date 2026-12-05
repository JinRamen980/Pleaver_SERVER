import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';
import { OAUTH_PROVIDERS, type OAuthProviderName } from '../../../infra/oauth/oauth.types.js';

/** 경로의 소셜 수단: /auth/oauth/{provider} */
export class OAuthProviderParamDto {
  @ApiProperty({ enum: OAUTH_PROVIDERS })
  @IsIn(OAUTH_PROVIDERS)
  provider: OAuthProviderName;
}

/**
 * 소셜 로그인 정보. 수단마다 보내는 값이 다르다.
 * - 웹: google·kakao는 code + redirectUri, naver는 code + state, apple은 idToken + nonce
 * - 앱: google·kakao·apple은 idToken + nonce, naver는 accessToken
 *
 * idToken을 보낼 때는 POST /auth/oauth/nonce로 받은 nonce 원문을 함께 보내야 한다.
 */
export class OAuthCredentialsDto {
  /** ID Token (google · kakao · apple) */
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  idToken?: string;

  /** Access Token (naver 앱) */
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  accessToken?: string;

  /** 웹 로그인 authorization code (google · kakao · naver) */
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  code?: string;

  /** authorization code를 받은 redirect URI (google · kakao) */
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  redirectUri?: string;

  /** 네이버 로그인 요청 때 보낸 state */
  @IsOptional()
  @IsString()
  @MaxLength(256)
  state?: string;

  /**
   * POST /auth/oauth/nonce로 받은 nonce 원문 (idToken을 보낼 때 필수, 1회용).
   * 수단의 로그인 요청에는 hashedNonce를 넘겨 ID Token의 nonce 클레임에 실리게 한다
   */
  @IsOptional()
  @IsString()
  @MaxLength(256)
  nonce?: string;
}

/** ID Token 로그인용 nonce 발급 응답 */
export class OAuthNonceResponseDto {
  /** nonce 원문. 보관했다가 POST /auth/oauth/{provider}의 nonce로 보낸다 (1회용) */
  nonce: string;

  /** nonce 원문의 SHA-256 hex. Apple JS · Google · 카카오 SDK 로그인 요청의 nonce로 넘긴다 */
  hashedNonce: string;

  /** 유효 시간 (초) */
  expiresIn: number;
}

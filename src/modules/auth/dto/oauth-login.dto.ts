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
 * - 웹: google·kakao는 code + redirectUri, naver는 code + state, apple은 idToken
 * - 앱: google·kakao·apple은 idToken, naver는 accessToken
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

  /** ID Token 요청 때 보낸 nonce (보냈다면 일치 여부를 확인한다) */
  @IsOptional()
  @IsString()
  @MaxLength(256)
  nonce?: string;
}

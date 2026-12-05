import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { AUTH_PROVIDER_NAMES, type AuthProviderName } from '../auth.constants.js';
import { OAuthCredentialsDto } from './oauth-login.dto.js';

/** 경로의 로그인 수단: /users/me/auth-providers/{provider} */
export class AuthProviderParamDto {
  @ApiProperty({ enum: AUTH_PROVIDER_NAMES })
  @IsIn(AUTH_PROVIDER_NAMES)
  provider: AuthProviderName;
}

/** 로그인 수단 연결. 소셜은 POST /auth/oauth/{provider}와 같은 값, email은 email + password */
export class LinkAuthProviderDto extends OAuthCredentialsDto {
  /** 연결할 이메일 (email만). 인증 메일을 보낸다 */
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  /** 이메일 로그인 비밀번호 (email만) */
  @IsOptional()
  @IsString()
  @MaxLength(128)
  password?: string;
}

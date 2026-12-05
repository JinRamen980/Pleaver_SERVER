import { IsString, MaxLength } from 'class-validator';

/** 토큰 재발급 · 로그아웃 */
export class RefreshTokenDto {
  /** Refresh Token (rt_...) */
  @IsString()
  @MaxLength(256)
  refreshToken: string;
}

/** 토큰 재발급 응답 */
export class TokenResponseDto {
  /** Access Token (JWT) */
  accessToken: string;

  /** 새 Refresh Token. 이전 토큰은 폐기된다 */
  refreshToken: string;

  /** Access Token 유효 시간 (초) */
  expiresIn: number;
}

/** 로그인 응답 */
export class LoginResponseDto extends TokenResponseDto {
  /** true면 가입 정보 입력(POST /users/me/onboarding)으로 이동 */
  isNewUser: boolean;
}

import { IsEmail, IsString, MaxLength } from 'class-validator';

/** 이메일 회원가입 */
export class EmailSignupDto {
  /** 이메일 */
  @IsEmail()
  @MaxLength(254)
  email: string;

  /** 비밀번호 (8자 이상, 영문·숫자·특수문자 포함) */
  @IsString()
  @MaxLength(128)
  password: string;
}

/** 이메일 로그인 */
export class EmailLoginDto {
  /** 이메일 */
  @IsEmail()
  @MaxLength(254)
  email: string;

  /** 비밀번호 */
  @IsString()
  @MaxLength(128)
  password: string;
}

/** 이메일 인증 확인 (메일 링크의 토큰) */
export class VerifyEmailDto {
  /** 인증 토큰 (ev_...) */
  @IsString()
  @MaxLength(256)
  token: string;
}

export class EmailSignupResponseDto {
  /** 인증 메일 발송 여부 */
  verificationSent: boolean;
}

/** 비밀번호 재설정 메일 요청 */
export class PasswordResetRequestDto {
  /** 가입한 이메일 */
  @IsEmail()
  @MaxLength(254)
  email: string;
}

/** 비밀번호 재설정 */
export class PasswordResetDto {
  /** 재설정 토큰 (pr_...) */
  @IsString()
  @MaxLength(256)
  token: string;

  /** 새 비밀번호 (8자 이상, 영문·숫자·특수문자 포함) */
  @IsString()
  @MaxLength(128)
  newPassword: string;
}

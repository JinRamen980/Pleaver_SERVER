import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class OnboardingAgreementsDto {
  /** 이용약관 동의 (필수) */
  @IsBoolean()
  terms: boolean;

  /** 개인정보 수집·이용 동의 (필수) */
  @IsBoolean()
  privacy: boolean;

  /** 마케팅 정보 수신 동의 (선택) */
  @IsOptional()
  @IsBoolean()
  marketing?: boolean;
}

/** 가입 정보 입력 */
export class CompleteOnboardingDto {
  /** 닉네임 (2~12자, 전체 중복 불가) */
  @IsString()
  @MaxLength(50)
  nickname: string;

  /** 생년월일 (YYYY-MM-DD). 만 14세 미만은 가입 불가 */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'birthDate는 YYYY-MM-DD 형식이어야 합니다.' })
  @IsISO8601({ strict: true })
  birthDate: string;

  /** 약관 동의 */
  @IsDefined()
  @ValidateNested()
  @Type(() => OnboardingAgreementsDto)
  agreements: OnboardingAgreementsDto;
}

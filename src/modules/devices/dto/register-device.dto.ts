import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';
import type { DevicePlatform } from '../../../generated/prisma/client.js';
import { type Language, LANGUAGES } from '../../users/users.constants.js';

export const DEVICE_PLATFORMS = [
  'IOS',
  'ANDROID',
  'WEB',
] as const satisfies readonly DevicePlatform[];

const isPresent = (_: object, value: unknown) => value !== undefined;

/** 푸시 토큰 등록. 앱 실행·로그인 시, 토큰이 바뀔 때 호출한다 */
export class RegisterDeviceDto {
  /** 클라이언트가 만든 기기·브라우저 식별자 (설치·브라우저마다 고정) */
  @ApiProperty({ example: 'dev_abc123' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  deviceId: string;

  /** 플랫폼 (웹 푸시는 WEB) */
  @ApiProperty({ enum: DEVICE_PLATFORMS })
  @IsIn(DEVICE_PLATFORMS)
  platform: DevicePlatform;

  /** FCM 등록 토큰 */
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  pushToken: string;

  /** 앱(웹) 버전 */
  @ApiPropertyOptional({ example: '1.0.0' })
  @ValidateIf(isPresent)
  @IsString()
  @MaxLength(50)
  appVersion?: string;

  /** 푸시 문구 언어 (기본 ko) */
  @ApiPropertyOptional({ enum: LANGUAGES, default: 'ko' })
  @ValidateIf(isPresent)
  @IsIn(LANGUAGES)
  language?: Language;
}

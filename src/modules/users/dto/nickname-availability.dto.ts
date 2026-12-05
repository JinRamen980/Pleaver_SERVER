import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';
import type { NicknameRejectReason } from '../nickname.policy.js';

/** 닉네임 중복 확인: ?nickname=별빛팬 */
export class NicknameAvailabilityQueryDto {
  /** 확인할 닉네임 */
  @IsString()
  @MaxLength(50)
  nickname: string;
}

export type NicknameUnavailableReason = 'TAKEN' | NicknameRejectReason;

export class NicknameAvailabilityResponseDto {
  /** 사용 가능 여부 */
  available: boolean;

  /** 사용할 수 없는 이유. 사용 가능하면 null */
  @ApiProperty({
    enum: ['TAKEN', 'INVALID_LENGTH', 'FORBIDDEN_WORD'],
    nullable: true,
    type: String,
  })
  reason: NicknameUnavailableReason | null;
}

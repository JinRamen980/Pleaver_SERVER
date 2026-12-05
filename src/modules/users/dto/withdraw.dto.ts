import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/** 회원 탈퇴 요청 */
export class WithdrawDto {
  /** 탈퇴 사유 (선택) */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class WithdrawalResponseDto {
  /** 탈퇴 예정 시각 (요청 + 30일). 그 전에 다시 로그인하면 취소된다 */
  @ApiProperty({ type: String, format: 'date-time' })
  deleteScheduledAt: Date;
}

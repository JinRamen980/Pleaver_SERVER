import { ApiProperty } from '@nestjs/swagger';
import type { Role } from '../../../common/types/auth-user.js';
import { type ApiRole, toApiRoles } from '../../../common/utils/role.js';

export class OnboardingResponseDto {
  /** 사용자 ID */
  id: string;

  /** 닉네임 */
  nickname: string;

  /** 역할 (후원자는 SPONSOR) */
  @ApiProperty({ enum: ['SPONSOR', 'SHELTER', 'ADMIN'], isArray: true })
  roles: ApiRole[];

  static from(user: { id: string; nickname: string; role: Role }): OnboardingResponseDto {
    return { id: user.id, nickname: user.nickname, roles: toApiRoles(user.role) };
  }
}

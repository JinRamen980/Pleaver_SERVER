import { ApiProperty } from '@nestjs/swagger';
import type { Role } from '../../../common/types/auth-user.js';
import { type ApiRole, toApiRoles } from '../../../common/utils/role.js';
import { NICKNAME_CHANGE_INTERVAL_DAYS } from '../users.constants.js';

const AUTH_PROVIDER_NAMES = ['google', 'kakao', 'naver', 'apple', 'email'] as const;
export type AuthProviderName = (typeof AUTH_PROVIDER_NAMES)[number];

export class AuthProviderSummaryDto {
  /** 로그인 수단 */
  @ApiProperty({ enum: AUTH_PROVIDER_NAMES })
  provider: AuthProviderName;

  /** 수단에서 받은 이메일 */
  @ApiProperty({ type: String, nullable: true })
  email: string | null;
}

export interface UserMeSource {
  id: string;
  nickname: string | null;
  nicknameChangedAt: Date | null;
  bio: string | null;
  language: string;
  role: Role;
  onboardedAt: Date | null;
  shelter: { id: string } | null;
  authProviders: {
    provider: string;
    email: string | null;
    emailVerifiedAt: Date | null;
  }[];
}

export class UserMeResponseDto {
  /** 사용자 ID */
  id: string;

  /** 닉네임. 가입 정보 입력 전이면 null */
  @ApiProperty({ type: String, nullable: true })
  nickname: string | null;

  /** 프로필 이미지 URL */
  @ApiProperty({ type: String, nullable: true })
  profileImageUrl: string | null;

  /** 한 줄 소개 */
  @ApiProperty({ type: String, nullable: true })
  bio: string | null;

  /** 계정 이메일 (이메일 로그인 수단, 없으면 소셜 수단의 이메일) */
  @ApiProperty({ type: String, nullable: true })
  email: string | null;

  /** 서비스 언어 (ko | en | ja | zh-CN) */
  language: string;

  /** 역할 (후원자는 SPONSOR, 보호소로 승인되면 SHELTER 추가) */
  @ApiProperty({ enum: ['SPONSOR', 'SHELTER', 'ADMIN'], isArray: true })
  roles: ApiRole[];

  /** 보호소 채널 ID (보호소 운영자만) */
  @ApiProperty({ type: String, nullable: true })
  shelterId: string | null;

  /** 연결된 로그인 수단 (이메일은 인증을 마친 것만) */
  authProviders: AuthProviderSummaryDto[];

  /** 가입 정보 입력 완료 여부. false면 POST /users/me/onboarding 먼저 */
  onboarded: boolean;

  /** 다음에 닉네임을 바꿀 수 있는 시각. 지금 바꿀 수 있으면 null */
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  nicknameChangeableAt: Date | null;

  static from(user: UserMeSource, profileImageUrl: string | null, now = new Date()) {
    const providers = user.authProviders.filter(
      (item) => item.provider !== 'EMAIL' || item.emailVerifiedAt !== null,
    );
    const emailProvider = providers.find((item) => item.provider === 'EMAIL');
    const changeableAt = user.nicknameChangedAt
      ? new Date(user.nicknameChangedAt.getTime() + NICKNAME_CHANGE_INTERVAL_DAYS * 86_400_000)
      : null;

    const dto = new UserMeResponseDto();
    dto.id = user.id;
    dto.nickname = user.nickname;
    dto.profileImageUrl = profileImageUrl;
    dto.bio = user.bio;
    dto.email = emailProvider?.email ?? providers.find((item) => item.email)?.email ?? null;
    dto.language = user.language;
    dto.roles = toApiRoles(user.role);
    dto.shelterId = user.shelter?.id ?? null;
    dto.authProviders = providers.map((item) => ({
      provider: item.provider.toLowerCase() as AuthProviderName,
      email: item.email,
    }));
    dto.onboarded = user.onboardedAt !== null;
    dto.nicknameChangeableAt = changeableAt && changeableAt > now ? changeableAt : null;
    return dto;
  }
}

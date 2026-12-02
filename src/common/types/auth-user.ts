export const Role = {
  /** 후원자 (로그인한 모든 사용자) */
  DONOR: 'DONOR',
  /** 입점 승인된 보호소 */
  SHELTER: 'SHELTER',
  /** 운영자 (관리자 웹) */
  ADMIN: 'ADMIN',
} as const;

export type Role = (typeof Role)[keyof typeof Role];

/** 인증된 요청의 사용자. 반드시 @CurrentUser()로만 꺼낸다. */
export interface AuthUser {
  id: string;
  role: Role;
}

export interface AccessTokenPayload {
  sub: string;
  role: Role;
}

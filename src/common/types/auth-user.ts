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
  /** DB에서 읽은 현재 역할 (토큰의 role이 아님) */
  role: Role;
  /** 로그인 세션 ID (기기 1대 = 1세션) */
  sessionId?: string;
}

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  /** 로그인 세션 ID */
  sid?: string;
}

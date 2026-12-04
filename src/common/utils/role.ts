import type { Role } from '../types/auth-user.js';

/** API 응답의 역할 이름. DB의 DONOR는 응답에서 SPONSOR로 보인다 */
export type ApiRole = 'SPONSOR' | 'SHELTER' | 'ADMIN';

/** 보호소 운영자도 후원자 기능을 쓰므로 SPONSOR를 함께 준다 */
export const toApiRoles = (role: Role): ApiRole[] => {
  switch (role) {
    case 'SHELTER':
      return ['SPONSOR', 'SHELTER'];
    case 'ADMIN':
      return ['ADMIN'];
    default:
      return ['SPONSOR'];
  }
};

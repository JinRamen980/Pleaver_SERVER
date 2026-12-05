import { Prisma } from '../../generated/prisma/client.js';

/** 유니크 제약 위반(P2002). 먼저 조회하지 말고 저장한 뒤 이 에러를 도메인 에러로 바꾼다 */
export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

/** 외래 키 제약 위반(P2003). 참조 대상이 없는 경우를 도메인 404로 바꿀 때 쓴다 */
export const isForeignKeyViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';

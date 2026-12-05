import { Prisma } from '../../generated/prisma/client.js';

/** 유니크 제약 위반(P2002). 먼저 조회하지 말고 저장한 뒤 이 에러를 도메인 에러로 바꾼다 */
export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

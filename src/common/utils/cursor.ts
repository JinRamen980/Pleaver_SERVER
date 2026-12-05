import { AppException } from '../exceptions/app.exception.js';
import { ErrorCode } from '../exceptions/error-code.js';

type CursorShape = Record<string, 'string' | 'number'>;
type CursorValue<S extends CursorShape> = {
  [K in keyof S]: S[K] extends 'number' ? number : string;
};

/**
 * id 하나로 정렬할 수 없는 목록(인기순, 시각 + id 정렬 등)의 커서.
 * 값을 JSON으로 묶어 base64url로 감싼다. 클라이언트에는 불투명한 문자열이다.
 */
export const encodeCursor = (value: Record<string, string | number>): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

/** encodeCursor로 만든 커서를 푼다. 모양이 다르면 400 INVALID_INPUT */
export const decodeCursor = <S extends CursorShape>(cursor: string, shape: S): CursorValue<S> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw new AppException(ErrorCode.INVALID_INPUT);
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new AppException(ErrorCode.INVALID_INPUT);
  }
  const record = parsed as Record<string, unknown>;
  for (const [key, type] of Object.entries(shape)) {
    const value = record[key];
    if (typeof value !== type || (type === 'number' && !Number.isFinite(value))) {
      throw new AppException(ErrorCode.INVALID_INPUT);
    }
  }
  return Object.fromEntries(Object.keys(shape).map((key) => [key, record[key]])) as CursorValue<S>;
};

/** ISO 시각 문자열을 Date로. 잘못된 값이면 400 INVALID_INPUT */
export const parseCursorDate = (value: string): Date => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new AppException(ErrorCode.INVALID_INPUT);
  return date;
};

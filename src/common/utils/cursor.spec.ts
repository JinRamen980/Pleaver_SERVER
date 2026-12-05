import { AppException } from '../exceptions/app.exception.js';
import { decodeCursor, encodeCursor, parseCursorDate } from './cursor.js';

describe('cursor', () => {
  it('인코딩한 값을 그대로 되돌린다', () => {
    const cursor = encodeCursor({ likeCount: 12, id: 'cpt_1' });
    expect(decodeCursor(cursor, { likeCount: 'number', id: 'string' })).toEqual({
      likeCount: 12,
      id: 'cpt_1',
    });
  });

  it('모양이 다르거나 깨진 커서면 INVALID_INPUT', () => {
    const wrongType = encodeCursor({ likeCount: '12', id: 'cpt_1' });
    expect(() => decodeCursor(wrongType, { likeCount: 'number', id: 'string' })).toThrow(
      AppException,
    );
    expect(() => decodeCursor('not-json', { id: 'string' })).toThrow(AppException);
    expect(() => decodeCursor(encodeCursor({}), { id: 'string' })).toThrow(AppException);
  });

  it('필요 없는 키는 버린다', () => {
    const cursor = encodeCursor({ id: 'cpt_1', extra: 'x' });
    expect(decodeCursor(cursor, { id: 'string' })).toEqual({ id: 'cpt_1' });
  });

  it('잘못된 시각이면 INVALID_INPUT', () => {
    expect(parseCursorDate('2026-12-05T03:00:00.000Z')).toEqual(
      new Date('2026-12-05T03:00:00.000Z'),
    );
    expect(() => parseCursorDate('yesterday')).toThrow(AppException);
  });
});

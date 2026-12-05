import { getAge, todayInSeoul } from './age.js';

describe('getAge', () => {
  const now = new Date('2026-03-14T15:30:00Z'); // 한국 시각 2026-03-15 00:30

  it('기준일은 한국 날짜다', () => {
    expect(todayInSeoul(now)).toBe('2026-03-15');
  });

  it('생일 당일이면 나이가 오른다', () => {
    expect(getAge('2012-03-15', now)).toBe(14);
  });

  it('생일 전날이면 아직 오르지 않는다', () => {
    expect(getAge('2012-03-16', now)).toBe(13);
  });
});

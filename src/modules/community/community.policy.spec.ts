import {
  containsForbiddenWord,
  countSponsoredDays,
  extractHashtags,
  normalizeHashtag,
} from './community.policy.js';

describe('community.policy', () => {
  describe('extractHashtags', () => {
    it('본문의 해시태그를 정규화해 중복 없이 순서대로 뽑는다', () => {
      expect(extractHashtags('뽀삐 입양 #입양후기 #Dog_Life #입양후기 #강아지2')).toEqual([
        '입양후기',
        'dog_life',
        '강아지2',
      ]);
    });

    it('# 만 있거나 너무 긴 태그는 버린다', () => {
      expect(extractHashtags(`# 빈태그 #${'가'.repeat(31)} #정상`)).toEqual(['정상']);
    });

    it('최대 20개까지만 뽑는다', () => {
      const text = Array.from({ length: 25 }, (_, i) => `#tag${i}`).join(' ');
      expect(extractHashtags(text)).toHaveLength(20);
    });

    it('검색어도 같은 규칙으로 정규화한다', () => {
      expect(normalizeHashtag('#입양후기 ')).toBe('입양후기');
      expect(normalizeHashtag('Dog')).toBe('dog');
    });
  });

  describe('containsForbiddenWord', () => {
    it('공백을 넣어도 금칙어를 찾는다', () => {
      expect(containsForbiddenWord('이건 시 발 아니야')).toBe(true);
      expect(containsForbiddenWord('뽀삐가 공을 물어왔어요')).toBe(false);
    });
  });

  describe('countSponsoredDays', () => {
    const start = new Date('2026-12-01T05:00:00Z');

    it('시작한 날이 1일째', () => {
      expect(countSponsoredDays(start, new Date('2026-12-01T06:00:00Z'))).toBe(1);
      expect(countSponsoredDays(start, new Date('2026-12-05T05:00:00Z'))).toBe(5);
    });

    it('시작 시각이 미래여도 1 아래로 내려가지 않는다', () => {
      expect(countSponsoredDays(start, new Date('2026-11-30T00:00:00Z'))).toBe(1);
    });
  });
});

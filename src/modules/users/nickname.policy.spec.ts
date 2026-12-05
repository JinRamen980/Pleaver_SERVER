import { checkNicknameRule, normalizeNickname } from './nickname.policy.js';

describe('닉네임 규칙', () => {
  it.each(['별빛', '별빛팬', '가나다라마바사아자차카타'])('%s는 통과', (nickname) => {
    expect(checkNicknameRule(nickname)).toBeNull();
  });

  it.each(['별', '가나다라마바사아자차카타파'])('%s는 길이 위반', (nickname) => {
    expect(checkNicknameRule(nickname)).toBe('INVALID_LENGTH');
  });

  it('이모지는 한 글자로 센다', () => {
    expect(checkNicknameRule('🐶🐱')).toBeNull();
  });

  it.each(['보글보글팬', 'ADMIN1', '운 영 자'])('%s는 금칙어 포함', (nickname) => {
    expect(checkNicknameRule(nickname)).toBe('FORBIDDEN_WORD');
  });

  it('앞뒤 공백을 지우고 비교한다', () => {
    expect(normalizeNickname('  별빛팬 ')).toBe('별빛팬');
  });
});

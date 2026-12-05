import { isStrongPassword } from './password.policy.js';

describe('비밀번호 규칙', () => {
  it.each(['P@ssw0rd!', 'abc123!@', 'N3wP@ss!'])('%s는 통과', (password) => {
    expect(isStrongPassword(password)).toBe(true);
  });

  it.each([
    ['짧음', 'a1!b2@c'],
    ['특수문자 없음', 'password1'],
    ['숫자 없음', 'password!'],
    ['영문 없음', '12345678!'],
  ])('%s → 실패', (_, password) => {
    expect(isStrongPassword(password)).toBe(false);
  });
});

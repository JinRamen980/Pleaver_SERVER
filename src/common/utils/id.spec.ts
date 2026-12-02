import { createId } from './id.js';

describe('createId', () => {
  it('접두사 + ULID 형식으로 만든다', () => {
    expect(createId('usr')).toMatch(/^usr_[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it('호출할 때마다 다른 값을 만든다', () => {
    expect(createId('usr')).not.toBe(createId('usr'));
  });
});

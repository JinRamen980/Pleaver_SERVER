import { randomBytes } from 'node:crypto';
import { DataCipher, parseEncryptionKey, sha256Hex } from './data-cipher.js';

describe('DataCipher', () => {
  const key = randomBytes(32);

  it('암호화한 값을 같은 키로 복호화한다 (매번 다른 암호문)', () => {
    const cipher = new DataCipher(key);
    const first = cipher.encrypt('110-123-456789');
    const second = cipher.encrypt('110-123-456789');
    expect(first).not.toBe(second);
    expect(first).not.toContain('456789');
    expect(cipher.decrypt(first)).toBe('110-123-456789');
  });

  it('다른 키나 변조된 값은 복호화하지 못한다', () => {
    const encrypted = new DataCipher(key).encrypt('secret');
    expect(() => new DataCipher(randomBytes(32)).decrypt(encrypted)).toThrow();
    const [v, iv, tag] = encrypted.split(':');
    expect(() => new DataCipher(key).decrypt(`${v}:${iv}:${tag}:AAAA`)).toThrow();
  });

  it('키가 없으면 호출 시 설정 오류를 던진다', () => {
    const cipher = new DataCipher(null);
    expect(cipher.isConfigured()).toBe(false);
    expect(() => cipher.encrypt('x')).toThrow(/DATA_ENCRYPTION_KEY/);
  });

  it('키는 base64 32바이트만 허용한다', () => {
    expect(parseEncryptionKey(key.toString('base64'))).toEqual(key);
    expect(parseEncryptionKey(randomBytes(16).toString('base64'))).toBeNull();
    expect(parseEncryptionKey(undefined)).toBeNull();
  });

  it('sha256Hex는 같은 값에 같은 해시를 준다', () => {
    expect(sha256Hex('a')).toBe(sha256Hex('a'));
    expect(sha256Hex('a')).toHaveLength(64);
  });
});

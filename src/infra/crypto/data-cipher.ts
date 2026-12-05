import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const VERSION = 'v1';

/** DATA_ENCRYPTION_KEY(base64)를 32바이트 키로 읽는다. 형식이 틀리면 null */
export const parseEncryptionKey = (value: string | undefined): Buffer | null => {
  if (!value) return null;
  const key = Buffer.from(value, 'base64');
  return key.length === 32 ? key : null;
};

/** AES-256-GCM 암호화 → `v1:{iv}:{tag}:{암호문}` (각 base64) */
export const encryptWithKey = (plain: string, key: Buffer): string => {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_LENGTH });
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    VERSION,
    iv.toString('base64'),
    tag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':');
};

/** encryptWithKey의 역. 키가 다르거나 값이 변조되면 예외 */
export const decryptWithKey = (payload: string, key: Buffer): string => {
  const [version, iv, tag, encrypted] = payload.split(':');
  if (version !== VERSION || !iv || !tag || encrypted === undefined) {
    throw new Error('암호문 형식이 올바르지 않습니다.');
  }
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'base64'), {
    authTagLength: TAG_LENGTH,
  });
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, 'base64')),
    decipher.final(),
  ]).toString('utf8');
};

/** 중복 검사용 SHA-256 해시 (hex) */
export const sha256Hex = (value: string): string =>
  createHash('sha256').update(value, 'utf8').digest('hex');

/**
 * 민감 정보(계좌번호·빌링키 등) 앱 단 암호화. `constructor(private readonly cipher: DataCipher)`
 * DATA_ENCRYPTION_KEY가 없으면 서버는 뜨지만, 암호화·복호화를 호출하는 순간 설정 오류로 실패한다(500).
 * 평문·암호문 모두 로그에 남기지 않는다.
 */
export class DataCipher {
  constructor(private readonly key: Buffer | null) {}

  isConfigured(): boolean {
    return this.key !== null;
  }

  encrypt(plain: string): string {
    return encryptWithKey(plain, this.requireKey());
  }

  decrypt(payload: string): string {
    return decryptWithKey(payload, this.requireKey());
  }

  private requireKey(): Buffer {
    if (!this.key) {
      throw new Error(
        'DATA_ENCRYPTION_KEY가 설정되지 않아 민감 정보를 암호화할 수 없습니다. (openssl rand -base64 32)',
      );
    }
    return this.key;
  }
}

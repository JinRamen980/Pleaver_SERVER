import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

/** 비밀번호 해시 (argon2id, OWASP 권장 기본값) */
@Injectable()
export class PasswordHasher {
  private dummyHash?: Promise<string>;

  hash(password: string): Promise<string> {
    return hash(password);
  }

  /**
   * 해시가 없으면(가입하지 않은 이메일) 더미 해시로 같은 시간을 들여 검사한다.
   * 응답 시간 차이로 가입 여부가 드러나지 않게 하려는 것.
   */
  async verify(password: string, passwordHash: string | null | undefined): Promise<boolean> {
    if (!passwordHash) {
      this.dummyHash ??= hash('dummy-password-for-timing');
      await verify(await this.dummyHash, password).catch(() => false);
      return false;
    }
    return verify(passwordHash, password).catch(() => false);
  }
}

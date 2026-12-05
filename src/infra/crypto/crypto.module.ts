import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import { DataCipher, parseEncryptionKey } from './data-cipher.js';

/** 민감 정보 암호화 (AES-256-GCM, DATA_ENCRYPTION_KEY). `constructor(cipher: DataCipher)` */
@Global()
@Module({
  providers: [
    {
      provide: DataCipher,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): DataCipher => {
        const key = parseEncryptionKey(config.get('DATA_ENCRYPTION_KEY', { infer: true }));
        if (!key && config.get('NODE_ENV', { infer: true }) === 'production') {
          new Logger(CryptoModule.name).warn(
            'DATA_ENCRYPTION_KEY가 없어 계좌번호 등 민감 정보를 저장할 수 없습니다.',
          );
        }
        return new DataCipher(key);
      },
    },
  ],
  exports: [DataCipher],
})
export class CryptoModule {}

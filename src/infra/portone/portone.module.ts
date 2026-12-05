import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import { PortOneClient } from './portone.client.js';

/**
 * PortOne V2 (본인인증 · 결제). `constructor(portOne: PortOneClient)`
 * PORTONE_API_SECRET이 없으면 호출 시 503 PORTONE_UNAVAILABLE.
 */
@Module({
  providers: [
    {
      provide: PortOneClient,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): PortOneClient => {
        const apiSecret = config.get('PORTONE_API_SECRET', { infer: true });
        if (!apiSecret && config.get('NODE_ENV', { infer: true }) === 'production') {
          new Logger(PortOneModule.name).warn(
            'PORTONE_API_SECRET이 없어 본인인증·결제를 할 수 없습니다.',
          );
        }
        return new PortOneClient({
          apiSecret,
          storeId: config.get('PORTONE_STORE_ID', { infer: true }),
        });
      },
    },
  ],
  exports: [PortOneClient],
})
export class PortOneModule {}

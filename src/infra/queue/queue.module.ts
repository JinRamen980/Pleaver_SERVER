import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { QueueOptions } from 'bullmq';
import type { Env } from '../../config/env.validation.js';

/**
 * BullMQ 공통 설정. 실패 시 3회 재시도(지수 백오프), 처리된 작업은 Redis에서 정리한다.
 * 각 도메인 모듈에서 BullModule.registerQueue()로 큐를 등록한다.
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): QueueOptions => ({
        // BullMQ ConnectionOptions의 인덱스 시그니처([key: string]: any) 때문에 생기는 오탐
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        connection: { url: config.get('REDIS_URL', { infer: true }) },
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 1_000 },
          removeOnComplete: { age: 60 * 60 * 24, count: 1_000 },
          removeOnFail: { age: 60 * 60 * 24 * 7 },
        },
      }),
    }),
  ],
})
export class QueueModule {}

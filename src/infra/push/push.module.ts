import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import { FcmPushSender } from './fcm-push.sender.js';
import { LogPushSender } from './log-push.sender.js';
import { PushSender } from './push-sender.js';

/** 푸시 발송. FCM_* 세 값이 모두 있으면 FCM HTTP v1, 없으면 로그만 남긴다. `constructor(pushSender: PushSender)` */
@Module({
  providers: [
    {
      provide: PushSender,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): PushSender => {
        const projectId = config.get('FCM_PROJECT_ID', { infer: true });
        const clientEmail = config.get('FCM_CLIENT_EMAIL', { infer: true });
        const privateKey = config.get('FCM_PRIVATE_KEY', { infer: true });
        if (!projectId || !clientEmail || !privateKey) {
          if (config.get('NODE_ENV', { infer: true }) === 'production') {
            new Logger(PushModule.name).warn('FCM 설정이 없어 푸시를 발송하지 않습니다.');
          }
          return new LogPushSender();
        }
        return new FcmPushSender({ projectId, clientEmail, privateKey });
      },
    },
  ],
  exports: [PushSender],
})
export class PushModule {}

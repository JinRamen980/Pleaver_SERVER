import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PushModule } from '../../infra/push/push.module.js';
import { QueueName } from '../../infra/queue/queue.constants.js';
import { DevicesModule } from '../devices/devices.module.js';
import { MediaModule } from '../media/media.module.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationPushProcessor } from './notification-push.processor.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsRepository } from './notifications.repository.js';
import { NotificationsService } from './notifications.service.js';

/**
 * 알림 설정 + 푸시 발송 (notification-push 큐).
 * 다른 모듈은 이 모듈을 import 하고 NotificationsService.enqueue()로 푸시를 보낸다.
 */
@Module({
  imports: [
    BullModule.registerQueue({ name: QueueName.NOTIFICATION_PUSH }),
    PushModule,
    DevicesModule,
    MediaModule,
    UsersModule,
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsRepository, NotificationPushProcessor],
  exports: [NotificationsService],
})
export class NotificationsModule {}

import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { QueueName } from '../../infra/queue/queue.constants.js';
import {
  type PushDispatchResult,
  type PushJobData,
  NotificationsService,
} from './notifications.service.js';

/** notification-push 큐 소비자. 실패(FCM 인증 실패 등)는 큐 기본 설정대로 3회 재시도한다 */
@Processor(QueueName.NOTIFICATION_PUSH)
export class NotificationPushProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationPushProcessor.name);

  constructor(private readonly notificationsService: NotificationsService) {
    super();
  }

  async process(job: Job<PushJobData>): Promise<PushDispatchResult> {
    const result = await this.notificationsService.dispatch(job.data);
    this.logger.log(
      `푸시 ${job.id}: 대상 ${result.recipients}명, 성공 ${result.sent}, 실패 ${result.failed}, 토큰 삭제 ${result.removedTokens}`,
    );
    return result;
  }
}

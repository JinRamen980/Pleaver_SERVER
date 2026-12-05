import { Logger } from '@nestjs/common';
import { type PushMessage, type PushResult, PushSender } from './push-sender.js';

/** FCM을 설정하지 않았을 때 쓰는 대체 구현. 보내지 않고 로그만 남기며 성공으로 처리한다 */
export class LogPushSender extends PushSender {
  private readonly logger = new Logger(LogPushSender.name);

  send(messages: PushMessage[]): Promise<PushResult[]> {
    if (messages.length) {
      this.logger.debug(`푸시 발송 생략(FCM 미설정): ${messages.length}건 "${messages[0].title}"`);
    }
    return Promise.resolve(messages.map((message) => ({ token: message.token, ok: true })));
  }
}

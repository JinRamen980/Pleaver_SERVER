import { Logger } from '@nestjs/common';
import { type MailMessage, MailSender, maskEmail } from './mail-sender.js';

/**
 * SMTP를 설정하지 않았을 때 쓰는 대체 구현. 메일을 보내지 않고 로그만 남긴다.
 * 본문(인증 링크·토큰 포함)은 운영 환경이 아닐 때만 로그에 남긴다.
 */
export class LogMailSender extends MailSender {
  private readonly logger = new Logger(LogMailSender.name);

  constructor(private readonly logBody: boolean) {
    super();
  }

  send(message: MailMessage): Promise<void> {
    const summary = `메일 발송 생략(SMTP 미설정): ${maskEmail(message.to)} "${message.subject}"`;
    if (this.logBody) {
      this.logger.debug(`${summary}\n${message.text}`);
    } else {
      this.logger.warn(summary);
    }
    return Promise.resolve();
  }
}

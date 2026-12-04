import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import { LogMailSender } from './log-mail.sender.js';
import { MailSender } from './mail-sender.js';
import { SmtpMailSender } from './smtp-mail.sender.js';

/** 메일 발송. SMTP_HOST가 있으면 SMTP, 없으면 로그만 남긴다. `constructor(mailSender: MailSender)` */
@Global()
@Module({
  providers: [
    {
      provide: MailSender,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): MailSender => {
        const host = config.get('SMTP_HOST', { infer: true });
        const isProduction = config.get('NODE_ENV', { infer: true }) === 'production';
        if (!host) {
          if (isProduction) {
            new Logger(MailModule.name).warn('SMTP_HOST가 없어 메일을 발송하지 않습니다.');
          }
          return new LogMailSender(!isProduction);
        }
        return new SmtpMailSender({
          host,
          port: config.get('SMTP_PORT', { infer: true }),
          secure: config.get('SMTP_SECURE', { infer: true }),
          user: config.get('SMTP_USER', { infer: true }),
          password: config.get('SMTP_PASSWORD', { infer: true }),
          from: config.get('MAIL_FROM', { infer: true }),
        });
      },
    },
  ],
  exports: [MailSender],
})
export class MailModule {}

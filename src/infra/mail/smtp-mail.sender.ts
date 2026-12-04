import { Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { type MailMessage, MailSender, maskEmail } from './mail-sender.js';

export interface SmtpOptions {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
  from: string;
}

/** SMTP 발송 (AWS SES SMTP 엔드포인트도 그대로 쓸 수 있다) */
export class SmtpMailSender extends MailSender {
  private readonly logger = new Logger(SmtpMailSender.name);
  private readonly transporter: Transporter;

  constructor(private readonly options: SmtpOptions) {
    super();
    this.transporter = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: options.secure,
      auth: options.user ? { user: options.user, pass: options.password } : undefined,
    });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transporter.sendMail({ from: this.options.from, ...message });
    this.logger.log(`메일 발송: ${maskEmail(message.to)} "${message.subject}"`);
  }
}

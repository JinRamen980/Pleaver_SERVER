export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * 메일 발송 인터페이스. 서비스는 이 추상 클래스에만 의존한다 (구현: SMTP · 로그).
 * 사용: constructor(private readonly mailSender: MailSender) {}
 */
export abstract class MailSender {
  abstract send(message: MailMessage): Promise<void>;
}

/** 로그용 수신자 마스킹: fan@example.com → f**@example.com */
export const maskEmail = (email: string): string => {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}**@${domain}`;
};

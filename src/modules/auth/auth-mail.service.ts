import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import { MailSender } from '../../infra/mail/mail-sender.js';
import { EMAIL_VERIFICATION_TTL_HOURS, PASSWORD_RESET_TTL_MINUTES } from './auth.constants.js';

/** 인증 메일 문구와 링크. 링크는 웹 프론트 페이지로 가고, 프론트가 토큰을 API로 보낸다 */
@Injectable()
export class AuthMailService {
  constructor(
    private readonly mailSender: MailSender,
    private readonly config: ConfigService<Env, true>,
  ) {}

  sendEmailVerification(to: string, token: string): Promise<void> {
    const link = this.link('/auth/email/verify', token);
    return this.mailSender.send({
      to,
      subject: '[보글보글] 이메일 인증을 완료해 주세요',
      text: [
        '보글보글 가입을 환영합니다.',
        `아래 링크를 눌러 이메일 인증을 완료해 주세요. (${EMAIL_VERIFICATION_TTL_HOURS}시간 동안 유효)`,
        '',
        link,
        '',
        '본인이 요청하지 않았다면 이 메일을 무시해 주세요.',
      ].join('\n'),
    });
  }

  sendPasswordReset(to: string, token: string): Promise<void> {
    const link = this.link('/auth/password/reset', token);
    return this.mailSender.send({
      to,
      subject: '[보글보글] 비밀번호 재설정 안내',
      text: [
        '아래 링크에서 새 비밀번호를 설정해 주세요.',
        `링크는 ${PASSWORD_RESET_TTL_MINUTES}분 동안 유효합니다.`,
        '',
        link,
        '',
        '본인이 요청하지 않았다면 이 메일을 무시해 주세요. 비밀번호는 바뀌지 않습니다.',
      ].join('\n'),
    });
  }

  private link(path: string, token: string): string {
    const url = new URL(path, this.config.get('WEB_APP_URL', { infer: true }));
    url.searchParams.set('token', token);
    return url.toString();
  }
}

import { Injectable, Logger } from '@nestjs/common';
import type { ShelterApplicationStatus } from '../../generated/prisma/client.js';
import { MailSender } from '../../infra/mail/mail-sender.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { UsersService } from '../users/users.service.js';

const REVIEW_MESSAGES: Partial<Record<ShelterApplicationStatus, { title: string; body: string }>> =
  {
    REVIEWING: { title: '입점 심사 시작', body: '보호소 입점 신청 검토를 시작했어요.' },
    SITE_CHECK: {
      title: '현장 확인 예정',
      body: '입점 심사를 위해 현장 확인을 진행할 예정이에요.',
    },
    NEEDS_REVISION: {
      title: '입점 신청 보완 요청',
      body: '입점 신청에 보완이 필요해요. 보완 요청 내용을 확인해 주세요.',
    },
    APPROVED: {
      title: '입점 승인 완료',
      body: '보호소 입점이 승인되었어요. 채널을 꾸미고 공개해 보세요.',
    },
    REJECTED: {
      title: '입점 신청 반려',
      body: '보호소 입점 신청이 반려되었어요. 사유를 확인해 주세요.',
    },
  };

/**
 * 입점 심사 결과·운영 공지 알림 (푸시 SYSTEM + 메일). 실패해도 심사 처리는 되돌리지 않도록 예외를 삼키고 로그만 남긴다.
 */
@Injectable()
export class ShelterNotifier {
  private readonly logger = new Logger(ShelterNotifier.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly usersService: UsersService,
    private readonly mailSender: MailSender,
  ) {}

  async applicationReviewed(
    application: { id: string; userId: string; name: string },
    status: ShelterApplicationStatus,
    reason: string | null,
    now: Date,
  ): Promise<void> {
    const message = REVIEW_MESSAGES[status];
    if (!message) return;
    await this.safely('입점 심사 푸시', () =>
      this.notificationsService.enqueue({
        key: `shelter-application-${application.id}-${status}-${now.getTime()}`,
        userIds: [application.userId],
        category: 'SYSTEM',
        title: message.title,
        body: message.body,
        data: { type: 'SHELTER_APPLICATION', applicationId: application.id, status },
      }),
    );
    if (status === 'APPROVED' || status === 'REJECTED' || status === 'NEEDS_REVISION') {
      await this.mail(
        application.userId,
        `[보글보글] ${message.title}`,
        [
          `${application.name} 입점 신청 안내`,
          '',
          message.body,
          ...(reason ? ['', `사유: ${reason}`] : []),
        ].join('\n'),
      );
    }
  }

  /** 운영자 공지·경고를 보호소 운영자에게 푸시·메일로 보낸다 */
  async shelterNotice(notice: {
    id: string;
    shelterName: string;
    ownerUserId: string;
    title: string;
    body: string;
  }): Promise<void> {
    await this.safely('운영 공지 푸시', () =>
      this.notificationsService.enqueue({
        key: `shelter-notice-${notice.id}`,
        userIds: [notice.ownerUserId],
        category: 'SYSTEM',
        title: notice.title,
        body: notice.body.slice(0, 100),
        data: { type: 'SHELTER_NOTICE', noticeId: notice.id },
      }),
    );
    await this.mail(
      notice.ownerUserId,
      `[보글보글] ${notice.title}`,
      `${notice.shelterName} 운영자님께\n\n${notice.body}`,
    );
  }

  private async mail(userId: string, subject: string, text: string): Promise<void> {
    await this.safely('안내 메일', async () => {
      const to = await this.usersService.findContactEmail(userId);
      if (to) await this.mailSender.send({ to, subject, text });
    });
  }

  private async safely(label: string, task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch (error) {
      this.logger.warn(`${label} 실패: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

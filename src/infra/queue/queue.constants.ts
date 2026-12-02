/**
 * BullMQ 큐 이름: `도메인-작업` (kebab-case).
 * 사용: BullModule.registerQueue({ name: QueueName.NOTIFICATION_PUSH })
 */
export const QueueName = {
  /** 구독자 전체 푸시 발송 (FCM) */
  NOTIFICATION_PUSH: 'notification-push',
  /** 채팅 메시지 번역 (4차) */
  MESSAGE_TRANSLATE: 'message-translate',
  /** 라이브 다시보기 변환 (FFmpeg → HLS) */
  LIVE_VOD: 'live-vod',
} as const;

export type QueueName = (typeof QueueName)[keyof typeof QueueName];

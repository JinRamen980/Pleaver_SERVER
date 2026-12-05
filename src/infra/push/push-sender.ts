export interface PushMessage {
  /** FCM 등록 토큰 */
  token: string;
  title: string;
  body: string;
  /** 클라이언트에 넘길 데이터 (FCM은 문자열 값만 허용) */
  data?: Record<string, string>;
  /** 웹 푸시를 눌렀을 때 열 주소 */
  link?: string;
}

/**
 * 토큰별 발송 결과.
 * - UNREGISTERED: 더 이상 쓸 수 없는 토큰 (삭제 대상)
 * - RETRYABLE: 일시적 실패 (429 · 5xx)
 * - FAILED: 그 밖의 실패 (요청 형식 등)
 */
export type PushError = 'UNREGISTERED' | 'RETRYABLE' | 'FAILED';

export interface PushResult {
  token: string;
  ok: boolean;
  error?: PushError;
}

/**
 * 푸시 발송 인터페이스. 서비스는 이 추상 클래스에만 의존한다 (구현: FCM HTTP v1 · 로그).
 * 사용: constructor(private readonly pushSender: PushSender) {}
 */
export abstract class PushSender {
  /** 메시지마다 결과를 하나씩 같은 순서로 돌려준다. 인증 실패처럼 전체가 실패하면 throw */
  abstract send(messages: PushMessage[]): Promise<PushResult[]>;
}

/** 로그용 토큰 마스킹: 앞 8자만 */
export const maskToken = (token: string): string => `${token.slice(0, 8)}…`;

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface ServerErrorAlert {
  method: string;
  path: string;
  status: number;
  requestId?: string;
  error: unknown;
}

export interface ServiceEventAlert {
  title: string;
  description?: string;
  fields?: DiscordEmbedField[];
}

// Discord 브랜드 컬러 (red / blurple)
const COLOR = { error: 0xed4245, event: 0x5865f2 } as const;
/** 에러 알림에 넣을 스택 줄 수 */
const STACK_LINES = 8;
const REQUEST_TIMEOUT_MS = 5_000;
/** 같은 에러가 반복될 때 이 시간 동안은 한 번만 보낸다 */
const ERROR_DEDUPE_MS = 60_000;
// Discord embed 제한: description 4096자, field value 1024자, title 256자
const MAX_DESCRIPTION = 4_000;
const MAX_FIELD_VALUE = 1_000;
const MAX_TITLE = 250;

/**
 * Discord 웹훅 알림. URL이 비어 있거나 테스트 환경이면 아무것도 보내지 않는다.
 * 전송은 fire-and-forget이며 실패해도 요청 처리에 영향을 주지 않는다.
 *
 * 개인정보(전화번호·계좌번호·토큰 등)는 절대 넣지 말 것.
 */
@Injectable()
export class DiscordService {
  private readonly logger = new Logger(DiscordService.name);
  private readonly errorWebhookUrl?: string;
  private readonly eventWebhookUrl?: string;
  private readonly environment: string;
  private readonly recentErrors = new Map<string, number>();

  constructor(config: ConfigService<Env, true>) {
    const enabled = config.get('NODE_ENV', { infer: true }) !== 'test';
    this.environment = config.get('NODE_ENV', { infer: true });
    this.errorWebhookUrl = enabled
      ? config.get('DISCORD_ERROR_WEBHOOK_URL', { infer: true }) || undefined
      : undefined;
    this.eventWebhookUrl = enabled
      ? config.get('DISCORD_EVENT_WEBHOOK_URL', { infer: true }) || undefined
      : undefined;
  }

  /** 5xx 에러 알림 (전역 예외 필터에서 호출) */
  notifyServerError(alert: ServerErrorAlert): void {
    if (!this.errorWebhookUrl) return;

    const { name, message, stack } = toErrorInfo(alert.error);
    const dedupeKey = `${alert.method} ${alert.path} ${name}: ${message}`;
    if (this.isDuplicate(dedupeKey)) return;

    const headline = truncate(`**${name}**: ${message}`, MAX_FIELD_VALUE);
    const trace = stack
      ? stack
          .split('\n')
          .slice(1, STACK_LINES + 1)
          .map((l) => l.trim())
      : [];

    this.send(this.errorWebhookUrl, {
      title: truncate(`🚨 서버 에러 · ${alert.status}`, MAX_TITLE),
      description: trace.length
        ? `${headline}\n${codeBlock(trace.join('\n'), MAX_DESCRIPTION - headline.length - 1)}`
        : headline,
      color: COLOR.error,
      fields: [
        { name: '📍 요청', value: `\`${truncate(`${alert.method} ${alert.path}`, 200)}\`` },
        { name: '🌎 환경', value: `\`${this.environment}\``, inline: true },
        { name: '🔖 Request ID', value: `\`${alert.requestId ?? '-'}\``, inline: true },
      ],
      footer: { text: 'Pleaver Server · 같은 에러는 1분간 1회만 알림' },
      timestamp: new Date().toISOString(),
    });
  }

  /** 운영 채널용 서비스 이벤트 알림 (회원가입, 보호소 등록 신청 등) */
  notifyEvent(event: ServiceEventAlert): void {
    if (!this.eventWebhookUrl) return;

    this.send(this.eventWebhookUrl, {
      title: truncate(event.title, MAX_TITLE),
      description: event.description && truncate(event.description, MAX_DESCRIPTION),
      color: COLOR.event,
      fields: [
        ...(event.fields ?? []).map((field) => ({
          ...field,
          value: truncate(field.value, MAX_FIELD_VALUE),
        })),
        { name: 'env', value: this.environment, inline: true },
      ],
      timestamp: new Date().toISOString(),
    });
  }

  private isDuplicate(key: string): boolean {
    const now = Date.now();
    for (const [k, sentAt] of this.recentErrors) {
      if (now - sentAt >= ERROR_DEDUPE_MS) this.recentErrors.delete(k);
    }
    if (this.recentErrors.has(key)) return true;
    this.recentErrors.set(key, now);
    return false;
  }

  private send(url: string, embed: Record<string, unknown>): void {
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Pleaver Server', embeds: [embed] }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
      .then((res) => {
        if (!res.ok) this.logger.warn(`Discord 웹훅 전송 실패: HTTP ${res.status}`);
      })
      .catch((error: unknown) => {
        this.logger.warn(`Discord 웹훅 전송 실패: ${toErrorInfo(error).message}`);
      });
  }
}

function toErrorInfo(error: unknown): { name: string; message: string; stack?: string } {
  if (error instanceof Error)
    return { name: error.name, message: error.message, stack: error.stack };
  return { name: 'UnknownError', message: String(error) };
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function codeBlock(value: string, max: number): string {
  return `\`\`\`\n${truncate(value.replaceAll('```', "'''"), max - 8)}\n\`\`\``;
}

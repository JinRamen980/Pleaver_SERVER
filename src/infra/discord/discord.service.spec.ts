import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import { DiscordService } from './discord.service.js';

const ERROR_URL = 'https://discord.com/api/webhooks/1/error';
const EVENT_URL = 'https://discord.com/api/webhooks/1/event';

function createService(env: Partial<Env>): DiscordService {
  const values: Partial<Env> = { NODE_ENV: 'production', ...env };
  const config = { get: (key: keyof Env) => values[key] } as unknown as ConfigService<Env, true>;
  return new DiscordService(config);
}

function sentBody(fetchMock: ReturnType<typeof vi.fn>, call = 0): { embeds: { title: string }[] } {
  const init = fetchMock.mock.calls[call]?.[1] as RequestInit;
  return JSON.parse(init.body as string) as { embeds: { title: string }[] };
}

describe('DiscordService', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('5xx 에러를 에러 웹훅으로 보낸다', () => {
    const service = createService({ DISCORD_ERROR_WEBHOOK_URL: ERROR_URL });
    service.notifyServerError({
      method: 'GET',
      path: '/v1/x',
      status: 500,
      requestId: 'req_1',
      error: new Error('boom'),
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(ERROR_URL);
    expect(sentBody(fetchMock).embeds[0]?.title).toBe('🚨 서버 에러 · 500');
  });

  it('같은 에러는 1분 안에 한 번만 보낸다', () => {
    const service = createService({ DISCORD_ERROR_WEBHOOK_URL: ERROR_URL });
    const alert = { method: 'GET', path: '/v1/x', status: 500, error: new Error('boom') };
    service.notifyServerError(alert);
    service.notifyServerError(alert);

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('서비스 이벤트는 이벤트 웹훅으로 보낸다', () => {
    const service = createService({ DISCORD_EVENT_WEBHOOK_URL: EVENT_URL });
    service.notifyEvent({ title: '새 보호소 등록 신청' });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(EVENT_URL);
    expect(sentBody(fetchMock).embeds[0]?.title).toBe('새 보호소 등록 신청');
  });

  it('URL이 비어 있으면 보내지 않는다', () => {
    const service = createService({ DISCORD_ERROR_WEBHOOK_URL: '' });
    service.notifyServerError({ method: 'GET', path: '/', status: 500, error: new Error('x') });
    service.notifyEvent({ title: 'x' });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('테스트 환경에서는 보내지 않는다', () => {
    const service = createService({
      NODE_ENV: 'test',
      DISCORD_ERROR_WEBHOOK_URL: ERROR_URL,
      DISCORD_EVENT_WEBHOOK_URL: EVENT_URL,
    });
    service.notifyEvent({ title: 'x' });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('전송이 실패해도 예외를 던지지 않는다', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    const service = createService({ DISCORD_EVENT_WEBHOOK_URL: EVENT_URL });

    expect(() => service.notifyEvent({ title: 'x' })).not.toThrow();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
  });
});

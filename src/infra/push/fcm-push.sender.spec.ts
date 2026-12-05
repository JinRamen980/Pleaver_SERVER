import { exportPKCS8, generateKeyPair } from 'jose';
import { FcmPushSender } from './fcm-push.sender.js';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('FcmPushSender', () => {
  let privateKey: string;

  beforeAll(async () => {
    const { privateKey: key } = await generateKeyPair('RS256', { extractable: true });
    // 환경 변수처럼 줄바꿈을 \n 이스케이프로 넣는다
    privateKey = (await exportPKCS8(key)).replace(/\n/g, '\\n');
  });

  const createSender = (fetchFn: typeof fetch) =>
    new FcmPushSender(
      { projectId: 'pleaver', clientEmail: 'fcm@pleaver.iam', privateKey },
      fetchFn,
    );

  it('액세스 토큰을 한 번 받아 재사용하고 토큰별 결과를 돌려준다', async () => {
    const fetchFn = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('oauth2')) {
        return Promise.resolve(json(200, { access_token: 'ya29', expires_in: 3600 }));
      }
      const body = JSON.parse(init!.body as string) as { message: { token: string } };
      if (body.message.token === 'gone') {
        return Promise.resolve(
          json(404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }),
        );
      }
      if (body.message.token === 'busy') {
        return Promise.resolve(json(503, { error: { status: 'UNAVAILABLE' } }));
      }
      return Promise.resolve(json(200, { name: 'projects/pleaver/messages/1' }));
    });
    const sender = createSender(fetchFn as unknown as typeof fetch);

    const results = await sender.send([
      { token: 'ok', title: '새 소식', body: '안녕', data: { type: 'MESSAGE' }, link: '/chats' },
      { token: 'gone', title: '새 소식', body: '안녕' },
      { token: 'busy', title: '새 소식', body: '안녕' },
    ]);
    await sender.send([{ token: 'ok', title: 't', body: 'b' }]);

    expect(results).toEqual([
      { token: 'ok', ok: true },
      { token: 'gone', ok: false, error: 'UNREGISTERED' },
      { token: 'busy', ok: false, error: 'RETRYABLE' },
    ]);
    const tokenCalls = fetchFn.mock.calls.filter(([url]) => url.includes('oauth2'));
    expect(tokenCalls).toHaveLength(1);

    const [, init] = fetchFn.mock.calls.find(([url]) => url.includes('fcm.googleapis'))!;
    expect(init!.headers).toMatchObject({ Authorization: 'Bearer ya29' });
    expect(JSON.parse(init!.body as string)).toEqual({
      message: {
        token: 'ok',
        notification: { title: '새 소식', body: '안녕' },
        data: { type: 'MESSAGE' },
        webpush: { fcm_options: { link: '/chats' } },
      },
    });
  });

  it('액세스 토큰을 받지 못하면 전체를 실패로 던진다', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(json(401, { error: 'invalid_grant' })));
    await expect(
      createSender(fetchFn as unknown as typeof fetch).send([
        { token: 'a', title: 't', body: 'b' },
      ]),
    ).rejects.toThrow('FCM 액세스 토큰 발급 실패');
  });

  it('에러 분류: 404·UNREGISTERED·SENDER_ID_MISMATCH는 삭제 대상, 429·5xx는 재시도', () => {
    expect(FcmPushSender.classify(404, {})).toBe('UNREGISTERED');
    expect(
      FcmPushSender.classify(403, { error: { details: [{ errorCode: 'SENDER_ID_MISMATCH' }] } }),
    ).toBe('UNREGISTERED');
    expect(FcmPushSender.classify(429, {})).toBe('RETRYABLE');
    expect(FcmPushSender.classify(500, {})).toBe('RETRYABLE');
    expect(FcmPushSender.classify(400, { error: { status: 'INVALID_ARGUMENT' } })).toBe('FAILED');
  });
});

import { AppException } from '../../common/exceptions/app.exception.js';
import { PortOneApiError, PortOneClient } from './portone.client.js';

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('PortOneClient', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('PortOne 인증 헤더와 storeId로 본인인증을 조회한다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { status: 'VERIFIED', id: 'iv_1' }));
    const client = new PortOneClient({ apiSecret: 'secret', storeId: 'store-1' });

    const result = await client.getIdentityVerification('iv/1');

    expect(result).toEqual({ status: 'VERIFIED', id: 'iv_1' });
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe(
      'https://api.portone.io/identity-verifications/iv%2F1?storeId=store-1',
    );
    expect(init.headers).toMatchObject({ Authorization: 'PortOne secret' });
  });

  it('API Secret이 없으면 호출하지 않고 503', async () => {
    const client = new PortOneClient({});
    await expect(client.getIdentityVerification('iv_1')).rejects.toMatchObject({
      error: { code: 'PORTONE_UNAVAILABLE' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('4xx는 PortOneApiError(type 포함), 5xx·네트워크 오류는 503', async () => {
    const client = new PortOneClient({ apiSecret: 'secret' });

    fetchMock.mockResolvedValueOnce(
      jsonResponse(404, { type: 'IDENTITY_VERIFICATION_NOT_FOUND', message: 'not found' }),
    );
    const notFound = await client.getIdentityVerification('iv_1').catch((e: unknown) => e);
    expect(notFound).toBeInstanceOf(PortOneApiError);
    expect(notFound).toMatchObject({ status: 404, type: 'IDENTITY_VERIFICATION_NOT_FOUND' });

    fetchMock.mockResolvedValueOnce(jsonResponse(502, {}));
    await expect(client.getIdentityVerification('iv_1')).rejects.toBeInstanceOf(AppException);

    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(client.getIdentityVerification('iv_1')).rejects.toBeInstanceOf(AppException);
  });
});
